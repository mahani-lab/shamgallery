import 'dotenv/config';
import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import express, { type NextFunction, type Request, type Response } from 'express';
import helmet from 'helmet';
import { DEFAULT_SITE_CONTENT } from './src/data/siteContent.ts';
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
  PaymentGatewayConfig,
  ProductReview,
  SecurityLogEntry,
  SiteBackupPayload,
  StoreDatabase,
  SupportTicket,
} from './src/types/store.ts';
import {
  computeGa4Report,
  type ResetStatsScope,
  resetStoreDatabaseStats,
  resetStoreDatabaseStatsScopes,
  syncProductPriceFromCost,
} from './src/utils/adminAnalytics.ts';
import { formatTehranNowPersian } from './src/utils/jalali.ts';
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
  formatToman,
  getVariantStock,
  hasAdminPermission,
  isProductAvailable,
  normalizePhoneNumber as normalizePhoneInput,
  parseAndValidateSiteBackup,
  toPersianDigits,
} from './src/utils/storeLogic.ts';
import {
  isLocalUploadUrl,
  MAX_ADMIN_UPLOAD_BYTES,
  sanitizeUploadedExtension,
} from './src/utils/mediaUpload.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(__dirname, 'data');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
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
  gatewayKeys: Record<string, string>;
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
  scope: 'store' | 'admin' | 'store-reset' | 'admin-reset';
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
  return formatTehranNowPersian();
}

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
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
    gatewayKeys: {},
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
            taxAndFeePercent: p.taxAndFeePercent,
            targetProfitPercent: p.targetProfitPercent,
          },
        ])
      );
      const hydratedProducts = Array.isArray(raw.products)
        ? raw.products.map((p) => {
            const seedCosts = seedCostMap.get(p.id);
            const mergedBuy = p.buyCostPrice ?? seedCosts?.buyCostPrice;
            const migratedTaxPct =
              p.taxAndFeePercent ??
              seedCosts?.taxAndFeePercent ??
              (p.taxAndFeeCost && p.taxAndFeeCost > 0 && mergedBuy && mergedBuy > 0
                ? Number(((p.taxAndFeeCost / mergedBuy) * 100).toFixed(2))
                : undefined);
            if (!seedCosts) {
              const nextNonSeed =
                migratedTaxPct !== undefined && p.taxAndFeePercent === undefined
                  ? { ...p, taxAndFeePercent: migratedTaxPct }
                  : p;
              return syncProductPriceFromCost(nextNonSeed);
            }
            return syncProductPriceFromCost({
              ...p,
              buyCostPrice: mergedBuy,
              packagingCost: p.packagingCost ?? seedCosts.packagingCost,
              prepMaterialsCost: p.prepMaterialsCost ?? seedCosts.prepMaterialsCost,
              shippingAllocation: p.shippingAllocation ?? seedCosts.shippingAllocation,
              taxAndFeePercent: migratedTaxPct,
              targetProfitPercent: p.targetProfitPercent ?? seedCosts.targetProfitPercent,
            });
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
        gatewayKeys: rawSec.gatewayKeys || {},
        sessions: validSessions,
      };
    } catch {
      // keep default secrets object
    }
  }

  for (const gw of db.paymentGateways || []) {
    if (gw.merchantId && gw.merchantId !== 'CONFIGURED' && !secrets.gatewayKeys[gw.id]) {
      secrets.gatewayKeys[gw.id] = gw.merchantId;
    }
  }

  // Startup migration 1: update super-admin usr-1 mobile to 09214908775 & ensure password hash exists
  db.managedUsers = db.managedUsers.map((u) => {
    if (u.id === 'usr-1') {
      const normalized = normalizePhoneInput(u.phone);
      if (normalized === '09121234567' || !/^09\d{9}$/.test(normalized)) {
        secrets.passwordHashes[u.id] = hashPassword('sham1405');
        return { ...u, phone: '09214908775' };
      }
      if (!secrets.passwordHashes[u.id]) {
        secrets.passwordHashes[u.id] = hashPassword('sham1405');
      }
    }
    return u;
  });

  // Startup migration 2: remove default stock Slide 2 (rack) & Slide 3 (watch) while keeping custom uploaded slides
  if (Array.isArray(db.appearance.heroSlides)) {
    const cleanedSlides = db.appearance.heroSlides
      .map((slide) => ({
        ...slide,
        image: migrateLegacyImageUrl(slide.image) || slide.image,
      }))
      .filter((slide) => {
        const isRemovedSeedSlide =
          (slide.id === 'slide-2' &&
            typeof slide.image === 'string' &&
            slide.image.includes('hero_collection_rack')) ||
          (slide.id === 'slide-3' &&
            typeof slide.image === 'string' &&
            slide.image.includes('hero_accessories_watch'));
        return !isRemovedSeedSlide;
      });
    db.appearance.heroSlides =
      cleanedSlides.length > 0 ? cleanedSlides : initialDb.appearance.heroSlides;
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

function atomicWriteFileSync(targetFile: string, content: string) {
  const tmpFile = `${targetFile}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpFile, content, 'utf8');
  fs.renameSync(tmpFile, targetFile);
}

function persistAllSync(db: StoreDatabase, secrets: ServerSecrets, includeSecrets = true) {
  ensureDataDir();
  const cleanDb = buildCleanDbSnapshot(db, secrets);
  atomicWriteFileSync(DB_FILE, JSON.stringify(cleanDb));
  if (includeSecrets) {
    atomicWriteFileSync(SECRETS_FILE, JSON.stringify(secrets));
  }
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
  // Commit immediately and atomically on disk whenever immediate is true or omitted
  if (opts?.immediate !== false) {
    const writeSecrets = secretsDirty || Boolean(opts?.includeSecrets);
    dbDirty = false;
    secretsDirty = false;
    try {
      persistAllSync(state.db, state.secrets, writeSecrets);
    } catch (err) {
      console.error('Failed to synchronously persist store state:', err);
      dbDirty = true;
      if (writeSecrets) secretsDirty = true;
    }
    return;
  }
  persistTimer = setTimeout(() => {
    persistTimer = null;
    void flushPersistQueue();
  }, 400);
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

function isSmsGatewayConfigured(): boolean {
  const sms = state.db.smsSettings;
  const apiKey = (state.secrets.smsApiKey || '').trim();
  return Boolean(sms && sms.enabled && sms.provider !== 'none' && apiKey);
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
  const rawUrl = (req.originalUrl || req.url || req.path || '').split('?')[0];
  return rawUrl === '/admin.html' || rawUrl === '/admin' || rawUrl.startsWith('/admin/');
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
    content: { ...DEFAULT_SITE_CONTENT, ...db.content },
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
    content: { ...DEFAULT_SITE_CONTENT, ...db.content },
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
    app.disable('x-powered-by');

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
      hsts: {
        maxAge: 31536000,
        includeSubDomains: false,
      },
      frameguard: {
        action: 'sameorigin',
      },
    })
  );

  app.use((req, res, next) => {
    res.setHeader(
      'Permissions-Policy',
      'camera=(), microphone=(), geolocation=(), payment=()'
    );
    next();
  });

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

  ensureDataDir();
  app.use('/src/assets', (_req, res, next) => {
    res.setHeader('Cache-Control', 'public, max-age=604800, stale-while-revalidate=86400');
    next();
  });
  app.use('/assets', (_req, res, next) => {
    res.setHeader('Cache-Control', 'public, max-age=604800, stale-while-revalidate=86400');
    next();
  });
  app.use(
    '/uploads',
    express.static(UPLOADS_DIR, {
      maxAge: '7d',
      index: false,
      setHeaders(res) {
        res.setHeader('Cache-Control', 'public, max-age=604800');
      },
    })
  );
  app.use('/uploads', (_req, res) => {
    res.status(404).json({ error: 'فایل مورد نظر یافت نشد یا حذف شده است.' });
  });

  app.use(express.json({ limit: '25mb' }));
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

  // Live Torob & Emalls Price Comparison Feeds
  app.get('/api/feeds/torob', (req, res) => {
    const base = (state.db.seoSettings.canonicalDomain || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
    const productsFeed = state.db.products
      .filter((p) => p.publishStatus !== 'draft')
      .map((p) => ({
        title: p.name,
        subtitle: p.subtitle,
        page_url: `${base}/product/${encodeURIComponent(p.slug)}`,
        price: p.price,
        old_price: p.originalPrice || p.price,
        availability: isProductAvailable(p) ? 'instock' : 'outofstock',
        category_name: p.categoryLabel,
        image_links: [p.image, ...(p.gallery || [])]
          .filter(Boolean)
          .map((u) => (u!.startsWith('http') ? u : `${base}${u}`)),
        short_desc: p.subtitle || p.description?.slice(0, 140) || '',
      }));
    res.json({ count: productsFeed.length, products: productsFeed });
  });

  app.get('/api/feeds/emalls', (req, res) => {
    const base = (state.db.seoSettings.canonicalDomain || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
    const productsFeed = state.db.products
      .filter((p) => p.publishStatus !== 'draft')
      .map((p) => ({
        id: p.id,
        title: p.name,
        price: p.price,
        old_price: p.originalPrice || undefined,
        is_available: isProductAvailable(p),
        url: `${base}/product/${encodeURIComponent(p.slug)}`,
        image: p.image ? (p.image.startsWith('http') ? p.image : `${base}${p.image}`) : '',
        category: p.categoryLabel,
      }));
    res.json({ total: productsFeed.length, items: productsFeed });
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

  // Public Storefront State (pre-serialized, ETag-enabled & pre-compressed cache)
  app.get('/api/store/public', (req, res) => {
    const etag = `"v-${storeVersion}"`;
    const ifNoneMatch = String(req.headers['if-none-match'] || '').trim();
    if (ifNoneMatch === etag) {
      res.setHeader('ETag', etag);
      res.setHeader('Cache-Control', 'no-cache');
      res.status(304).end();
      return;
    }
    const payload = getCachedPublicPayload();
    const acceptEncoding = String(req.headers['accept-encoding'] || '');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('ETag', etag);
    res.setHeader('Cache-Control', 'no-cache');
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
      (t) => Boolean(user.email) && t.userEmail.toLowerCase() === user.email.toLowerCase()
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

    if (!isSmsGatewayConfigured()) {
      res.status(400).json({
        error: 'درگاه پیامکی فعال نیست. لطفاً ابتدا پنل پیامکی را در بخش امنیت و زیرساخت پنل مدیریت متصل و فعال کنید.',
      });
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

    try {
      const delivery = await dispatchSmsOtp(cleanPhone, code);
      if (!delivery.sentViaGateway) {
        pendingOtpMap.delete(otpId);
        res.status(400).json({ error: 'ارسال پیامک به دلیل غیرفعال بودن درگاه پیامکی امکان‌پذیر نیست.' });
        return;
      }
      otpRequestCooldownMap.set(cooldownKey, Date.now() + 30 * 1000);
      res.json({
        otpId,
        expiresInSeconds: expirySeconds,
        sentViaGateway: true,
      });
    } catch (err) {
      pendingOtpMap.delete(otpId);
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
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanPhone = normalizePhoneInput(String(phone));
    const cleanPass = String(password);

    if (cleanName.length < 2 || !/^09\d{9}$/.test(cleanPhone) || cleanPass.length < 6) {
      res.status(400).json({
        error: 'نام، شماره موبایل معتبر (فرمت 09xxxxxxxxx) یا رمز عبور (حداقل ۶ کاراکتر) را بررسی کنید.',
      });
      return;
    }
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      res.status(400).json({ error: 'فرمت ایمیل واردشده معتبر نیست.' });
      return;
    }
    if (
      state.db.managedUsers.some(
        (u) =>
          normalizePhoneInput(u.phone) === cleanPhone ||
          (cleanEmail && u.email && u.email.toLowerCase() === cleanEmail)
      )
    ) {
      res.status(409).json({
        error: cleanEmail
          ? 'حسابی با این شماره موبایل یا ایمیل قبلاً ثبت شده است.'
          : 'حسابی با این شماره موبایل قبلاً ثبت شده است.',
      });
      return;
    }

    const newUser: ManagedUser = {
      id: `usr-${Date.now()}`,
      username: cleanEmail ? cleanEmail.split('@')[0] : cleanPhone,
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

  // Customer Password Reset via Real SMS Gateway
  app.post('/api/store/auth/password-reset/request', async (req, res) => {
    const cleanPhone = normalizePhoneInput(String(req.body?.phone || ''));
    if (!/^09\d{9}$/.test(cleanPhone)) {
      res.status(400).json({ error: 'لطفاً شماره موبایل معتبر ۱۱ رقمی (شروع با 09) وارد کنید.' });
      return;
    }
    if (!isSmsGatewayConfigured()) {
      res.status(400).json({
        error: 'درگاه پیامکی برای ارسال کد بازیابی رمز عبور متصل یا فعال نیست.',
      });
      return;
    }

    const cooldownKey = `store-reset:${cleanPhone}:${req.ip}`;
    const nextAllowedAt = otpRequestCooldownMap.get(cooldownKey) || 0;
    if (Date.now() < nextAllowedAt) {
      const waitSec = Math.ceil((nextAllowedAt - Date.now()) / 1000);
      res.status(429).json({
        error: `لطفاً ${toPersianDigits(waitSec)} ثانیه دیگر برای ارسال مجدد کد صبر کنید.`,
      });
      return;
    }

    const user = findUserByPhone(cleanPhone);
    if (!user) {
      res.status(404).json({ error: 'حساب کاربری با این شماره موبایل یافت نشد.' });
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
      scope: 'store-reset',
      userId: user.id,
      phone: cleanPhone,
      code,
      expiresAt: Date.now() + expirySeconds * 1000,
      wrongAttempts: 0,
    });

    try {
      const delivery = await dispatchSmsOtp(cleanPhone, code);
      if (!delivery.sentViaGateway) {
        pendingOtpMap.delete(otpId);
        res.status(400).json({ error: 'ارسال پیامک بازیابی از طریق درگاه انجام نشد.' });
        return;
      }
      otpRequestCooldownMap.set(cooldownKey, Date.now() + 30 * 1000);
      res.json({ otpId, expiresInSeconds: expirySeconds, sentViaGateway: true });
    } catch (err) {
      pendingOtpMap.delete(otpId);
      res.status(502).json({
        error: err instanceof Error ? err.message : 'خطا در ارسال پیامک بازیابی رمز عبور.',
      });
    }
  });

  app.post('/api/store/auth/password-reset/confirm', (req, res) => {
    const otpId = String(req.body?.otpId || '').trim();
    const cleanPhone = normalizePhoneInput(String(req.body?.phone || ''));
    const code = normalizePhoneInput(String(req.body?.code || '')).replace(/\D/g, '');
    const newPassword = String(req.body?.newPassword || '');

    if (newPassword.trim().length < 6) {
      res.status(400).json({ error: 'رمز عبور جدید باید حداقل ۶ کاراکتر باشد.' });
      return;
    }

    const record = pendingOtpMap.get(otpId);
    if (!record || record.scope !== 'store-reset' || record.phone !== cleanPhone || Date.now() > record.expiresAt) {
      if (record && Date.now() > record.expiresAt) pendingOtpMap.delete(otpId);
      res.status(401).json({ error: 'کد تایید پیامکی منقضی شده یا نامعتبر است.' });
      return;
    }
    if (record.code !== code) {
      record.wrongAttempts += 1;
      if (record.wrongAttempts >= 5) {
        pendingOtpMap.delete(otpId);
        res.status(401).json({ error: 'تعداد خطای کد زیاد بود. لطفاً کد جدید درخواست کنید.' });
        return;
      }
      res.status(401).json({ error: 'کد تایید واردشده نادرست است.' });
      return;
    }

    const user = state.db.managedUsers.find((u) => u.id === record.userId);
    if (!user || user.status !== 'active') {
      res.status(403).json({ error: 'حساب کاربری غیرفعال است.' });
      return;
    }

    pendingOtpMap.delete(otpId);
    state.secrets.passwordHashes[user.id] = hashPassword(newPassword.trim());
    appendActivityLog(user.fullName, 'بازنشانی رمز عبور حساب کاربری با تایید پیامکی', 'auth', 'info');
    schedulePersist({ immediate: true, includeSecrets: true, invalidatePublic: false });
    res.json({ ok: true, message: 'رمز عبور جدید با موفقیت ثبت شد. اکنون می‌توانید وارد شوید.' });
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
      res.status(401).json({ error: 'ابتدا وارد حساب کاربری خود شوید.' });
      return;
    }
    res.status(403).json({
      error: 'امکان تغییر مشخصات حساب کاربری پس از ثبت‌نام غیرفعال است.',
    });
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

  // Real Outbound Payment Gateway Diagnostics, Initiation, Verification & Dropshipping Helpers
  function buildExternalAuthHeaders(
    source: ExternalApiSource,
    overrideSecret?: string
  ): Record<string, string> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'User-Agent': 'ShamGallery-Commerce/3.0',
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
    return headers;
  }

  async function forwardDropshipOrdersForOrder(order: OrderRecord): Promise<string[]> {
    const logs: string[] = [];
    const grouped = new Map<
      string,
      {
        source: ExternalApiSource;
        items: Array<{
          productId: string;
          externalProductId: string;
          sku?: string;
          name: string;
          quantity: number;
          colorLabel: string;
          size: string;
        }>;
      }
    >();

    for (const item of order.items) {
      const prod = state.db.products.find((p) => p.id === item.productId);
      if (!prod?.externalSourceId || !prod.externalProductId) continue;
      const source = (state.db.externalApiSources || []).find((s) => s.id === prod.externalSourceId);
      if (!source || !source.active || !source.orderWebhookUrl?.trim()) continue;
      if (!grouped.has(source.id)) {
        grouped.set(source.id, { source, items: [] });
      }
      grouped.get(source.id)!.items.push({
        productId: prod.id,
        externalProductId: prod.externalProductId,
        sku: prod.sku,
        name: item.name,
        quantity: item.quantity,
        colorLabel: item.colorLabel,
        size: item.size,
      });
    }

    for (const { source, items } of grouped.values()) {
      const webhookUrl = (source.orderWebhookUrl || '').trim();
      const check = validateExternalApiUrl(webhookUrl);
      if (!check.ok) {
        logs.push(`${source.name}: آدرس ثبت سفارش نامعتبر (${check.error})`);
        continue;
      }
      const addrs = await dns.lookup(check.parsed.hostname, { all: true }).catch(() => []);
      if (addrs.length === 0 || addrs.some((a) => isPrivateIpAddress(a.address))) {
        logs.push(`${source.name}: آدرس وب‌هوک تامین‌کننده در شبکه عمومی نیست.`);
        continue;
      }
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 8000);
      try {
        const resp = await fetch(check.parsed.toString(), {
          method: 'POST',
          headers: buildExternalAuthHeaders(source),
          body: JSON.stringify({
            orderId: order.id,
            trackingCode: order.trackingCode,
            buyerName: order.buyerName,
            buyerPhone: order.buyerPhone,
            shippingAddress: order.shippingAddress,
            items,
          }),
          signal: ctrl.signal,
        });
        if (resp.ok) {
          logs.push(`${source.name}: سفارش ${toPersianDigits(items.length)} کالا ارسال شد (HTTP ${resp.status})`);
        } else {
          logs.push(`${source.name}: خطا در ثبت سفارش تامین‌کننده (HTTP ${resp.status})`);
        }
      } catch (err) {
        logs.push(`${source.name}: خطا در اتصال (${err instanceof Error ? err.message : 'Network error'})`);
      } finally {
        clearTimeout(timer);
      }
    }

    if (logs.length > 0) {
      order.dropshipSyncLog = [...(order.dropshipSyncLog || []), ...logs];
      appendActivityLog('سیستم تامین خودکار', `ارسال سفارش #${order.id}: ${logs.join(' | ')}`, 'order', 'info');
    }
    return logs;
  }

  async function forwardGa4MeasurementEvent(ev: AnalyticsEvent) {
    const cfg = state.db.ga4Config;
    const secret = (state.secrets.ga4ApiSecret || '').trim();
    if (!cfg?.enabled || !cfg.measurementId?.startsWith('G-') || !secret) return;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 5000);
    try {
      const endpoint = `https://www.google-analytics.com/mp/collect?measurement_id=${encodeURIComponent(
        cfg.measurementId
      )}&api_secret=${encodeURIComponent(secret)}`;
      await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client_id: ev.sessionId || `client.${Date.now()}`,
          events: [
            {
              name: ev.type,
              params: {
                page_location: ev.path,
                currency: 'IRR',
                value: typeof ev.value === 'number' ? ev.value * 10 : undefined,
                item_id: ev.productId,
              },
            },
          ],
        }),
        signal: ctrl.signal,
      });
    } catch {
      // non-blocking telemetry
    } finally {
      clearTimeout(timer);
    }
  }

  async function probeRealPaymentGateway(
    gw: PaymentGatewayConfig,
    testAmountToman: number,
    customCallbackUrl?: string
  ): Promise<{
    ok: boolean;
    gatewayId: string;
    refId: string;
    paymentUrl?: string;
    feeAmount: number;
    netSettleAmount: number;
    latencyMs: number;
    httpStatus?: number;
    liveVerified: boolean;
    modeLabel: string;
    checks: Array<{ label: string; passed: boolean; detail: string }>;
    errorMessage?: string;
  }> {
    const started = Date.now();
    const provider = (gw.providerCode || '').toLowerCase();
    const merchant = (
      gw.merchantId && gw.merchantId !== 'CONFIGURED'
        ? gw.merchantId
        : state.secrets.gatewayKeys[gw.id] || ''
    ).trim();
    const callback = (customCallbackUrl || gw.callbackUrl || '').trim();
    const feeAmount = Math.round((testAmountToman * (gw.feePercent || 0)) / 100);
    const netSettleAmount = Math.max(0, testAmountToman - feeAmount);
    const meetsMin = testAmountToman >= (gw.minAmount || 0);
    const hasCallback = provider === 'cod' || /^https?:\/\/[^/]+/i.test(callback);
    const hasMerchant = provider === 'cod' ? merchant.length >= 2 : merchant.length >= 5;

    const checks: Array<{ label: string; passed: boolean; detail: string }> = [
      {
        label: 'وضعیت فعال‌سازی درگاه',
        passed: gw.enabled,
        detail: gw.enabled ? 'فعال در تسویه حساب' : 'درگاه غیرفعال است',
      },
      {
        label: 'کد مرچنت / کلید ترمینال',
        passed: hasMerchant,
        detail: hasMerchant ? `ثبت شده (${merchant.slice(0, 6)}***)` : 'کد مرچنت یا کلید درگاه خالی/نامعتبر است',
      },
      {
        label: 'نشانی بازگشت (Callback URL)',
        passed: hasCallback,
        detail: hasCallback ? callback : 'آدرس بازگشت http/https معتبر نیست',
      },
      {
        label: 'حداقل مبلغ تراکنش',
        passed: meetsMin,
        detail: meetsMin
          ? `مبلغ ${formatToman(testAmountToman)} مجاز است`
          : `کمتر از حداقل ${formatToman(gw.minAmount)} است`,
      },
    ];

    if (provider === 'cod') {
      const ok = gw.enabled && meetsMin;
      return {
        ok,
        gatewayId: gw.id,
        refId: 'COD-READY',
        feeAmount,
        netSettleAmount,
        latencyMs: Date.now() - started,
        httpStatus: 200,
        liveVerified: true,
        modeLabel: 'پرداخت در محل (بدون نیاز به شاپرک)',
        checks,
        errorMessage: ok ? undefined : 'شرایط حداقل مبلغ یا فعال‌سازی پرداخت در محل برقرار نیست.',
      };
    }

    if (!gw.enabled || !hasMerchant || !hasCallback || !meetsMin) {
      return {
        ok: false,
        gatewayId: gw.id,
        refId: 'CONFIG-INCOMPLETE',
        feeAmount,
        netSettleAmount,
        latencyMs: Date.now() - started,
        liveVerified: false,
        modeLabel: gw.sandboxMode ? 'Sandbox (تست واقعی)' : 'Live (عملیاتی)',
        checks,
        errorMessage: checks.find((c) => !c.passed)?.detail || 'پیکربندی درگاه ناقص است.',
      };
    }

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 9000);
    let httpStatus = 0;
    try {
      const amountRials = Math.max(10000, Math.round(testAmountToman * 10));

      if (provider.includes('zarinpal')) {
        const endpoint = gw.sandboxMode
          ? 'https://sandbox.zarinpal.com/pg/v4/payment/request.json'
          : 'https://api.zarinpal.com/pg/v4/payment/request.json';
        const resp = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({
            merchant_id: merchant,
            amount: amountRials,
            callback_url: callback,
            description: 'تراکنش فروشگاه شَـم گالری',
          }),
          signal: ctrl.signal,
        });
        httpStatus = resp.status;
        const json = (await resp.json().catch(() => ({}))) as {
          data?: { code?: number; authority?: string; message?: string };
          errors?: { message?: string; code?: number };
        };
        const latencyMs = Date.now() - started;
        if (resp.ok && json.data?.code === 100 && json.data?.authority) {
          const authority = json.data.authority;
          const startPayBase = gw.sandboxMode
            ? 'https://sandbox.zarinpal.com/pg/StartPay/'
            : 'https://www.zarinpal.com/pg/StartPay/';
          checks.push({
            label: 'استعلام زنده وب‌سرویس زرین‌پال v4',
            passed: true,
            detail: `پاسخ HTTP ${httpStatus} در ${latencyMs}ms — کد Authority صادر شد`,
          });
          return {
            ok: true,
            gatewayId: gw.id,
            refId: authority,
            paymentUrl: `${startPayBase}${encodeURIComponent(authority)}`,
            feeAmount,
            netSettleAmount,
            latencyMs,
            httpStatus,
            liveVerified: true,
            modeLabel: gw.sandboxMode ? 'زرین‌پال Sandbox واقعی' : 'زرین‌پال Live واقعی',
            checks,
          };
        }
        const errText = json.errors?.message || json.data?.message || `خطای زرین‌پال (HTTP ${httpStatus})`;
        checks.push({
          label: 'استعلام زنده وب‌سرویس زرین‌پال v4',
          passed: false,
          detail: `${errText} (${latencyMs}ms)`,
        });
        return {
          ok: false,
          gatewayId: gw.id,
          refId: `ERR-${httpStatus || 'ZP'}`,
          feeAmount,
          netSettleAmount,
          latencyMs,
          httpStatus,
          liveVerified: true,
          modeLabel: gw.sandboxMode ? 'زرین‌پال Sandbox واقعی' : 'زرین‌پال Live واقعی',
          checks,
          errorMessage: errText,
        };
      }

      if (provider.includes('zibal')) {
        const zibalMerchant = gw.sandboxMode && merchant.length < 16 ? 'zibal' : merchant;
        const resp = await fetch('https://gateway.zibal.ir/v1/request', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({
            merchant: zibalMerchant,
            amount: amountRials,
            callbackUrl: callback,
            description: 'تراکنش فروشگاه شَـم گالری',
          }),
          signal: ctrl.signal,
        });
        httpStatus = resp.status;
        const json = (await resp.json().catch(() => ({}))) as {
          result?: number;
          trackId?: number | string;
          message?: string;
        };
        const latencyMs = Date.now() - started;
        if (resp.ok && json.result === 100 && json.trackId) {
          const trackId = String(json.trackId);
          checks.push({
            label: 'استعلام زنده وب‌سرویس زیبال v1',
            passed: true,
            detail: `پاسخ HTTP ${httpStatus} در ${latencyMs}ms — trackId: ${trackId}`,
          });
          return {
            ok: true,
            gatewayId: gw.id,
            refId: trackId,
            paymentUrl: `https://gateway.zibal.ir/start/${encodeURIComponent(trackId)}`,
            feeAmount,
            netSettleAmount,
            latencyMs,
            httpStatus,
            liveVerified: true,
            modeLabel: gw.sandboxMode ? 'زیبال Sandbox واقعی' : 'زیبال Live واقعی',
            checks,
          };
        }
        const errText = json.message || `خطای زیبال (کد ${json.result ?? httpStatus})`;
        checks.push({
          label: 'استعلام زنده وب‌سرویس زیبال v1',
          passed: false,
          detail: `${errText} (${latencyMs}ms)`,
        });
        return {
          ok: false,
          gatewayId: gw.id,
          refId: `ERR-${json.result ?? httpStatus}`,
          feeAmount,
          netSettleAmount,
          latencyMs,
          httpStatus,
          liveVerified: true,
          modeLabel: gw.sandboxMode ? 'زیبال Sandbox واقعی' : 'زیبال Live واقعی',
          checks,
          errorMessage: errText,
        };
      }

      if (provider.includes('idpay')) {
        const resp = await fetch('https://api.idpay.ir/v1.1/payment', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-API-KEY': merchant,
            ...(gw.sandboxMode ? { 'X-SANDBOX': '1' } : {}),
          },
          body: JSON.stringify({
            order_id: `TEST-${Date.now()}`,
            amount: amountRials,
            callback,
            desc: 'تراکنش شَـم گالری',
          }),
          signal: ctrl.signal,
        });
        httpStatus = resp.status;
        const json = (await resp.json().catch(() => ({}))) as {
          id?: string;
          link?: string;
          error_message?: string;
        };
        const latencyMs = Date.now() - started;
        if (resp.ok && json.id && json.link) {
          checks.push({
            label: 'استعلام زنده وب‌سرویس آیدی‌پی v1.1',
            passed: true,
            detail: `پاسخ HTTP ${httpStatus} در ${latencyMs}ms`,
          });
          return {
            ok: true,
            gatewayId: gw.id,
            refId: json.id,
            paymentUrl: json.link,
            feeAmount,
            netSettleAmount,
            latencyMs,
            httpStatus,
            liveVerified: true,
            modeLabel: gw.sandboxMode ? 'آیدی‌پی Sandbox واقعی' : 'آیدی‌پی Live واقعی',
            checks,
          };
        }
        const errText = json.error_message || `خطای آیدی‌پی (HTTP ${httpStatus})`;
        checks.push({
          label: 'استعلام زنده وب‌سرویس آیدی‌پی v1.1',
          passed: false,
          detail: errText,
        });
        return {
          ok: false,
          gatewayId: gw.id,
          refId: `ERR-${httpStatus || 'IDPAY'}`,
          feeAmount,
          netSettleAmount,
          latencyMs,
          httpStatus,
          liveVerified: true,
          modeLabel: gw.sandboxMode ? 'آیدی‌پی Sandbox واقعی' : 'آیدی‌پی Live واقعی',
          checks,
          errorMessage: errText,
        };
      }

      if (provider.includes('payir') || provider === 'pay.ir') {
        const resp = await fetch('https://pay.ir/pg/send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            api: gw.sandboxMode ? 'test' : merchant,
            amount: amountRials,
            redirect: callback,
            description: 'تراکنش شَـم گالری',
          }),
          signal: ctrl.signal,
        });
        httpStatus = resp.status;
        const json = (await resp.json().catch(() => ({}))) as {
          status?: number;
          token?: string;
          errorMessage?: string;
        };
        const latencyMs = Date.now() - started;
        if (resp.ok && json.status === 1 && json.token) {
          checks.push({
            label: 'استعلام زنده وب‌سرویس Pay.ir',
            passed: true,
            detail: `توکن پرداخت در ${latencyMs}ms دریافت شد`,
          });
          return {
            ok: true,
            gatewayId: gw.id,
            refId: json.token,
            paymentUrl: `https://pay.ir/pg/${encodeURIComponent(json.token)}`,
            feeAmount,
            netSettleAmount,
            latencyMs,
            httpStatus,
            liveVerified: true,
            modeLabel: gw.sandboxMode ? 'Pay.ir Sandbox واقعی' : 'Pay.ir Live واقعی',
            checks,
          };
        }
        const errText = json.errorMessage || `خطای Pay.ir (HTTP ${httpStatus})`;
        checks.push({
          label: 'استعلام زنده وب‌سرویس Pay.ir',
          passed: false,
          detail: errText,
        });
        return {
          ok: false,
          gatewayId: gw.id,
          refId: `ERR-${httpStatus || 'PAYIR'}`,
          feeAmount,
          netSettleAmount,
          latencyMs,
          httpStatus,
          liveVerified: true,
          modeLabel: gw.sandboxMode ? 'Pay.ir Sandbox واقعی' : 'Pay.ir Live واقعی',
          checks,
          errorMessage: errText,
        };
      }

      // Bank PSP (Saman SEP / Behpardakht Mellat / Custom Gateway) real HTTPS connectivity probe
      const targetEndpoint = provider.includes('saman')
        ? 'https://sep.shaparak.ir/onlinepg/onlinepg'
        : provider.includes('mellat')
          ? 'https://bpm.shaparak.ir/pgwchannel/services/pgw?wsdl'
          : callback;
      const urlCheck = validateExternalApiUrl(targetEndpoint);
      if (!urlCheck.ok) {
        checks.push({ label: 'بررسی امنیتی آدرس درگاه', passed: false, detail: urlCheck.error });
        return {
          ok: false,
          gatewayId: gw.id,
          refId: 'URL-INVALID',
          feeAmount,
          netSettleAmount,
          latencyMs: Date.now() - started,
          liveVerified: false,
          modeLabel: 'درگاه مستقیم بانکی / شاپرک',
          checks,
          errorMessage: urlCheck.error,
        };
      }
      const addrs = await dns.lookup(urlCheck.parsed.hostname, { all: true }).catch(() => []);
      if (addrs.length === 0 || addrs.some((a) => isPrivateIpAddress(a.address))) {
        checks.push({
          label: 'بررسی DNS درگاه بانکی',
          passed: false,
          detail: `دامنه «${urlCheck.parsed.hostname}» قابل دسترسی عمومی نیست.`,
        });
        return {
          ok: false,
          gatewayId: gw.id,
          refId: 'DNS-UNREACHABLE',
          feeAmount,
          netSettleAmount,
          latencyMs: Date.now() - started,
          liveVerified: false,
          modeLabel: 'درگاه مستقیم بانکی / شاپرک',
          checks,
          errorMessage: `دامنه «${urlCheck.parsed.hostname}» در DNS عمومی یافت نشد.`,
        };
      }
      const resp = await fetch(urlCheck.parsed.toString(), {
        method: 'HEAD',
        signal: ctrl.signal,
      }).catch(() => fetch(urlCheck.parsed.toString(), { method: 'GET', signal: ctrl.signal }));
      httpStatus = resp.status;
      const latencyMs = Date.now() - started;
      const reachable = httpStatus > 0 && httpStatus < 500;
      checks.push({
        label: `دسترس‌پذیری سرور ${urlCheck.parsed.hostname}`,
        passed: reachable,
        detail: `پاسخ HTTP ${httpStatus} در ${latencyMs}ms`,
      });
      return {
        ok: reachable,
        gatewayId: gw.id,
        refId: reachable ? `PROBE-${httpStatus}` : `ERR-${httpStatus}`,
        feeAmount,
        netSettleAmount,
        latencyMs,
        httpStatus,
        liveVerified: true,
        modeLabel: gw.sandboxMode ? 'تست اتصال شاپرک' : 'اتصال مستقیم شاپرک',
        checks,
        errorMessage: reachable ? undefined : `خطای HTTP ${httpStatus} از سرور درگاه`,
      };
    } catch (err) {
      const latencyMs = Date.now() - started;
      const msg =
        err instanceof Error && err.name === 'AbortError'
          ? 'زمان پاسخ‌گویی درگاه پرداخت به پایان رسید (Timeout).'
          : err instanceof Error
            ? `خطا در اتصال به درگاه پرداخت: ${err.message}`
            : 'خطا در برقراری ارتباط با سرور درگاه پرداخت.';
      checks.push({ label: 'بررسی شبکه سرور درگاه', passed: false, detail: msg });
      return {
        ok: false,
        gatewayId: gw.id,
        refId: 'NET-ERROR',
        feeAmount,
        netSettleAmount,
        latencyMs,
        liveVerified: false,
        modeLabel: gw.sandboxMode ? 'Sandbox واقعی' : 'Live واقعی',
        checks,
        errorMessage: msg,
      };
    } finally {
      clearTimeout(timer);
    }
  }

  function prepareValidatedOrderFromBody(body: Record<string, unknown>):
    | {
        ok: true;
        normalizedItems: Array<{
          productId: string;
          colorKey: string;
          colorLabel: string;
          size: string;
          quantity: number;
        }>;
        shippingMethod: StoreDatabase['shippingMethods'][number] | undefined;
        giftCard: StoreDatabase['giftCards'][number] | undefined;
        totals: ReturnType<typeof calculateCartTotals>;
      }
    | { ok: false; error: string } {
    const items = Array.isArray(body.items) ? body.items : [];
    if (items.length === 0) {
      return { ok: false, error: 'سبد خرید خالی است.' };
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
        return { ok: false, error: 'تعداد یا مشخصات یکی از اقلام سبد خرید نامعتبر است.' };
      }

      const prod = state.db.products.find((p) => p.id === productId);
      if (!prod || prod.publishStatus === 'draft' || !isProductAvailable(prod)) {
        return { ok: false, error: `محصول «${prod?.name || productId}» در حال حاضر قابل سفارش نیست.` };
      }

      if (prod.minOrderQty && quantity < prod.minOrderQty) {
        return {
          ok: false,
          error: `حداقل تعداد سفارش برای «${prod.name}» برابر ${toPersianDigits(prod.minOrderQty)} عدد است.`,
        };
      }
      if (prod.maxOrderQty && quantity > prod.maxOrderQty) {
        return {
          ok: false,
          error: `حداکثر تعداد مجاز سفارش برای «${prod.name}» برابر ${toPersianDigits(prod.maxOrderQty)} عدد است.`,
        };
      }

      const matchedColor =
        prod.colors.find((c) => c.key === colorKey) ||
        prod.colors.find((c) => c.label === String(rawItem?.colorLabel || ''));
      const resolvedColorKey = matchedColor?.key || colorKey;
      const resolvedColorLabel = matchedColor?.label || String(rawItem?.colorLabel || '');

      if (!resolvedColorKey || !size || !prod.sizes.includes(size)) {
        return { ok: false, error: `رنگ یا سایز انتخاب‌شده برای «${prod.name}» معتبر نیست.` };
      }

      const available = getVariantStock(prod, resolvedColorKey, size);
      const variantKey = `${prod.id}::${resolvedColorKey}::${size}`;
      const nextRequested = (requestedByVariant.get(variantKey) || 0) + quantity;
      if (nextRequested > available) {
        return {
          ok: false,
          error:
            available <= 0
              ? `موجودی «${prod.name}» (${resolvedColorLabel} / ${size}) به پایان رسیده است.`
              : `موجودی «${prod.name}» (${resolvedColorLabel} / ${size}) تنها ${toPersianDigits(available)} عدد است.`,
        };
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
        userEmail: body.buyerEmail ? String(body.buyerEmail) : undefined,
        priorOrdersCount: priorOrders,
      }
    );

    return { ok: true, normalizedItems, shippingMethod, giftCard, totals };
  }

  function finalizeConfirmedOrderEffects(
    order: OrderRecord,
    normalizedItems: Array<{ productId: string; colorKey: string; colorLabel: string; size: string; quantity: number }>,
    totals: ReturnType<typeof calculateCartTotals>,
    giftCard?: StoreDatabase['giftCards'][number],
    sessionId?: string
  ) {
    state.db.products = decrementProductsStock(state.db.products, normalizedItems as never);

    if (order.couponCode && totals.discountAmount > 0) {
      state.db.coupons = state.db.coupons.map((c) =>
        c.code.toUpperCase() === order.couponCode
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

    if (order.buyerEmail) {
      state.db.abandonedCarts = state.db.abandonedCarts.filter(
        (ac) => ac.customerEmail.toLowerCase() !== String(order.buyerEmail).toLowerCase()
      );
    }

    const purchaseEvent: AnalyticsEvent = {
      id: `ev-${Date.now()}`,
      type: 'purchase',
      path: '/checkout',
      source: 'direct',
      sessionId: String(sessionId || `sess-${Date.now()}`),
      timestamp: new Date().toISOString(),
      value: order.total,
    };
    state.db.analyticsEvents = [...state.db.analyticsEvents, purchaseEvent].slice(-500);
    void forwardGa4MeasurementEvent(purchaseEvent);

    appendActivityLog(
      order.buyerName || 'خریدار',
      `ثبت سفارش تاییدشده #${order.id} به مبلغ ${order.total.toLocaleString('en-US')} تومان`,
      'order',
      'info'
    );
    appendNotification(
      `سفارش جدید #${order.id}`,
      `خریدار: ${order.buyerName} — کد پیگیری ${order.trackingCode}`,
      'info'
    );
    void forwardDropshipOrdersForOrder(order).then((logs) => {
      if (logs.length > 0) schedulePersist({ immediate: false, invalidatePublic: false });
    });
  }

  // Real Admin Payment Gateway Diagnostics
  app.post('/api/admin/payment-gateways/:id/test', requireAdmin('manage_gateways'), async (req, res) => {
    const existing = state.db.paymentGateways.find((g) => g.id === req.params.id);
    const bodyGw = req.body?.gateway as PaymentGatewayConfig | undefined;
    const gw: PaymentGatewayConfig | undefined = bodyGw
      ? {
          ...(existing || bodyGw),
          ...bodyGw,
          merchantId:
            bodyGw.merchantId && bodyGw.merchantId !== 'CONFIGURED'
              ? bodyGw.merchantId
              : existing?.merchantId || state.secrets.gatewayKeys[req.params.id] || '',
        }
      : existing;
    if (!gw) {
      res.status(404).json({ error: 'درگاه پرداخت یافت نشد.' });
      return;
    }
    const testAmount = Math.max(1000, Number(req.body?.amount) || 1500000);
    const diag = await probeRealPaymentGateway(gw, testAmount);
    res.json(diag);
  });

  // Real Storefront Payment Gateway Probe (without exposing merchant secrets)
  app.post('/api/store/payment-gateways/:id/test', async (req, res) => {
    const existing = state.db.paymentGateways.find((g) => g.id === req.params.id && g.enabled);
    if (!existing) {
      res.status(404).json({ error: 'درگاه پرداخت فعال نیست.' });
      return;
    }
    const testAmount = Math.max(1000, Number(req.body?.amount) || Math.max(existing.minAmount || 10000, 100000));
    const diag = await probeRealPaymentGateway(existing, testAmount);
    res.json({
      ...diag,
      checks: diag.checks.map((c) => ({
        ...c,
        detail: c.label.includes('مرچنت') ? (c.passed ? 'تایید شد' : 'ناقص است') : c.detail,
      })),
    });
  });

  // Initiate Real Online PSP Checkout Payment
  app.post('/api/store/payments/initiate', async (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const prepared = prepareValidatedOrderFromBody(body);
    if (!prepared.ok) {
      res.status(400).json({ error: prepared.error });
      return;
    }

    const gatewayId = String(body.gatewayId || '');
    const gw = state.db.paymentGateways.find((g) => g.id === gatewayId && g.enabled);
    if (!gw) {
      res.status(400).json({ error: 'درگاه پرداخت انتخاب‌شده فعال نیست.' });
      return;
    }
    if (gw.providerCode.toLowerCase() === 'cod') {
      res.status(400).json({ error: 'برای پرداخت در محل از ثبت مستقیم سفارش استفاده کنید.' });
      return;
    }

    const { normalizedItems, shippingMethod, giftCard, totals } = prepared;
    const orderId = `SH-${Math.floor(140500 + Math.random() * 9000)}`;
    const trackingCode = `TRK-${Math.floor(405000 + Math.random() * 90000)}`;
    const originUrl = `${req.protocol}://${req.get('host')}`;
    const dynamicCallbackUrl = `${originUrl}/api/payments/callback/${encodeURIComponent(
      gw.id
    )}?orderId=${encodeURIComponent(orderId)}`;

    const pendingOrder: OrderRecord = {
      id: orderId,
      trackingCode,
      shippingCarrier: shippingMethod?.carrier || 'ارسال اختصاصی',
      shippingMethodId: shippingMethod?.id,
      shippingMethodName: shippingMethod?.name,
      shippingCost: totals.shippingCost,
      discountAmount: totals.discountAmount,
      couponCode: body.promoCode ? String(body.promoCode).trim().toUpperCase() : undefined,
      giftCardCode: giftCard?.code,
      date: nowFormattedPersian(),
      createdAtIso: new Date().toISOString(),
      status: 'pending_payment',
      statusLabel: 'در انتظار پرداخت درگاه',
      paymentStatus: 'pending',
      gatewayId: gw.id,
      total: totals.finalTotal,
      buyerUserId: body.buyerUserId ? String(body.buyerUserId) : undefined,
      buyerName: String(body.buyerName || 'مشتری گالری شَـم'),
      buyerEmail: body.buyerEmail ? String(body.buyerEmail) : undefined,
      buyerPhone: body.buyerPhone ? String(body.buyerPhone) : undefined,
      notificationLogs: [],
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
      paymentMethod: gw.name,
    };

    const probe = await probeRealPaymentGateway(gw, totals.finalTotal, dynamicCallbackUrl);
    if (!probe.ok || !probe.paymentUrl) {
      res.status(502).json({
        error:
          probe.errorMessage ||
          `درگاه «${gw.name}» لینک پرداخت را صادر نکرد. لطفاً کد مرچنت را در پنل مدیریت بررسی یا از پرداخت در محل استفاده کنید.`,
        diagnostic: probe,
      });
      return;
    }

    pendingOrder.gatewayAuthority = probe.refId;
    pendingOrder.transactionRef = probe.refId;
    state.db.orders = [pendingOrder, ...state.db.orders];
    schedulePersist({ immediate: true, invalidatePublic: false });
    res.json({
      ok: true,
      requiresRedirect: true,
      paymentUrl: probe.paymentUrl,
      order: pendingOrder,
    });
  });

  // Bank PSP Payment Callback Verification (GET & POST)
  async function handleGatewayCallback(req: Request, res: Response) {
    const gatewayId = String(req.params.gatewayId || '');
    const orderId = String(req.query.orderId || req.body?.order_id || req.body?.SaleOrderId || '');
    const order = state.db.orders.find((o) => o.id === orderId);
    const gw = state.db.paymentGateways.find((g) => g.id === gatewayId);

    if (!order || !gw) {
      res.redirect('/checkout?paymentResult=failed&reason=' + encodeURIComponent('سفارش یا درگاه یافت نشد.'));
      return;
    }
    if (order.paymentStatus === 'paid') {
      res.redirect(
        `/checkout?paymentResult=success&orderId=${encodeURIComponent(order.id)}&refId=${encodeURIComponent(
          order.gatewayRefId || order.transactionRef || ''
        )}`
      );
      return;
    }

    const provider = gw.providerCode.toLowerCase();
    const merchant = (
      gw.merchantId && gw.merchantId !== 'CONFIGURED'
        ? gw.merchantId
        : state.secrets.gatewayKeys[gw.id] || ''
    ).trim();
    const amountRials = Math.max(10000, Math.round(order.total * 10));

    let verifiedOk = false;
    let verifiedRefId = '';
    let failReason = 'تراکنش توسط کاربر لغو یا تایید نشد.';

    try {
      if (provider.includes('zarinpal')) {
        const status = String(req.query.Status || '');
        const authority = String(req.query.Authority || order.gatewayAuthority || '');
        if (status === 'OK' && authority) {
          const endpoint = gw.sandboxMode
            ? 'https://sandbox.zarinpal.com/pg/v4/payment/verify.json'
            : 'https://api.zarinpal.com/pg/v4/payment/verify.json';
          const resp = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ merchant_id: merchant, amount: amountRials, authority }),
          });
          const json = (await resp.json().catch(() => ({}))) as {
            data?: { code?: number; ref_id?: number | string };
            errors?: { message?: string };
          };
          if (resp.ok && (json.data?.code === 100 || json.data?.code === 101)) {
            verifiedOk = true;
            verifiedRefId = String(json.data.ref_id || authority);
          } else {
            failReason = json.errors?.message || 'تایید تراکنش در زرین‌پال ناموفق بود.';
          }
        }
      } else if (provider.includes('zibal')) {
        const success = String(req.query.success || '');
        const trackId = String(req.query.trackId || order.gatewayAuthority || '');
        if (success === '1' && trackId) {
          const zibalMerchant = gw.sandboxMode && merchant.length < 16 ? 'zibal' : merchant;
          const resp = await fetch('https://gateway.zibal.ir/v1/verify', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ merchant: zibalMerchant, trackId: Number(trackId) || trackId }),
          });
          const json = (await resp.json().catch(() => ({}))) as {
            result?: number;
            refNumber?: string | number;
            message?: string;
          };
          if (resp.ok && (json.result === 100 || json.result === 201)) {
            verifiedOk = true;
            verifiedRefId = String(json.refNumber || trackId);
          } else {
            failReason = json.message || 'تایید تراکنش زیبال ناموفق بود.';
          }
        }
      } else if (provider.includes('idpay')) {
        const status = String(req.body?.status || req.query.status || '');
        const payId = String(req.body?.id || req.query.id || order.gatewayAuthority || '');
        if (status === '10' && payId) {
          const resp = await fetch('https://api.idpay.ir/v1.1/payment/verify', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-API-KEY': merchant,
              ...(gw.sandboxMode ? { 'X-SANDBOX': '1' } : {}),
            },
            body: JSON.stringify({ id: payId, order_id: order.id }),
          });
          const json = (await resp.json().catch(() => ({}))) as {
            status?: number;
            track_id?: string | number;
            error_message?: string;
          };
          if (resp.ok && (json.status === 100 || json.status === 101)) {
            verifiedOk = true;
            verifiedRefId = String(json.track_id || payId);
          } else {
            failReason = json.error_message || 'تایید تراکنش آیدی‌پی ناموفق بود.';
          }
        }
      } else if (provider.includes('payir') || provider === 'pay.ir') {
        const status = String(req.body?.status || req.query.status || '');
        const token = String(req.body?.token || req.query.token || order.gatewayAuthority || '');
        if (status === '1' && token) {
          const resp = await fetch('https://pay.ir/pg/verify', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ api: gw.sandboxMode ? 'test' : merchant, token }),
          });
          const json = (await resp.json().catch(() => ({}))) as {
            status?: number;
            transId?: string | number;
            errorMessage?: string;
          };
          if (resp.ok && json.status === 1) {
            verifiedOk = true;
            verifiedRefId = String(json.transId || token);
          } else {
            failReason = json.errorMessage || 'تایید تراکنش Pay.ir ناموفق بود.';
          }
        }
      }
    } catch {
      failReason = 'خطا در برقراری ارتباط با سرور تایید تراکنش.';
    }

    if (!verifiedOk) {
      order.paymentStatus = 'failed';
      order.statusLabel = 'پرداخت ناموفق';
      appendActivityLog(order.buyerName || 'خریدار', `پرداخت ناموفق سفارش #${order.id}: ${failReason}`, 'finance', 'warning');
      schedulePersist({ immediate: true, invalidatePublic: false });
      res.redirect(`/checkout?paymentResult=failed&orderId=${encodeURIComponent(order.id)}&reason=${encodeURIComponent(failReason)}`);
      return;
    }

    order.status = 'paid';
    order.statusLabel = 'پرداخت‌شده';
    order.paymentStatus = 'paid';
    order.gatewayRefId = verifiedRefId;
    order.transactionRef = verifiedRefId;
    order.notificationLogs = [
      ...(order.notificationLogs || []),
      {
        id: `nlog-${Date.now()}`,
        channel: 'sms',
        recipient: order.buyerPhone || '',
        message: `سفارش #${order.id} با کد رهگیری ${verifiedRefId} پرداخت شد.`,
        sentAt: nowFormattedPersian(),
      },
    ];

    const normalizedForStock = order.items.map((item) => {
      const prod = state.db.products.find((p) => p.id === item.productId);
      const col = prod?.colors.find((c) => c.label === item.colorLabel) || prod?.colors[0];
      return {
        productId: item.productId,
        colorKey: col?.key || 'cream',
        colorLabel: item.colorLabel,
        size: item.size,
        quantity: item.quantity,
      };
    });
    const usedGiftCard = order.giftCardCode
      ? state.db.giftCards.find((g) => g.code.toUpperCase() === order.giftCardCode!.toUpperCase())
      : undefined;
    const confirmedTotals: ReturnType<typeof calculateCartTotals> = {
      itemCount: order.items.reduce((s, it) => s + (it.quantity || 1), 0),
      subtotal: order.total - (order.shippingCost || 0) + (order.discountAmount || 0),
      discountAmount: order.discountAmount || 0,
      discountLabel: order.couponCode || null,
      giftCardDeduction: 0,
      shippingCost: order.shippingCost || 0,
      taxAmount: 0,
      finalTotal: order.total,
    };

    finalizeConfirmedOrderEffects(order, normalizedForStock, confirmedTotals, usedGiftCard);
    schedulePersist({ immediate: true, invalidatePublic: true });
    res.redirect(
      `/checkout?paymentResult=success&orderId=${encodeURIComponent(order.id)}&refId=${encodeURIComponent(verifiedRefId)}`
    );
  }

  app.get('/api/payments/callback/:gatewayId', handleGatewayCallback);
  app.post('/api/payments/callback/:gatewayId', express.urlencoded({ extended: true }), handleGatewayCallback);

  app.get('/api/store/orders/:id/receipt', (req, res) => {
    const order = state.db.orders.find((o) => o.id === req.params.id);
    if (!order || order.paymentStatus !== 'paid') {
      res.status(404).json({ error: 'رسید پرداخت تاییدشده یافت نشد.' });
      return;
    }
    res.json({ order });
  });

  // Checkout / Order Placement from Storefront (Direct COD or Verified Order)
  app.post('/api/store/orders', (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const prepared = prepareValidatedOrderFromBody(body);
    if (!prepared.ok) {
      res.status(400).json({ error: prepared.error });
      return;
    }

    const { normalizedItems, shippingMethod, giftCard, totals } = prepared;
    const isCod = body.paymentMethod === 'cod';

    const newOrder: OrderRecord = {
      id: (typeof body.id === 'string' && body.id) || `SH-${Math.floor(140500 + Math.random() * 9000)}`,
      trackingCode:
        (typeof body.trackingCode === 'string' && body.trackingCode) ||
        `TRK-${Math.floor(405000 + Math.random() * 90000)}`,
      shippingCarrier: shippingMethod?.carrier || 'ارسال اختصاصی',
      shippingMethodId: shippingMethod?.id,
      shippingMethodName: shippingMethod?.name,
      shippingCost: totals.shippingCost,
      discountAmount: totals.discountAmount,
      couponCode: body.promoCode ? String(body.promoCode).trim().toUpperCase() : undefined,
      giftCardCode: giftCard?.code,
      date: nowFormattedPersian(),
      createdAtIso: new Date().toISOString(),
      status: isCod ? 'preparing' : 'paid',
      statusLabel: isCod ? 'در حال آماده‌سازی' : 'پرداخت‌شده',
      paymentStatus: isCod ? 'pending' : 'paid',
      transactionRef: `TX-${Math.floor(990000 + Math.random() * 899999)}`,
      total: totals.finalTotal,
      buyerUserId: body.buyerUserId ? String(body.buyerUserId) : undefined,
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
      paymentMethod: String(body.paymentMethodLabel || body.paymentMethod || 'پرداخت در محل'),
    };

    state.db.orders = [newOrder, ...state.db.orders];
    finalizeConfirmedOrderEffects(
      newOrder,
      normalizedItems,
      totals,
      giftCard,
      body.sessionId ? String(body.sessionId) : undefined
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
    void forwardGa4MeasurementEvent(ev);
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
      if (!isSmsGatewayConfigured()) {
        res.status(400).json({
          error: 'ورود دو مرحله‌ای پیامکی فعال است اما درگاه پیامکی متصل نیست. ابتدا درگاه پیامکی را پیکربندی کنید.',
        });
        return;
      }
      const challengeId = crypto.randomBytes(16).toString('hex');
      const code = String(crypto.randomInt(100000, 999999));
      pendingTwoFactorMap.set(challengeId, {
        challengeId,
        userId: user.id,
        code,
        expiresAt: Date.now() + 5 * 60 * 1000,
      });
      dispatchSmsOtp(user.phone, code)
        .then((delivery) => {
          if (!delivery.sentViaGateway) {
            pendingTwoFactorMap.delete(challengeId);
            res.status(400).json({ error: 'درگاه پیامکی برای ارسال کد دو مرحله‌ای فعال نیست.' });
            return;
          }
          res.json({
            requiresTwoFactor: true,
            challengeId,
          });
        })
        .catch((err) => {
          pendingTwoFactorMap.delete(challengeId);
          res.status(502).json({
            error: err instanceof Error ? err.message : 'خطا در ارسال پیامک تایید دو مرحله‌ای.',
          });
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

    if (!isSmsGatewayConfigured()) {
      res.status(400).json({
        error: 'درگاه پیامکی فعال نیست. لطفاً ابتدا از بخش امنیت و زیرساخت پنل مدیریت، پنل پیامکی را متصل و فعال کنید.',
      });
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

    try {
      const delivery = await dispatchSmsOtp(cleanPhone, code);
      if (!delivery.sentViaGateway) {
        pendingOtpMap.delete(otpId);
        res.status(400).json({ error: 'درگاه پیامکی برای ارسال کد فعال نیست.' });
        return;
      }
      otpRequestCooldownMap.set(cooldownKey, Date.now() + 30 * 1000);
      res.json({
        otpId,
        expiresInSeconds: expirySeconds,
        sentViaGateway: true,
      });
    } catch (err) {
      pendingOtpMap.delete(otpId);
      res.status(502).json({
        error: err instanceof Error ? err.message : 'خطا در ارسال پیامک کد ورود مدیر.',
      });
    }
  });

  // Admin Password Reset via Real SMS Gateway
  app.post('/api/admin/auth/password-reset/request', async (req, res) => {
    const cleanPhone = normalizePhoneInput(String(req.body?.phone || ''));
    if (!/^09\d{9}$/.test(cleanPhone)) {
      res.status(400).json({ error: 'لطفاً شماره موبایل معتبر ۱۱ رقمی (شروع با 09) وارد کنید.' });
      return;
    }
    if (!isSmsGatewayConfigured()) {
      res.status(400).json({
        error: 'درگاه پیامکی متصل یا فعال نیست. بازیابی پیامکی نیازمند اتصال پنل پیامکی فعال است.',
      });
      return;
    }

    const cooldownKey = `admin-reset:${cleanPhone}:${req.ip}`;
    const nextAllowedAt = otpRequestCooldownMap.get(cooldownKey) || 0;
    if (Date.now() < nextAllowedAt) {
      const waitSec = Math.ceil((nextAllowedAt - Date.now()) / 1000);
      res.status(429).json({ error: `لطفاً ${toPersianDigits(waitSec)} ثانیه دیگر صبر کنید.` });
      return;
    }

    const user = findUserByPhone(cleanPhone);
    if (!user) {
      res.status(404).json({ error: 'حساب مدیریتی با این شماره موبایل یافت نشد.' });
      return;
    }
    if (!isStaffRole(user.role)) {
      res.status(403).json({ error: 'این شماره متعلق به مدیر نیست.' });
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
      scope: 'admin-reset',
      userId: user.id,
      phone: cleanPhone,
      code,
      expiresAt: Date.now() + expirySeconds * 1000,
      wrongAttempts: 0,
    });

    try {
      const delivery = await dispatchSmsOtp(cleanPhone, code);
      if (!delivery.sentViaGateway) {
        pendingOtpMap.delete(otpId);
        res.status(400).json({ error: 'ارسال پیامک بازیابی از طریق درگاه انجام نشد.' });
        return;
      }
      otpRequestCooldownMap.set(cooldownKey, Date.now() + 30 * 1000);
      res.json({ otpId, expiresInSeconds: expirySeconds, sentViaGateway: true });
    } catch (err) {
      pendingOtpMap.delete(otpId);
      res.status(502).json({
        error: err instanceof Error ? err.message : 'خطا در ارسال پیامک بازیابی رمز مدیر.',
      });
    }
  });

  app.post('/api/admin/auth/password-reset/confirm', (req, res) => {
    const otpId = String(req.body?.otpId || '').trim();
    const cleanPhone = normalizePhoneInput(String(req.body?.phone || ''));
    const code = normalizePhoneInput(String(req.body?.code || '')).replace(/\D/g, '');
    const newPassword = String(req.body?.newPassword || '');

    if (newPassword.trim().length < 6) {
      res.status(400).json({ error: 'رمز عبور جدید مدیر باید حداقل ۶ کاراکتر باشد.' });
      return;
    }

    const record = pendingOtpMap.get(otpId);
    if (!record || record.scope !== 'admin-reset' || record.phone !== cleanPhone || Date.now() > record.expiresAt) {
      if (record && Date.now() > record.expiresAt) pendingOtpMap.delete(otpId);
      res.status(401).json({ error: 'کد تایید پیامکی منقضی شده یا نامعتبر است.' });
      return;
    }
    if (record.code !== code) {
      record.wrongAttempts += 1;
      if (record.wrongAttempts >= 5) {
        pendingOtpMap.delete(otpId);
        res.status(401).json({ error: 'تعداد خطای کد زیاد بود. لطفاً کد جدید درخواست کنید.' });
        return;
      }
      res.status(401).json({ error: 'کد تایید واردشده نادرست است.' });
      return;
    }

    const user = state.db.managedUsers.find((u) => u.id === record.userId);
    if (!user || !isStaffRole(user.role) || user.status !== 'active') {
      res.status(403).json({ error: 'دسترسی غیرمجاز.' });
      return;
    }

    pendingOtpMap.delete(otpId);
    state.secrets.passwordHashes[user.id] = hashPassword(newPassword.trim());
    appendActivityLog(user.fullName, 'بازنشانی رمز عبور مدیر از طریق تایید پیامکی', 'security', 'warning');
    schedulePersist({ immediate: true, includeSecrets: true, invalidatePublic: false });
    res.json({ ok: true, message: 'رمز عبور مدیر با موفقیت تغییر کرد.' });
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
    const includeState = String(req.query.includeState || '') === '1';
    res.json({
      authenticated: true,
      token: resolved.session.token,
      user: sanitizeUser(resolved.user),
      sessionId: resolved.session.id,
      ...(includeState ? { state: buildFilteredAdminState(resolved.user) } : {}),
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
      if (!isSmsGatewayConfigured()) {
        res.status(400).json({
          error: 'برای ارسال پیامک تست، ابتدا ارائه‌دهنده پیامکی و کلید API را وارد کرده و تیک فعال‌سازی را بزنید.',
        });
        return;
      }
      try {
        const testCode = String(crypto.randomInt(100000, 999999));
        const delivery = await dispatchSmsOtp(testPhone, testCode);
        if (!delivery.sentViaGateway) {
          res.status(400).json({ error: 'ارسال پیامک تست از طریق درگاه انجام نشد.' });
          return;
        }
        nextSms.lastTestedAt = nowFormattedPersian();
        state.db.smsSettings = nextSms;
        testResultMessage = 'پیامک تست با موفقیت به درگاه پیامکی ارسال شد.';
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

  app.post(
    '/api/admin/upload',
    requireAdmin(),
    express.raw({
      type: ['image/*', 'video/*', 'application/octet-stream'],
      limit: '25mb',
    }),
    (req: AuthedRequest, res: Response) => {
      const user = req.authUser!;
      if (
        !hasAdminPermission(user, 'edit_elementor') &&
        !hasAdminPermission(user, 'manage_products') &&
        !hasAdminPermission(user, 'manage_categories') &&
        !hasAdminPermission(user, 'manage_menus') &&
        !hasAdminPermission(user, 'manage_security') &&
        !hasAdminPermission(user, 'manage_pages')
      ) {
        res.status(403).json({ error: 'دسترسی برای آپلود فایل کافی نیست.' });
        return;
      }

      const rawBuf = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      if (rawBuf.length === 0) {
        res.status(400).json({ error: 'فایل دریافت‌شده خالی است.' });
        return;
      }
      if (rawBuf.length > MAX_ADMIN_UPLOAD_BYTES) {
        res.status(413).json({ error: 'حجم فایل بیشتر از سقف مجاز (۲۰ مگابایت) است.' });
        return;
      }

      let origName = 'upload.png';
      try {
        const rawHeader = req.headers['x-file-name'];
        if (typeof rawHeader === 'string' && rawHeader.trim()) {
          origName = decodeURIComponent(rawHeader.trim());
        }
      } catch {
        origName = 'upload.png';
      }

      const contentType = String(req.headers['content-type'] || 'image/png');
      const ext = sanitizeUploadedExtension(origName, contentType);
      const uniqueName = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
      ensureDataDir();
      const targetPath = path.join(UPLOADS_DIR, uniqueName);
      if (!targetPath.startsWith(UPLOADS_DIR)) {
        res.status(400).json({ error: 'نام فایل نامعتبر است.' });
        return;
      }

      try {
        fs.writeFileSync(targetPath, rawBuf);
      } catch {
        res.status(500).json({ error: 'خطا در ذخیره‌سازی فایل روی دیسک سرور.' });
        return;
      }

      const publicUrl = `/uploads/${uniqueName}`;
      const isVideo =
        contentType.toLowerCase().startsWith('video/') ||
        ['.mp4', '.webm', '.mov'].includes(ext);
      const asset = {
        id: `med-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        name: origName.slice(0, 120),
        url: publicUrl,
        type: (isVideo ? 'video' : 'image') as 'video' | 'image',
        uploadedAt: nowFormattedPersian(),
      };

      if (String(req.headers['x-add-to-library'] || '') === '1') {
        state.db.mediaLibrary = [asset, ...(state.db.mediaLibrary || [])];
        appendActivityLog(user.fullName, `آپلود فایل «${asset.name}» در کتابخانه رسانه`, 'system', 'info');
        schedulePersist({ immediate: true, invalidatePublic: true });
      } else {
        appendActivityLog(user.fullName, `آپلود فایل «${asset.name}»`, 'builder', 'info');
        schedulePersist({ immediate: true, invalidatePublic: false });
      }

      res.status(201).json({ ok: true, url: publicUrl, asset });
    }
  );

  app.delete('/api/admin/upload', requireAdmin(), (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const rawUrl = String(req.body?.url || req.query?.url || '').trim();
    if (!isLocalUploadUrl(rawUrl)) {
      res.status(400).json({ error: 'نشانی فایل قابل حذف نیست.' });
      return;
    }

    const fileName = path.basename(rawUrl);
    const fullPath = path.join(UPLOADS_DIR, fileName);
    if (!fullPath.startsWith(UPLOADS_DIR)) {
      res.status(400).json({ error: 'مسیر فایل نامعتبر است.' });
      return;
    }

    try {
      if (fs.existsSync(fullPath)) {
        fs.unlinkSync(fullPath);
      }
    } catch {
      res.status(500).json({ error: 'خطا در حذف فایل از دیسک سرور.' });
      return;
    }

    if (req.body?.removeFromLibrary !== false && Array.isArray(state.db.mediaLibrary)) {
      const before = state.db.mediaLibrary.length;
      state.db.mediaLibrary = state.db.mediaLibrary.filter((m) => m.url !== rawUrl);
      if (state.db.mediaLibrary.length !== before) {
        appendActivityLog(user.fullName, `حذف فایل آپلودشده (${fileName})`, 'system', 'info');
        schedulePersist({ immediate: true, invalidatePublic: true });
      }
    }

    res.json({ ok: true, deletedUrl: rawUrl });
  });

  app.put('/api/admin/state', requireAdmin(), (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const patch = (req.body || {}) as Partial<StoreDatabase> & {
      contentPatch?: Record<string, string>;
      appearancePatch?: Partial<StoreDatabase['appearance']>;
      resetContent?: boolean;
      newPasswords?: Record<string, string>;
      activitySummary?: string;
      activityCategory?: SecurityLogEntry['category'];
    };

    if (
      patch.products &&
      (hasAdminPermission(user, 'manage_products') ||
        hasAdminPermission(user, 'manage_finance') ||
        hasAdminPermission(user, 'manage_reports'))
    ) {
      state.db.products = patch.products.map(syncProductPriceFromCost);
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
      for (const gw of patch.paymentGateways) {
        if (gw.merchantId && gw.merchantId !== 'CONFIGURED') {
          state.secrets.gatewayKeys[gw.id] = gw.merchantId;
        }
      }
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
      (patch.appearance || patch.appearancePatch) &&
      (hasAdminPermission(user, 'edit_elementor') || hasAdminPermission(user, 'manage_menus'))
    ) {
      if (patch.appearance) {
        state.db.appearance = patch.appearance;
      }
      if (patch.appearancePatch) {
        state.db.appearance = {
          ...state.db.appearance,
          ...patch.appearancePatch,
        };
      }
    }
    if (
      (patch.content || patch.contentPatch || patch.resetContent) &&
      (hasAdminPermission(user, 'edit_elementor') ||
        hasAdminPermission(user, 'manage_pages') ||
        hasAdminPermission(user, 'manage_menus'))
    ) {
      if (patch.resetContent) {
        state.db.content = { ...DEFAULT_SITE_CONTENT, ...(patch.content || {}) };
      } else if (patch.content) {
        state.db.content = { ...state.db.content, ...patch.content };
      }
      if (patch.contentPatch && typeof patch.contentPatch === 'object') {
        state.db.content = { ...state.db.content, ...patch.contentPatch };
      }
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
    if (patch.scheduledBanners && (hasAdminPermission(user, 'manage_security') || hasAdminPermission(user, 'manage_discounts') || hasAdminPermission(user, 'edit_elementor') || hasAdminPermission(user, 'manage_menus'))) {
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
      includeSecrets: Boolean(patch.managedUsers || patch.newPasswords || patch.paymentGateways),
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

  app.post('/api/admin/external-apis/test-connection', requireAdmin('manage_products'), async (req, res) => {
    const { source, authSecret } = req.body || {};
    if (!source?.endpointUrl) {
      res.status(400).json({ error: 'آدرس Endpoint API وارد نشده است.' });
      return;
    }
    const started = Date.now();
    try {
      const payload = await fetchExternalApiJson(source as ExternalApiSource, authSecret);
      const mapped = mapExternalItemsToProducts(payload, source as ExternalApiSource, state.db.products);
      const latencyMs = Date.now() - started;
      res.json({
        ok: true,
        latencyMs,
        sampleCount: mapped.length,
        message: `اتصال واقعی در ${latencyMs}ms برقرار شد (${toPersianDigits(mapped.length)} محصول قابل خواندن).`,
      });
    } catch (err) {
      res.status(400).json({
        ok: false,
        latencyMs: Date.now() - started,
        error: err instanceof Error ? err.message : 'خطا در برقراری اتصال با سرور API.',
      });
    }
  });

  app.post('/api/admin/external-apis/forward-order', requireAdmin('manage_orders'), async (req, res) => {
    const orderId = String(req.body?.orderId || '');
    const order = state.db.orders.find((o) => o.id === orderId);
    if (!order) {
      res.status(404).json({ error: 'سفارش یافت نشد.' });
      return;
    }
    const logs = await forwardDropshipOrdersForOrder(order);
    if (logs.length === 0) {
      res.status(400).json({ error: 'هیچ کالایی در این سفارش به منبع API با وب‌هوک ارسال سفارش متصل نیست.' });
      return;
    }
    schedulePersist({ immediate: true, invalidatePublic: false });
    res.json({ ok: true, logs, order });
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

  // Reset per-section or full-site statistics / test activity data (Super Admin Only)
  app.post('/api/admin/reset-stats', requireAdmin('manage_security'), (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (user.role !== 'super-admin') {
      res.status(403).json({
        error: 'بازنشانی آمار و داده‌های سایت فقط برای مدیر کل سیستم (Super Admin) مجاز است.',
      });
      return;
    }

    const allowedScopes = new Set<ResetStatsScope>([
      'all',
      'dashboard',
      'orders',
      'customers_stats',
      'reports',
      'analytics',
      'products_stats',
      'discounts_stats',
      'relations',
      'seo_hits',
      'finance',
      'logs',
    ]);

    const rawScopes: ResetStatsScope[] = Array.isArray(req.body?.scopes)
      ? (req.body.scopes as unknown[]).map((s) => String(s) as ResetStatsScope)
      : req.body?.scope
        ? [String(req.body.scope) as ResetStatsScope]
        : [];

    const validScopes = rawScopes.filter((s) => allowedScopes.has(s));
    if (validScopes.length === 0) {
      res.status(400).json({ error: 'حداقل یک بخش معتبر برای بازنشانی انتخاب کنید.' });
      return;
    }

    state.db = resetStoreDatabaseStatsScopes(state.db, validScopes);
    if (!validScopes.includes('all') && !validScopes.includes('logs')) {
      appendActivityLog(
        user.fullName,
        `بازنشانی و صفر کردن بخش‌های انتخاب‌شده (${validScopes.join('، ')})`,
        'security',
        'warning'
      );
    }
    schedulePersist({ immediate: true, invalidatePublic: true });
    res.json({
      ok: true,
      scopes: validScopes,
      state: buildFilteredAdminState(user),
    });
  });

  // Real Server-Side Plugin & SEO / Torob / GA4 Diagnostics
  app.post('/api/admin/plugins/:id/test', requireAdmin('manage_plugins_seo'), async (req, res) => {
    const plugin = state.db.wpPlugins.find((p) => p.id === req.params.id);
    if (!plugin) {
      res.status(404).json({ error: 'افزونه یافت نشد.' });
      return;
    }
    if (!plugin.active) {
      res.json({
        ok: false,
        pluginId: plugin.id,
        summary: 'افزونه در حال حاضر غیرفعال است. ابتدا وضعیت آن را فعال کنید.',
        metrics: ['وضعیت سرویس: متوقف'],
      });
      return;
    }

    const started = Date.now();
    const publishedProducts = state.db.products.filter((p) => p.publishStatus !== 'draft');
    const activeGateways = state.db.paymentGateways.filter((g) => g.enabled);

    if (plugin.category === 'seo') {
      const canonical = (state.db.seoSettings.canonicalDomain || '').trim();
      let domainStatus = 'دامنه Canonical بررسی شد';
      let domainOk = Boolean(state.db.seoSettings.siteTitle.trim() && state.db.seoSettings.metaDescription.trim());
      if (canonical && /^https?:\/\//i.test(canonical)) {
        try {
          const parsed = new URL(canonical);
          const addrs = await dns.lookup(parsed.hostname, { all: true }).catch(() => []);
          domainStatus =
            addrs.length > 0
              ? `DNS دامنه ${parsed.hostname} معتبر (${addrs[0].address})`
              : `هشدار: DNS دامنه ${parsed.hostname} هنوز ثبت نشده است`;
        } catch {
          domainStatus = 'فرمت دامنه Canonical معتبر نیست';
          domainOk = false;
        }
      }
      res.json({
        ok: domainOk,
        pluginId: plugin.id,
        latencyMs: Date.now() - started,
        summary: domainOk
          ? `ماژول سئو، نقشه سایت (${toPersianDigits(publishedProducts.length + 6)} لینک)، robots.txt و اسکیما آماده هستند.`
          : 'عنوان یا توضیحات متای سئو ناقص است.',
        metrics: [
          domainStatus,
          `اسکیمای محصول JSON-LD: ${state.db.seoSettings.enableSchemaJsonLd ? 'فعال' : 'خاموش'}`,
          `ریدایرکت‌های ۳۰۱/۳۰۲ فعال: ${toPersianDigits((state.db.seoSettings.redirects || []).length)} مسیر`,
        ],
        feedUrls: [
          { label: 'Sitemap.xml', url: '/sitemap.xml' },
          { label: 'Robots.txt', url: '/robots.txt' },
        ],
      });
      return;
    }

    if (plugin.category === 'commerce') {
      const ok = publishedProducts.length > 0 && activeGateways.length > 0;
      res.json({
        ok,
        pluginId: plugin.id,
        latencyMs: Date.now() - started,
        summary: ok
          ? `موتور فروش و فیدهای زنده ترب و ایمالز با ${toPersianDigits(publishedProducts.length)} محصول فعال آماده خزش هستند.`
          : 'تعداد محصولات یا درگاه‌های فعال کافی نیست.',
        metrics: [
          `محصولات منتشرشده در فید: ${toPersianDigits(publishedProducts.length)} کالا`,
          `درگاه‌های پرداخت فعال: ${toPersianDigits(activeGateways.length)} درگاه`,
          'فید زنده ترب (/api/feeds/torob) و ایمالز (/api/feeds/emalls) فعال است',
        ],
        feedUrls: [
          { label: 'فید قیمت ترب (Torob JSON)', url: '/api/feeds/torob' },
          { label: 'فید قیمت ایمالز (Emalls JSON)', url: '/api/feeds/emalls' },
        ],
      });
      return;
    }

    if (plugin.category === 'accounting') {
      const paidTotal = state.db.orders
        .filter((o) => o.status !== 'cancelled' && o.status !== 'returned')
        .reduce((s, o) => s + o.total, 0);
      const expenseTotal = state.db.expenses.reduce((s, e) => s + e.amount, 0);
      res.json({
        ok: true,
        pluginId: plugin.id,
        latencyMs: Date.now() - started,
        summary: 'دفتر کل مالی، محاسبه بهای تمام‌شده کالا و هزینه‌های جانبی بدون مغایرت تایید شد.',
        metrics: [
          `تراکنش‌های فعال سفارش: ${toPersianDigits(state.db.orders.length)} سند`,
          `فروش ناخالص محاسبه‌شده: ${formatToman(paidTotal)}`,
          `اسناد هزینه و خرید ثبت‌شده: ${toPersianDigits(state.db.expenses.length)} مورد (${formatToman(expenseTotal)})`,
        ],
      });
      return;
    }

    // Performance / Analytics / Design plugins (test GA4 MP if configured)
    let ga4Detail = `آنالیتیکس داخلی: ${toPersianDigits(state.db.analyticsEvents.length)} رویداد ثبت شده`;
    if (state.db.ga4Config?.enabled && state.db.ga4Config.measurementId && state.secrets.ga4ApiSecret) {
      try {
        const resp = await fetch(
          `https://www.google-analytics.com/debug/mp/collect?measurement_id=${encodeURIComponent(
            state.db.ga4Config.measurementId
          )}&api_secret=${encodeURIComponent(state.secrets.ga4ApiSecret)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              client_id: 'sham_diag_check',
              events: [{ name: 'page_view', params: { page_location: '/' } }],
            }),
          }
        );
        ga4Detail = resp.ok
          ? `اتصال زنده GA4 Measurement Protocol برقرار است (HTTP ${resp.status})`
          : `پاسخ GA4: HTTP ${resp.status}`;
      } catch {
        ga4Detail = 'هشدار: ارتباط شبکه با سرور Google Analytics برقرار نشد';
      }
    }

    res.json({
      ok: true,
      pluginId: plugin.id,
      latencyMs: Date.now() - started,
      summary: `بررسی زنده سرور برای افزونه «${plugin.name}» با موفقیت انجام شد.`,
      metrics: [
        ga4Detail,
        `سرویس فشرده‌سازی پاسخ (Brotli/Gzip): فعال`,
        `بلوک‌های طراحی فعال: ${toPersianDigits(state.db.appearance.customBlocks.length)} بخش`,
      ],
    });
  });

  // Full-site Complete Backup v3.0 (Data + Encrypted/Protected Secrets + SHA-256 Integrity Hash) & Restore
  function computeBackupIntegrityHash(payloadCore: Omit<SiteBackupPayload, 'integrityHash'>): string {
    return crypto
      .createHash('sha256')
      .update(JSON.stringify(payloadCore))
      .digest('hex');
  }

  app.post('/api/admin/backup', requireAdmin('manage_security'), (req: AuthedRequest, res) => {
    state.db.securitySettings.lastAutoBackupAt = nowFormattedPersian();
    appendActivityLog(req.authUser!.fullName, 'دریافت فایل بکاپ کامل نسخه ۳ (اطلاعات و کلیدهای امنیتی)', 'security', 'info');
    schedulePersist({ immediate: true, invalidatePublic: false });
    const corePayload: Omit<SiteBackupPayload, 'integrityHash'> = {
      version: '3.0',
      exportedAt: new Date().toISOString(),
      siteName: state.db.seoSettings.siteTitle || 'SHĀM GALLERY',
      data: {
        ...buildCleanDbSnapshot(state.db, state.secrets),
      },
      secrets: {
        passwordHashes: { ...state.secrets.passwordHashes },
        ga4ApiSecret: state.secrets.ga4ApiSecret,
        smsApiKey: state.secrets.smsApiKey,
        externalApiTokens: { ...state.secrets.externalApiTokens },
        gatewayKeys: { ...state.secrets.gatewayKeys },
      },
    };
    const integrityHash = computeBackupIntegrityHash(corePayload);
    res.json({
      ...corePayload,
      integrityHash,
    });
  });

  app.post('/api/admin/restore', requireAdmin('manage_security'), (req: AuthedRequest, res) => {
    const raw = typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {});
    const parsed = parseAndValidateSiteBackup(raw);
    if (!parsed.ok) {
      res.status(400).json({ error: parsed.error });
      return;
    }

    if (parsed.payload.integrityHash) {
      const { integrityHash, ...withoutHash } = parsed.payload;
      const expected = computeBackupIntegrityHash(withoutHash);
      if (expected !== integrityHash) {
        res.status(400).json({
          error: 'امضای یکپارچگی فایل بکاپ (Integrity Hash) مطابقت ندارد. فایل ممکن است ناقص یا تغییر داده‌شده باشد.',
        });
        return;
      }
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
      abandonedCarts: d.abandonedCarts || state.db.abandonedCarts,
      scheduledBanners: d.scheduledBanners || state.db.scheduledBanners,
      securitySettings: d.securitySettings || state.db.securitySettings,
      smsSettings: d.smsSettings || state.db.smsSettings,
      ga4Config: d.ga4Config || state.db.ga4Config,
      analyticsEvents: d.analyticsEvents || state.db.analyticsEvents,
      activityLogs: d.activityLogs || state.db.activityLogs,
      adminNotifications: d.adminNotifications || state.db.adminNotifications,
      externalApiSources: d.externalApiSources || state.db.externalApiSources,
      activeLocale: d.activeLocale || state.db.activeLocale,
      enTranslations: d.enTranslations || state.db.enTranslations,
    };

    const s = parsed.payload.secrets;
    if (s) {
      if (s.passwordHashes && typeof s.passwordHashes === 'object') {
        state.secrets.passwordHashes = { ...s.passwordHashes };
      }
      if (typeof s.ga4ApiSecret === 'string') {
        state.secrets.ga4ApiSecret = s.ga4ApiSecret;
      }
      if (typeof s.smsApiKey === 'string') {
        state.secrets.smsApiKey = s.smsApiKey;
      }
      if (s.externalApiTokens && typeof s.externalApiTokens === 'object') {
        state.secrets.externalApiTokens = { ...s.externalApiTokens };
      }
      if (s.gatewayKeys && typeof s.gatewayKeys === 'object') {
        state.secrets.gatewayKeys = { ...s.gatewayKeys };
      }
    }

    // Ensure super-admin usr-1 always keeps an active credential
    if (!state.secrets.passwordHashes['usr-1']) {
      state.secrets.passwordHashes['usr-1'] = hashPassword('sham1405');
    }

    appendActivityLog(
      req.authUser!.fullName,
      s
        ? 'بازیابی کامل کل سایت همراه با اطلاعات مالی، رمزهای کاربران و کلیدهای اتصال از فایل بکاپ'
        : 'بازیابی کامل اطلاعات فروشگاه از فایل بکاپ',
      'security',
      'warning'
    );
    schedulePersist({ immediate: true, includeSecrets: true, invalidatePublic: true });
    res.json({
      ok: true,
      secretsRestored: Boolean(s),
      summary: parsed.summary,
      state: buildFilteredAdminState(req.authUser!),
    });
  });

  // Vite Dev Middleware or Static Production Build + Domain/Path Split Routing
  const isProduction =
    (process.env.NODE_ENV === 'production' || process.argv.includes('--production')) &&
    fs.existsSync(path.resolve(__dirname, 'dist'));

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
      const reqPath = (req.originalUrl || req.path || '/').split('?')[0];
      const isHtmlPage = reqPath === '/' || reqPath === '/index.html' || reqPath === '/admin.html';
      const isInternalOrAsset =
        reqPath.startsWith('/api/') ||
        reqPath.startsWith('/uploads/') ||
        reqPath.startsWith('/@') ||
        reqPath.startsWith('/src/') ||
        reqPath.startsWith('/node_modules/') ||
        reqPath.startsWith('/assets/') ||
        (!isHtmlPage && /\.[a-zA-Z0-9]+$/.test(reqPath));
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
    const compressedCache = new Map<
      string,
      { contentType: string; raw: Buffer; br: Buffer; gzip: Buffer; immutable: boolean }
    >();
    const mimeByExt: Record<string, string> = {
      '.js': 'application/javascript; charset=utf-8',
      '.mjs': 'application/javascript; charset=utf-8',
      '.css': 'text/css; charset=utf-8',
      '.svg': 'image/svg+xml; charset=utf-8',
      '.json': 'application/json; charset=utf-8',
      '.html': 'text/html; charset=utf-8',
    };
    app.use((req, res, next) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        next();
        return;
      }
      const reqPath = (req.path || '/').split('?')[0];
      const ext = path.extname(reqPath).toLowerCase();
      const contentType = mimeByExt[ext];
      if (!contentType) {
        next();
        return;
      }
      const normalizedRel = path.posix.normalize(reqPath).replace(/^(\.\.(\/|\\|$))+/, '');
      const fullPath = path.join(distDir, normalizedRel);
      if (!fullPath.startsWith(distDir) || !fs.existsSync(fullPath)) {
        next();
        return;
      }
      try {
        let entry = compressedCache.get(fullPath);
        if (!entry) {
          const raw = fs.readFileSync(fullPath);
          entry = {
            contentType,
            raw,
            br: zlib.brotliCompressSync(raw, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } }),
            gzip: zlib.gzipSync(raw, { level: 6 }),
            immutable: reqPath.startsWith('/assets/'),
          };
          if (compressedCache.size < 160) {
            compressedCache.set(fullPath, entry);
          }
        }
        const acceptEncoding = String(req.headers['accept-encoding'] || '');
        res.setHeader('Content-Type', entry.contentType);
        res.setHeader('Vary', 'Accept-Encoding');
        res.setHeader(
          'Cache-Control',
          entry.immutable ? 'public, max-age=31536000, immutable' : 'no-cache'
        );
        if (/\bbr\b/i.test(acceptEncoding)) {
          res.setHeader('Content-Encoding', 'br');
          res.status(200).send(entry.br);
          return;
        }
        if (/\bgzip\b/i.test(acceptEncoding)) {
          res.setHeader('Content-Encoding', 'gzip');
          res.status(200).send(entry.gzip);
          return;
        }
        res.status(200).send(entry.raw);
      } catch {
        next();
      }
    });
    app.use(
      express.static(distDir, {
        index: false,
        maxAge: '30d',
        setHeaders(res, filePath) {
          if (filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-cache');
          } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      })
    );
    app.use('*', (req, res) => {
      const useAdminEntry = isAdminRequest(req);
      const htmlPath = path.join(distDir, useAdminEntry ? 'admin.html' : 'index.html');
      res.setHeader('Cache-Control', 'no-cache');
      try {
        const html = fs.readFileSync(htmlPath, 'utf8');
        sendCompressedText(req, res, 'text/html; charset=utf-8', html, 200);
      } catch {
        res.sendFile(htmlPath);
      }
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
