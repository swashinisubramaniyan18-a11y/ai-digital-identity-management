require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const bcrypt = require('bcryptjs');
const { Pool } = require('pg');

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

async function seed() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const ownerPassword = await bcrypt.hash(process.env.SEED_OWNER_PASSWORD || 'Owner@12345', 12);
    const userPassword = await bcrypt.hash(process.env.SEED_USER_PASSWORD || 'User@12345', 12);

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

    await client.query('COMMIT');
    console.log('Seed complete.');
    console.log('  Owner: owner@system.io');
    console.log('  User : user@system.io');
    console.log('  (demo passwords are not printed; override with SEED_OWNER_PASSWORD / SEED_USER_PASSWORD)');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
