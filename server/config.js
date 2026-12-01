const crypto = require('node:crypto');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
require('dotenv').config();

const DEFAULT_DEV_USER = 'coordinador';
const DEFAULT_DEV_PASS = 'Navidad2026!';
const DEFAULT_SPREADSHEET_ID = '1w58cA0K4oiuaszXyHxvrT7kjfKRYcVI9xPJvN5IQ09Q';

const isProduction = process.env.NODE_ENV === 'production';
const hasCustomAdminPassword = Boolean(process.env.ADMIN_PASSWORD && process.env.ADMIN_PASSWORD.trim());

function isGsheetsCliLoggedIn() {
  if (process.env.GOOGLE_SHEETS_USE_CLI === 'false') return false;
  try {
    const res = spawnSync('gsheets', ['auth', 'status'], {
      timeout: 5000,
      encoding: 'utf8',
    });
    const combined = `${res.stdout || ''}\n${res.stderr || ''}`;
    return res.status === 0 && combined.includes('Logged in');
  } catch {
    return false;
  }
}

const googleSheets = {
  spreadsheetId: (process.env.GOOGLE_SHEETS_SPREADSHEET_ID || DEFAULT_SPREADSHEET_ID).trim(),
  tabName: (process.env.GOOGLE_SHEETS_TAB_NAME || 'REGISTRO_NAVIDAD').trim(),
  barriosTabName: (process.env.GOOGLE_SHEETS_BARRIOS_TAB || 'BARRIOS_CONFIG').trim(),
  appsScriptUrl: (process.env.GOOGLE_APPS_SCRIPT_URL || '').trim(),
  appsScriptSecret: (process.env.GOOGLE_APPS_SCRIPT_SECRET || '').trim(),
  serviceAccountEmail: (process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL || '').trim(),
  serviceAccountPrivateKey: (process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY || '').trim(),
};

const hasAppsScript = Boolean(googleSheets.appsScriptUrl && googleSheets.appsScriptSecret);
const hasServiceAccount = Boolean(
  googleSheets.serviceAccountEmail && googleSheets.serviceAccountPrivateKey
);
const hasGsheetsCli = !hasAppsScript && !hasServiceAccount && isGsheetsCliLoggedIn();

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
      : crypto
          .createHash('sha256')
          .update(`navidad-session-${process.env.ADMIN_PASSWORD || DEFAULT_DEV_PASS}`)
          .digest('hex'),
  sessionTtlMs: 1000 * 60 * 60 * 12, // 12 horas

  // Almacenamiento principal: Google Sheets (`1w58cA0K4oiuaszXyHxvrT7kjfKRYcVI9xPJvN5IQ09Q`)
  googleSheets,
  useGoogleSheets: Boolean(
    googleSheets.spreadsheetId && (hasAppsScript || hasServiceAccount || hasGsheetsCli)
  ),

  // Alternativas opcionales si Google Sheets no está activo en un entorno de pruebas
  supabaseUrl: (process.env.SUPABASE_URL || '').trim(),
  supabaseServiceRoleKey: (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim(),
  sqliteDbPath: process.env.SQLITE_DB_PATH
    ? path.resolve(process.cwd(), process.env.SQLITE_DB_PATH)
    : path.resolve(__dirname, '../data/registro_navidad.db'),

  // Servicio institucional autorizado de consulta de identidad (solo backend, nunca expuesto al cliente)
  identityApi: {
    url: (process.env.IDENTITY_API_URL || '').trim(),
    method: (process.env.IDENTITY_API_METHOD || 'POST').trim().toUpperCase(),
    authType: (process.env.IDENTITY_API_AUTH_TYPE || 'bearer').trim().toLowerCase(),
    token: (process.env.IDENTITY_API_TOKEN || '').trim(),
    apiKey: (process.env.IDENTITY_API_KEY || '').trim(),
    apiKeyHeader: (process.env.IDENTITY_API_KEY_HEADER || 'x-api-key').trim(),
    timeoutMs: Math.min(15000, Math.max(1500, Number(process.env.IDENTITY_API_TIMEOUT_MS) || 6000)),
    oauthTokenUrl: (process.env.IDENTITY_OAUTH_TOKEN_URL || '').trim(),
    oauthClientId: (process.env.IDENTITY_OAUTH_CLIENT_ID || '').trim(),
    oauthClientSecret: (process.env.IDENTITY_OAUTH_CLIENT_SECRET || '').trim(),
    oauthScope: (process.env.IDENTITY_OAUTH_SCOPE || '').trim(),
  },
};

config.useSupabase = Boolean(config.supabaseUrl && config.supabaseServiceRoleKey);

module.exports = config;
