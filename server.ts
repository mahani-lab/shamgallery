import 'dotenv/config';
import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createInitialStoreDatabase } from './src/data/storeSeeds.ts';
import type {
  ActiveSessionRecord,
  AdminPermission,
  AdminRole,
  AnalyticsEvent,
  ContactMessage,
  ExternalApiSource,
  ExternalMappedProductPreview,
  LoginMethod,
  ManagedUser,
  NewsletterSubscriber,
  OrderRecord,
  ProductReview,
  SecurityLogEntry,
  StoreDatabase,
  SupportTicket,
} from './src/types/store.ts';
import {
  computeGa4Report,
  type ResetStatsScope,
  resetStoreDatabaseStats,
} from './src/utils/adminAnalytics.ts';
import {
  buildStoreProductFromMappedItem,
  isPrivateIpAddress,
  mapExternalItemsToProducts,
  validateExternalApiUrl,
} from './src/utils/externalApiMapper.ts';
import {
  calculateCartTotals,
  decrementProductsStock,
  evaluateCouponForCart,
  getVariantStock,
  hasAdminPermission,
  isProductAvailable,
  normalizePhoneNumber as normalizePhoneInput,
  parseAndValidateSiteBackup,
  toPersianDigits,
} from './src/utils/storeLogic.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'sham-store-db.json');
const SECRETS_FILE = path.join(DATA_DIR, 'sham-auth-secrets.json');

const STAFF_ROLES: AdminRole[] = [
  'super-admin',
  'sales-manager',
  'product-manager',
  'content-manager',
  'accountant',
  'support-agent',
];

const ADMIN_COOKIE_NAME = 'sham_admin_session';
const STORE_COOKIE_NAME = 'sham_store_session';

interface SessionEntry extends ActiveSessionRecord {
  token: string;
  expiresAt: number;
}

interface ServerSecrets {
  passwordHashes: Record<string, string>;
  ga4ApiSecret: string;
  smsApiKey: string;
  externalApiTokens: Record<
    string,
    { authType: string; headerName?: string; secret: string }
  >;
  sessions: Record<string, SessionEntry>;
}

interface PendingTwoFactor {
  challengeId: string;
  userId: string;
  code: string;
  expiresAt: number;
}

interface PendingOtpRecord {
  otpId: string;
  scope: 'store' | 'admin';
  userId: string;
  phone: string;
  code: string;
  expiresAt: number;
  wrongAttempts: number;
}

interface LoginAttemptRecord {
  failures: number;
  lockedUntil: number;
}

function hashPassword(password: string, existingSalt?: string): string {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPasswordHash(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, hashHex] = parts;
  if (!salt || !hashHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(hashHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

function sanitizeUser(user: ManagedUser): ManagedUser {
  const { password: _p, passwordHash: _h, ...safe } = user;
  return { ...safe };
}

function isStaffRole(role: AdminRole): boolean {
  return STAFF_ROLES.includes(role);
}

function nowFormattedPersian(): string {
  const d = new Date();
  const hh = toPersianDigits(String(d.getHours()).padStart(2, '0'));
  const mm = toPersianDigits(String(d.getMinutes()).padStart(2, '0'));
  return `امروز · ${hh}:${mm}`;
}

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function stripBannedPromoFromText(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  return (
    value.includes('پیشنهاد ویژه شَـم') ||
    value.includes('پیشنهاد ویژه شم') ||
    value.includes('کالکشن جدید مزون')
  );
}

function migrateLegacyImageUrl(url?: string): string | undefined {
  if (!url || typeof url !== 'string') return url;
  if (url.includes('hero_collection_rack_1376x768.jpg')) {
    return '/src/assets/images/hero_collection_rack_clean_1796566389452.jpg';
  }
  if (
    url.includes('hero_accessories_watch_1376x768.jpg') ||
    url.includes('hero_accessories_watch_1796x768.jpg') ||
    url.includes('hero_accessories_watch_clean_1796566389791.jpg')
  ) {
    return '/src/assets/images/hero_accessories_watch_clean_1796568719219.jpg';
  }
  return url;
}

function loadOrCreateState(): { db: StoreDatabase; secrets: ServerSecrets } {
  ensureDataDir();
  const initialDb = createInitialStoreDatabase();

  let db: StoreDatabase = initialDb;
  let secrets: ServerSecrets = {
    passwordHashes: {},
    ga4ApiSecret: process.env.GA4_API_SECRET || '',
    smsApiKey: process.env.SMS_API_KEY || '',
    externalApiTokens: {},
    sessions: {},
  };

  if (fs.existsSync(DB_FILE)) {
    try {
      const raw = JSON.parse(fs.readFileSync(DB_FILE, 'utf8')) as Partial<StoreDatabase>;
      const mergedContent: Record<string, string> = { ...initialDb.content };
      if (raw.content && typeof raw.content === 'object') {
        for (const [k, v] of Object.entries(raw.content)) {
          if (typeof v === 'string') {
            mergedContent[k] = v;
          }
        }
      }
      const seedCostMap = new Map(
        initialDb.products.map((p) => [
          p.id,
          {
            buyCostPrice: p.buyCostPrice,
            packagingCost: p.packagingCost,
            prepMaterialsCost: p.prepMaterialsCost,
            shippingAllocation: p.shippingAllocation,
          },
        ])
      );
      const hydratedProducts = Array.isArray(raw.products)
        ? raw.products.map((p) => {
            const seedCosts = seedCostMap.get(p.id);
            if (!seedCosts) return p;
            return {
              ...p,
              buyCostPrice: p.buyCostPrice ?? seedCosts.buyCostPrice,
              packagingCost: p.packagingCost ?? seedCosts.packagingCost,
              prepMaterialsCost: p.prepMaterialsCost ?? seedCosts.prepMaterialsCost,
              shippingAllocation: p.shippingAllocation ?? seedCosts.shippingAllocation,
            };
          })
        : initialDb.products;

      db = {
        ...initialDb,
        ...raw,
        products: hydratedProducts,
        seoSettings: { ...initialDb.seoSettings, ...(raw.seoSettings || {}) },
        appearance: {
          ...initialDb.appearance,
          ...(raw.appearance || {}),
          heroSlides:
            Array.isArray(raw.appearance?.heroSlides) && raw.appearance.heroSlides.length > 0
              ? raw.appearance.heroSlides
              : initialDb.appearance.heroSlides,
        },
        securitySettings: { ...initialDb.securitySettings, ...(raw.securitySettings || {}) },
        smsSettings: { ...initialDb.smsSettings!, ...(raw.smsSettings || {}) },
        ga4Config: { ...initialDb.ga4Config, ...(raw.ga4Config || {}) },
        externalApiSources: Array.isArray(raw.externalApiSources) ? raw.externalApiSources : [],
        content: mergedContent,
      };
    } catch {
      db = initialDb;
    }
  }

  if (fs.existsSync(SECRETS_FILE)) {
    try {
      const rawSec = JSON.parse(fs.readFileSync(SECRETS_FILE, 'utf8')) as Partial<ServerSecrets>;
      const validSessions: Record<string, SessionEntry> = {};
      const now = Date.now();
      if (rawSec.sessions && typeof rawSec.sessions === 'object') {
        for (const [tok, sess] of Object.entries(rawSec.sessions)) {
          if (sess && typeof sess.expiresAt === 'number' && sess.expiresAt > now) {
            validSessions[tok] = sess;
          }
        }
      }
      secrets = {
        passwordHashes: rawSec.passwordHashes || {},
        ga4ApiSecret: rawSec.ga4ApiSecret || process.env.GA4_API_SECRET || '',
        smsApiKey: rawSec.smsApiKey || process.env.SMS_API_KEY || '',
        externalApiTokens: rawSec.externalApiTokens || {},
        sessions: validSessions,
      };
    } catch {
      // keep default secrets object
    }
  }

  // Startup migration 1: update super-admin usr-1 mobile to 09214908775 & password sham1405 if still legacy
  db.managedUsers = db.managedUsers.map((u) => {
    if (u.id === 'usr-1') {
      const normalized = normalizePhoneInput(u.phone);
      if (normalized === '09121234567' || !/^09\d{9}$/.test(normalized)) {
        secrets.passwordHashes[u.id] = hashPassword('sham1405');
        return { ...u, phone: '09214908775' };
      }
    }
    return u;
  });

  // Startup migration 2: upgrade Slide 2 & Slide 3 images to cleaned artwork without baked buttons
  if (Array.isArray(db.appearance.heroSlides)) {
    db.appearance.heroSlides = db.appearance.heroSlides.map((slide) => ({
      ...slide,
      image: migrateLegacyImageUrl(slide.image) || slide.image,
    }));
  }
  if (Array.isArray(db.mediaLibrary)) {
    db.mediaLibrary = db.mediaLibrary.map((m) => ({
      ...m,
      url: migrateLegacyImageUrl(m.url) || m.url,
    }));
  }

  // Startup migration 3: remove legacy "پیشنهاد ویژه شَـم / کالکشن جدید مزون" promo blocks
  if (Array.isArray(db.appearance.customBlocks)) {
    db.appearance.customBlocks = db.appearance.customBlocks.filter(
      (b) =>
        !stripBannedPromoFromText(b.badgeText) &&
        !stripBannedPromoFromText(b.title) &&
        !stripBannedPromoFromText(b.body)
    );
  }
  const cleanSections = (sections?: typeof db.appearance.visualSectionsDraft) =>
    Array.isArray(sections)
      ? sections
          .filter((sec) => !stripBannedPromoFromText(sec.name))
          .map((sec) => ({
            ...sec,
            widgets: (sec.widgets || []).filter(
              (w) =>
                !stripBannedPromoFromText(w.badgeText) &&
                !stripBannedPromoFromText(w.title) &&
                !stripBannedPromoFromText(w.body)
            ),
          }))
          .filter((sec) => sec.widgets.length > 0)
      : sections;
  db.appearance.visualSectionsDraft = cleanSections(db.appearance.visualSectionsDraft);
  db.appearance.visualSectionsPublished = cleanSections(db.appearance.visualSectionsPublished);

  // Optional env override for primary super-admin
  const envAdminEmail = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const envAdminPass = (process.env.ADMIN_PASSCODE || '').trim();
  const envAdminPhone = (process.env.ADMIN_PHONE || '').trim();
  if (envAdminEmail || envAdminPass || envAdminPhone) {
    db.managedUsers = db.managedUsers.map((u) => {
      if (u.id !== 'usr-1') return u;
      return {
        ...u,
        email: envAdminEmail || u.email,
        phone: envAdminPhone ? normalizePhoneInput(envAdminPhone) : u.phone,
        password: envAdminPass || u.password,
      };
    });
  }

  // Migrate any plaintext seed passwords into scrypt hashes and strip plaintext
  db.managedUsers = db.managedUsers.map((u) => {
    if (u.password && u.password.trim()) {
      secrets.passwordHashes[u.id] = hashPassword(u.password.trim());
    } else if (!secrets.passwordHashes[u.id]) {
      const fallback = initialDb.managedUsers.find((initU) => initU.id === u.id)?.password;
      if (fallback) {
        secrets.passwordHashes[u.id] = hashPassword(fallback);
      }
    }
    return sanitizeUser(u);
  });

  db.ga4Config = {
    ...db.ga4Config,
    hasApiSecretConfigured: Boolean(secrets.ga4ApiSecret),
  };
  db.smsSettings = {
    ...initialDb.smsSettings!,
    ...(db.smsSettings || {}),
    hasApiKeyConfigured: Boolean(secrets.smsApiKey),
  };

  persistAllSync(db, secrets);
  return { db, secrets };
}

function buildCleanDbSnapshot(db: StoreDatabase, secrets: ServerSecrets): StoreDatabase {
  const safeUsers = db.managedUsers.map((u) => sanitizeUser(u));
  const initialSms = createInitialStoreDatabase().smsSettings!;
  return {
    ...db,
    managedUsers: safeUsers,
    smsSettings: {
      ...initialSms,
      ...(db.smsSettings || {}),
      hasApiKeyConfigured: Boolean(secrets.smsApiKey),
    },
    ga4Config: {
      ...db.ga4Config,
      hasApiSecretConfigured: Boolean(secrets.ga4ApiSecret),
    },
  };
}

function persistAllSync(db: StoreDatabase, secrets: ServerSecrets) {
  ensureDataDir();
  const cleanDb = buildCleanDbSnapshot(db, secrets);
  fs.writeFileSync(DB_FILE, JSON.stringify(cleanDb), 'utf8');
  fs.writeFileSync(SECRETS_FILE, JSON.stringify(secrets), 'utf8');
}

const state = loadOrCreateState();
const sessions = new Map<string, SessionEntry>(Object.entries(state.secrets.sessions || {}));
const pendingTwoFactorMap = new Map<string, PendingTwoFactor>();
const pendingOtpMap = new Map<string, PendingOtpRecord>();
const otpRequestCooldownMap = new Map<string, number>();
const loginAttempts = new Map<string, LoginAttemptRecord>();

interface CachedPublicPayload {
  json: string;
  gzip: Buffer;
  br: Buffer;
}

let cachedPublicPayload: CachedPublicPayload | null = null;
let storeVersion = Date.now();
const sseClients = new Set<Response>();

function broadcastStoreUpdate(reason = 'sync') {
  const payload = JSON.stringify({ version: storeVersion, reason, ts: new Date().toISOString() });
  for (const client of sseClients) {
    try {
      client.write(`event: store_updated\ndata: ${payload}\n\n`);
    } catch {
      sseClients.delete(client);
    }
  }
}

function invalidatePublicCache(reason = 'store_update') {
  cachedPublicPayload = null;
  storeVersion = Date.now();
  broadcastStoreUpdate(reason);
}

function getCachedPublicPayload(): CachedPublicPayload {
  if (!cachedPublicPayload) {
    const json = JSON.stringify(buildPublicStorePayload());
    const rawBuf = Buffer.from(json, 'utf8');
    cachedPublicPayload = {
      json,
      gzip: zlib.gzipSync(rawBuf, { level: 6 }),
      br: zlib.brotliCompressSync(rawBuf, {
        params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 },
      }),
    };
  }
  return cachedPublicPayload;
}

let persistTimer: NodeJS.Timeout | null = null;
let dbDirty = false;
let secretsDirty = false;
let writeInFlight: Promise<void> | null = null;

async function flushPersistQueue() {
  if (writeInFlight) {
    await writeInFlight;
  }
  if (!dbDirty && !secretsDirty) return;
  const writeDb = dbDirty;
  const writeSecrets = secretsDirty;
  dbDirty = false;
  secretsDirty = false;
  const cleanDb = buildCleanDbSnapshot(state.db, state.secrets);
  const dbText = JSON.stringify(cleanDb);
  const secText = writeSecrets ? JSON.stringify(state.secrets) : null;

  writeInFlight = (async () => {
    ensureDataDir();
    const writes: Array<Promise<void>> = [];
    if (writeDb) writes.push(fs.promises.writeFile(DB_FILE, dbText, 'utf8'));
    if (secText !== null) writes.push(fs.promises.writeFile(SECRETS_FILE, secText, 'utf8'));
    await Promise.all(writes);
  })()
    .catch((err) => {
      console.error('Failed to persist store state:', err);
    })
    .finally(() => {
      writeInFlight = null;
      if (dbDirty || secretsDirty) {
        void flushPersistQueue();
      }
    });

  await writeInFlight;
}

function schedulePersist(opts?: {
  immediate?: boolean;
  includeSecrets?: boolean;
  invalidatePublic?: boolean;
}) {
  dbDirty = true;
  if (opts?.includeSecrets) secretsDirty = true;
  if (opts?.invalidatePublic !== false) invalidatePublicCache();
  if (persistTimer) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
  const delayMs = opts?.immediate ? 15 : 500;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    void flushPersistQueue();
  }, delayMs);
}

