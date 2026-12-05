import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { makeHandler } from './shared.mjs';
import { parsePaymentAccount } from './store.mjs';

const staffKey = process.env.CAFE_STAFF_KEY;
if (!staffKey || staffKey.length < 24) throw new Error('Set CAFE_STAFF_KEY to a random key of at least 24 characters.');
const database = new DatabaseSync(process.env.CAFE_SQLITE_FILE || 'cafe-shared.sqlite');
database.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 3000;');
const execute = ({ sql, args }) => {
  const prepared = database.prepare(sql);
  if (/^SELECT\b/i.test(sql) || /\bRETURNING\b/i.test(sql)) return { rows: prepared.all(...args) };
  const result = prepared.run(...args);
  return { rows: [], rowsAffected: Number(result.changes) };
};
const batch = statements => {
  database.exec('BEGIN IMMEDIATE');
  try {
    const results = statements.map(execute);
    database.exec('COMMIT');
    return results;
  } catch (error) {
    database.exec('ROLLBACK');
    throw error;
  }
};
const allowedOrigins = new Set((process.env.CAFE_ORIGINS ||
  'http://127.0.0.1:8765,http://localhost:8765,https://phmthnh.github.io').split(',').map(origin => origin.trim()));
const paymentAccount = process.env.CAFE_VIETQR_ACCOUNT === undefined ? undefined : parsePaymentAccount(process.env.CAFE_VIETQR_ACCOUNT);
const handler = await makeHandler({ execute, batch }, { staffKey, allowedOrigins, paymentAccount });
createServer(handler).listen(Number(process.env.PORT || 8788), process.env.CAFE_HOST || '127.0.0.1', () => {
  console.log('Quầy Cà Phê shared SQL API is ready.');
});
