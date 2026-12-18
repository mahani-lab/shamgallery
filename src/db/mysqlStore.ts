import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mysql, { type Pool, type RowDataPacket } from 'mysql2/promise';
import type { StoreDatabase } from '../types/store.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface MysqlConnectionConfig {
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
  ssl: boolean;
}

export function getMysqlConfigFromEnv(env: NodeJS.ProcessEnv = process.env): MysqlConnectionConfig | null {
  const host = String(env.MYSQL_HOST || '').trim();
  const user = String(env.MYSQL_USER || '').trim();
  const database = String(env.MYSQL_DATABASE || '').trim();
  if (!host || !user || !database) return null;
  const port = Number(env.MYSQL_PORT || 3306) || 3306;
  const password = String(env.MYSQL_PASSWORD || '');
  const ssl = String(env.MYSQL_SSL || '').toLowerCase() === 'true';
  return { host, port, user, password, database, ssl };
}

export function isMysqlConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return getMysqlConfigFromEnv(env) !== null;
}

let poolInstance: Pool | null = null;
let lastSchemaReady = false;

export function getMysqlPool(): Pool | null {
  const cfg = getMysqlConfigFromEnv();
  if (!cfg) return null;
  if (!poolInstance) {
    poolInstance = mysql.createPool({
      host: cfg.host,
      port: cfg.port,
      user: cfg.user,
      password: cfg.password,
      database: cfg.database,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      charset: 'utf8mb4',
      multipleStatements: false,
      ...(cfg.ssl ? { ssl: { rejectUnauthorized: false } } : {}),
    });
  }
  return poolInstance;
}