function appendActivityLog(
  actor: string,
  action: string,
  category: SecurityLogEntry['category'],
  severity: SecurityLogEntry['severity'] = 'info'
) {
  const entry: SecurityLogEntry = {
    id: `log-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    actor,
    action,
    category,
    severity,
    timestamp: nowFormattedPersian(),
  };
  state.db.activityLogs = [entry, ...state.db.activityLogs].slice(0, 120);
}

function appendNotification(title: string, detail: string, severity: 'info' | 'warning' | 'error') {
  state.db.adminNotifications = [
    {
      id: `notif-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      title,
      detail,
      severity,
      read: false,
      createdAt: nowFormattedPersian(),
    },
    ...state.db.adminNotifications,
  ].slice(0, 60);
}

function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.cookie;
  const result: Record<string, string> = {};
  if (!header) return result;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  }
  return result;
}

function buildCookieString(req: Request, name: string, value: string, maxAgeSeconds: number): string {
  const isSecure =
    req.secure ||
    String(req.headers['x-forwarded-proto'] || '')
      .toLowerCase()
      .includes('https');
  const base = `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; Max-Age=${maxAgeSeconds}`;
  return isSecure ? `${base}; SameSite=None; Secure; Partitioned` : `${base}; SameSite=Lax`;
}

function setSessionCookie(req: Request, res: Response, name: string, token: string) {
  res.append('Set-Cookie', buildCookieString(req, name, token, 43200));
}

function clearSessionCookie(req: Request, res: Response, name: string) {
  res.append('Set-Cookie', buildCookieString(req, name, '', 0));
}

function findUserByPhone(phoneRaw: string): ManagedUser | undefined {
  const cleanPhone = normalizePhoneInput(phoneRaw.trim());
  if (!/^09\d{9}$/.test(cleanPhone)) return undefined;
  return state.db.managedUsers.find((u) => normalizePhoneInput(u.phone) === cleanPhone);
}

function deleteSessionToken(token: string) {
  sessions.delete(token);
  if (state.secrets.sessions && token in state.secrets.sessions) {
    delete state.secrets.sessions[token];
  }
}

function issueSession(user: ManagedUser, req: Request): SessionEntry {
  const token = crypto.randomBytes(32).toString('hex');
  const session: SessionEntry = {
    id: `sess-${crypto.randomBytes(6).toString('hex')}`,
    token,
    userId: user.id,
    userName: user.fullName,
    role: user.role,
    userAgent: String(req.headers['user-agent'] || 'مرورگر وب').slice(0, 120),
    createdAt: nowFormattedPersian(),
    lastSeenAt: nowFormattedPersian(),
    expiresAt: Date.now() + 12 * 60 * 60 * 1000,
  };
  sessions.set(token, session);
  state.secrets.sessions[token] = session;
  return session;
}

function getSessionFromReq(
  req: Request,
  scope: 'admin' | 'store' | 'any' = 'store'
): { session: SessionEntry; user: ManagedUser } | null {
  const authHeader = req.headers.authorization || '';
  let token = '';
  let usedCookie = false;

  if (authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  }
  if (!token) {
    const cookies = parseCookies(req);
    if (scope === 'admin') {
      token = cookies[ADMIN_COOKIE_NAME] || '';
    } else if (scope === 'store') {
      token = cookies[STORE_COOKIE_NAME] || '';
    } else {
      token = cookies[STORE_COOKIE_NAME] || cookies[ADMIN_COOKIE_NAME] || '';
    }
    usedCookie = Boolean(token);
  }
  if (!token) return null;

  if (usedCookie && !['GET', 'HEAD', 'OPTIONS'].includes(req.method.toUpperCase())) {
    const originOrReferer = String(req.headers.origin || req.headers.referer || '');
    const host = String(req.headers.host || '');
    if (originOrReferer && !isAllowedSubdomainOrigin(originOrReferer, host)) {
      return null;
    }
  }

  const session = sessions.get(token);
  if (!session) return null;
  if (Date.now() > session.expiresAt) {
    deleteSessionToken(token);
    return null;
  }
  const user = state.db.managedUsers.find((u) => u.id === session.userId);
  if (!user || user.status !== 'active') {
    deleteSessionToken(token);
    return null;
  }
  session.lastSeenAt = nowFormattedPersian();
  return { session, user };
}

async function dispatchSmsOtp(
  phone: string,
  code: string
): Promise<{ sentViaGateway: boolean; gatewayLabel?: string }> {
  const sms = state.db.smsSettings;
  const apiKey = (state.secrets.smsApiKey || '').trim();
  if (!sms || !sms.enabled || sms.provider === 'none' || !apiKey) {
    return { sentViaGateway: false };
  }

  const message = `کد تایید شَـم گالری: ${code}`;
  let targetUrl = '';
  let fetchMethod: 'GET' | 'POST' = 'POST';
  let bodyPayload: string | undefined;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };

  if (sms.provider === 'kavenegar') {
    if (sms.otpPatternCode?.trim()) {
      targetUrl = `https://api.kavenegar.com/v1/${encodeURIComponent(apiKey)}/verify/lookup.json`;
      fetchMethod = 'POST';
      headers['Content-Type'] = 'application/x-www-form-urlencoded';
      bodyPayload = new URLSearchParams({
        receptor: phone,
        token: code,
        template: sms.otpPatternCode.trim(),
      }).toString();
    } else {
      targetUrl = `https://api.kavenegar.com/v1/${encodeURIComponent(apiKey)}/sms/send.json`;
      fetchMethod = 'POST';
      headers['Content-Type'] = 'application/x-www-form-urlencoded';
      bodyPayload = new URLSearchParams({
        receptor: phone,
        sender: sms.senderNumber || '',
        message,
      }).toString();
    }
  } else if (sms.provider === 'melipayamak') {
    targetUrl = `https://console.melipayamak.com/api/send/simple/${encodeURIComponent(apiKey)}`;
    bodyPayload = JSON.stringify({
      from: sms.senderNumber || '',
      to: phone,
      text: message,
    });
  } else if (sms.provider === 'farazsms') {
    targetUrl = 'https://api2.ippanel.com/api/v1/sms/pattern/normal/send';
    headers.apikey = apiKey;
    bodyPayload = JSON.stringify({
      code: sms.otpPatternCode || '',
      sender: sms.senderNumber || '',
      recipient: phone,
      variable: { code },
    });
  } else if (sms.provider === 'ghasedak') {
    targetUrl = 'https://api.ghasedak.me/v2/verification/send/simple';
    headers.apikey = apiKey;
    headers['Content-Type'] = 'application/x-www-form-urlencoded';
    bodyPayload = new URLSearchParams({
      receptor: phone,
      type: '1',
      template: sms.otpPatternCode || 'shamotp',
      param1: code,
    }).toString();
  } else if (sms.provider === 'custom-webhook') {
    targetUrl = (sms.customWebhookUrl || '').trim();
    const urlCheck = validateExternalApiUrl(targetUrl);
    if (!urlCheck.ok) {
      throw new Error(urlCheck.error);
    }
    const resolvedAddrs = await dns.lookup(urlCheck.parsed.hostname, { all: true }).catch(() => []);
    if (resolvedAddrs.length === 0 || resolvedAddrs.some((a) => isPrivateIpAddress(a.address))) {
      throw new Error('آدرس وب‌هوک پیامک معتبر یا عمومی نیست.');
    }
    headers.Authorization = `Bearer ${apiKey}`;
    bodyPayload = JSON.stringify({
      phone,
      code,
      message,
      sender: sms.senderNumber || '',
      patternCode: sms.otpPatternCode || '',
    });
  }

  if (!targetUrl) {
    return { sentViaGateway: false };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const resp = await fetch(targetUrl, {
      method: fetchMethod,
      headers,
      body: bodyPayload,
      signal: controller.signal,
    });
    if (!resp.ok) {
      throw new Error(`خطا در ارسال پیامک از درگاه ${sms.provider} (کد ${resp.status})`);
    }
    return { sentViaGateway: true, gatewayLabel: sms.provider };
  } finally {
    clearTimeout(timeout);
  }
}

interface AuthedRequest extends Request {
  authUser?: ManagedUser;
  authSession?: SessionEntry;
}

function requireAdmin(permission?: AdminPermission) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    const resolved = getSessionFromReq(req, 'admin');
    if (!resolved) {
      res.status(401).json({ error: 'نشست مدیریتی معتبر نیست یا منقضی شده است.' });
      return;
    }
    if (!isStaffRole(resolved.user.role)) {
      res.status(403).json({ error: 'دسترسی به پرتال مدیریت مجاز نیست.' });
      return;
    }
    if (permission && !hasAdminPermission(resolved.user, permission)) {
      res.status(403).json({ error: 'شما مجوز دسترسی به این بخش را ندارید.' });
      return;
    }
    req.authUser = resolved.user;
    req.authSession = resolved.session;
    next();
  };
}

function isAllowedSubdomainOrigin(origin: string, reqHost: string): boolean {
  try {
    const parsedOrigin = new URL(origin);
    const originHost = parsedOrigin.hostname.toLowerCase();
    const serverHost = reqHost.split(':')[0].toLowerCase();
    if (originHost === serverHost) return true;
    if (originHost === 'localhost' || originHost === '127.0.0.1' || originHost.endsWith('.localhost')) {
      return true;
    }
    const stripAdmin = (h: string) => (h.startsWith('admin.') ? h.slice(6) : h);
    if (stripAdmin(originHost) === stripAdmin(serverHost)) return true;
    return false;
  } catch {
    return false;
  }
}

