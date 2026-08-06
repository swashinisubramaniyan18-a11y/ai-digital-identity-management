const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const env = require('../config/env');
const { query, transaction } = require('../config/db');

async function ensureSchema() {
  try {
    await query('CREATE EXTENSION IF NOT EXISTS "pgcrypto"');
  } catch (err) {
    console.warn('[db] pgcrypto extension unavailable (non-fatal):', err.message);
  }

  const tables = await query("SELECT to_regclass('public.users') AS users");
  if (tables.rows[0] && tables.rows[0].users) {
    console.log('[db] Schema already present, skipping schema creation');
    return;
  }

  const sql = fs
    .readFileSync(path.join(__dirname, 'schema.sql'), 'utf8')
    .replace(/^\s*CREATE EXTENSION IF NOT EXISTS "pgcrypto";/m, '');

  await query(sql);
  console.log('[db] Schema created from database/schema.sql');
}

async function seedDemoAccounts() {
  const ownerPassword = await bcrypt.hash(env.seedOwnerPassword, 12);
  const userPassword = await bcrypt.hash(env.seedUserPassword, 12);

  await transaction(async (client) => {
    await client.query(
      `INSERT INTO users (full_name, email, password_hash, phone, role, is_owner, is_email_verified)
       VALUES ($1, $2, $3, $4, $5, $6, TRUE)
       ON CONFLICT (email) DO NOTHING`,
      ['System Owner', 'owner@system.io', ownerPassword, '+15550000001', 'owner', true]
    );
    await client.query(
      `INSERT INTO users (full_name, email, password_hash, phone, role, is_owner, is_email_verified)
       VALUES ($1, $2, $3, $4, $5, $6, TRUE)
       ON CONFLICT (email) DO NOTHING`,
      ['Demo User', 'user@system.io', userPassword, '+15550000002', 'user', false]
    );
  });
  console.log('[db] Demo accounts ensured (owner@system.io / user@system.io)');
}

async function initDatabase() {
  await ensureSchema();
  if (env.autoSeed) {
    await seedDemoAccounts();
  }
}

module.exports = initDatabase;
