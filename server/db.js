'use strict';

const mysql = require('mysql2/promise');

const dsn = process.env.DATABASE_URL;
if (!dsn) throw new Error('DATABASE_URL não está configurada.');

const url = new URL(dsn);
const pool = mysql.createPool({
  host: url.hostname,
  port: Number(url.port || 3306),
  user: decodeURIComponent(url.username),
  password: decodeURIComponent(url.password),
  database: decodeURIComponent(url.pathname.replace(/^\//, '')),
  ssl: { rejectUnauthorized: true },
  waitForConnections: true,
  connectionLimit: 8,
  maxIdle: 2,
  idleTimeout: 240_000,
  queueLimit: 0,
  charset: 'utf8mb4',
});

async function initializeDatabase() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS chars (
      token VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
      name VARCHAR(16) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
      data JSON NOT NULL,
      updated BIGINT NOT NULL,
      PRIMARY KEY (token),
      UNIQUE KEY chars_name_unique (name)
    ) ENGINE=InnoDB
  `);
  await pool.query('SELECT 1');
}

async function ping() {
  await pool.query('SELECT 1');
}

async function loadCharacter(token) {
  const [rows] = await pool.execute('SELECT data FROM chars WHERE token = ?', [token]);
  if (!rows.length) return null;
  return typeof rows[0].data === 'string' ? JSON.parse(rows[0].data) : rows[0].data;
}

async function nameExists(name) {
  const [rows] = await pool.execute('SELECT 1 FROM chars WHERE name = ? LIMIT 1', [name]);
  return rows.length > 0;
}

async function insertCharacter(token, name, data, updated) {
  await pool.execute('INSERT INTO chars (token, name, data, updated) VALUES (?, ?, ?, ?)', [token, name, JSON.stringify(data), updated]);
}

async function saveCharacter(token, name, data, updated) {
  await pool.execute(
    'INSERT INTO chars (token, name, data, updated) VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE data = VALUES(data), updated = VALUES(updated)',
    [token, name, JSON.stringify(data), updated],
  );
}

module.exports = { initializeDatabase, ping, loadCharacter, nameExists, insertCharacter, saveCharacter, close: () => pool.end() };
