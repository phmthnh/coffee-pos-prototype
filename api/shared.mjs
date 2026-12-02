import { createClient } from '@libsql/client/http';
import { makeHandler } from '../server/shared.mjs';

let service;
export default async function handler(request, response) {
  const { TURSO_DATABASE_URL, TURSO_AUTH_TOKEN, CAFE_STAFF_KEY } = process.env;
  if (!TURSO_DATABASE_URL || !TURSO_AUTH_TOKEN || !CAFE_STAFF_KEY || CAFE_STAFF_KEY.length < 24) {
    return response.status(503).json({ error: 'Chưa cấu hình SQL dùng chung.' });
  }
  try {
    service ??= makeHandler(createClient({ url: TURSO_DATABASE_URL, authToken: TURSO_AUTH_TOKEN }), {
      staffKey: CAFE_STAFF_KEY, allowedOrigins: new Set(['https://phmthnh.github.io'])
    });
    return await (await service)(request, response);
  } catch (error) {
    service = null;
    console.error(error.code || 'shared_initialization_failed');
    return response.status(503).json({ error: 'Chưa kết nối được SQL dùng chung.' });
  }
}
