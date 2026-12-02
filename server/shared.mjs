import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';

const tiers = { MEMBER: 0, SILVER: 0, GOLD: 5, DIAMOND: 10 };
const codePattern = /^[A-Za-z0-9_-]{20,80}$/;
const statement = (sql, ...args) => ({ sql, args });
const hash = value => createHash('sha256').update(value).digest();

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

function bearer(request, secret) {
  const prefix = 'Bearer ';
  const header = request.headers.authorization || '';
  return header.startsWith(prefix) && timingSafeEqual(hash(header.slice(prefix.length)), hash(secret));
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
      if (!bearer(request, staffKey)) return send(401, { error: 'Khóa nhân viên không hợp lệ.' });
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
      if (method === 'POST' && path === '/credits') {
        const { orderId, memberId, total } = await jsonBody(request);
        if (!/^ORD-[0-9a-f-]{36}$/.test(orderId) || !/^VIP-[0-9a-f-]{36}$/.test(memberId)
            || !Number.isSafeInteger(total) || total < 0 || total > 1000000000) {
          return send(400, { error: 'Giao dịch tích điểm không hợp lệ.' });
        }
        if (!await readMember('id', memberId)) return send(404, { error: 'Không tìm thấy hồ sơ để tích điểm.' });
        await database.execute(statement(`INSERT INTO vip_credits VALUES (?, ?, ?, ?, ?)
          ON CONFLICT(order_id) DO NOTHING`, orderId, memberId, total, Math.floor(total / 10000), now));
        const credit = (await database.execute(statement('SELECT member_id, total FROM vip_credits WHERE order_id = ?', orderId))).rows[0];
        if (credit.member_id !== memberId || Number(credit.total) !== total) return send(409, { error: 'Đơn đã tích điểm với thông tin khác.' });
        return send(200, { member: await readMember('id', memberId) });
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
        const view = {
          method: display.method, phase: display.phase, total: display.total,
          orderNumber: String(display.orderNumber || '').slice(0, 16),
          reference: String(display.reference || '').slice(0, 32),
          bank: /^\d{6}$/.test(display.bank || '') ? display.bank : '',
          account: /^\d{4,19}$/.test(display.account || '') ? display.account : '',
          owner: String(display.owner || '').trim().slice(0, 80), expiresAt: limit + (display.phase === 'PAID' ? 90000 : 300000)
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
