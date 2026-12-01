const crypto = require('node:crypto');
const path = require('node:path');
require('dotenv').config();

const DEFAULT_DEV_USER = 'coordinador';
const DEFAULT_DEV_PASS = 'Navidad2026!';

const isProduction = process.env.NODE_ENV === 'production';
const hasCustomAdminPassword = Boolean(process.env.ADMIN_PASSWORD && process.env.ADMIN_PASSWORD.trim());

const config = {
  port: Number(process.env.PORT) || 3000,
  nodeEnv: process.env.NODE_ENV || 'development',
  isProduction,
  adminUser: (process.env.ADMIN_USER || DEFAULT_DEV_USER).trim(),
  adminPassword: hasCustomAdminPassword ? process.env.ADMIN_PASSWORD.trim() : DEFAULT_DEV_PASS,
  usingDefaultCredentials: !hasCustomAdminPassword && !isProduction,
  sessionSecret:
    process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
      ? process.env.SESSION_SECRET.trim()
      : crypto.createHash('sha256').update(`navidad-session-${process.env.ADMIN_PASSWORD || DEFAULT_DEV_PASS}`).digest('hex'),
  sessionTtlMs: 1000 * 60 * 60 * 12, // 12 horas
  supabaseUrl: (process.env.SUPABASE_URL || '').trim(),
  supabaseServiceRoleKey: (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim(),
  sqliteDbPath: process.env.SQLITE_DB_PATH
    ? path.resolve(process.cwd(), process.env.SQLITE_DB_PATH)
    : path.resolve(__dirname, '../data/registro_navidad.db'),
};

config.useSupabase = Boolean(config.supabaseUrl && config.supabaseServiceRoleKey);

module.exports = config;
