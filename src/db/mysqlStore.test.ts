import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialStoreDatabase } from '../data/storeSeeds.ts';
import { generateMysqlDumpSql, getMysqlConfigFromEnv, sqlLiteral } from './mysqlStore.ts';

test('sqlLiteral escapes strings, quotes, newlines, and nulls safely for MySQL dumps', () => {
  assert.equal(sqlLiteral(null), 'NULL');
  assert.equal(sqlLiteral(undefined), 'NULL');
  assert.equal(sqlLiteral(true), '1');
  assert.equal(sqlLiteral(false), '0');
  assert.equal(sqlLiteral(150000), '150000');
  assert.equal(sqlLiteral("کت 'شَـم'\nجدید"), "'کت \\'شَـم\\'\\nجدید'");
});

test('getMysqlConfigFromEnv returns null when required cPanel env vars are empty and parses when set', () => {
  assert.equal(getMysqlConfigFromEnv({}), null);
  assert.equal(getMysqlConfigFromEnv({ MYSQL_HOST: 'localhost', MYSQL_USER: '', MYSQL_DATABASE: 'db' }), null);

  const cfg = getMysqlConfigFromEnv({
    MYSQL_HOST: 'localhost',
    MYSQL_PORT: '3307',
    MYSQL_USER: 'sham_user',
    MYSQL_PASSWORD: 'secret',
    MYSQL_DATABASE: 'sham_cpanel_db',
    MYSQL_SSL: 'true',
  });
  assert.deepEqual(cfg, {
    host: 'localhost',
    port: 3307,
    user: 'sham_user',
    password: 'secret',
    database: 'sham_cpanel_db',
    ssl: true,
  });
});

test('generateMysqlDumpSql outputs utf8mb4 DDL and parameterized-safe INSERTs for cPanel phpMyAdmin', () => {
  const db = createInitialStoreDatabase();
  const sql = generateMysqlDumpSql(db, { exportedAt: '2026-12-15T10:00:00Z', includeSchema: true });
  assert.ok(sql.includes('SET NAMES utf8mb4;'));
  assert.ok(sql.includes('CREATE TABLE IF NOT EXISTS `sham_products`'));
  assert.ok(sql.includes('CREATE TABLE IF NOT EXISTS `sham_orders`'));
  assert.ok(sql.includes('INSERT INTO `sham_products`'));
  assert.ok(sql.includes('INSERT INTO `sham_payment_gateways`'));
  assert.ok(sql.includes('gw-card-to-card'));
  assert.ok(sql.includes('SET FOREIGN_KEY_CHECKS = 1;'));
});
