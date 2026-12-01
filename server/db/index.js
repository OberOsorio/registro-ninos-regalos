const config = require('../config');
const { createSqliteRepository } = require('./sqliteRepository');
const { createSupabaseRepository } = require('./supabaseRepository');

function createRepository(overrides = {}) {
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
