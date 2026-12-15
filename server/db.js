'use strict';

/* One query interface for Neon (production, over HTTP) and plain PostgreSQL (local development).
   query(text, params) always resolves to an array of rows. */
const { neon } = require('@neondatabase/serverless');

function createDb(url) {
  if (!url) return null;
  if (/\.neon\.tech\b/.test(url)) {
    const sql = neon(url);
    return { kind: 'neon', query: (text, params) => sql.query(text, params || []) };
  }
  const { Pool } = require('pg');
  const pool = new Pool({ connectionString: url, max: 5 });
  return { kind: 'pg', query: async (text, params) => (await pool.query(text, params || [])).rows, end: () => pool.end() };
}

module.exports = { createDb };
