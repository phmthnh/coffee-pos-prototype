import { createStore } from './store.mjs';
import { randomUUID } from 'node:crypto';
import { loyaltyTiers, memberColumns, memberView } from './loyalty.mjs';

const codePattern = /^[A-Za-z0-9_-]{20,80}$/;
const statement = (sql, ...args) => ({ sql, args });
const customerPageSize = 25;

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
  `CREATE INDEX IF NOT EXISTS vip_credit_member ON vip_credits(member_id, created_at DESC)`,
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
    statement(`SELECT ${memberColumns} FROM vip_members m WHERE ${column === 'phone' ? 'm.phone' : 'm.id'}=?`, id)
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
    const requestScreen = path.match(/^\/display\/([A-Za-z0-9_-]{20,80})\/requests$/)?.[1];
    const now = new Date().toISOString();

    try {
      if (method === 'GET' && path === '/health') return send(200, { service: 'quay-ca-phe', ready: true });
      if (method === 'POST' && requestScreen) {
        return send(200, { requests:await store.submitCustomerRequest(requestScreen, await jsonBody(request)) });
      }
      if (method === 'GET' && screen) {
        const row = (await database.execute(statement(`SELECT s.username, a.enabled, a.role, p.document
          FROM counter_screens s JOIN staff_accounts a ON a.username = s.username
          LEFT JOIN counter_displays p ON p.id = s.id AND p.expires_at > ? WHERE s.id = ?`, Date.now(), screen))).rows[0];
        const paired = Boolean(row && Number(row.enabled) && ['CASHIER','MANAGER','ADMIN'].includes(row.role));
        if (!paired) return send(200, { paired, display:null, requests:[] });
        const [display, requests] = await Promise.all([store.counterDisplay(row.username, row.document ? JSON.parse(row.document) : null),
          store.counterRequests(screen)]);
        return send(200, { paired, display, requests });
      }
      const actor = await store.authenticate(request);
      if (/^\/(?:auth|accounts|store|pickup|catalog)(?:\/|$)/.test(path)) {
        const reply = await store.route(method, path, request, () => jsonBody(request), actor);
        return send(reply.status, reply.data);
      }
      if (!actor) return send(401, { error: 'Đăng nhập bằng tài khoản nhân viên.' });
      if (!['CASHIER','MANAGER','ADMIN'].includes(actor.role)) return send(403, { error: 'Vai trò không có quyền.' });
      if (method === 'GET' && path === '/session') return send(200, { ready: true });
      if (method === 'GET' && path === '/counter-requests') {
        const { rows } = await database.execute(statement('SELECT id FROM counter_screens WHERE username=?', actor.username));
        return send(200, { requests:await store.counterRequests(rows[0]?.id) });
      }
      if (method === 'POST' && path === '/members/find') {
        const phone = phoneNumber((await jsonBody(request)).phone);
        if (!/^0[0-9]{9,10}$/.test(phone)) return send(400, { error: 'Số điện thoại không hợp lệ.' });
        return send(200, { member: await readMember('phone', phone) });
      }
      const historyId = path.match(/^\/members\/(VIP-[0-9a-f-]{36})\/orders$/)?.[1];
      if (method === 'GET' && (path === '/members' || historyId)) {
        if (!['MANAGER','ADMIN'].includes(actor.role)) return send(403, { error:'Cần quyền quản lý để xem hồ sơ và lịch sử mua.' });
        const page = Number(url.searchParams.get('page') || 0);
        if (!Number.isSafeInteger(page) || page < 0 || page > 100000) return send(400, { error:'Trang không hợp lệ.' });
        const offset = page * customerPageSize;
        if (historyId) {
          const member = await readMember('id', historyId);
          if (!member) return send(404, { error:'Không tìm thấy hồ sơ.' });
          const { rows } = await database.execute(statement(`SELECT l.document, l.total, l.payment, l.channel,
            r.created_at AS refunded_at FROM vip_credits c
            JOIN cafe_order_ledger l ON l.id=c.order_id LEFT JOIN cafe_refunds r ON r.order_id=c.order_id
            WHERE c.member_id=? ORDER BY c.created_at DESC,c.rowid DESC LIMIT ? OFFSET ?`,
            historyId, customerPageSize + 1, offset));
          const orders = rows.slice(0,customerPageSize).map(row => {
            const { orderNumber, timestamp, items, refund } = JSON.parse(row.document);
            return { orderNumber, timestamp, items:(items || []).map(({ name, qty, size, lineTotal }) => ({ name, qty, size, lineTotal })),
              total:Number(row.total), method:row.payment, channel:row.channel,
              status:row.refunded_at ? 'REFUNDED' : refund?.status === 'PENDING' ? 'REFUND_PENDING' : 'PAID' };
          });
          return send(200, { member, orders, hasNext:rows.length > customerPageSize });
        }
        const query = (url.searchParams.get('q') || '').trim().slice(0,100);
        const phone = phoneNumber(query);
        const { rows } = await database.execute(statement(`SELECT ${memberColumns} FROM vip_members m
          WHERE ?='' OR (?<>'' AND instr(m.phone,?)>0) OR instr(replace(lower(m.name),'Đ','đ'),?)>0
          ORDER BY m.name COLLATE NOCASE, m.id LIMIT ? OFFSET ?`,
          query, phone, phone, query.toLocaleLowerCase('vi'), customerPageSize + 1, offset));
        return send(200, { members:rows.slice(0,customerPageSize).map(memberView), hasNext:rows.length > customerPageSize, tiers:loyaltyTiers });
      }
      const memberId = path.match(/^\/members\/(VIP-[0-9a-f-]{36})$/)?.[1];
      if ((method === 'POST' && path === '/members') || (method === 'PATCH' && memberId)) {
        const body = await jsonBody(request);
        const phone = phoneNumber(body.phone);
        const name = String(body.name || '').trim();
        const tier = String(body.tier || '');
        if (!/^0[0-9]{9,10}$/.test(phone) || name.length < 2 || name.length > 100 || !loyaltyTiers.some(entry => entry.id === tier)) {
          return send(400, { error: 'Kiểm tra tên, số điện thoại và hạng thành viên.' });
        }
        if (actor.role === 'CASHIER' && (memberId || tier !== 'MEMBER')) {
          return send(403, { error: 'Thu ngân có thể tạo hồ sơ hạng Thành viên. Cần quản lý để sửa hồ sơ hoặc đổi hạng.' });
        }
        const id = memberId || 'VIP-' + randomUUID();
        if (memberId && !await readMember('id', id)) return send(404, { error: 'Không tìm thấy hồ sơ.' });
        try {
          if (memberId) {
            await database.batch([
              statement('UPDATE vip_members SET phone = ?, name = ?, tier = ?, updated_at = ? WHERE id = ?', phone, name, tier, now, id),
              statement('UPDATE cafe_shop SET revision=revision+1 WHERE id=1')
            ], 'write');
          } else {
            await database.execute(statement('INSERT INTO vip_members (id, phone, name, tier, updated_at) VALUES (?, ?, ?, ?, ?)', id, phone, name, tier, now));
          }
        } catch (error) {
          if (/unique.*phone|phone.*unique/i.test(error.message)) return send(409, { error: 'Số điện thoại đã có hồ sơ.' });
          throw error;
        }
        return send(memberId ? 200 : 201, { member: await readMember('id', id) });
      }
      if (method === 'POST' && path === '/counter-screen') {
        const { previousScreen } = await jsonBody(request);
        const read = async () => (await database.execute(statement('SELECT id FROM counter_screens WHERE username = ?', actor.username))).rows[0];
        let link = await read();
        if (!link) {
          const candidates = codePattern.test(previousScreen || '') ? [previousScreen, randomUUID()] : [randomUUID()];
          for (const id of candidates) {
            await database.execute(statement('INSERT INTO counter_screens VALUES (?, ?) ON CONFLICT DO NOTHING', id, actor.username));
            link = await read();
            if (link) break;
          }
        }
        if (!link) return send(409, { error: 'Chưa ghép được màn hình quầy. Thử lại.' });
        return send(200, { screen: link.id });
      }
      if (method === 'PUT' && screen) {
        const owner = (await database.execute(statement('SELECT username FROM counter_screens WHERE id = ?', screen))).rows[0];
        if (owner?.username !== actor.username) return send(403, { error: 'Màn hình chưa ghép với tài khoản này.' });
        const { display, reference } = await jsonBody(request);
        const validReference = value => /^[A-Z0-9 ]{3,32}$/.test(value || '');
        if (display === null && validReference(reference)) {
          await database.execute(statement(`DELETE FROM counter_displays WHERE id = ? AND json_extract(document, '$.reference') = ?`, screen, reference));
          return send(200, { ready: true });
        }
        if (!display || display.phase !== 'PENDING' || !['CASH', 'VIETQR'].includes(display.method) || !validReference(display.reference)
            || !Number.isSafeInteger(display.total) || display.total < 0 || display.total > 1000000000 ||
            !Array.isArray(display.lineIds) || !display.lineIds.length || display.lineIds.length > 100 ||
            display.lineIds.some(id => typeof id !== 'string' || id.length > 64)) {
          return send(400, { error: 'Nội dung hiển thị không hợp lệ.' });
        }
        const preview = await store.prepareCounterPayment(actor.username, display);
        const view = { ...preview, expiresAt: Date.now() + 300000 };
        await database.batch([
          statement('DELETE FROM counter_displays WHERE expires_at <= ?', Date.now()),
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