export async function initMysqlSchemaIfPossible(): Promise<{
  configured: boolean;
  connected: boolean;
  error?: string;
}> {
  const pool = getMysqlPool();
  if (!pool) {
    return { configured: false, connected: false };
  }
  try {
    const schemaPath = path.resolve(__dirname, 'mysqlSchema.sql');
    const rawSql = fs.readFileSync(schemaPath, 'utf8');
    const statements = rawSql
      .split(/;\s*\r?\n/)
      .map((s) => s.replace(/^\s*--.*$/gm, '').trim())
      .filter((s) => s.length > 0);
    const conn = await pool.getConnection();
    try {
      for (const stmt of statements) {
        await conn.query(stmt);
      }
      lastSchemaReady = true;
    } finally {
      conn.release();
    }
    return { configured: true, connected: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.warn('[MySQL] Could not initialize schema (using JSON fallback):', message);
    return { configured: true, connected: false, error: message };
  }
}

export async function loadStoreFromMysql(): Promise<{
  db: Partial<StoreDatabase> | null;
  secrets: Record<string, unknown> | null;
}> {
  const pool = getMysqlPool();
  if (!pool || !lastSchemaReady) return { db: null, secrets: null };
  try {
    const [kvRows] = await pool.query<RowDataPacket[]>(
      'SELECT kv_key, kv_value FROM sham_site_kv WHERE kv_key IN (?, ?)',
      ['store_snapshot', 'server_secrets']
    );
    let parsedDb: Partial<StoreDatabase> | null = null;
    let parsedSecrets: Record<string, unknown> | null = null;

    for (const row of kvRows) {
      if (row.kv_key === 'store_snapshot' && typeof row.kv_value === 'string') {
        try {
          parsedDb = JSON.parse(row.kv_value) as Partial<StoreDatabase>;
        } catch {
          // ignore malformed row
        }
      } else if (row.kv_key === 'server_secrets' && typeof row.kv_value === 'string') {
        try {
          parsedSecrets = JSON.parse(row.kv_value) as Record<string, unknown>;
        } catch {
          // ignore malformed row
        }
      }
    }

    // Hydrate normalized core tables if present
    const [prodRows] = await pool.query<RowDataPacket[]>('SELECT raw_json FROM sham_products');
    if (prodRows.length > 0 && parsedDb) {
      const products = prodRows
        .map((r) => {
          try {
            return JSON.parse(String(r.raw_json));
          } catch {
            return null;
          }
        })
        .filter(Boolean);
      if (products.length > 0) parsedDb.products = products;
    }

    const [orderRows] = await pool.query<RowDataPacket[]>('SELECT raw_json FROM sham_orders');
    if (orderRows.length > 0 && parsedDb) {
      const orders = orderRows
        .map((r) => {
          try {
            return JSON.parse(String(r.raw_json));
          } catch {
            return null;
          }
        })
        .filter(Boolean);
      if (orders.length > 0) parsedDb.orders = orders;
    }

    const [userRows] = await pool.query<RowDataPacket[]>('SELECT raw_json FROM sham_users');
    if (userRows.length > 0 && parsedDb) {
      const users = userRows
        .map((r) => {
          try {
            return JSON.parse(String(r.raw_json));
          } catch {
            return null;
          }
        })
        .filter(Boolean);
      if (users.length > 0) parsedDb.managedUsers = users;
    }

    const [ticketRows] = await pool.query<RowDataPacket[]>('SELECT raw_json FROM sham_tickets');
    if (ticketRows.length > 0 && parsedDb) {
      const tickets = ticketRows
        .map((r) => {
          try {
            return JSON.parse(String(r.raw_json));
          } catch {
            return null;
          }
        })
        .filter(Boolean);
      if (tickets.length > 0) parsedDb.tickets = tickets;
    }

    return { db: parsedDb, secrets: parsedSecrets };
  } catch (err) {
    console.warn('[MySQL] Failed loading store state:', err instanceof Error ? err.message : err);
    return { db: null, secrets: null };
  }
}

export async function saveStoreToMysql(
  db: StoreDatabase,
  secrets?: Record<string, unknown> | null
): Promise<boolean> {
  const pool = getMysqlPool();
  if (!pool) return false;
  if (!lastSchemaReady) {
    const init = await initMysqlSchemaIfPossible();
    if (!init.connected) return false;
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    // 1. Key-Value full snapshot + optional secrets
    await conn.query(
      'INSERT INTO sham_site_kv (kv_key, kv_value) VALUES (?, ?) ON DUPLICATE KEY UPDATE kv_value = VALUES(kv_value)',
      ['store_snapshot', JSON.stringify(db)]
    );
    if (secrets) {
      await conn.query(
        'INSERT INTO sham_site_kv (kv_key, kv_value) VALUES (?, ?) ON DUPLICATE KEY UPDATE kv_value = VALUES(kv_value)',
        ['server_secrets', JSON.stringify(secrets)]
      );
    }

    // 2. Normalized Categories
    await conn.query('DELETE FROM sham_categories');
    for (const c of db.categories || []) {
      await conn.query(
        'INSERT INTO sham_categories (id, slug, name, description, image, parent_id, sort_order, active, seo_title, seo_description, raw_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [
          c.id,
          c.slug,
          c.name,
          c.description || '',
          c.image || '',
          c.parentId || null,
          c.order || 0,
          c.active ? 1 : 0,
          c.seoTitle || '',
          c.seoDescription || '',
          JSON.stringify(c),
        ]
      );
    }

    // 3. Normalized Products & Reviews
    await conn.query('DELETE FROM sham_product_reviews');
    await conn.query('DELETE FROM sham_products');
    for (const p of db.products || []) {
      await conn.query(
        'INSERT INTO sham_products (id, sku, slug, name, subtitle, category, category_label, price, original_price, in_stock, publish_status, sales_count, view_count, buy_cost_price, image, raw_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [
          p.id,
          p.sku || null,
          p.slug,
          p.name,
          p.subtitle || '',
          p.category,
          p.categoryLabel || '',
          Math.round(p.price || 0),
          p.originalPrice ? Math.round(p.originalPrice) : null,
          p.inStock ? 1 : 0,
          p.publishStatus || 'published',
          p.salesCount || 0,
          p.viewCount || 0,
          p.buyCostPrice ? Math.round(p.buyCostPrice) : null,
          p.image || '',
          JSON.stringify(p),
        ]
      );
      for (const r of p.reviews || []) {
        await conn.query(
          'INSERT INTO sham_product_reviews (id, product_id, product_name, author, review_date, rating, comment, status, is_read_by_admin, admin_reply) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
          [
            r.id,
            p.id,
            r.productName || p.name,
            r.author,
            r.date || '',
            r.rating || 5,
            r.comment || '',
            r.status || 'pending',
            r.isReadByAdmin === true ? 1 : 0,
            r.adminReply || null,
          ]
        );
      }
    }

    // 4. Normalized Users & Addresses
    await conn.query('DELETE FROM sham_user_addresses');
    await conn.query('DELETE FROM sham_users');
    for (const u of db.managedUsers || []) {
      await conn.query(
        'INSERT INTO sham_users (id, username, full_name, email, phone, role, status, customer_segment, loyalty_points, internal_note, created_at, raw_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [
          u.id,
          u.username,
          u.fullName,
          u.email || '',
          u.phone || '',
          u.role,
          u.status || 'active',
          u.customerSegment || null,
          u.loyaltyPoints || 0,
          u.internalNote || null,
          u.createdAt || '',
          JSON.stringify(u),
        ]
      );
    }
    for (const a of db.addresses || []) {
      await conn.query(
        'INSERT INTO sham_user_addresses (id, user_id, title, recipient, phone, province, city, full_address, is_default) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [
          a.id,
          a.userId || null,
          a.title,
          a.recipient,
          a.phone,
          a.province,
          a.city,
          a.fullAddress,
          a.isDefault ? 1 : 0,
        ]
      );
    }

    // 5. Normalized Orders & Order Items
    await conn.query('DELETE FROM sham_order_items');
    await conn.query('DELETE FROM sham_orders');
    for (const o of db.orders || []) {
      await conn.query(
        'INSERT INTO sham_orders (id, tracking_code, postal_tracking_code, order_date, created_at_iso, status, status_label, payment_status, payment_method, card_review_status, card_receipt_image_url, card_receipt_text, total, buyer_user_id, buyer_name, buyer_phone, shipping_address, raw_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [
          o.id,
          o.trackingCode,
          o.postalTrackingCode || null,
          o.date,
          o.createdAtIso || null,
          o.status,
          o.statusLabel,
          o.paymentStatus || null,
          o.paymentMethod,
          o.cardReviewStatus || null,
          o.cardReceiptImageUrl || null,
          o.cardReceiptText || null,
          Math.round(o.total || 0),
          o.buyerUserId || null,
          o.buyerName || '',
          o.buyerPhone || '',
          o.shippingAddress || '',
          JSON.stringify(o),
        ]
      );
      for (const item of o.items || []) {
        await conn.query(
          'INSERT INTO sham_order_items (order_id, product_id, product_name, color_label, size, quantity, price) VALUES (?, ?, ?, ?, ?, ?, ?)',
          [
            o.id,
            item.productId,
            item.name,
            item.colorLabel || '',
            item.size || '',
            item.quantity || 1,
            Math.round(item.price || 0),
          ]
        );
      }
    }

    // 6. Normalized Tickets
    await conn.query('DELETE FROM sham_tickets');
    for (const t of db.tickets || []) {
      await conn.query(
        'INSERT INTO sham_tickets (id, user_id, subject, order_tracking_code, status, status_label, user_name, user_email, user_phone, created_at, updated_at, archived_at, raw_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [
          t.id,
          t.userId || null,
          t.subject,
          t.orderTrackingCode || null,
          t.status,
          t.statusLabel,
          t.userName,
          t.userEmail || '',
          t.userPhone || '',
          t.createdAt,
          t.updatedAt,
          t.archivedAt || null,
          JSON.stringify(t),
        ]
      );
    }

    // 7. Gateways, Shipping, Coupons, Gift Cards, Expenses, CMS Pages
    await conn.query('DELETE FROM sham_payment_gateways');
    for (const g of db.paymentGateways || []) {
      await conn.query(
        'INSERT INTO sham_payment_gateways (id, name, provider_code, gateway_type, enabled, card_number, card_holder, bank_name, raw_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [
          g.id,
          g.name,
          g.providerCode,
          g.gatewayType || null,
          g.enabled ? 1 : 0,
          g.cardNumber || null,
          g.cardHolder || null,
          g.bankName || null,
          JSON.stringify(g),
        ]
      );
    }

    await conn.query('DELETE FROM sham_shipping_methods');
    for (const s of db.shippingMethods || []) {
      await conn.query(
        'INSERT INTO sham_shipping_methods (id, name, carrier, pricing_type, base_cost, enabled, raw_json) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [s.id, s.name, s.carrier, s.pricingType, Math.round(s.baseCost || 0), s.enabled ? 1 : 0, JSON.stringify(s)]
      );
    }

    await conn.query('DELETE FROM sham_coupons');
    for (const cp of db.coupons || []) {
      await conn.query(
        'INSERT INTO sham_coupons (id, code, campaign_name, type, value, active, raw_json) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [cp.id, cp.code, cp.campaignName, cp.type, Math.round(cp.value || 0), cp.active ? 1 : 0, JSON.stringify(cp)]
      );
    }

    await conn.query('DELETE FROM sham_gift_cards');
    for (const gc of db.giftCards || []) {
      await conn.query(
        'INSERT INTO sham_gift_cards (id, code, balance, initial_balance, active, raw_json) VALUES (?, ?, ?, ?, ?, ?)',
        [gc.id, gc.code, Math.round(gc.balance || 0), Math.round(gc.initialBalance || 0), gc.active ? 1 : 0, JSON.stringify(gc)]
      );
    }

    await conn.query('DELETE FROM sham_expenses');
    for (const ex of db.expenses || []) {
      await conn.query(
        'INSERT INTO sham_expenses (id, title, category, amount, expense_date, raw_json) VALUES (?, ?, ?, ?, ?, ?)',
        [ex.id, ex.title, ex.category, Math.round(ex.amount || 0), ex.date, JSON.stringify(ex)]
      );
    }

    await conn.query('DELETE FROM sham_cms_pages');
    for (const pg of db.cmsPages || []) {
      await conn.query(
        'INSERT INTO sham_cms_pages (id, slug, title, page_type, status, updated_at, raw_json) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [pg.id, pg.slug, pg.title, pg.pageType, pg.status, pg.updatedAt, JSON.stringify(pg)]
      );
    }

    await conn.commit();
    return true;
  } catch (err) {
    await conn.rollback().catch(() => {});
    console.warn('[MySQL] Failed saving store state:', err instanceof Error ? err.message : err);
    return false;
  } finally {
    conn.release();
  }
}

