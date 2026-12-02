import { createStore } from './store.mjs';
import { randomUUID } from 'node:crypto';

const tiers = { MEMBER: 0, SILVER: 0, GOLD: 5, DIAMOND: 10 };
const codePattern = /^[A-Za-z0-9_-]{20,80}$/;
const statement = (sql, ...args) => ({ sql, args });

const schema = [
  `CREATE TABLE IF NOT EXISTS vip_members (
    id TEXT PRIMARY KEY, phone TEXT NOT NULL UNIQUE, name TEXT NOT NULL, tier TEXT NOT NULL
      CHECK(tier IN ('MEMBER','SILVER','GOLD','DIAMOND')),
    points INTEGER NOT NULL DEFAULT 0, total_spent INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS vip_credits (
    order_id TEXT PRIMARY KEY, member_id TEXT NOT NULL REFERENCES vip_members(id),
    total INTEGER NOT NULL CHECK(total >= 0), points INTEGER NOT NULL CHECK(points >= 0), created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS counter_displays (
    id TEXT PRIMARY KEY, document TEXT NOT NULL, expires_at INTEGER NOT NULL
  )`,
  `CREATE TRIGGER IF NOT EXISTS credit_member AFTER INSERT ON vip_credits
  BEGIN
    UPDATE vip_members SET points = points + NEW.points, total_spent = total_spent + NEW.total,
      updated_at = NEW.created_at WHERE id = NEW.member_id;
  END`
];

function phoneNumber(value) {
  return String(value || '').trim().replace(/[ .-]/g, '').replace(/^(?:\+84|84)/, '0');
}

function memberView(row) {
  return row && { id: row.id, phone: row.phone, name: row.name, tier: row.tier, discountPct: tiers[row.tier],
    points: Number(row.points), totalSpent: Number(row.total_spent) };
}

async function jsonBody(request) {
  let body = '';
  if (!(request.headers['content-type'] || '').startsWith('application/json')) {
    throw Object.assign(new Error('Cần gửi nội dung JSON.'), { status: 415 });
  }
  if (request.body !== undefined) {
    body = Buffer.isBuffer(request.body) ? request.body.toString('utf8')
      : typeof request.body === 'string' ? request.body : JSON.stringify(request.body);
  } else {
    for await (const chunk of request) {
      body += chunk;
      if (Buffer.byteLength(body) > 16000) break;
    }
  }
  if (Buffer.byteLength(body || '') > 16000) throw Object.assign(new Error('Nội dung quá dài.'), { status: 413 });
  try {
    const value = JSON.parse(body);
    if (!value || Array.isArray(value) || typeof value !== 'object') throw new Error();
    return value;
  } catch {
    throw Object.assign(new Error('Nội dung JSON không hợp lệ.'), { status: 400 });
  }
}

