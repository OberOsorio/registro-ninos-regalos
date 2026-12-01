const config = require('../config');
const { createGoogleSheetsRepository } = require('./googleSheetsRepository');
const { createSqliteRepository } = require('./sqliteRepository');
const { createSupabaseRepository } = require('./supabaseRepository');

function createRepository(overrides = {}) {
  const useGoogleSheets =
    overrides.useGoogleSheets !== undefined ? overrides.useGoogleSheets : config.useGoogleSheets;

  if (useGoogleSheets) {
    return createGoogleSheetsRepository({
      ...config.googleSheets,
      ...(overrides.googleSheets || {}),
      transport: overrides.googleSheetsTransport,
    });
  }

  const useSupabase =
    overrides.useSupabase !== undefined ? overrides.useSupabase : config.useSupabase;

  if (useSupabase) {
    return createSupabaseRepository(
      overrides.supabaseUrl || config.supabaseUrl,
      overrides.supabaseServiceRoleKey || config.supabaseServiceRoleKey
    );
  }

  return createSqliteRepository(overrides.sqliteDbPath || config.sqliteDbPath);
}

module.exports = { createRepository };
