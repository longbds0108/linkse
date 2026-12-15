'use strict';

require('dotenv').config();

const fs = require('node:fs');
const path = require('node:path');
const { createDb } = require('../server/db');

async function main() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required.');
  const db = createDb(process.env.DATABASE_URL);
  const schema = fs.readFileSync(path.join(__dirname, '..', 'db', 'schema.sql'), 'utf8');
  const statements = schema.split(';')
    .map((part) => part.split('\n').filter((line) => !line.trim().startsWith('--')).join('\n').trim())
    .filter(Boolean);
  for (const statement of statements) await db.query(statement);
  console.log(`Schema applied (${statements.length} statements, ${db.kind}).`);
  if (db.end) await db.end();
}

main().catch((error) => {
  console.error('Database migration failed:', error.message);
  process.exitCode = 1;
});