function isAdminRequest(req: Request): boolean {
  const host = String(req.headers.host || req.hostname || '').toLowerCase();
  if (host.startsWith('admin.')) return true;
  const pathname = req.path || req.originalUrl || '';
  return pathname === '/admin' || pathname.startsWith('/admin/');
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildPublicStorePayload() {
  const db = state.db;
  return {
    products: db.products.filter((p) => p.publishStatus !== 'draft'),
    categories: db.categories.filter((c) => c.active),
    coupons: db.coupons.filter((c) => c.active),
    giftCards: db.giftCards
      .filter((g) => g.active && g.balance > 0)
      .map((g) => ({ ...g })),
    shippingMethods: db.shippingMethods.filter((s) => s.enabled),
    paymentGateways: db.paymentGateways
      .filter((g) => g.enabled)
      .map(({ merchantId: _m, ...safeGw }) => ({ ...safeGw, merchantId: 'CONFIGURED' })),
    seoSettings: {
      siteTitle: db.seoSettings.siteTitle,
      metaDescription: db.seoSettings.metaDescription,
      focusKeywords: db.seoSettings.focusKeywords,
      canonicalDomain: db.seoSettings.canonicalDomain,
      enableSchemaJsonLd: db.seoSettings.enableSchemaJsonLd,
      enableSitemap: db.seoSettings.enableSitemap,
      ogTitle: db.seoSettings.ogTitle,
      searchConsoleCode: db.seoSettings.searchConsoleCode,
      redirects: db.seoSettings.redirects,
    },
    appearance: {
      ...db.appearance,
      // Expose published sections to storefront, never unpublished drafts/revisions
      visualSectionsDraft: undefined,
      builderRevisions: undefined,
      savedTemplates: undefined,
    },
    content: db.content,
    cmsPages: db.cmsPages.filter((p) => p.status === 'published'),
    menus: db.menus,
    scheduledBanners: db.scheduledBanners.filter((b) => b.active),
    ga4Config: {
      enabled: db.ga4Config.enabled,
      measurementId: db.ga4Config.measurementId,
      propertyId: db.ga4Config.propertyId,
    },
    activeLocale: db.activeLocale || 'fa',
    enTranslations: db.enTranslations || {},
    syncVersion: storeVersion,
  };
}

function getSafeExternalApiSources(): ExternalApiSource[] {
  return (state.db.externalApiSources || []).map((s) => ({
    ...s,
    hasSecretConfigured: Boolean(state.secrets.externalApiTokens[s.id]?.secret),
  }));
}

async function fetchExternalApiJson(
  source: ExternalApiSource,
  overrideSecret?: string
): Promise<unknown> {
  const urlCheck = validateExternalApiUrl(source.endpointUrl);
  if (!urlCheck.ok) {
    throw new Error(urlCheck.error);
  }
  const parsed = urlCheck.parsed;
  const resolvedAddrs = await dns.lookup(parsed.hostname, { all: true }).catch(() => []);
  if (resolvedAddrs.length === 0) {
    throw new Error(`دامنه «${parsed.hostname}» در DNS قابل شناسایی نبود.`);
  }
  for (const addr of resolvedAddrs) {
    if (isPrivateIpAddress(addr.address)) {
      throw new Error('اتصال به IP خصوصی یا داخلی مسدود است.');
    }
  }

  const headers: Record<string, string> = {
    Accept: 'application/json',
    'User-Agent': 'ShamGallery-CatalogSync/2.0',
  };
  const savedSec = state.secrets.externalApiTokens[source.id];
  const secretValue =
    overrideSecret && overrideSecret.trim() ? overrideSecret.trim() : savedSec?.secret || '';

  if (secretValue) {
    if (source.authType === 'bearer') {
      headers.Authorization = `Bearer ${secretValue}`;
    } else if (source.authType === 'api-key') {
      const hName = (source.authHeaderName || savedSec?.headerName || 'X-API-Key').trim();
      if (/^[a-zA-Z0-9-]+$/.test(hName)) {
        headers[hName] = secretValue;
      }
    } else if (source.authType === 'basic') {
      const encoded = secretValue.includes(':')
        ? Buffer.from(secretValue, 'utf8').toString('base64')
        : secretValue;
      headers.Authorization = `Basic ${encoded}`;
    }
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(parsed.toString(), {
      method: source.method === 'POST' ? 'POST' : 'GET',
      headers,
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`پاسخ ناموفق سرور مقصد (کد ${response.status})`);
    }
    const text = await response.text();
    if (Buffer.byteLength(text, 'utf8') > 5 * 1024 * 1024) {
      throw new Error('حجم پاسخ API بیش از حد مجاز (۵ مگابایت) است.');
    }
    try {
      return JSON.parse(text);
    } catch {
      throw new Error('خروجی سرویس مقصد فرمت JSON معتبر ندارد.');
    }
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('زمان انتظار اتصال به API مقصد به پایان رسید (۱۰ ثانیه).');
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}

function buildFilteredAdminState(user: ManagedUser): Partial<StoreDatabase> {
  const db = state.db;
  const canFinance = hasAdminPermission(user, 'manage_finance');
  const canGateways = hasAdminPermission(user, 'manage_gateways');
  const canUsers = hasAdminPermission(user, 'manage_users');
  const canCustomers = hasAdminPermission(user, 'manage_customers');
  const canSecurity = hasAdminPermission(user, 'manage_security');
  const canOrders = hasAdminPermission(user, 'manage_orders');
  const canDashboard = hasAdminPermission(user, 'manage_dashboard');
  const canReports = hasAdminPermission(user, 'manage_reports');

  return {
    products: db.products,
    categories: db.categories,
    orders: canOrders || canFinance || canDashboard || canReports ? db.orders : [],
    tickets: db.tickets,
    contactMessages: db.contactMessages,
    newsletterSubscribers: db.newsletterSubscribers,
    managedUsers:
      canUsers || canCustomers || canOrders
        ? db.managedUsers.map((u) => sanitizeUser(u))
        : [sanitizeUser(user)],
    addresses: canCustomers || canOrders ? db.addresses : [],
    userProfile: db.userProfile,
    coupons: db.coupons,
    giftCards: db.giftCards,
    shippingMethods: db.shippingMethods,
    paymentGateways:
      canGateways || canFinance
        ? db.paymentGateways
        : canReports || canDashboard
          ? db.paymentGateways.map((g) => ({ ...g, merchantId: '' }))
          : [],
    expenses: canFinance || canDashboard || canReports ? db.expenses : [],
    wpPlugins: db.wpPlugins,
    seoSettings: db.seoSettings,
    appearance: db.appearance,
    content: db.content,
    cmsPages: db.cmsPages,
    menus: db.menus,
    mediaLibrary: db.mediaLibrary,
    abandonedCarts: db.abandonedCarts,
    scheduledBanners: db.scheduledBanners,
    securitySettings: db.securitySettings,
    smsSettings: canSecurity
      ? {
          ...createInitialStoreDatabase().smsSettings!,
          ...(db.smsSettings || {}),
          hasApiKeyConfigured: Boolean(state.secrets.smsApiKey),
        }
      : undefined,
    activityLogs: canSecurity || canUsers || canDashboard ? db.activityLogs : [],
    adminNotifications: db.adminNotifications,
    ga4Config: {
      ...db.ga4Config,
      hasApiSecretConfigured: Boolean(state.secrets.ga4ApiSecret),
    },
    analyticsEvents: db.analyticsEvents,
    wishlistIds: db.wishlistIds,
    cart: db.cart,
    promoCode: db.promoCode,
    activeLocale: db.activeLocale || 'fa',
    enTranslations: db.enTranslations || {},
    externalApiSources: getSafeExternalApiSources(),
    syncVersion: storeVersion,
  };
}

function sendCompressedText(
  req: Request,
  res: Response,
  contentType: string,
  text: string,
  statusCode = 200
) {
  const acceptEncoding = String(req.headers['accept-encoding'] || '');
  res.status(statusCode);
  res.setHeader('Content-Type', contentType);
  if (text.length >= 1024) {
    if (/\bbr\b/i.test(acceptEncoding)) {
      res.setHeader('Vary', 'Accept-Encoding');
      res.setHeader('Content-Encoding', 'br');
      res.end(
        zlib.brotliCompressSync(Buffer.from(text, 'utf8'), {
          params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 },
        })
      );
      return;
    }
    if (/\bgzip\b/i.test(acceptEncoding)) {
      res.setHeader('Vary', 'Accept-Encoding');
      res.setHeader('Content-Encoding', 'gzip');
      res.end(zlib.gzipSync(Buffer.from(text, 'utf8'), { level: 6 }));
      return;
    }
  }
  res.end(text);
}

function compressApiJsonMiddleware(req: Request, res: Response, next: NextFunction) {
  const acceptEncoding = String(req.headers['accept-encoding'] || '');
  if (!/\b(br|gzip)\b/i.test(acceptEncoding)) {
    next();
    return;
  }
  const origJson = res.json.bind(res);
  res.json = ((body: unknown) => {
    if (res.headersSent) return origJson(body);
    const jsonStr = JSON.stringify(body);
    if (jsonStr.length < 1024) {
      return res.type('application/json; charset=utf-8').send(jsonStr);
    }
    const buf = Buffer.from(jsonStr, 'utf8');
    res.setHeader('Vary', 'Accept-Encoding');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    if (/\bbr\b/i.test(acceptEncoding)) {
      res.setHeader('Content-Encoding', 'br');
      return res.send(
        zlib.brotliCompressSync(buf, {
          params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 },
        })
      );
    }
    res.setHeader('Content-Encoding', 'gzip');
    return res.send(zlib.gzipSync(buf, { level: 6 }));
  }) as Response['json'];
  next();
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  app.set('trust proxy', 1);

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    const origin = req.headers.origin;
    const host = String(req.headers.host || '');
    if (origin && isAllowedSubdomainOrigin(origin, host)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.use('/src/assets', (_req, res, next) => {
    res.setHeader('Cache-Control', 'public, max-age=604800, stale-while-revalidate=86400');
    next();
  });
  app.use('/assets', (_req, res, next) => {
    res.setHeader('Cache-Control', 'public, max-age=604800, stale-while-revalidate=86400');
    next();
  });

  app.use(express.json({ limit: '6mb' }));
  app.use('/api', compressApiJsonMiddleware);

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'sham-gallery-commerce', port: PORT });
  });

  // Dynamic SEO Sitemap & Robots
  app.get('/robots.txt', (req, res) => {
    const robots =
      state.db.seoSettings.robotsTxt ||
      `User-agent: *\nAllow: /\nDisallow: /admin/\nSitemap: ${state.db.seoSettings.canonicalDomain}/sitemap.xml`;
    sendCompressedText(req, res, 'text/plain; charset=utf-8', robots);
  });

  app.get('/sitemap.xml', (req, res) => {
    const base = (state.db.seoSettings.canonicalDomain || 'https://shamgallery.com').replace(/\/$/, '');
    const urls = [
      `${base}/`,
      `${base}/shop`,
      `${base}/about`,
      `${base}/contact`,
      ...state.db.categories.filter((c) => c.active).map((c) => `${base}/shop?category=${encodeURIComponent(c.slug)}`),
      ...state.db.products.filter((p) => p.publishStatus !== 'draft').map((p) => `${base}/product/${encodeURIComponent(p.slug)}`),
      ...state.db.cmsPages.filter((p) => p.status === 'published').map((p) => `${base}/page/${encodeURIComponent(p.slug)}`),
    ];
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
      .map((u) => `  <url><loc>${escapeXml(u)}</loc><changefreq>weekly</changefreq></url>`)
      .join('\n')}\n</urlset>`;
    sendCompressedText(req, res, 'application/xml; charset=utf-8', xml);
  });

  // Real-Time Storefront & Admin SSE Sync Stream
  app.get('/api/store/stream', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();
    res.write(
      `event: connected\ndata: ${JSON.stringify({ version: storeVersion })}\n\n`
    );
    sseClients.add(res);
    const keepAlive = setInterval(() => {
      try {
        res.write(`: heartbeat ${Date.now()}\n\n`);
      } catch {
        clearInterval(keepAlive);
        sseClients.delete(res);
      }
    }, 25000);
    req.on('close', () => {
      clearInterval(keepAlive);
      sseClients.delete(res);
    });
  });

  // Public Storefront State (pre-serialized & pre-compressed cache)
  app.get('/api/store/public', (req, res) => {
    const payload = getCachedPublicPayload();
    const acceptEncoding = String(req.headers['accept-encoding'] || '');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.setHeader('Vary', 'Accept-Encoding');
    if (/\bbr\b/i.test(acceptEncoding)) {
      res.setHeader('Content-Encoding', 'br');
      res.status(200).send(payload.br);
      return;
    }
    if (/\bgzip\b/i.test(acceptEncoding)) {
      res.setHeader('Content-Encoding', 'gzip');
      res.status(200).send(payload.gzip);
      return;
    }
    res.status(200).send(payload.json);
  });

  app.post('/api/store/promo/validate', (req, res) => {
    const { code = '', items = [], userEmail = '', priorOrdersCount = 0 } = req.body || {};
    const couponCheck = evaluateCouponForCart(
      String(code),
      state.db.coupons,
      Array.isArray(items) ? items : [],
      state.db.products,
      userEmail ? String(userEmail) : undefined,
      Number(priorOrdersCount) || 0
    );
    if (couponCheck.valid) {
      res.json({ ok: true, kind: 'coupon', ...couponCheck });
      return;
    }
    const clean = String(code).trim().toUpperCase();
    const giftCard = state.db.giftCards.find(
      (g) => g.code.toUpperCase() === clean && g.active && g.balance > 0
    );
    if (giftCard) {
      res.json({
        ok: true,
        kind: 'giftCard',
        valid: true,
        discountAmount: giftCard.balance,
        label: `کارت هدیه ${giftCard.code}`,
        giftCard,
      });
      return;
    }
    res.status(400).json({ ok: false, error: couponCheck.error || 'کد تخفیف یا کارت هدیه معتبر نیست.' });
  });

  function buildStoreCustomerPayload(user: ManagedUser) {
    const normUserPhone = normalizePhoneInput(user.phone);
    const customerOrders = state.db.orders.filter(
      (o) =>
        o.buyerUserId === user.id ||
        (o.buyerEmail && o.buyerEmail.toLowerCase() === user.email.toLowerCase()) ||
        (o.buyerPhone && normUserPhone && normalizePhoneInput(o.buyerPhone) === normUserPhone)
    );
    const customerTickets = state.db.tickets.filter(
      (t) => t.userEmail.toLowerCase() === user.email.toLowerCase()
    );
    const customerAddresses = state.db.addresses.filter(
      (a) => !a.userId || a.userId === user.id
    );
    return { customerOrders, customerTickets, customerAddresses };
  }

  // Customer Storefront Auth (Mobile-only Password + SMS OTP)
  app.post('/api/store/auth/login', (req, res) => {
    const { phone = '', identifier = '', password = '' } = req.body || {};
    const cleanPhone = normalizePhoneInput(String(phone || identifier));
    if (!/^09\d{9}$/.test(cleanPhone)) {
      res.status(400).json({ error: 'لطفاً شماره موبایل معتبر ۱۱ رقمی (شروع با 09) وارد کنید.' });
      return;
    }

    const key = `store:${cleanPhone}:${req.ip}`;
    const attempt = loginAttempts.get(key);
    if (attempt && Date.now() < attempt.lockedUntil) {
      res.status(429).json({
        error: 'تعداد تلاش‌های ناموفق بیش از حد مجاز بوده است. لطفاً چند دقیقه دیگر دوباره تلاش کنید.',
      });
      return;
    }

    const user = findUserByPhone(cleanPhone);
    const hash = user ? state.secrets.passwordHashes[user.id] : undefined;
    if (!user || !hash || !verifyPasswordHash(String(password), hash)) {
      const nextFailures = (attempt?.failures || 0) + 1;
      const lockedUntil =
        nextFailures >= state.db.securitySettings.maxFailedLoginAttempts
          ? Date.now() + state.db.securitySettings.lockoutMinutes * 60 * 1000
          : 0;
      loginAttempts.set(key, { failures: nextFailures, lockedUntil });
      res.status(401).json({ error: 'شماره موبایل یا رمز عبور نادرست است.' });
      return;
    }
    if (user.status !== 'active') {
      res.status(403).json({ error: user.blockReason || 'این حساب کاربری غیرفعال یا مسدود شده است.' });
      return;
    }
    loginAttempts.delete(key);
    user.lastLoginAt = nowFormattedPersian();
    const session = issueSession(user, req);
    setSessionCookie(req, res, STORE_COOKIE_NAME, session.token);
    schedulePersist({ immediate: true, includeSecrets: true, invalidatePublic: false });

    const { customerOrders, customerTickets, customerAddresses } = buildStoreCustomerPayload(user);
    res.json({
      token: session.token,
      user: sanitizeUser(user),
      orders: customerOrders,
      tickets: customerTickets,
      addresses: customerAddresses,
    });
  });

  app.post('/api/store/auth/otp/request', async (req, res) => {
    const cleanPhone = normalizePhoneInput(String(req.body?.phone || ''));
    if (!/^09\d{9}$/.test(cleanPhone)) {
      res.status(400).json({ error: 'لطفاً شماره موبایل معتبر ۱۱ رقمی (شروع با 09) وارد کنید.' });
      return;
    }

    const cooldownKey = `store:${cleanPhone}:${req.ip}`;
    const nextAllowedAt = otpRequestCooldownMap.get(cooldownKey) || 0;
    if (Date.now() < nextAllowedAt) {
      const waitSec = Math.ceil((nextAllowedAt - Date.now()) / 1000);
      res.status(429).json({ error: `لطفاً ${toPersianDigits(waitSec)} ثانیه دیگر برای ارسال مجدد کد صبر کنید.` });
      return;
    }

    const user = findUserByPhone(cleanPhone);
    if (!user) {
      res.status(404).json({ error: 'حساب کاربری با این شماره موبایل یافت نشد. لطفاً ابتدا ثبت‌نام کنید.' });
      return;
    }
    if (user.status !== 'active') {
      res.status(403).json({ error: user.blockReason || 'این حساب کاربری غیرفعال یا مسدود شده است.' });
      return;
    }

    const code = String(crypto.randomInt(100000, 999999));
    const expirySeconds = state.db.smsSettings?.otpExpirySeconds || 120;
    const otpId = crypto.randomBytes(16).toString('hex');
    pendingOtpMap.set(otpId, {
      otpId,
      scope: 'store',
      userId: user.id,
      phone: cleanPhone,
      code,
      expiresAt: Date.now() + expirySeconds * 1000,
      wrongAttempts: 0,
    });
    otpRequestCooldownMap.set(cooldownKey, Date.now() + 30 * 1000);

    try {
      const delivery = await dispatchSmsOtp(cleanPhone, code);
      res.json({
        otpId,
        expiresInSeconds: expirySeconds,
        sentViaGateway: delivery.sentViaGateway,
        devVerificationHint: delivery.sentViaGateway ? undefined : code,
      });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'خطا در ارسال پیامک تایید.',
      });
    }
  });

  app.post('/api/store/auth/otp/verify', (req, res) => {
    const otpId = String(req.body?.otpId || '').trim();
    const cleanPhone = normalizePhoneInput(String(req.body?.phone || ''));
    const code = normalizePhoneInput(String(req.body?.code || '')).replace(/\D/g, '');
    const record = pendingOtpMap.get(otpId);

    if (!record || record.scope !== 'store' || record.phone !== cleanPhone || Date.now() > record.expiresAt) {
      if (record && Date.now() > record.expiresAt) pendingOtpMap.delete(otpId);
      res.status(401).json({ error: 'کد یکبار مصرف منقضی شده یا نامعتبر است.' });
      return;
    }

    if (record.code !== code) {
      record.wrongAttempts += 1;
      if (record.wrongAttempts >= 5) {
        pendingOtpMap.delete(otpId);
        res.status(401).json({ error: 'تعداد خطای کد زیاد بود. لطفاً کد جدید درخواست کنید.' });
        return;
      }
      res.status(401).json({ error: 'کد یکبار مصرف واردشده نادرست است.' });
      return;
    }

    pendingOtpMap.delete(otpId);
    const user = state.db.managedUsers.find((u) => u.id === record.userId);
    if (!user || user.status !== 'active') {
      res.status(403).json({ error: 'حساب کاربری غیرفعال است.' });
      return;
    }

    user.lastLoginAt = nowFormattedPersian();
    const session = issueSession(user, req);
    setSessionCookie(req, res, STORE_COOKIE_NAME, session.token);
    appendActivityLog(user.fullName, 'ورود مشتری با رمز یکبار مصرف پیامکی', 'auth', 'info');
    schedulePersist({ immediate: true, includeSecrets: true, invalidatePublic: false });

    const { customerOrders, customerTickets, customerAddresses } = buildStoreCustomerPayload(user);
    res.json({
      token: session.token,
      user: sanitizeUser(user),
      orders: customerOrders,
      tickets: customerTickets,
      addresses: customerAddresses,
    });
  });

  app.post('/api/store/auth/register', (req, res) => {
    const { fullName = '', email = '', phone = '', password = '' } = req.body || {};
    const cleanName = String(fullName).trim();
    const cleanEmail = String(email).trim().toLowerCase();
    const cleanPhone = normalizePhoneInput(String(phone));
    const cleanPass = String(password);

    if (cleanName.length < 2 || !cleanEmail.includes('@') || !/^09\d{9}$/.test(cleanPhone) || cleanPass.length < 6) {
      res.status(400).json({ error: 'اطلاعات ثبت‌نام ناقص یا شماره موبایل نامعتبر است (فرمت صحیح: 09xxxxxxxxx).' });
      return;
    }
    if (
      state.db.managedUsers.some(
        (u) =>
          u.email.toLowerCase() === cleanEmail ||
          normalizePhoneInput(u.phone) === cleanPhone
      )
    ) {
      res.status(409).json({ error: 'حسابی با این ایمیل یا شماره موبایل قبلاً ثبت شده است.' });
      return;
    }

    const newUser: ManagedUser = {
      id: `usr-${Date.now()}`,
      username: cleanEmail.split('@')[0],
      fullName: cleanName,
      email: cleanEmail,
      phone: cleanPhone,
      role: 'vip-customer',
      permissions: [],
      status: 'active',
      customerSegment: 'new',
      loyaltyPoints: 50,
      lastLoginAt: nowFormattedPersian(),
      createdAt: nowFormattedPersian(),
    };
    state.secrets.passwordHashes[newUser.id] = hashPassword(cleanPass);
    state.db.managedUsers = [newUser, ...state.db.managedUsers];
    appendActivityLog(cleanName, `ثبت‌نام مشتری جدید (${cleanPhone})`, 'auth', 'info');
    const session = issueSession(newUser, req);
    setSessionCookie(req, res, STORE_COOKIE_NAME, session.token);
    schedulePersist({ immediate: true, includeSecrets: true, invalidatePublic: false });

    res.status(201).json({
      token: session.token,
      user: sanitizeUser(newUser),
      orders: [],
      tickets: [],
      addresses: [],
    });
  });

  app.get('/api/store/auth/me', (req, res) => {
    const resolved = getSessionFromReq(req, 'store');
    if (!resolved) {
      res.json({ authenticated: false, user: null });
      return;
    }
    const user = resolved.user;
    const { customerOrders, customerTickets, customerAddresses } = buildStoreCustomerPayload(user);
    res.json({
      authenticated: true,
      token: resolved.session.token,
      user: sanitizeUser(user),
      orders: customerOrders,
      tickets: customerTickets,
      addresses: customerAddresses,
    });
  });

  app.post('/api/store/auth/logout', (req, res) => {
    const resolved = getSessionFromReq(req, 'store');
    if (resolved) {
      deleteSessionToken(resolved.session.token);
      schedulePersist({ immediate: true, includeSecrets: true, invalidatePublic: false });
    }
    clearSessionCookie(req, res, STORE_COOKIE_NAME);
    res.json({ ok: true });
  });

  app.put('/api/store/profile', (req, res) => {
    const resolved = getSessionFromReq(req);
    if (!resolved) {
      res.status(401).json({ error: 'برای ویرایش پروفایل ابتدا وارد حساب کاربری خود شوید.' });
      return;
    }
    const { name = '', email = '', phone = '' } = req.body || {};
    const cleanName = String(name).trim();
    const cleanEmail = String(email).trim().toLowerCase();
    const cleanPhone = normalizePhoneInput(String(phone));
    if (cleanName.length < 2 || !cleanEmail.includes('@') || cleanPhone.length < 10) {
      res.status(400).json({ error: 'نام، ایمیل یا شماره موبایل معتبر نیست.' });
      return;
    }
    const dupEmail = state.db.managedUsers.some(
      (u) => u.id !== resolved.user.id && u.email.toLowerCase() === cleanEmail
    );
    if (dupEmail) {
      res.status(409).json({ error: 'این ایمیل قبلاً برای حساب دیگری ثبت شده است.' });
      return;
    }
    resolved.user.fullName = cleanName;
    resolved.user.email = cleanEmail;
    resolved.user.phone = cleanPhone;
    resolved.session.userName = cleanName;
    if (state.db.userProfile.email.toLowerCase() === resolved.user.email.toLowerCase() || resolved.user.id === 'usr-customer-1') {
      state.db.userProfile = {
        ...state.db.userProfile,
        name: cleanName,
        email: cleanEmail,
        phone: cleanPhone,
      };
    }
    schedulePersist({ immediate: true, invalidatePublic: false });
    res.json({ user: sanitizeUser(resolved.user) });
  });

  app.post('/api/store/addresses', (req, res) => {
    const resolved = getSessionFromReq(req);
    if (!resolved) {
      res.status(401).json({ error: 'ابتدا وارد حساب کاربری شوید.' });
      return;
    }
    const { title = '', recipient = '', phone = '', province = '', city = '', fullAddress = '', isDefault = false } = req.body || {};
    if (!String(title).trim() || !String(recipient).trim() || !String(fullAddress).trim()) {
      res.status(400).json({ error: 'اطلاعات نشانی کامل نیست.' });
      return;
    }
    const newAddr = {
      id: `addr-${Date.now()}`,
      userId: resolved.user.id,
      title: String(title).trim(),
      recipient: String(recipient).trim(),
      phone: normalizePhoneInput(String(phone || resolved.user.phone)),
      province: String(province || 'تهران').trim(),
      city: String(city || 'تهران').trim(),
      fullAddress: String(fullAddress).trim(),
      isDefault: Boolean(isDefault),
    };
    const nextList = newAddr.isDefault
      ? state.db.addresses.map((a) => (a.userId === resolved.user.id ? { ...a, isDefault: false } : a))
      : state.db.addresses;
    state.db.addresses = [...nextList, newAddr];
    schedulePersist({ immediate: true, invalidatePublic: false });
    res.status(201).json({
      address: newAddr,
      addresses: state.db.addresses.filter((a) => !a.userId || a.userId === resolved.user.id),
    });
  });

  app.delete('/api/store/addresses/:id', (req, res) => {
    const resolved = getSessionFromReq(req);
    if (!resolved) {
      res.status(401).json({ error: 'ابتدا وارد حساب کاربری شوید.' });
      return;
    }
    const target = state.db.addresses.find((a) => a.id === req.params.id);
    if (!target || (target.userId && target.userId !== resolved.user.id)) {
      res.status(404).json({ error: 'نشانی یافت نشد.' });
      return;
    }
    state.db.addresses = state.db.addresses.filter((a) => a.id !== req.params.id);
    schedulePersist({ immediate: true, invalidatePublic: false });
    res.json({
      addresses: state.db.addresses.filter((a) => !a.userId || a.userId === resolved.user.id),
    });
  });

  // Checkout / Order Placement from Storefront
  app.post('/api/store/orders', (req, res) => {
    const body = req.body || {};
    const items = Array.isArray(body.items) ? body.items : [];
    if (items.length === 0) {
      res.status(400).json({ error: 'سبد خرید خالی است.' });
      return;
    }

    const normalizedItems: Array<{
      productId: string;
      colorKey: string;
      colorLabel: string;
      size: string;
      quantity: number;
    }> = [];
    const requestedByVariant = new Map<string, number>();

    for (const rawItem of items) {
      const productId = String(rawItem?.productId || '');
      const colorKey = String(rawItem?.colorKey || '');
      const size = String(rawItem?.size || '');
      const quantity = Number(rawItem?.quantity);

      if (!productId || !Number.isInteger(quantity) || quantity <= 0) {
        res.status(400).json({ error: 'تعداد یا مشخصات یکی از اقلام سبد خرید نامعتبر است.' });
        return;
      }

      const prod = state.db.products.find((p) => p.id === productId);
      if (!prod || prod.publishStatus === 'draft' || !isProductAvailable(prod)) {
        res.status(400).json({
          error: `محصول «${prod?.name || productId}» در حال حاضر قابل سفارش نیست.`,
        });
        return;
      }

      if (prod.minOrderQty && quantity < prod.minOrderQty) {
        res.status(400).json({
          error: `حداقل تعداد سفارش برای «${prod.name}» برابر ${toPersianDigits(prod.minOrderQty)} عدد است.`,
        });
        return;
      }
      if (prod.maxOrderQty && quantity > prod.maxOrderQty) {
        res.status(400).json({
          error: `حداکثر تعداد مجاز سفارش برای «${prod.name}» برابر ${toPersianDigits(prod.maxOrderQty)} عدد است.`,
        });
        return;
      }

      const matchedColor =
        prod.colors.find((c) => c.key === colorKey) ||
        prod.colors.find((c) => c.label === String(rawItem?.colorLabel || ''));
      const resolvedColorKey = matchedColor?.key || colorKey;
      const resolvedColorLabel = matchedColor?.label || String(rawItem?.colorLabel || '');

      if (!resolvedColorKey || !size || !prod.sizes.includes(size)) {
        res.status(400).json({
          error: `رنگ یا سایز انتخاب‌شده برای «${prod.name}» معتبر نیست.`,
        });
        return;
      }

      const available = getVariantStock(prod, resolvedColorKey, size);
      const variantKey = `${prod.id}::${resolvedColorKey}::${size}`;
      const nextRequested = (requestedByVariant.get(variantKey) || 0) + quantity;
      if (nextRequested > available) {
        res.status(400).json({
          error:
            available <= 0
              ? `موجودی «${prod.name}» (${resolvedColorLabel} / ${size}) به پایان رسیده است.`
              : `موجودی «${prod.name}» (${resolvedColorLabel} / ${size}) تنها ${toPersianDigits(available)} عدد است.`,
        });
        return;
      }

      requestedByVariant.set(variantKey, nextRequested);
      normalizedItems.push({
        productId: prod.id,
        colorKey: resolvedColorKey,
        colorLabel: resolvedColorLabel,
        size,
        quantity,
      });
    }

    const shippingMethod =
      state.db.shippingMethods.find((s) => s.id === body.shippingMethodId && s.enabled) ||
      state.db.shippingMethods.find((s) => s.enabled);

    const giftCard = body.giftCardCode
      ? state.db.giftCards.find(
          (g) => g.code.toUpperCase() === String(body.giftCardCode).trim().toUpperCase() && g.active && g.balance > 0
        )
      : undefined;

    const priorOrders = body.buyerEmail
      ? state.db.orders.filter((o) => o.buyerEmail?.toLowerCase() === String(body.buyerEmail).toLowerCase()).length
      : 0;

    const totals = calculateCartTotals(
      normalizedItems as never,
      state.db.products,
      String(body.promoCode || ''),
      false,
      {
        coupons: state.db.coupons,
        giftCard,
        shippingMethod,
        userEmail: body.buyerEmail,
        priorOrdersCount: priorOrders,
      }
    );

    const newOrder: OrderRecord = {
      id: body.id || `SH-${Math.floor(140500 + Math.random() * 9000)}`,
      trackingCode: body.trackingCode || `TRK-${Math.floor(405000 + Math.random() * 90000)}`,
      shippingCarrier: shippingMethod?.carrier || 'ارسال اختصاصی',
      shippingMethodId: shippingMethod?.id,
      shippingMethodName: shippingMethod?.name,
      shippingCost: totals.shippingCost,
      discountAmount: totals.discountAmount,
      couponCode: body.promoCode ? String(body.promoCode).trim().toUpperCase() : undefined,
      giftCardCode: giftCard?.code,
      date: nowFormattedPersian(),
      createdAtIso: new Date().toISOString(),
      status: body.paymentMethod === 'cod' ? 'preparing' : 'paid',
      statusLabel: body.paymentMethod === 'cod' ? 'در حال آماده‌سازی' : 'پرداخت‌شده',
      paymentStatus: body.paymentMethod === 'cod' ? 'pending' : 'paid',
      transactionRef: `TX-${Math.floor(990000 + Math.random() * 899999)}`,
      total: totals.finalTotal,
      buyerUserId: body.buyerUserId,
      buyerName: String(body.buyerName || 'مشتری گالری شَـم'),
      buyerEmail: body.buyerEmail ? String(body.buyerEmail) : undefined,
      buyerPhone: body.buyerPhone ? String(body.buyerPhone) : undefined,
      notificationLogs: [
        {
          id: `nlog-${Date.now()}`,
          channel: 'sms',
          recipient: String(body.buyerPhone || ''),
          message: `سفارش شما با موفقیت ثبت شد.`,
          sentAt: nowFormattedPersian(),
        },
      ],
      items: normalizedItems.map((item) => {
        const prod = state.db.products.find((p) => p.id === item.productId);
        return {
          productId: item.productId,
          name: prod?.name || item.productId,
          colorLabel: item.colorLabel,
          size: item.size,
          quantity: item.quantity,
          price: prod?.price || 0,
          image: prod?.image,
          artworkVariant: prod?.artworkVariant,
        };
      }),
      shippingAddress: String(body.shippingAddress || ''),
      paymentMethod: String(body.paymentMethodLabel || body.paymentMethod || 'درگاه آنلاین'),
    };

    state.db.orders = [newOrder, ...state.db.orders];
    state.db.products = decrementProductsStock(state.db.products, normalizedItems as never);

    if (newOrder.couponCode && totals.discountAmount > 0) {
      state.db.coupons = state.db.coupons.map((c) =>
        c.code.toUpperCase() === newOrder.couponCode
          ? {
              ...c,
              usedCount: c.usedCount + 1,
              totalDiscountGiven: c.totalDiscountGiven + totals.discountAmount,
            }
          : c
      );
    }

    if (giftCard && totals.giftCardDeduction > 0) {
      state.db.giftCards = state.db.giftCards.map((g) =>
        g.id === giftCard.id
          ? { ...g, balance: Math.max(0, g.balance - totals.giftCardDeduction) }
          : g
      );
    }

    if (body.buyerEmail) {
      state.db.abandonedCarts = state.db.abandonedCarts.filter(
        (ac) => ac.customerEmail.toLowerCase() !== String(body.buyerEmail).toLowerCase()
      );
    }

    const purchaseEvent: AnalyticsEvent = {
      id: `ev-${Date.now()}`,
      type: 'purchase',
      path: '/checkout',
      source: 'direct',
      sessionId: String(body.sessionId || `sess-${Date.now()}`),
      timestamp: new Date().toISOString(),
      value: newOrder.total,
    };
    state.db.analyticsEvents = [...state.db.analyticsEvents, purchaseEvent].slice(-500);

    appendActivityLog(
      newOrder.buyerName || 'خریدار',
      `ثبت سفارش جدید #${newOrder.id} به مبلغ ${newOrder.total.toLocaleString('en-US')} تومان`,
      'order',
      'info'
    );
    appendNotification(
      `سفارش جدید #${newOrder.id}`,
      `خریدار: ${newOrder.buyerName} — کد پیگیری ${newOrder.trackingCode}`,
      'info'
    );
    schedulePersist({ immediate: true, invalidatePublic: true });
    res.status(201).json({ order: newOrder });
  });

  // Storefront Contact Form -> Admin Customer Relations
  app.post('/api/store/contact', (req, res) => {
    const { name = '', email = '', phone = '', subject = '', message = '' } = req.body || {};
    if (!String(name).trim() || !String(email).includes('@') || !String(message).trim()) {
      res.status(400).json({ error: 'لطفاً نام، ایمیل معتبر و متن پیام را وارد کنید.' });
      return;
    }
    const newMsg: ContactMessage = {
      id: `cnt-${Date.now()}`,
      name: String(name).trim(),
      email: String(email).trim(),
      phone: phone ? String(phone).trim() : undefined,
      subject: String(subject || 'پیام فرم تماس'),
      message: String(message).trim(),
      status: 'new',
      createdAt: nowFormattedPersian(),
    };
    state.db.contactMessages = [newMsg, ...state.db.contactMessages];
    appendNotification(`پیام جدید تماس از ${newMsg.name}`, newMsg.subject, 'info');
    schedulePersist({ immediate: true, invalidatePublic: false });
    res.status(201).json({ ok: true, id: newMsg.id });
  });

  // Storefront Newsletter -> Admin Newsletter Subscribers
  app.post('/api/store/newsletter', (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!email || !email.includes('@')) {
      res.status(400).json({ error: 'لطفاً یک آدرس ایمیل معتبر وارد کنید.' });
      return;
    }
    const exists = state.db.newsletterSubscribers.find((n) => n.email.toLowerCase() === email);
    if (exists) {
      if (exists.status === 'unsubscribed') {
        exists.status = 'subscribed';
        schedulePersist({ immediate: true, invalidatePublic: false });
      }
      res.json({ ok: true, alreadySubscribed: true });
      return;
    }
    const entry: NewsletterSubscriber = {
      id: `news-${Date.now()}`,
      email,
      segment: 'general',
      status: 'subscribed',
      subscribedAt: nowFormattedPersian(),
    };
    state.db.newsletterSubscribers = [entry, ...state.db.newsletterSubscribers];
    appendNotification('عضویت جدید خبرنامه', email, 'info');
    schedulePersist({ immediate: true, invalidatePublic: false });
    res.status(201).json({ ok: true });
  });

  // Storefront Product Review Submission (moderated by admin)
  app.post('/api/store/reviews', (req, res) => {
    const { productId = '', author = '', rating = 5, comment = '' } = req.body || {};
    const product = state.db.products.find((p) => p.id === productId);
    if (!product || !String(author).trim() || !String(comment).trim()) {
      res.status(400).json({ error: 'اطلاعات دیدگاه ناقص است.' });
      return;
    }
    const newReview: ProductReview = {
      id: `rev-${Date.now()}`,
      productId: product.id,
      productName: product.name,
      author: String(author).trim(),
      date: nowFormattedPersian(),
      rating: Math.min(5, Math.max(1, Number(rating) || 5)),
      comment: String(comment).trim(),
      status: 'pending',
    };
    product.reviews = [newReview, ...product.reviews];
    appendNotification('دیدگاه جدید در انتظار تایید', `${newReview.author} برای ${product.name}`, 'info');
    schedulePersist({ immediate: true, invalidatePublic: true });
    res.status(201).json({ ok: true, review: newReview });
  });

  // Customer Support Tickets
  app.post('/api/store/tickets', (req, res) => {
    const { subject, orderTrackingCode, text, userName, userEmail } = req.body || {};
    if (!String(text || '').trim() || !String(userEmail || '').includes('@')) {
      res.status(400).json({ error: 'اطلاعات تیکت کامل نیست.' });
      return;
    }
    const newTicket: SupportTicket = {
      id: `TKT-${Math.floor(14050 + Math.random() * 9000)}`,
      subject: subject || 'سایر موارد',
      orderTrackingCode: orderTrackingCode ? String(orderTrackingCode) : undefined,
      status: 'open',
      statusLabel: 'در انتظار پاسخ',
      createdAt: nowFormattedPersian(),
      updatedAt: nowFormattedPersian(),
      userName: String(userName || 'کاربر'),
      userEmail: String(userEmail),
      messages: [
        {
          id: `msg-${Date.now()}`,
          sender: 'user',
          senderName: String(userName || 'کاربر'),
          text: String(text).trim(),
          time: nowFormattedPersian(),
        },
      ],
    };
    state.db.tickets = [newTicket, ...state.db.tickets];
    appendNotification(`تیکت پشتیبانی جدید #${newTicket.id}`, newTicket.subject, 'info');
    schedulePersist({ immediate: true, invalidatePublic: false });
    res.status(201).json({ ticket: newTicket });
  });

  app.post('/api/store/tickets/:id/reply', (req, res) => {
    const ticket = state.db.tickets.find((t) => t.id === req.params.id);
    if (!ticket) {
      res.status(404).json({ error: 'تیکت یافت نشد.' });
      return;
    }
    if (ticket.status === 'closed') {
      res.status(400).json({ error: 'امکان ارسال پاسخ برای تیکت بسته‌شده وجود ندارد.' });
      return;
    }
    const { text, senderName } = req.body || {};
    if (!String(text || '').trim()) {
      res.status(400).json({ error: 'متن پاسخ نمی‌تواند خالی باشد.' });
      return;
    }
    const resolved = getSessionFromReq(req, 'any');
    const ownsRegisteredAccount = state.db.managedUsers.some(
      (u) => u.email.toLowerCase() === ticket.userEmail.toLowerCase()
    );
    if (!resolved && ownsRegisteredAccount) {
      res.status(401).json({ error: 'برای ارسال پاسخ در این تیکت باید وارد حساب کاربری خود شوید.' });
      return;
    }
    if (
      resolved &&
      !isStaffRole(resolved.user.role) &&
      ticket.userEmail.toLowerCase() !== resolved.user.email.toLowerCase()
    ) {
      res.status(403).json({ error: 'اجازه ارسال پاسخ برای این تیکت را ندارید.' });
      return;
    }
    ticket.messages.push({
      id: `msg-${Date.now()}`,
      sender: resolved && isStaffRole(resolved.user.role) ? 'support' : 'user',
      senderName: String(senderName || ticket.userName),
      text: String(text).trim(),
      time: nowFormattedPersian(),
    });
    ticket.status = 'open';
    ticket.statusLabel = 'در انتظار پاسخ';
    ticket.updatedAt = nowFormattedPersian();
    schedulePersist({ immediate: true, invalidatePublic: false });
    res.json({ ticket });
  });

  app.post('/api/store/tickets/:id/close', (req, res) => {
    const ticket = state.db.tickets.find((t) => t.id === req.params.id);
    if (!ticket) {
      res.status(404).json({ error: 'تیکت یافت نشد.' });
      return;
    }
    const resolved = getSessionFromReq(req, 'any');
    const ownsRegisteredAccount = state.db.managedUsers.some(
      (u) => u.email.toLowerCase() === ticket.userEmail.toLowerCase()
    );
    if (!resolved && ownsRegisteredAccount) {
      res.status(401).json({ error: 'برای بستن این تیکت باید وارد حساب کاربری خود شوید.' });
      return;
    }
    if (
      resolved &&
      !isStaffRole(resolved.user.role) &&
      ticket.userEmail.toLowerCase() !== resolved.user.email.toLowerCase()
    ) {
      res.status(403).json({ error: 'اجازه بستن این تیکت را ندارید.' });
      return;
    }
    ticket.status = 'closed';
    ticket.statusLabel = 'بسته شده (اتمام)';
    ticket.updatedAt = nowFormattedPersian();
    schedulePersist({ immediate: true, invalidatePublic: false });
    res.json({ ticket });
  });

  // Abandoned Cart Telemetry
  app.post('/api/store/abandoned-cart', (req, res) => {
    const { customerEmail = '', customerName = '', itemsCount = 0, totalValue = 0 } = req.body || {};
    if (!String(customerEmail).includes('@') || Number(itemsCount) <= 0) {
      res.json({ ok: true });
      return;
    }
    const cleanEmail = String(customerEmail).trim().toLowerCase();
    const existing = state.db.abandonedCarts.find((a) => a.customerEmail.toLowerCase() === cleanEmail);
    if (existing) {
      existing.itemsCount = Number(itemsCount);
      existing.totalValue = Number(totalValue);
      existing.updatedAt = nowFormattedPersian();
    } else {
      state.db.abandonedCarts = [
        {
          id: `abn-${Date.now()}`,
          customerEmail: cleanEmail,
          customerName: String(customerName || cleanEmail),
          itemsCount: Number(itemsCount),
          totalValue: Number(totalValue),
          updatedAt: nowFormattedPersian(),
          notified: false,
        },
        ...state.db.abandonedCarts,
      ].slice(0, 80);
    }
    schedulePersist({ immediate: false, invalidatePublic: false });
    res.json({ ok: true });
  });

  // Storefront Analytics Events -> Real GA4 Report Funnel
  app.post('/api/analytics/event', (req, res) => {
    const { type, path: evPath = '/', productId, source = 'direct', sessionId = 'anon', value } = req.body || {};
    const validTypes = ['page_view', 'product_view', 'add_to_cart', 'begin_checkout', 'purchase'];
    if (!validTypes.includes(type)) {
      res.status(400).json({ error: 'نوع رویداد نامعتبر است.' });
      return;
    }
    const ev: AnalyticsEvent = {
      id: `ev-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      type,
      path: String(evPath).slice(0, 120),
      productId: productId ? String(productId) : undefined,
      source: ['google', 'social', 'ads', 'direct'].includes(source) ? source : 'direct',
      sessionId: String(sessionId).slice(0, 64),
      timestamp: new Date().toISOString(),
      value: typeof value === 'number' ? value : undefined,
    };
    state.db.analyticsEvents = [...state.db.analyticsEvents, ev].slice(-1000);
    if (type === 'product_view' && productId) {
      const prod = state.db.products.find((p) => p.id === productId);
      if (prod) prod.viewCount = (prod.viewCount || 0) + 1;
    }
    schedulePersist({ immediate: false, invalidatePublic: false });
    res.json({ ok: true });
  });

  // =========================================================================
  // STANDALONE ADMIN AUTH & RBAC ENDPOINTS (Mobile-only Password + SMS OTP)
  // =========================================================================
  app.post('/api/admin/auth/login', (req, res) => {
    const { phone = '', identifier = '', password = '' } = req.body || {};
    const cleanPhone = normalizePhoneInput(String(phone || identifier));
    if (!/^09\d{9}$/.test(cleanPhone)) {
      res.status(400).json({ error: 'لطفاً شماره موبایل معتبر ۱۱ رقمی (شروع با 09) وارد کنید.' });
      return;
    }

    const throttleKey = `admin:${cleanPhone}:${req.ip}`;
    const attempt = loginAttempts.get(throttleKey);
    if (attempt && Date.now() < attempt.lockedUntil) {
      const waitMin = Math.ceil((attempt.lockedUntil - Date.now()) / 60000);
      res.status(429).json({
        error: `حساب موقتاً قفل شده است. لطفاً ${toPersianDigits(waitMin)} دقیقه دیگر تلاش کنید.`,
      });
      return;
    }

    const user = findUserByPhone(cleanPhone);
    const hash = user ? state.secrets.passwordHashes[user.id] : undefined;

    if (!user || !hash || !verifyPasswordHash(String(password), hash)) {
      const nextFailures = (attempt?.failures || 0) + 1;
      const locked = nextFailures >= state.db.securitySettings.maxFailedLoginAttempts;
      loginAttempts.set(throttleKey, {
        failures: nextFailures,
        lockedUntil: locked ? Date.now() + state.db.securitySettings.lockoutMinutes * 60 * 1000 : 0,
      });
      appendActivityLog(
        cleanPhone || 'ناشناس',
        'تلاش ناموفق برای ورود به پنل مستقل مدیریت',
        'auth',
        locked ? 'critical' : 'warning'
      );
      if (locked) {
        appendNotification('هشدار امنیتی ورود', `قفل شدن موقت تلاش ورود برای ${cleanPhone}`, 'error');
      }
      schedulePersist({ invalidatePublic: false });
      res.status(401).json({ error: 'شماره موبایل یا رمز عبور مدیر نادرست است.' });
      return;
    }

    if (!isStaffRole(user.role)) {
      res.status(403).json({
        error: 'این حساب کاربری نقش مشتری دارد و مجاز به ورود به پنل مستقل مدیریت نیست.',
      });
      return;
    }

    if (user.status !== 'active') {
      res.status(403).json({ error: user.blockReason || 'حساب مدیر معلق شده است.' });
      return;
    }

    loginAttempts.delete(throttleKey);

    if (state.db.securitySettings.twoFactorRequiredForAdmins || user.twoFactorEnabled) {
      const challengeId = crypto.randomBytes(16).toString('hex');
      const code = String(crypto.randomInt(100000, 999999));
      pendingTwoFactorMap.set(challengeId, {
        challengeId,
        userId: user.id,
        code,
        expiresAt: Date.now() + 5 * 60 * 1000,
      });
      res.json({
        requiresTwoFactor: true,
        challengeId,
        devVerificationHint: code,
      });
      return;
    }

    user.lastLoginAt = nowFormattedPersian();
    const session = issueSession(user, req);
    setSessionCookie(req, res, ADMIN_COOKIE_NAME, session.token);
    appendActivityLog(user.fullName, 'ورود موفق به پنل مستقل مدیریت', 'auth', 'info');
    schedulePersist({ immediate: true, includeSecrets: true, invalidatePublic: false });

    res.json({
      token: session.token,
      sessionId: session.id,
      user: sanitizeUser(user),
    });
  });

  app.post('/api/admin/auth/otp/request', async (req, res) => {
    const cleanPhone = normalizePhoneInput(String(req.body?.phone || ''));
    if (!/^09\d{9}$/.test(cleanPhone)) {
      res.status(400).json({ error: 'لطفاً شماره موبایل معتبر ۱۱ رقمی (شروع با 09) وارد کنید.' });
      return;
    }

    const cooldownKey = `admin:${cleanPhone}:${req.ip}`;
    const nextAllowedAt = otpRequestCooldownMap.get(cooldownKey) || 0;
    if (Date.now() < nextAllowedAt) {
      const waitSec = Math.ceil((nextAllowedAt - Date.now()) / 1000);
      res.status(429).json({ error: `لطفاً ${toPersianDigits(waitSec)} ثانیه دیگر برای ارسال مجدد کد صبر کنید.` });
      return;
    }

    const user = findUserByPhone(cleanPhone);
    if (!user) {
      res.status(404).json({ error: 'حساب مدیریتی با این شماره موبایل یافت نشد.' });
      return;
    }
    if (!isStaffRole(user.role)) {
      res.status(403).json({
        error: 'این شماره موبایل متعلق به مشتری است و اجازه ورود به پنل مدیریت ندارد.',
      });
      return;
    }
    if (user.status !== 'active') {
      res.status(403).json({ error: user.blockReason || 'حساب مدیر معلق شده است.' });
      return;
    }

    const code = String(crypto.randomInt(100000, 999999));
    const expirySeconds = state.db.smsSettings?.otpExpirySeconds || 120;
    const otpId = crypto.randomBytes(16).toString('hex');
    pendingOtpMap.set(otpId, {
      otpId,
      scope: 'admin',
      userId: user.id,
      phone: cleanPhone,
      code,
      expiresAt: Date.now() + expirySeconds * 1000,
      wrongAttempts: 0,
    });
    otpRequestCooldownMap.set(cooldownKey, Date.now() + 30 * 1000);

    try {
      const delivery = await dispatchSmsOtp(cleanPhone, code);
      res.json({
        otpId,
        expiresInSeconds: expirySeconds,
        sentViaGateway: delivery.sentViaGateway,
        devVerificationHint: delivery.sentViaGateway ? undefined : code,
      });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'خطا در ارسال پیامک کد ورود مدیر.',
      });
    }
  });

  app.post('/api/admin/auth/otp/verify', (req, res) => {
    const otpId = String(req.body?.otpId || '').trim();
    const cleanPhone = normalizePhoneInput(String(req.body?.phone || ''));
    const code = normalizePhoneInput(String(req.body?.code || '')).replace(/\D/g, '');
    const record = pendingOtpMap.get(otpId);

    if (!record || record.scope !== 'admin' || record.phone !== cleanPhone || Date.now() > record.expiresAt) {
      if (record && Date.now() > record.expiresAt) pendingOtpMap.delete(otpId);
      res.status(401).json({ error: 'کد یکبار مصرف منقضی شده یا نامعتبر است.' });
      return;
    }

    if (record.code !== code) {
      record.wrongAttempts += 1;
      if (record.wrongAttempts >= 5) {
        pendingOtpMap.delete(otpId);
        res.status(401).json({ error: 'تعداد خطای کد زیاد بود. لطفاً کد جدید درخواست کنید.' });
        return;
      }
      res.status(401).json({ error: 'کد یکبار مصرف واردشده نادرست است.' });
      return;
    }

    pendingOtpMap.delete(otpId);
    const user = state.db.managedUsers.find((u) => u.id === record.userId);
    if (!user || !isStaffRole(user.role) || user.status !== 'active') {
      res.status(403).json({ error: 'دسترسی غیرمجاز.' });
      return;
    }

    user.lastLoginAt = nowFormattedPersian();
    const session = issueSession(user, req);
    setSessionCookie(req, res, ADMIN_COOKIE_NAME, session.token);
    appendActivityLog(user.fullName, 'ورود موفق مدیر با رمز یکبار مصرف پیامکی', 'auth', 'info');
    schedulePersist({ immediate: true, includeSecrets: true, invalidatePublic: false });

    res.json({
      token: session.token,
      sessionId: session.id,
      user: sanitizeUser(user),
    });
  });

  app.post('/api/admin/auth/verify-2fa', (req, res) => {
    const { challengeId = '', code = '' } = req.body || {};
    const challenge = pendingTwoFactorMap.get(String(challengeId));
    if (!challenge || Date.now() > challenge.expiresAt) {
      pendingTwoFactorMap.delete(String(challengeId));
      res.status(401).json({ error: 'کد تایید دو مرحله‌ای منقضی شده است.' });
      return;
    }
    if (challenge.code !== String(code).trim()) {
      res.status(401).json({ error: 'کد تایید دو مرحله‌ای نادرست است.' });
      return;
    }
    pendingTwoFactorMap.delete(String(challengeId));
    const user = state.db.managedUsers.find((u) => u.id === challenge.userId);
    if (!user || !isStaffRole(user.role) || user.status !== 'active') {
      res.status(403).json({ error: 'دسترسی غیرمجاز.' });
      return;
    }
    user.lastLoginAt = nowFormattedPersian();
    const session = issueSession(user, req);
    setSessionCookie(req, res, ADMIN_COOKIE_NAME, session.token);
    appendActivityLog(user.fullName, 'ورود موفق با تایید دو مرحله‌ای (2FA)', 'auth', 'info');
    schedulePersist({ immediate: true, includeSecrets: true, invalidatePublic: false });
    res.json({ token: session.token, sessionId: session.id, user: sanitizeUser(user) });
  });

  app.post('/api/admin/auth/logout', requireAdmin(), (req: AuthedRequest, res) => {
    if (req.authSession) {
      deleteSessionToken(req.authSession.token);
      appendActivityLog(req.authUser?.fullName || 'مدیر', 'خروج از پنل مدیریت', 'auth', 'info');
      schedulePersist({ immediate: true, includeSecrets: true, invalidatePublic: false });
    }
    clearSessionCookie(req, res, ADMIN_COOKIE_NAME);
    res.json({ ok: true });
  });

  app.get('/api/admin/auth/me', (req: AuthedRequest, res) => {
    const resolved = getSessionFromReq(req, 'admin');
    if (!resolved || !isStaffRole(resolved.user.role)) {
      res.json({ authenticated: false, user: null });
      return;
    }
    res.json({
      authenticated: true,
      token: resolved.session.token,
      user: sanitizeUser(resolved.user),
      sessionId: resolved.session.id,
    });
  });

  // Admin SMS Gateway Configuration
  app.put('/api/admin/sms-config', requireAdmin('manage_security'), async (req: AuthedRequest, res) => {
    const body = req.body || {};
    const provider = String(body.provider || 'none') as NonNullable<StoreDatabase['smsSettings']>['provider'];
    const customWebhookUrl = String(body.customWebhookUrl || '').trim();
    if (provider === 'custom-webhook' && customWebhookUrl) {
      const check = validateExternalApiUrl(customWebhookUrl);
      if (!check.ok) {
        res.status(400).json({ error: check.error });
        return;
      }
    }

    if (typeof body.apiKey === 'string' && body.apiKey.trim()) {
      state.secrets.smsApiKey = body.apiKey.trim();
    } else if (body.clearApiKey) {
      state.secrets.smsApiKey = '';
    }

    const expiryRaw = Number(body.otpExpirySeconds);
    const nextSms = {
      enabled: Boolean(body.enabled) && provider !== 'none',
      provider,
      senderNumber: String(body.senderNumber || '').trim(),
      otpPatternCode: String(body.otpPatternCode || '').trim(),
      customWebhookUrl,
      otpExpirySeconds: Number.isFinite(expiryRaw) ? Math.min(600, Math.max(60, Math.round(expiryRaw))) : 120,
      hasApiKeyConfigured: Boolean(state.secrets.smsApiKey),
      lastTestedAt: state.db.smsSettings?.lastTestedAt,
    };
    state.db.smsSettings = nextSms;

    const testPhone = body.testPhone ? normalizePhoneInput(String(body.testPhone)) : '';
    let testResultMessage = '';
    if (testPhone) {
      if (!/^09\d{9}$/.test(testPhone)) {
        res.status(400).json({ error: 'شماره موبایل تست معتبر نیست (مثال: 09214908775).' });
        return;
      }
      try {
        const testCode = String(crypto.randomInt(100000, 999999));
        const delivery = await dispatchSmsOtp(testPhone, testCode);
        nextSms.lastTestedAt = nowFormattedPersian();
        state.db.smsSettings = nextSms;
        testResultMessage = delivery.sentViaGateway
          ? `پیامک تست (کد ${testCode}) از طریق درگاه ارسال شد.`
          : `پیکربندی ذخیره شد (کد تست پیش‌نمایش بدون درگاه فعال: ${testCode}).`;
      } catch (err) {
        res.status(502).json({
          error: err instanceof Error ? err.message : 'ارسال پیامک تست ناموفق بود.',
        });
        return;
      }
    }

    appendActivityLog(
      req.authUser!.fullName,
      `به‌روزرسانی تنظیمات پنل پیامکی (${nextSms.provider})`,
      'security',
      'info'
    );
    schedulePersist({ immediate: true, includeSecrets: true, invalidatePublic: false });
    res.json({
      ok: true,
      message: testResultMessage || 'تنظیمات پنل پیامکی با موفقیت ذخیره شد.',
      smsSettings: nextSms,
      state: buildFilteredAdminState(req.authUser!),
    });
  });

  app.get('/api/admin/state', requireAdmin(), (req: AuthedRequest, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.json(buildFilteredAdminState(req.authUser!));
  });

  app.put('/api/admin/state', requireAdmin(), (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const patch = (req.body || {}) as Partial<StoreDatabase> & {
      newPasswords?: Record<string, string>;
      activitySummary?: string;
      activityCategory?: SecurityLogEntry['category'];
    };

    if (patch.products && hasAdminPermission(user, 'manage_products')) {
      state.db.products = patch.products;
    }
    if (patch.categories && hasAdminPermission(user, 'manage_categories')) {
      state.db.categories = patch.categories;
    }
    if (patch.orders && hasAdminPermission(user, 'manage_orders')) {
      state.db.orders = patch.orders;
    }
    if (patch.coupons && hasAdminPermission(user, 'manage_discounts')) {
      state.db.coupons = patch.coupons;
    }
    if (patch.giftCards && hasAdminPermission(user, 'manage_discounts')) {
      state.db.giftCards = patch.giftCards;
    }
    if (patch.shippingMethods && hasAdminPermission(user, 'manage_shipping')) {
      state.db.shippingMethods = patch.shippingMethods;
    }
    if (patch.paymentGateways && hasAdminPermission(user, 'manage_gateways')) {
      state.db.paymentGateways = patch.paymentGateways;
    }
    if (
      patch.expenses &&
      (hasAdminPermission(user, 'manage_finance') || hasAdminPermission(user, 'manage_reports'))
    ) {
      state.db.expenses = patch.expenses;
    }
    if (patch.wpPlugins && hasAdminPermission(user, 'manage_plugins_seo')) {
      state.db.wpPlugins = patch.wpPlugins;
    }
    if (patch.seoSettings && hasAdminPermission(user, 'manage_plugins_seo')) {
      state.db.seoSettings = patch.seoSettings;
    }
    if (
      patch.appearance &&
      (hasAdminPermission(user, 'edit_elementor') || hasAdminPermission(user, 'manage_menus'))
    ) {
      state.db.appearance = patch.appearance;
    }
    if (
      patch.content &&
      (hasAdminPermission(user, 'edit_elementor') ||
        hasAdminPermission(user, 'manage_pages') ||
        hasAdminPermission(user, 'manage_menus'))
    ) {
      state.db.content = patch.content;
    }
    if (patch.cmsPages && hasAdminPermission(user, 'manage_pages')) {
      state.db.cmsPages = patch.cmsPages;
    }
    if (patch.enTranslations && hasAdminPermission(user, 'manage_pages')) {
      state.db.enTranslations = patch.enTranslations;
    }
    if (patch.activeLocale && hasAdminPermission(user, 'manage_pages')) {
      state.db.activeLocale = patch.activeLocale;
    }
    if (patch.menus && hasAdminPermission(user, 'manage_menus')) {
      state.db.menus = patch.menus;
    }
    if (patch.tickets && hasAdminPermission(user, 'manage_relations')) {
      state.db.tickets = patch.tickets;
    }
    if (patch.contactMessages && hasAdminPermission(user, 'manage_relations')) {
      state.db.contactMessages = patch.contactMessages;
    }
    if (patch.newsletterSubscribers && hasAdminPermission(user, 'manage_relations')) {
      state.db.newsletterSubscribers = patch.newsletterSubscribers;
    }
    if (patch.mediaLibrary && (hasAdminPermission(user, 'manage_security') || hasAdminPermission(user, 'edit_elementor') || hasAdminPermission(user, 'manage_products'))) {
      state.db.mediaLibrary = patch.mediaLibrary;
    }
    if (patch.abandonedCarts && (hasAdminPermission(user, 'manage_security') || hasAdminPermission(user, 'manage_discounts'))) {
      state.db.abandonedCarts = patch.abandonedCarts;
    }
    if (patch.scheduledBanners && (hasAdminPermission(user, 'manage_security') || hasAdminPermission(user, 'manage_discounts') || hasAdminPermission(user, 'edit_elementor'))) {
      state.db.scheduledBanners = patch.scheduledBanners;
    }
    if (patch.securitySettings && hasAdminPermission(user, 'manage_security')) {
      state.db.securitySettings = patch.securitySettings;
    }
    if (patch.adminNotifications) {
      state.db.adminNotifications = patch.adminNotifications;
    }
    if (patch.addresses && (hasAdminPermission(user, 'manage_customers') || hasAdminPermission(user, 'manage_orders'))) {
      state.db.addresses = patch.addresses;
    }

    if (patch.managedUsers) {
      if (hasAdminPermission(user, 'manage_users')) {
        state.db.managedUsers = patch.managedUsers.map((u) => {
          if (u.password && u.password.trim().length >= 6) {
            state.secrets.passwordHashes[u.id] = hashPassword(u.password.trim());
          }
          return sanitizeUser(u);
        });
      } else if (hasAdminPermission(user, 'manage_customers')) {
        // Customer manager can only update vip-customer records (segment, note, block/unblock)
        const customerUpdates = new Map(
          patch.managedUsers.filter((u) => u.role === 'vip-customer').map((u) => [u.id, u])
        );
        state.db.managedUsers = state.db.managedUsers.map((existing) => {
          if (existing.role !== 'vip-customer') return existing;
          const upd = customerUpdates.get(existing.id);
          if (!upd) return existing;
          return sanitizeUser({
            ...existing,
            status: upd.status,
            blockReason: upd.blockReason,
            customerSegment: upd.customerSegment,
            internalNote: upd.internalNote,
            loyaltyPoints: upd.loyaltyPoints,
          });
        });
      }
    }

    if (patch.newPasswords && hasAdminPermission(user, 'manage_users')) {
      for (const [uid, rawPass] of Object.entries(patch.newPasswords)) {
        if (typeof rawPass === 'string' && rawPass.trim().length >= 6) {
          state.secrets.passwordHashes[uid] = hashPassword(rawPass.trim());
        }
      }
    }

    if (patch.externalApiSources && hasAdminPermission(user, 'manage_products')) {
      state.db.externalApiSources = patch.externalApiSources;
    }

    if (patch.activitySummary) {
      appendActivityLog(user.fullName, patch.activitySummary, patch.activityCategory || 'system', 'info');
    }

    schedulePersist({
      immediate: true,
      includeSecrets: Boolean(patch.managedUsers || patch.newPasswords),
      invalidatePublic: true,
    });
    res.json(buildFilteredAdminState(user));
  });

  // =========================================================================
  // EXTERNAL STORE API INTEGRATION & PRICING ENGINE
  // =========================================================================
  app.get('/api/admin/external-apis', requireAdmin('manage_products'), (_req, res) => {
    res.json({ sources: getSafeExternalApiSources() });
  });

  app.post('/api/admin/external-apis', requireAdmin('manage_products'), (req: AuthedRequest, res) => {
    const body = req.body || {};
    const incoming = body.source as ExternalApiSource | undefined;
    if (!incoming || !incoming.name?.trim()) {
      res.status(400).json({ error: 'نام منبع API الزامی است.' });
      return;
    }
    const urlCheck = validateExternalApiUrl(incoming.endpointUrl || '');
    if (!urlCheck.ok) {
      res.status(400).json({ error: urlCheck.error });
      return;
    }
    const id = incoming.id?.trim() || `extsrc-${Date.now()}`;
    const authSecret = typeof body.authSecret === 'string' ? body.authSecret.trim() : '';
    const clearSecret = Boolean(body.clearSecret);

    if (clearSecret) {
      delete state.secrets.externalApiTokens[id];
    } else if (authSecret) {
      state.secrets.externalApiTokens[id] = {
        authType: incoming.authType || 'bearer',
        headerName: incoming.authHeaderName,
        secret: authSecret,
      };
    }

    const sanitizedSource: ExternalApiSource = {
      ...incoming,
      id,
      name: incoming.name.trim(),
      endpointUrl: incoming.endpointUrl.trim(),
      hasSecretConfigured: Boolean(state.secrets.externalApiTokens[id]?.secret),
    };

    const existingList = state.db.externalApiSources || [];
    const exists = existingList.some((s) => s.id === id);
    state.db.externalApiSources = exists
      ? existingList.map((s) => (s.id === id ? sanitizedSource : s))
      : [sanitizedSource, ...existingList];

    appendActivityLog(
      req.authUser!.fullName,
      `${exists ? 'ویرایش' : 'افزودن'} اتصال API خارجی «${sanitizedSource.name}»`,
      'product',
      'info'
    );
    schedulePersist({ immediate: true, includeSecrets: Boolean(authSecret || clearSecret), invalidatePublic: false });
    res.json({ source: sanitizedSource, sources: getSafeExternalApiSources() });
  });

  app.delete('/api/admin/external-apis/:id', requireAdmin('manage_products'), (req: AuthedRequest, res) => {
    const id = req.params.id;
    state.db.externalApiSources = (state.db.externalApiSources || []).filter((s) => s.id !== id);
    delete state.secrets.externalApiTokens[id];
    appendActivityLog(req.authUser!.fullName, `حذف اتصال API خارجی ${id}`, 'product', 'warning');
    schedulePersist({ immediate: true, includeSecrets: true, invalidatePublic: false });
    res.json({ sources: getSafeExternalApiSources() });
  });

  app.post('/api/admin/external-apis/preview', requireAdmin('manage_products'), async (req, res) => {
    const { source, rawJsonPayload, authSecret } = req.body || {};
    if (!source || !source.fieldMap) {
      res.status(400).json({ error: 'پیکربندی منبع API و نگاشت فیلدها کامل نیست.' });
      return;
    }
    try {
      let payload: unknown;
      if (rawJsonPayload !== undefined && String(rawJsonPayload).trim() !== '') {
        payload = typeof rawJsonPayload === 'string' ? JSON.parse(rawJsonPayload) : rawJsonPayload;
      } else {
        payload = await fetchExternalApiJson(source as ExternalApiSource, authSecret);
      }
      const mapped = mapExternalItemsToProducts(
        payload,
        source as ExternalApiSource,
        state.db.products
      );
      if (mapped.length === 0) {
        res.status(404).json({
          error: 'هیچ محصولی مطابق مسیر فیلدهای تعریف‌شده در پاسخ API یافت نشد. مسیر لیست محصولات (Items Path) را بررسی کنید.',
        });
        return;
      }
      res.json({ ok: true, items: mapped, totalFetched: mapped.length });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'خطا در دریافت یا خواندن خروجی API مقصد.',
      });
    }
  });

  app.post('/api/admin/external-apis/import', requireAdmin('manage_products'), (req: AuthedRequest, res) => {
    const { source, items } = req.body || {};
    if (!source || !Array.isArray(items) || items.length === 0) {
      res.status(400).json({ error: 'حداقل یک محصول برای ورود به فروشگاه انتخاب کنید.' });
      return;
    }
    const typedSource = source as ExternalApiSource;
    const typedItems = items as ExternalMappedProductPreview[];

    const existingList = state.db.externalApiSources || [];
    const savedSource: ExternalApiSource = {
      ...typedSource,
      id: typedSource.id || `extsrc-${Date.now()}`,
      lastSyncedAt: nowFormattedPersian(),
      lastStatus: 'ok',
      lastError: undefined,
      hasSecretConfigured: Boolean(state.secrets.externalApiTokens[typedSource.id]?.secret),
    };

    const nextProducts = [...state.db.products];
    let addedCount = 0;
    let updatedCount = 0;

    for (const item of typedItems) {
      const existingIdx = nextProducts.findIndex(
        (p) =>
          (p.externalSourceId === savedSource.id && p.externalProductId === item.externalId) ||
          p.id === `ext-${savedSource.id.replace(/[^a-zA-Z0-9_-]/g, '')}-${item.externalId.replace(/[^a-zA-Z0-9_-]/g, '')}`
      );
      const built = buildStoreProductFromMappedItem(
        item,
        savedSource,
        existingIdx >= 0 ? nextProducts[existingIdx] : undefined
      );
      if (existingIdx >= 0) {
        nextProducts[existingIdx] = built;
        updatedCount += 1;
      } else {
        nextProducts.unshift(built);
        addedCount += 1;
      }
    }

    state.db.products = nextProducts;
    savedSource.importedCount = nextProducts.filter((p) => p.externalSourceId === savedSource.id).length;
    state.db.externalApiSources = existingList.some((s) => s.id === savedSource.id)
      ? existingList.map((s) => (s.id === savedSource.id ? savedSource : s))
      : [savedSource, ...existingList];

    appendActivityLog(
      req.authUser!.fullName,
      `همگام‌سازی API «${savedSource.name}»: ${toPersianDigits(addedCount)} محصول جدید و ${toPersianDigits(updatedCount)} بروزرسانی`,
      'product',
      'info'
    );
    schedulePersist({ immediate: true, invalidatePublic: true });
    res.json({
      ok: true,
      addedCount,
      updatedCount,
      state: buildFilteredAdminState(req.authUser!),
    });
  });

  app.post('/api/admin/external-apis/:id/sync', requireAdmin('manage_products'), async (req: AuthedRequest, res) => {
    const source = (state.db.externalApiSources || []).find((s) => s.id === req.params.id);
    if (!source) {
      res.status(404).json({ error: 'منبع API یافت نشد.' });
      return;
    }
    try {
      const payload = await fetchExternalApiJson(source);
      const mapped = mapExternalItemsToProducts(payload, source, state.db.products);
      const mappedById = new Map(mapped.map((m) => [m.externalId, m]));
      let syncedCount = 0;

      state.db.products = state.db.products.map((p) => {
        if (p.externalSourceId !== source.id || !p.externalProductId) return p;
        const fresh = mappedById.get(p.externalProductId);
        if (!fresh) return p;
        syncedCount += 1;
        return buildStoreProductFromMappedItem(fresh, source, p);
      });

      const updatedSource: ExternalApiSource = {
        ...source,
        lastSyncedAt: nowFormattedPersian(),
        lastStatus: 'ok',
        lastError: undefined,
      };
      state.db.externalApiSources = (state.db.externalApiSources || []).map((s) =>
        s.id === source.id ? updatedSource : s
      );
      appendActivityLog(
        req.authUser!.fullName,
        `همگام‌سازی خودکار قیمت و موجودی از API «${source.name}» (${toPersianDigits(syncedCount)} محصول)`,
        'product',
        'info'
      );
      schedulePersist({ immediate: true, invalidatePublic: true });
      res.json({
        ok: true,
        syncedCount,
        state: buildFilteredAdminState(req.authUser!),
      });
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'خطا در همگام‌سازی API.';
      state.db.externalApiSources = (state.db.externalApiSources || []).map((s) =>
        s.id === source.id ? { ...s, lastStatus: 'error', lastError: errMsg } : s
      );
      schedulePersist({ immediate: true, invalidatePublic: false });
      res.status(400).json({ error: errMsg });
    }
  });

  // Active Sessions Management
  app.get('/api/admin/sessions', requireAdmin(), (req: AuthedRequest, res) => {
    const canManage =
      hasAdminPermission(req.authUser!, 'manage_users') ||
      hasAdminPermission(req.authUser!, 'manage_security');
    const now = Date.now();
    const list: Array<ActiveSessionRecord & { isCurrent: boolean }> = [];
    for (const [token, s] of sessions.entries()) {
      if (now > s.expiresAt) {
        sessions.delete(token);
        continue;
      }
      if (!isStaffRole(s.role)) continue;
      if (!canManage && s.userId !== req.authUser!.id) continue;
      list.push({
        id: s.id,
        userId: s.userId,
        userName: s.userName,
        role: s.role,
        userAgent: s.userAgent,
        createdAt: s.createdAt,
        lastSeenAt: s.lastSeenAt,
        isCurrent: s.id === req.authSession?.id,
      });
    }
    res.json({ sessions: list });
  });

  app.delete('/api/admin/sessions/:id', requireAdmin(), (req: AuthedRequest, res) => {
    const targetId = req.params.id;
    const canManage =
      hasAdminPermission(req.authUser!, 'manage_users') ||
      hasAdminPermission(req.authUser!, 'manage_security');

    for (const [token, s] of sessions.entries()) {
      if (s.id === targetId) {
        if (!canManage && s.userId !== req.authUser!.id) {
          res.status(403).json({ error: 'مجوز بستن نشست سایر مدیران را ندارید.' });
          return;
        }
        deleteSessionToken(token);
        appendActivityLog(req.authUser!.fullName, `لغو نشست فعال ${s.userName}`, 'security', 'warning');
        schedulePersist({ immediate: true, includeSecrets: true, invalidatePublic: false });
        res.json({ ok: true });
        return;
      }
    }
    res.status(404).json({ error: 'نشست یافت نشد.' });
  });

  // Google Analytics 4 Endpoints (secret strictly server-side)
  app.get('/api/admin/ga4', requireAdmin('manage_analytics'), (_req, res) => {
    res.json({
      ga4Config: {
        ...state.db.ga4Config,
        hasApiSecretConfigured: Boolean(state.secrets.ga4ApiSecret),
      },
    });
  });

  app.put('/api/admin/ga4', requireAdmin('manage_analytics'), (req: AuthedRequest, res) => {
    const { enabled, measurementId, propertyId, apiSecret } = req.body || {};
    state.db.ga4Config = {
      enabled: Boolean(enabled),
      measurementId: String(measurementId || '').trim(),
      propertyId: String(propertyId || '').trim(),
      hasApiSecretConfigured: Boolean(apiSecret?.trim() || state.secrets.ga4ApiSecret),
      lastSyncedAt: nowFormattedPersian(),
    };
    if (typeof apiSecret === 'string' && apiSecret.trim()) {
      state.secrets.ga4ApiSecret = apiSecret.trim();
    }
    appendActivityLog(req.authUser!.fullName, 'به‌روزرسانی پیکربندی Google Analytics 4', 'system', 'info');
    schedulePersist({ immediate: true, includeSecrets: true, invalidatePublic: true });
    res.json({
      ga4Config: {
        ...state.db.ga4Config,
        hasApiSecretConfigured: Boolean(state.secrets.ga4ApiSecret),
      },
    });
  });

  app.get('/api/admin/ga4/report', requireAdmin('manage_analytics'), (req, res) => {
    const days = Math.max(1, Number(req.query.days || 30));
    const cutoff = Date.now() - days * 86400000;
    const filteredEvents = state.db.analyticsEvents.filter((ev) => {
      const ts = Date.parse(ev.timestamp);
      return Number.isNaN(ts) || ts >= cutoff;
    });
    const report = computeGa4Report(filteredEvents, state.db.products, state.db.orders, Date.now());
    res.json({
      report,
      ga4Config: {
        ...state.db.ga4Config,
        hasApiSecretConfigured: Boolean(state.secrets.ga4ApiSecret),
      },
    });
  });

  // Reset per-section or full-site statistics / test activity data
  app.post('/api/admin/reset-stats', requireAdmin(), (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const scope = String(req.body?.scope || '') as ResetStatsScope;
    const scopePermissions: Record<ResetStatsScope, AdminPermission[]> = {
      all: ['manage_security'],
      dashboard: ['manage_dashboard'],
      orders: ['manage_orders'],
      customers_stats: ['manage_customers'],
      reports: ['manage_reports'],
      analytics: ['manage_analytics'],
      products_stats: ['manage_products'],
      discounts_stats: ['manage_discounts'],
      relations: ['manage_relations'],
      seo_hits: ['manage_plugins_seo'],
      finance: ['manage_finance'],
      logs: ['manage_security', 'manage_users'],
    };
    const allowedPerms = scopePermissions[scope];
    if (!allowedPerms) {
      res.status(400).json({ error: 'محدوده بازنشانی آمار نامعتبر است.' });
      return;
    }
    if (!allowedPerms.some((perm) => hasAdminPermission(user, perm))) {
      res.status(403).json({ error: 'شما مجوز بازنشانی آمار این بخش را ندارید.' });
      return;
    }

    state.db = resetStoreDatabaseStats(state.db, scope);
    if (scope !== 'all' && scope !== 'logs') {
      appendActivityLog(user.fullName, `بازنشانی و صفر کردن آمار بخش (${scope})`, 'security', 'warning');
    }
    schedulePersist({ immediate: true, invalidatePublic: true });
    res.json({
      ok: true,
      scope,
      state: buildFilteredAdminState(user),
    });
  });

  // Full-site Backup & Restore
  app.post('/api/admin/backup', requireAdmin('manage_security'), (req: AuthedRequest, res) => {
    state.db.securitySettings.lastAutoBackupAt = nowFormattedPersian();
    appendActivityLog(req.authUser!.fullName, 'دریافت فایل بکاپ کامل فروشگاه', 'security', 'info');
    schedulePersist({ immediate: true, invalidatePublic: false });
    res.json({
      version: '2.0',
      exportedAt: new Date().toISOString(),
      siteName: state.db.seoSettings.siteTitle || 'SHĀM GALLERY',
      data: {
        ...state.db,
        managedUsers: state.db.managedUsers.map((u) => sanitizeUser(u)),
      },
    });
  });

  app.post('/api/admin/restore', requireAdmin('manage_security'), (req: AuthedRequest, res) => {
    const raw = typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {});
    const parsed = parseAndValidateSiteBackup(raw);
    if (!parsed.ok) {
      res.status(400).json({ error: parsed.error });
      return;
    }
    const d = parsed.payload.data;
    state.db = {
      ...state.db,
      products: d.products,
      orders: d.orders,
      tickets: d.tickets,
      managedUsers: d.managedUsers.map((u) => sanitizeUser(u)),
      addresses: d.addresses,
      userProfile: d.userProfile,
      paymentGateways: d.paymentGateways,
      wpPlugins: d.wpPlugins,
      seoSettings: d.seoSettings,
      appearance: d.appearance,
      content: d.content,
      wishlistIds: d.wishlistIds,
      cart: d.cart,
      promoCode: d.promoCode,
      categories: d.categories || state.db.categories,
      coupons: d.coupons || state.db.coupons,
      giftCards: d.giftCards || state.db.giftCards,
      shippingMethods: d.shippingMethods || state.db.shippingMethods,
      cmsPages: d.cmsPages || state.db.cmsPages,
      menus: d.menus || state.db.menus,
      contactMessages: d.contactMessages || state.db.contactMessages,
      newsletterSubscribers: d.newsletterSubscribers || state.db.newsletterSubscribers,
      expenses: d.expenses || state.db.expenses,
      mediaLibrary: d.mediaLibrary || state.db.mediaLibrary,
      scheduledBanners: d.scheduledBanners || state.db.scheduledBanners,
      securitySettings: d.securitySettings || state.db.securitySettings,
      externalApiSources: d.externalApiSources || state.db.externalApiSources,
      activeLocale: d.activeLocale || state.db.activeLocale,
      enTranslations: d.enTranslations || state.db.enTranslations,
    };
    appendActivityLog(req.authUser!.fullName, 'بازیابی کامل اطلاعات فروشگاه از فایل بکاپ', 'security', 'warning');
    schedulePersist({ immediate: true, invalidatePublic: true });
    res.json({ ok: true, summary: parsed.summary, state: buildFilteredAdminState(req.authUser!) });
  });

  // Vite Dev Middleware or Static Production Build + Domain/Path Split Routing
  const isProduction = process.env.NODE_ENV === 'production' && fs.existsSync(path.resolve(__dirname, 'dist'));

  if (!isProduction) {
    const devTemplates = {
      store: fs.readFileSync(path.resolve(__dirname, 'index.html'), 'utf8'),
      admin: fs.readFileSync(path.resolve(__dirname, 'admin.html'), 'utf8'),
    };
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        ws: { server: httpServer },
        watch: process.env.DISABLE_HMR === 'true' ? null : {},
      },
      appType: 'custom',
    });

    app.use(async (req, res, next) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        next();
        return;
      }
      const reqPath = req.path || '/';
      const isInternalOrAsset =
        reqPath.startsWith('/api/') ||
        reqPath.startsWith('/@') ||
        reqPath.startsWith('/src/') ||
        reqPath.startsWith('/node_modules/') ||
        reqPath.startsWith('/assets/') ||
        /\.[a-zA-Z0-9]+$/.test(reqPath);
      if (isInternalOrAsset) {
        next();
        return;
      }
      try {
        const useAdminEntry = isAdminRequest(req);
        const template = useAdminEntry ? devTemplates.admin : devTemplates.store;
        const html = await vite.transformIndexHtml(req.originalUrl, template);
        res.setHeader('Cache-Control', 'no-cache');
        sendCompressedText(req, res, 'text/html; charset=utf-8', html, 200);
      } catch (err) {
        vite.ssrFixStacktrace(err as Error);
        next(err);
      }
    });

    app.use(vite.middlewares);

    app.use('*', async (req, res, next) => {
      try {
        const useAdminEntry = isAdminRequest(req);
        const template = useAdminEntry ? devTemplates.admin : devTemplates.store;
        const html = await vite.transformIndexHtml(req.originalUrl, template);
        res.setHeader('Cache-Control', 'no-cache');
        sendCompressedText(req, res, 'text/html; charset=utf-8', html, 200);
      } catch (err) {
        vite.ssrFixStacktrace(err as Error);
        next(err);
      }
    });
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distDir, {
        index: false,
        maxAge: '7d',
        setHeaders(res, filePath) {
          if (filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );
    app.use('*', (req, res) => {
      const useAdminEntry = isAdminRequest(req);
      const htmlPath = path.join(distDir, useAdminEntry ? 'admin.html' : 'index.html');
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(htmlPath);
    });
  }

  const flushOnShutdown = () => {
    if (persistTimer) {
      clearTimeout(persistTimer);
      persistTimer = null;
    }
    if (dbDirty || secretsDirty) {
      try {
        persistAllSync(state.db, state.secrets);
      } catch {
        // ignore shutdown error
      }
    }
    process.exit(0);
  };
  process.once('SIGINT', flushOnShutdown);
  process.once('SIGTERM', flushOnShutdown);

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`SHAM GALLERY Storefront & Standalone Admin Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