export async function makeHandler(database, { staffKey, allowedOrigins }) {
  await database.batch(schema.map(sql => statement(sql)));
  const store = await createStore(database, staffKey);
  await database.execute(statement(`CREATE TRIGGER IF NOT EXISTS reverse_member_credit AFTER INSERT ON cafe_refunds
  BEGIN
    UPDATE vip_members SET
      points = MAX(0, points - (SELECT points FROM vip_credits WHERE order_id = NEW.order_id)),
      total_spent = MAX(0, total_spent - (SELECT total FROM vip_credits WHERE order_id = NEW.order_id)),
      updated_at = NEW.created_at
      WHERE id = (SELECT member_id FROM vip_credits WHERE order_id = NEW.order_id);
  END`));
  const readMember = async (column, id) => memberView((await database.execute(
    statement(column === 'phone' ? 'SELECT * FROM vip_members WHERE phone = ?' : 'SELECT * FROM vip_members WHERE id = ?', id)
  )).rows[0]);

  return async function handle(request, response) {
    const origin = request.headers.origin;
    const send = (status, data) => {
      response.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store',
        ...(origin && allowedOrigins.has(origin) ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' } : {})
      });
      response.end(data ? JSON.stringify(data) : undefined);
    };
    if (origin && !allowedOrigins.has(origin)) return send(403, { error: 'Địa chỉ web chưa được cấp quyền.' });
    if (request.method === 'OPTIONS' && origin) {
      response.writeHead(204, {
        'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'GET, POST, PATCH, PUT, OPTIONS',
        'Access-Control-Allow-Headers': 'Authorization, Content-Type', Vary: 'Origin'
      });
      return response.end();
    }
    const url = new URL(request.url, 'http://localhost');
    const path = url.searchParams.get('route') || url.pathname.replace(/^\/api\/shared(?=\/|$)/, '');
    const method = request.method;
    const screen = path.match(/^\/display\/([A-Za-z0-9_-]{20,80})$/)?.[1];
    const now = new Date().toISOString();

    try {
      if (method === 'GET' && path === '/health') return send(200, { service: 'quay-ca-phe', ready: true });
      if (method === 'GET' && screen) {
        const row = (await database.execute(statement('SELECT document FROM counter_displays WHERE id = ? AND expires_at > ?', screen, Date.now()))).rows[0];
        return send(200, { display: row ? JSON.parse(row.document) : null });
      }
      const actor = await store.authenticate(request);
      if (/^\/(?:auth|accounts|store|pickup|catalog)(?:\/|$)/.test(path)) {
        const reply = await store.route(method, path, request, () => jsonBody(request), actor);
        return send(reply.status, reply.data);
      }
      if (!actor) return send(401, { error: 'Đăng nhập bằng tài khoản nhân viên.' });
      if (!['CASHIER','MANAGER','ADMIN'].includes(actor.role)) return send(403, { error: 'Vai trò không có quyền.' });
      if (method === 'GET' && path === '/session') return send(200, { ready: true });
      if (method === 'POST' && path === '/members/find') {
        const phone = phoneNumber((await jsonBody(request)).phone);
        if (!/^0[0-9]{9,10}$/.test(phone)) return send(400, { error: 'Số điện thoại không hợp lệ.' });
        return send(200, { member: await readMember('phone', phone) });
      }
      const memberId = path.match(/^\/members\/(VIP-[0-9a-f-]{36})$/)?.[1];
      if ((method === 'POST' && path === '/members') || (method === 'PATCH' && memberId)) {
        const body = await jsonBody(request);
        const phone = phoneNumber(body.phone);
        const name = String(body.name || '').trim();
        const tier = String(body.tier || '');
        if (!/^0[0-9]{9,10}$/.test(phone) || name.length < 2 || name.length > 100 || !Object.hasOwn(tiers, tier)) {
          return send(400, { error: 'Kiểm tra tên, số điện thoại và hạng thành viên.' });
        }
        if (actor.role === 'CASHIER' && (memberId || tier !== 'MEMBER')) {
          return send(403, { error: 'Thu ngân có thể tạo hồ sơ hạng Thành viên. Cần quản lý để sửa hồ sơ hoặc đổi hạng.' });
        }
        const id = memberId || 'VIP-' + randomUUID();
        if (memberId && !await readMember('id', id)) return send(404, { error: 'Không tìm thấy hồ sơ.' });
        try {
          await database.execute(memberId
            ? statement('UPDATE vip_members SET phone = ?, name = ?, tier = ?, updated_at = ? WHERE id = ?', phone, name, tier, now, id)
            : statement('INSERT INTO vip_members (id, phone, name, tier, updated_at) VALUES (?, ?, ?, ?, ?)', id, phone, name, tier, now));
        } catch (error) {
          if (/unique.*phone|phone.*unique/i.test(error.message)) return send(409, { error: 'Số điện thoại đã có hồ sơ.' });
          throw error;
        }
        return send(memberId ? 200 : 201, { member: await readMember('id', id) });
      }
      if (method === 'PUT' && screen && codePattern.test(screen)) {
        const { display } = await jsonBody(request);
        const limit = Date.now();
        if (display === null) {
          await database.execute(statement('DELETE FROM counter_displays WHERE id = ?', screen));
          return send(200, { ready: true });
        }
        if (!display || !['CASH', 'VIETQR'].includes(display.method) || !['PENDING', 'PAID'].includes(display.phase)
          || !Number.isSafeInteger(display.total) || display.total < 0 || display.total > 1000000000) {
          return send(400, { error: 'Nội dung hiển thị không hợp lệ.' });
        }
        const details = await store.displayDetails(actor, display);
        if (display.phase === 'PENDING' && display.method === 'VIETQR' && !details.bank) {
          return send(409, { error: 'Chưa cấu hình tài khoản nhận tiền.' });
        }
        const view = {
          method: display.method, phase: display.phase, total: display.total,
          orderNumber: String(display.orderNumber || '').slice(0, 16),
          reference: /^[A-Z0-9 ]{3,32}$/.test(display.reference || '') ? display.reference : '',

          buzzerNumber: Number.isInteger(display.buzzerNumber) && display.buzzerNumber >= 1 && display.buzzerNumber <= 99 ? display.buzzerNumber : null,
          estimatedReadyAt: Number.isSafeInteger(display.estimatedReadyAt) ? display.estimatedReadyAt : null,
          ...details,
          expiresAt: limit + (display.phase === 'PAID' ? 90000 : 300000)
        };
        await database.batch([
          statement('DELETE FROM counter_displays WHERE expires_at <= ?', limit),
          statement(`INSERT INTO counter_displays VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE
            SET document = excluded.document, expires_at = excluded.expires_at`, screen, JSON.stringify(view), view.expiresAt)
        ]);
        return send(200, { ready: true });
      }
      return send(404, { error: 'Không tìm thấy thao tác.' });
    } catch (error) {
      if (!error.status) console.error(error.code || 'database_error');
      return send(error.status || 500, { error: error.status ? error.message : 'Máy chủ chưa xử lý được yêu cầu.' });
    }
  };
}