export function sqlLiteral(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return 'NULL';
  if (typeof value === 'boolean') return value ? '1' : '0';
  if (typeof value === 'number') return Number.isFinite(value) ? String(Math.round(value)) : '0';
  const escaped = String(value)
    .replace(/\\/g, '\\\\')
    .replace(/\u0000/g, '\\0')
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r')
    .replace(/'/g, "\\'")
    .replace(/"/g, '\\"')
    .replace(/\x1a/g, '\\Z');
  return `'${escaped}'`;
}

export function generateMysqlDumpSql(
  db: StoreDatabase,
  options?: { exportedAt?: string; includeSchema?: boolean }
): string {
  const lines: string[] = [];
  const exportedAt = options?.exportedAt || new Date().toISOString();
  lines.push(`-- SHAM GALLERY — Full cPanel MySQL Database Backup (.sql)`);
  lines.push(`-- Generated At: ${exportedAt}`);
  lines.push(`SET NAMES utf8mb4;`);
  lines.push(`SET FOREIGN_KEY_CHECKS = 0;`);
  lines.push('');

  if (options?.includeSchema !== false) {
    try {
      const schemaPath = path.resolve(__dirname, 'mysqlSchema.sql');
      if (fs.existsSync(schemaPath)) {
        lines.push(fs.readFileSync(schemaPath, 'utf8'));
        lines.push('');
      }
    } catch {
      // ignore missing schema file in custom test contexts
    }
  }

  lines.push(
    'TRUNCATE TABLE `sham_order_items`; TRUNCATE TABLE `sham_orders`; TRUNCATE TABLE `sham_product_reviews`; TRUNCATE TABLE `sham_products`; TRUNCATE TABLE `sham_categories`; TRUNCATE TABLE `sham_user_addresses`; TRUNCATE TABLE `sham_users`; TRUNCATE TABLE `sham_tickets`; TRUNCATE TABLE `sham_payment_gateways`; TRUNCATE TABLE `sham_shipping_methods`; TRUNCATE TABLE `sham_coupons`; TRUNCATE TABLE `sham_gift_cards`; TRUNCATE TABLE `sham_expenses`; TRUNCATE TABLE `sham_cms_pages`; TRUNCATE TABLE `sham_site_kv`;'
  );
  lines.push('');

  lines.push(
    `INSERT INTO \`sham_site_kv\` (\`kv_key\`, \`kv_value\`) VALUES (${sqlLiteral('store_snapshot')}, ${sqlLiteral(JSON.stringify(db))});`
  );

  for (const c of db.categories || []) {
    lines.push(
      `INSERT INTO \`sham_categories\` (\`id\`, \`slug\`, \`name\`, \`description\`, \`image\`, \`parent_id\`, \`sort_order\`, \`active\`, \`seo_title\`, \`seo_description\`, \`raw_json\`) VALUES (${sqlLiteral(c.id)}, ${sqlLiteral(c.slug)}, ${sqlLiteral(c.name)}, ${sqlLiteral(c.description || '')}, ${sqlLiteral(c.image || '')}, ${sqlLiteral(c.parentId || null)}, ${sqlLiteral(c.order || 0)}, ${sqlLiteral(c.active)}, ${sqlLiteral(c.seoTitle || '')}, ${sqlLiteral(c.seoDescription || '')}, ${sqlLiteral(JSON.stringify(c))});`
    );
  }

  for (const p of db.products || []) {
    lines.push(
      `INSERT INTO \`sham_products\` (\`id\`, \`sku\`, \`slug\`, \`name\`, \`subtitle\`, \`category\`, \`category_label\`, \`price\`, \`original_price\`, \`in_stock\`, \`publish_status\`, \`sales_count\`, \`view_count\`, \`buy_cost_price\`, \`image\`, \`raw_json\`) VALUES (${sqlLiteral(p.id)}, ${sqlLiteral(p.sku || null)}, ${sqlLiteral(p.slug)}, ${sqlLiteral(p.name)}, ${sqlLiteral(p.subtitle || '')}, ${sqlLiteral(p.category)}, ${sqlLiteral(p.categoryLabel || '')}, ${sqlLiteral(p.price || 0)}, ${sqlLiteral(p.originalPrice ?? null)}, ${sqlLiteral(p.inStock)}, ${sqlLiteral(p.publishStatus || 'published')}, ${sqlLiteral(p.salesCount || 0)}, ${sqlLiteral(p.viewCount || 0)}, ${sqlLiteral(p.buyCostPrice ?? null)}, ${sqlLiteral(p.image || '')}, ${sqlLiteral(JSON.stringify(p))});`
    );
    for (const r of p.reviews || []) {
      lines.push(
        `INSERT INTO \`sham_product_reviews\` (\`id\`, \`product_id\`, \`product_name\`, \`author\`, \`review_date\`, \`rating\`, \`comment\`, \`status\`, \`is_read_by_admin\`, \`admin_reply\`) VALUES (${sqlLiteral(r.id)}, ${sqlLiteral(p.id)}, ${sqlLiteral(r.productName || p.name)}, ${sqlLiteral(r.author)}, ${sqlLiteral(r.date || '')}, ${sqlLiteral(r.rating || 5)}, ${sqlLiteral(r.comment || '')}, ${sqlLiteral(r.status || 'pending')}, ${sqlLiteral(r.isReadByAdmin === true)}, ${sqlLiteral(r.adminReply || null)});`
      );
    }
  }

  for (const u of db.managedUsers || []) {
    lines.push(
      `INSERT INTO \`sham_users\` (\`id\`, \`username\`, \`full_name\`, \`email\`, \`phone\`, \`role\`, \`status\`, \`customer_segment\`, \`loyalty_points\`, \`internal_note\`, \`created_at\`, \`raw_json\`) VALUES (${sqlLiteral(u.id)}, ${sqlLiteral(u.username)}, ${sqlLiteral(u.fullName)}, ${sqlLiteral(u.email || '')}, ${sqlLiteral(u.phone || '')}, ${sqlLiteral(u.role)}, ${sqlLiteral(u.status)}, ${sqlLiteral(u.customerSegment || null)}, ${sqlLiteral(u.loyaltyPoints || 0)}, ${sqlLiteral(u.internalNote || null)}, ${sqlLiteral(u.createdAt || '')}, ${sqlLiteral(JSON.stringify(u))});`
    );
  }

  for (const a of db.addresses || []) {
    lines.push(
      `INSERT INTO \`sham_user_addresses\` (\`id\`, \`user_id\`, \`title\`, \`recipient\`, \`phone\`, \`province\`, \`city\`, \`full_address\`, \`is_default\`) VALUES (${sqlLiteral(a.id)}, ${sqlLiteral(a.userId || null)}, ${sqlLiteral(a.title)}, ${sqlLiteral(a.recipient)}, ${sqlLiteral(a.phone)}, ${sqlLiteral(a.province)}, ${sqlLiteral(a.city)}, ${sqlLiteral(a.fullAddress)}, ${sqlLiteral(a.isDefault)});`
    );
  }

  for (const o of db.orders || []) {
    lines.push(
      `INSERT INTO \`sham_orders\` (\`id\`, \`tracking_code\`, \`postal_tracking_code\`, \`order_date\`, \`created_at_iso\`, \`status\`, \`status_label\`, \`payment_status\`, \`payment_method\`, \`card_review_status\`, \`card_receipt_image_url\`, \`card_receipt_text\`, \`total\`, \`buyer_user_id\`, \`buyer_name\`, \`buyer_phone\`, \`shipping_address\`, \`raw_json\`) VALUES (${sqlLiteral(o.id)}, ${sqlLiteral(o.trackingCode)}, ${sqlLiteral(o.postalTrackingCode || null)}, ${sqlLiteral(o.date)}, ${sqlLiteral(o.createdAtIso || null)}, ${sqlLiteral(o.status)}, ${sqlLiteral(o.statusLabel)}, ${sqlLiteral(o.paymentStatus || null)}, ${sqlLiteral(o.paymentMethod)}, ${sqlLiteral(o.cardReviewStatus || null)}, ${sqlLiteral(o.cardReceiptImageUrl || null)}, ${sqlLiteral(o.cardReceiptText || null)}, ${sqlLiteral(o.total || 0)}, ${sqlLiteral(o.buyerUserId || null)}, ${sqlLiteral(o.buyerName || '')}, ${sqlLiteral(o.buyerPhone || '')}, ${sqlLiteral(o.shippingAddress || '')}, ${sqlLiteral(JSON.stringify(o))});`
    );
    for (const item of o.items || []) {
      lines.push(
        `INSERT INTO \`sham_order_items\` (\`order_id\`, \`product_id\`, \`product_name\`, \`color_label\`, \`size\`, \`quantity\`, \`price\`) VALUES (${sqlLiteral(o.id)}, ${sqlLiteral(item.productId)}, ${sqlLiteral(item.name)}, ${sqlLiteral(item.colorLabel || '')}, ${sqlLiteral(item.size || '')}, ${sqlLiteral(item.quantity || 1)}, ${sqlLiteral(item.price || 0)});`
      );
    }
  }

  for (const t of db.tickets || []) {
    lines.push(
      `INSERT INTO \`sham_tickets\` (\`id\`, \`user_id\`, \`subject\`, \`order_tracking_code\`, \`status\`, \`status_label\`, \`user_name\`, \`user_email\`, \`user_phone\`, \`created_at\`, \`updated_at\`, \`archived_at\`, \`raw_json\`) VALUES (${sqlLiteral(t.id)}, ${sqlLiteral(t.userId || null)}, ${sqlLiteral(t.subject)}, ${sqlLiteral(t.orderTrackingCode || null)}, ${sqlLiteral(t.status)}, ${sqlLiteral(t.statusLabel)}, ${sqlLiteral(t.userName)}, ${sqlLiteral(t.userEmail || '')}, ${sqlLiteral(t.userPhone || '')}, ${sqlLiteral(t.createdAt)}, ${sqlLiteral(t.updatedAt)}, ${sqlLiteral(t.archivedAt || null)}, ${sqlLiteral(JSON.stringify(t))});`
    );
  }

  for (const g of db.paymentGateways || []) {
    lines.push(
      `INSERT INTO \`sham_payment_gateways\` (\`id\`, \`name\`, \`provider_code\`, \`gateway_type\`, \`enabled\`, \`card_number\`, \`card_holder\`, \`bank_name\`, \`raw_json\`) VALUES (${sqlLiteral(g.id)}, ${sqlLiteral(g.name)}, ${sqlLiteral(g.providerCode)}, ${sqlLiteral(g.gatewayType || null)}, ${sqlLiteral(g.enabled)}, ${sqlLiteral(g.cardNumber || null)}, ${sqlLiteral(g.cardHolder || null)}, ${sqlLiteral(g.bankName || null)}, ${sqlLiteral(JSON.stringify(g))});`
    );
  }

  for (const s of db.shippingMethods || []) {
    lines.push(
      `INSERT INTO \`sham_shipping_methods\` (\`id\`, \`name\`, \`carrier\`, \`pricing_type\`, \`base_cost\`, \`enabled\`, \`raw_json\`) VALUES (${sqlLiteral(s.id)}, ${sqlLiteral(s.name)}, ${sqlLiteral(s.carrier)}, ${sqlLiteral(s.pricingType)}, ${sqlLiteral(s.baseCost || 0)}, ${sqlLiteral(s.enabled)}, ${sqlLiteral(JSON.stringify(s))});`
    );
  }

  for (const cp of db.coupons || []) {
    lines.push(
      `INSERT INTO \`sham_coupons\` (\`id\`, \`code\`, \`campaign_name\`, \`type\`, \`value\`, \`active\`, \`raw_json\`) VALUES (${sqlLiteral(cp.id)}, ${sqlLiteral(cp.code)}, ${sqlLiteral(cp.campaignName)}, ${sqlLiteral(cp.type)}, ${sqlLiteral(cp.value || 0)}, ${sqlLiteral(cp.active)}, ${sqlLiteral(JSON.stringify(cp))});`
    );
  }

  for (const gc of db.giftCards || []) {
    lines.push(
      `INSERT INTO \`sham_gift_cards\` (\`id\`, \`code\`, \`balance\`, \`initial_balance\`, \`active\`, \`raw_json\`) VALUES (${sqlLiteral(gc.id)}, ${sqlLiteral(gc.code)}, ${sqlLiteral(gc.balance || 0)}, ${sqlLiteral(gc.initialBalance || 0)}, ${sqlLiteral(gc.active)}, ${sqlLiteral(JSON.stringify(gc))});`
    );
  }

  for (const ex of db.expenses || []) {
    lines.push(
      `INSERT INTO \`sham_expenses\` (\`id\`, \`title\`, \`category\`, \`amount\`, \`expense_date\`, \`raw_json\`) VALUES (${sqlLiteral(ex.id)}, ${sqlLiteral(ex.title)}, ${sqlLiteral(ex.category)}, ${sqlLiteral(ex.amount || 0)}, ${sqlLiteral(ex.date)}, ${sqlLiteral(JSON.stringify(ex))});`
    );
  }

  for (const pg of db.cmsPages || []) {
    lines.push(
      `INSERT INTO \`sham_cms_pages\` (\`id\`, \`slug\`, \`title\`, \`page_type\`, \`status\`, \`updated_at\`, \`raw_json\`) VALUES (${sqlLiteral(pg.id)}, ${sqlLiteral(pg.slug)}, ${sqlLiteral(pg.title)}, ${sqlLiteral(pg.pageType)}, ${sqlLiteral(pg.status)}, ${sqlLiteral(pg.updatedAt)}, ${sqlLiteral(JSON.stringify(pg))});`
    );
  }

  lines.push('');
  lines.push('SET FOREIGN_KEY_CHECKS = 1;');
  return lines.join('\n');
}
