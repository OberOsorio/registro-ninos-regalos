const crypto = require('node:crypto');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
require('dotenv').config();

const DEFAULT_DEV_USER = 'coordinador';
const DEFAULT_DEV_PASS = 'Navidad2026!';
const FORBIDDEN_PROD_PASSWORDS = new Set([
  DEFAULT_DEV_PASS,
  'cambia-esta-clave-navidad-2026',
  'admin',
  '123456',
  'password',
]);
const DEFAULT_SPREADSHEET_ID = '1w58cA0K4oiuaszXyHxvrT7kjfKRYcVI9xPJvN5IQ09Q';

const isProduction = process.env.NODE_ENV === 'production';
const rawAdminUser = (process.env.ADMIN_USER || '').trim();
const rawAdminPassword = (process.env.ADMIN_PASSWORD || '').trim();
const rawSessionSecret = (process.env.SESSION_SECRET || '').trim();

if (isProduction) {
  if (!rawAdminUser || rawAdminUser.length < 3) {
    throw new Error('Seguridad: ADMIN_USER es obligatorio en producción (mínimo 3 caracteres).');
  }
  if (!rawAdminPassword || rawAdminPassword.length < 10 || FORBIDDEN_PROD_PASSWORDS.has(rawAdminPassword)) {
    throw new Error(
      'Seguridad: ADMIN_PASSWORD debe configurarse en producción con una contraseña robusta (mínimo 10 caracteres, nunca credenciales de demostración).'
    );
  }
  if (
    !rawSessionSecret ||
    rawSessionSecret.length < 24 ||
    rawSessionSecret.includes('reemplazar-por-clave')
  ) {
    throw new Error(
      'Seguridad: SESSION_SECRET debe configurarse en producción con un secreto aleatorio de al menos 24 caracteres.'
    );
  }
}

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

function parseCorsOrigins() {
  const configured = (process.env.CORS_ORIGIN || '')
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  const defaults = ['https://registro-de-regalos-navideno.github.io'];
  return [...new Set([...defaults, ...configured])];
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

const effectiveAdminPassword = rawAdminPassword || DEFAULT_DEV_PASS;

const config = {
  port: Number(process.env.PORT) || 3000,
  nodeEnv: process.env.NODE_ENV || 'development',
  isProduction,
  corsOrigins: parseCorsOrigins(),
  adminUser: rawAdminUser || DEFAULT_DEV_USER,
  adminPassword: effectiveAdminPassword,
  sessionSecret:
    rawSessionSecret.length >= 16
      ? rawSessionSecret
      : crypto
          .createHash('sha256')
          .update(`navidad-session-${effectiveAdminPassword}`)
          .digest('hex'),
  sessionTtlMs: 1000 * 60 * 60 * 12, // 12 horas

  // Almacenamiento principal obligatorio: Google Sheets (`1w58cA0K4oiuaszXyHxvrT7kjfKRYcVI9xPJvN5IQ09Q`)
  googleSheets,
  useGoogleSheets: Boolean(
    googleSheets.spreadsheetId && (hasAppsScript || hasServiceAccount || hasGsheetsCli)
  ),

  // Alternativas opcionales solo para entornos de prueba locales
  supabaseUrl: (process.env.SUPABASE_URL || '').trim(),
  supabaseServiceRoleKey: (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim(),
  sqliteDbPath: process.env.SQLITE_DB_PATH
    ? path.resolve(process.cwd(), process.env.SQLITE_DB_PATH)
    : path.resolve(__dirname, '../data/registro_navidad.db'),
};

config.useSupabase = Boolean(config.supabaseUrl && config.supabaseServiceRoleKey);

module.exports = config;
