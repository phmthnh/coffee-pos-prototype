import { randomUUID, randomBytes, createHash, scryptSync, timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { memberColumns, publicMember } from './loyalty.mjs';

const source = readFileSync(new URL('../db-seed.js', import.meta.url), 'utf8');
const statement = (sql, ...args) => ({ sql, args });
const tokenHash = token => createHash('sha256').update(token).digest('hex');
const roles = ['CASHIER','BARISTA','MANAGER','ADMIN'];
const staff = ['CASHIER', 'MANAGER', 'ADMIN'];
const kitchen = ['BARISTA', 'MANAGER', 'ADMIN'];
const managers = ['MANAGER', 'ADMIN'];
const paymentMethods = ['CASH','VIETQR'];
const channels = ['DINE_IN','TAKEAWAY','GRABFOOD','SHOPEEFOOD'];
const uuid = /^[a-f0-9-]{36}$/i;
const loginName = /^[a-z0-9_.-]{3,32}$/;
const error = (message, status = 400) => Object.assign(new Error(message), { status });

const schema = [
  `CREATE TABLE IF NOT EXISTS staff_accounts (username TEXT PRIMARY KEY, password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('CASHIER','BARISTA','MANAGER','ADMIN')), enabled INTEGER NOT NULL DEFAULT 1)`,
  `CREATE TABLE IF NOT EXISTS counter_screens (
    id TEXT PRIMARY KEY, username TEXT NOT NULL UNIQUE REFERENCES staff_accounts(username))`,
  `CREATE TABLE IF NOT EXISTS counter_item_requests (
    id TEXT PRIMARY KEY, screen_id TEXT NOT NULL REFERENCES counter_screens(id),
    item_id TEXT NOT NULL, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL,
    status TEXT NOT NULL CHECK(status IN ('PENDING','ADDED','DISMISSED')))`,
  `CREATE UNIQUE INDEX IF NOT EXISTS pending_counter_item ON counter_item_requests(screen_id, item_id) WHERE status='PENDING'`,
  `CREATE TABLE IF NOT EXISTS staff_sessions (token_hash TEXT PRIMARY KEY, username TEXT NOT NULL,
    expires_at INTEGER NOT NULL, FOREIGN KEY(username) REFERENCES staff_accounts(username))`,
  `CREATE TABLE IF NOT EXISTS login_throttle (bucket TEXT PRIMARY KEY, attempts INTEGER NOT NULL, expires_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS cafe_shop (id INTEGER PRIMARY KEY CHECK(id = 1), revision INTEGER NOT NULL, last_op TEXT, document TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS cafe_operations (id TEXT PRIMARY KEY, actor TEXT NOT NULL, created_at TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS cafe_account_audit (id TEXT PRIMARY KEY, timestamp TEXT NOT NULL, actor TEXT NOT NULL,
    role TEXT NOT NULL, action TEXT NOT NULL, entity TEXT NOT NULL, summary TEXT NOT NULL, beforeJson TEXT NOT NULL, afterJson TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS cafe_order_ledger (id TEXT PRIMARY KEY, actor TEXT NOT NULL, created_at TEXT NOT NULL,
    total INTEGER NOT NULL, payment TEXT NOT NULL, channel TEXT NOT NULL, chip INTEGER, document TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS cafe_fulfillment_events (id TEXT PRIMARY KEY, order_id TEXT NOT NULL, actor TEXT NOT NULL,
    action TEXT NOT NULL, created_at TEXT NOT NULL, document TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS cafe_refunds (order_id TEXT PRIMARY KEY, actor TEXT NOT NULL, created_at TEXT NOT NULL,
    total INTEGER NOT NULL, payment TEXT NOT NULL, document TEXT NOT NULL)`
];

function encodePassword(password) {
  const salt = randomBytes(16).toString('hex');
  return salt + ':' + scryptSync(password, salt, 64).toString('hex');
}

function validPassword(password, encoded) {
  if (!encoded) return false;
  const [salt, key] = encoded.split(':');
  return timingSafeEqual(scryptSync(password, salt, 64), Buffer.from(key, 'hex'));
}

function model(document) {
  const scope = {
    crypto: { randomUUID }, structuredClone, console, localStorage: { getItem: () => null },
    FnBSQL: { init: create => Promise.resolve(document || create()), save() {} }
  };
  runInNewContext(source, scope, { filename: 'db-seed.js', timeout: 1000 });
  return scope.FnBDB.initialize(() => {}).then(() => scope.FnBDB);
}

function resetRegister(template) {
  return { cart: { ...template, orderId: 'DRAFT-' + randomUUID(), buzzerNumber: null,
    customerId: null, customerName: 'Khách lẻ', customerPhone: '', customerTier: '', sharedMember: null,
    voucherCode: '', manualDiscount: 0, items: [] }, held: [], version: 0 };
}

function project(shop, register, actor) {
  if (actor.role === 'BARISTA') {
    const { storeName, branchName, chipCount, minPrepMinutes } = shop.storeSettings || {};
    return {
      storeSettings: { storeName, branchName, chipCount, minPrepMinutes },
      activeCart: { items: [], channel:'DINE_IN' }, heldOrders: [],
      rawMaterials: [], modifiers: { iceLevels:shop.modifiers.iceLevels }, loyaltyMembers: [],
      menuItems: shop.menuItems.map(({ id, name, iconType, prices, photoUrl, archived, isOutOfStock }) =>
        ({ id, name, iconType, prices, photoUrl, archived, isOutOfStock })),
      vouchers: shop.vouchers,
      kdsTickets: shop.kdsTickets, kdsCompletedHistory: shop.kdsCompletedHistory || [],
      completedOrders: shop.completedOrders.filter(order => ['PREPARING','READY'].includes(order.pickupStatus))
        .map(({ id, orderNumber, buzzerNumber, estimatedReadyAt, pickupStatus, pickupNotifiedAt, priority, items, channel }) =>
          ({ id, orderNumber, buzzerNumber, estimatedReadyAt, pickupStatus, pickupNotifiedAt, priority, channel,
            items: items?.map(({ itemId, name, size, qty, sugar, ice, toppings, note }) =>
              ({ itemId, name, size, qty, sugar, ice, toppings, note })) })),
      delivery: {}, auditLogs: [], taxConfig: {}, shiftInfo: {}
    };
  }
  const { registers, activeCart, heldOrders, loyaltyMembers, vatInvoicesIssued, ...possible } = shop;
  const view = { ...possible, activeCart: register.cart, heldOrders: register.held, loyaltyMembers: [], vatInvoicesIssued: [] };
  if (!managers.includes(actor.role)) {
    view.staffPayroll = [];
    view.fixedOpexItems = [];
    view.financialBaseline = {};
    view.branches = [];
    view.inventoryMovements = [];
    view.rawMaterials = view.rawMaterials.map(raw => ({ id: raw.id, name: raw.name, conversionToRecipe: raw.conversionToRecipe,
      yieldPct: raw.yieldPct, stockUnit: raw.stockUnit, recipeUnit: raw.recipeUnit, movingWeightedAvgCost: 0, currentMarketPrice: 0 }));
    view.completedOrders = view.completedOrders.map(({ accountingCogs, marketCogs, channelCommission, paymentMdrFee, ...order }) =>
      ({ ...order, items: order.items?.map(({lineAccountingCogs,lineMarketCogs,...item}) => item) }));
  }
  if (actor.role !== 'ADMIN') view.auditLogs = [];
  view.taxConfig = { ...view.taxConfig };
  delete view.taxConfig.managerOverridePin;
  delete view.feedbackNotes;
  return view;
}

const draftCommands = new Set(['addToCart','updateCartItem','removeCartItem','setCartMeta','clearCart','holdCart','restoreHeldCart','deleteHeldCart','checkoutActiveCart','splitCheckout']);
const permissions = {
  addToCart: staff, updateCartItem: staff, removeCartItem: staff, setCartMeta: staff, clearCart: staff, holdCart: staff,
  restoreHeldCart: staff, deleteHeldCart: staff, checkoutActiveCart: staff, splitCheckout: staff,
  bumpKdsTicket: kitchen, collectPickup: roles, notifyPickup: roles, setOrderPriority: roles, refundOrder: staff, openShift: staff, saveDelivery: staff,
  saveOffer: managers, saveCatalogItem: managers, setProductArchived: managers, updateCatalogRecipe: managers,
  updateRawMaterialMarketPrice: managers, createPurchaseOrderReceipt: managers, recordInventoryWasteOrStocktake: managers,
  reconcileStocktake: managers, updateIngredientProfile: managers, updateStaffPayroll: managers, incrementStaffBonus: managers,
  toggleMenuItemOutOfStock: managers, closeShiftZReport: staff,
  saveStoreSettings: ['ADMIN'], updateTaxConfig: ['ADMIN'], recordCashDrawerRequest: staff, dismissCustomerRequest: staff
};

function validateLine(model, input = {}, editing) {
  const { modifiers } = model.getState();
  const result = {};
  if (input.qty !== undefined) {
    if (!Number.isInteger(input.qty) || input.qty < 1 || input.qty > 50) throw error('Số lượng mỗi dòng phải từ 1 đến 50.');
    result.qty = input.qty;
  }
  for (const [field, choices] of [['size', modifiers.sizes], ['sugar', modifiers.sugarLevels], ['ice', modifiers.iceLevels]]) {
    if (input[field] !== undefined) {
      if (!choices.some(choice => choice.code === input[field])) throw error('Tùy chọn món không hợp lệ.');
      result[field] = input[field];
    }
  }
  if (input.note !== undefined) result.note = String(input.note).slice(0,250);
  if (input.toppings !== undefined) {
    if (!Array.isArray(input.toppings) || input.toppings.length > 20) throw error('Topping không hợp lệ.');
    result.toppings = [...new Set(input.toppings.map(topping => topping?.id || topping))].map(id => {
      const topping = modifiers.toppings.find(entry => entry.id === id);
      if (!topping) throw error('Topping không hợp lệ.');
      return { id: topping.id, name: topping.name, price: topping.price };
    });
  }
  if (!editing && /^CI-[a-f0-9-]{36}$/i.test(input.lineId || '')) result.lineId = input.lineId;
  return result;
}

export async function createStore(database, bootstrapKey) {
  await database.batch(schema.map(sql => statement(sql)));
  const run = (sql, ...values) => database.execute(statement(sql, ...values));
  const first = async (sql, ...values) => (await run(sql, ...values)).rows[0];
  async function counterRequests(screen) {
    if (!screen) return [];
    return (await run(`SELECT id, item_id AS itemId FROM counter_item_requests
      WHERE screen_id=? AND status='PENDING' AND expires_at>? ORDER BY created_at, id`, screen, Date.now())).rows;
  }

  async function submitCustomerRequest(screen, { id, itemId }) {
    if (typeof id !== 'string' || !uuid.test(id) || typeof itemId !== 'string' || !/^[A-Za-z0-9_-]{3,64}$/.test(itemId)) {
      throw error('Yêu cầu món không hợp lệ.');
    }
    const now = Date.now();
    const available = `EXISTS (SELECT 1 FROM cafe_shop s, json_each(s.document,'$.menuItems') AS product
      WHERE s.id=1 AND json_extract(product.value,'$.id')=?
      AND COALESCE(json_extract(product.value,'$.archived'),0)=0 AND COALESCE(json_extract(product.value,'$.isOutOfStock'),0)=0)`;
    const [, inserted] = await database.batch([
      statement('DELETE FROM counter_item_requests WHERE expires_at<=?', now),
      statement(`INSERT INTO counter_item_requests
        SELECT ?,s.id,?,?,?,'PENDING' FROM counter_screens s JOIN staff_accounts a ON a.username=s.username
        WHERE s.id=? AND a.enabled=1 AND a.role IN ('CASHIER','MANAGER','ADMIN') AND ${available}
          AND (SELECT COUNT(*) FROM counter_item_requests r WHERE r.screen_id=s.id AND r.status='PENDING')<12
        ON CONFLICT DO NOTHING`, id, itemId, now, now + 10 * 60_000, screen, itemId)
    ], 'write');
    if (Number(inserted.rowsAffected) !== 1) {
      const existing = await first(`SELECT id FROM counter_item_requests WHERE screen_id=? AND item_id=?
        AND (id=? OR status='PENDING') ORDER BY status='PENDING' DESC LIMIT 1`, screen, itemId, id);
      if (!existing) throw error('Quầy chưa thể nhận món này. Kiểm tra thực đơn hoặc báo thu ngân.',409);
    }
    return counterRequests(screen);
  }
  const snapshot = async () => {
    const saved = await first('SELECT revision,document FROM cafe_shop WHERE id=1');
    if (saved) {
      const shop = JSON.parse(saved.document);
      if (!shop.shiftInfo.status) {
        const existing = shop.completedOrders.filter(order => order.isSessionOrder);
        if (!existing.length && !shop.kdsTickets.length) shop.shiftInfo = { ...shop.shiftInfo, status: 'CLOSED',
          cashSalesToday: 0, vietQrSalesToday: 0, cardSalesToday: 0, eWalletSalesToday: 0,
          refundsOrVoidsCount: 0, refundsOrVoidsAmount: 0, cashInDrawerExpected: 0, openingFloatCash: 0 };
      }
      const activeChips = new Set(shop.completedOrders.filter(order => ['PREPARING', 'READY'].includes(order.pickupStatus))
        .map(order => order.buzzerNumber));
      for (const order of [...shop.completedOrders].reverse()) {
        const delivery = shop.delivery?.[order.id];
        if (!order.isSessionOrder || order.pickupStatus || !['PREPARING', 'READY'].includes(delivery?.status)) continue;
        const ticket = shop.kdsTickets.find(entry => entry.orderId === order.id);
        const chip = Array.from({ length: shop.storeSettings?.chipCount || 30 }, (_, index) => index + 1)
          .find(number => !activeChips.has(number));
        if (!chip) continue;
        activeChips.add(chip);
        Object.assign(order, { buzzerNumber: chip, pickupStatus: delivery.status, estimatedReadyAt: (ticket?.createdAt || Date.now()) + 240000 });
        if (ticket) Object.assign(ticket, { buzzerNumber: chip, estimatedReadyAt: order.estimatedReadyAt });
      }
      return { revision: Number(saved.revision), shop };
    }
    const seed = (await model()).getState();
    seed.completedOrders = [];
    seed.kdsTickets = [];
    seed.kdsArchive = [];
    seed.loyaltyMembers = [];
    seed.auditLogs = [];
    seed.heldOrders = [];
    seed.tables = [];
    seed.delivery = {};
    seed.registers = {};
    await run('INSERT INTO cafe_shop VALUES (1,0,NULL,?) ON CONFLICT(id) DO NOTHING', JSON.stringify(seed));
    return snapshot();
  };

  async function view({ revision, shop }, actor) {
    const draft = (Object.hasOwn(shop.registers,actor.username) && shop.registers[actor.username]) || resetRegister(shop.activeCart);
    const state = project(shop, draft, actor);
    if (state.activeCart.sharedMember?.id && staff.includes(actor.role)) {
      const member = await first(`SELECT ${memberColumns} FROM vip_members m WHERE m.id=?`, state.activeCart.sharedMember.id);
      if (member) {
        const sharedMember = publicMember(member);
        state.activeCart = { ...state.activeCart, sharedMember, customerTier:sharedMember.tier };
      }
    }
    if (actor.role === 'ADMIN') {
      const { rows } = await run('SELECT * FROM cafe_account_audit ORDER BY rowid DESC');
      state.auditLogs = [...rows, ...state.auditLogs].sort((a,b) => b.timestamp.localeCompare(a.timestamp));
    }
    return { actor, revision, draftVersion: draft.version, state };
  }

  function accountAudit(actor, action, entity, before, after) {
    const timestamp = new Date().toLocaleString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });
    return statement('INSERT INTO cafe_account_audit VALUES (?,?,?,?,?,?,?,?,?)', 'ACCOUNT-' + randomUUID(), timestamp,
      actor.username, actor.role, action, entity, 'Cập nhật tài khoản ' + entity, JSON.stringify(before), JSON.stringify(after));
  }

  async function authenticate(request) {
    const header = request.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    if (!/^[a-f0-9]{64}$/i.test(token)) return null;
    return await first(`SELECT a.username, a.role FROM staff_sessions AS s
      JOIN staff_accounts AS a ON a.username=s.username WHERE s.token_hash=? AND s.expires_at>? AND a.enabled=1`, tokenHash(token), Date.now()) || null;
  }

  async function login(body, request) {
    const username = String(body.username || '').trim().toLowerCase();
    const password = String(body.password || '');
    if (!loginName.test(username) || password.length > 200 || !password) throw error('Tài khoản hoặc mật khẩu không hợp lệ.',401);
    const ip = String(request.headers['x-vercel-forwarded-for'] || request.socket?.remoteAddress || 'local');
    const now = Date.now();
    const bucket = tokenHash(username + '|' + ip);
    const attempts = await first(`INSERT INTO login_throttle VALUES (?,1,?) ON CONFLICT(bucket) DO UPDATE SET
      attempts=CASE WHEN expires_at<=? THEN 1 ELSE attempts+1 END,
      expires_at=CASE WHEN expires_at<=? THEN excluded.expires_at ELSE expires_at END
      RETURNING attempts`, bucket, now + 600000, now, now);
    if (Number(attempts.attempts) > 10) throw error('Thử lại sau 10 phút.',429);
    let account = await first('SELECT * FROM staff_accounts WHERE username=?', username);
    if (!account && username === 'admin' && timingSafeEqual(Buffer.from(tokenHash(password)), Buffer.from(tokenHash(bootstrapKey)))) {
      await run("INSERT INTO staff_accounts (username,password_hash,role) VALUES ('admin',?,'ADMIN') ON CONFLICT(username) DO NOTHING", encodePassword(password));
      account = await first('SELECT * FROM staff_accounts WHERE username=?', username);
    }
    const hash = account?.password_hash || ('0'.repeat(32) + ':' + '0'.repeat(128));
    if (!validPassword(password, hash) || !account?.enabled) throw error('Tài khoản hoặc mật khẩu không hợp lệ.',401);
    const token = randomBytes(32).toString('hex');
    await database.batch([
      statement('DELETE FROM login_throttle WHERE bucket=? OR expires_at<=?', bucket, now),
      statement('DELETE FROM staff_sessions WHERE expires_at<=?', now),
      statement('INSERT INTO staff_sessions VALUES (?,?,?)', tokenHash(token), username, now + 12*3600000)
    ]);
    return { token, ...await view(await snapshot(), { username, role: account.role }) };
  }

  async function perform(actor, body) {
    const { name, args, operationId, draftVersion } = body;
    if (!Object.hasOwn(permissions, name) || !permissions[name].includes(actor.role)) throw error('Vai trò không có quyền thực hiện thao tác này.',403);
    if (!Array.isArray(args) || !uuid.test(operationId || '')) throw error('Yêu cầu thao tác không hợp lệ.');
    const started = Date.now();
    for (let attempt = 0; attempt < 8; attempt++) {
      const { revision, shop } = await snapshot();
      const previous = await first('SELECT actor FROM cafe_operations WHERE id=?', operationId);
      if (previous) {
        if (previous.actor !== actor.username) throw error('Mã thao tác đã được dùng.',409);
        return view({ revision, shop }, actor);
      }
      const register = (Object.hasOwn(shop.registers,actor.username) && shop.registers[actor.username]) || resetRegister(shop.activeCart);
      if (draftCommands.has(name) && draftVersion !== register.version) throw error('Đơn đã đổi trên máy khác. Kiểm tra giỏ hàng rồi thử lại.',409);
      const baseCart = shop.activeCart;
      shop.activeCart = register.cart;
      shop.heldOrders = register.held;
      const engine = await model(shop);
      const olderAudit = new Set(shop.auditLogs.map(entry => entry.id));
      const requestId = name === 'addToCart' ? args[3] : name === 'dismissCustomerRequest' ? args[0] : undefined;
      if (name === 'dismissCustomerRequest' || requestId !== undefined) {
        if (typeof requestId !== 'string' || !uuid.test(requestId)) throw error('Mã yêu cầu món không hợp lệ.');
        const request = await first(`SELECT r.item_id FROM counter_item_requests r JOIN counter_screens s ON s.id=r.screen_id
          WHERE r.id=? AND s.username=? AND r.status='PENDING' AND r.expires_at>?`, requestId, actor.username, started);
        if (!request || (name === 'addToCart' && request.item_id !== args[0])) throw error('Yêu cầu đã được xử lý hoặc đã hết hạn.',409);
      }
      let result;
      if (name === 'addToCart') {
        if (args[2] && !channels.includes(args[2])) throw error('Kênh bán không hợp lệ.');
        result = engine.addToCart(args[0], validateLine(engine,args[1],false), args[2]);
      } else if (name === 'dismissCustomerRequest') {
        result = true;
      } else if (name === 'updateCartItem') {
        if (args[2] && !channels.includes(args[2])) throw error('Kênh bán không hợp lệ.');
        const patch = validateLine(engine,args[1],true);
        if (args[1]?.isComplimentary !== undefined) {
          if (!managers.includes(actor.role)) throw error('Cần quyền quản lý để tặng món.',403);
          patch.isComplimentary = Boolean(args[1].isComplimentary);
        }
        result = engine.updateCartItem(args[0], patch,args[2]);
      } else if (name === 'setCartMeta') {
        const input = args[0] || {};
        const patch = {};
        if (Object.hasOwn(input,'channel')) {
          if (!channels.includes(input.channel)) throw error('Kênh bán không hợp lệ.');
          patch.channel=input.channel;
        }
        if (Object.hasOwn(input,'voucherCode')) patch.voucherCode=String(input.voucherCode || '').slice(0,24);
        if (Object.hasOwn(input,'buzzerNumber')) {
          if (input.buzzerNumber && !engine.pickupChipOptions().includes(input.buzzerNumber)) throw error('Chip này đang được dùng.',409);
          patch.buzzerNumber=input.buzzerNumber||null;
        }
        if (Object.hasOwn(input,'customerId')) {
          const member = input.customerId && await first(`SELECT ${memberColumns} FROM vip_members m WHERE m.id=?`,input.customerId);
          if (input.customerId && !member) throw error('Không tìm thấy khách thành viên.');
          const sharedMember = member ? publicMember(member) : null;
          Object.assign(patch,{customerId:member?.id||null,customerName:member?'Khách thành viên':'Khách lẻ',
            customerPhone:'',customerTier:sharedMember?.tier||'',sharedMember});
        }
        result=engine.setCartMeta(patch);
      } else if (name === 'checkoutActiveCart' || name === 'splitCheckout') {
        const opts = name === 'checkoutActiveCart' ? args[0] || {} : args[1] || {};
        if (!paymentMethods.includes(opts.paymentMethod) || !Number.isSafeInteger(opts.expectedTotal)) throw error('Thiếu phương thức hoặc số tiền xác nhận.');
        const active = engine.getState().activeCart;
        if (active.sharedMember?.id) {
          const member = await first(`SELECT ${memberColumns} FROM vip_members m WHERE m.id=?`,active.sharedMember.id);
          if (!member) throw error('Khách thành viên đã thay đổi. Mở lại đơn.');
          active.sharedMember=publicMember(member);
        }
        const accepted = { paymentMethod: opts.paymentMethod, operationId, source: actor.username,
          paymentReference: /^[A-Z0-9 ]{3,32}$/.test(opts.paymentReference || '') ? opts.paymentReference : '',
          buzzerNumber: engine.pickupChipOptions().includes(opts.buzzerNumber) ? opts.buzzerNumber : null };
        if (!accepted.buzzerNumber) accepted.buzzerNumber = engine.pickupChipOptions()[0];
        if (name === 'splitCheckout') {
          const selected = new Set(Array.isArray(args[0]) ? args[0] : []);
          const items = active.items.filter(item => selected.has(item.uid));
          const sub = { ...active, voucherCode:'', manualDiscount:0, items };
          if (!items.length || engine.computeCartSummary(sub).grandTotalPayable !== opts.expectedTotal) throw error('Tổng tiền đã đổi. Kiểm tra lại đơn.',409);
          result = engine.checkoutCustomOrder(sub,accepted);
          if (result) {
            active.items = active.items.filter(item => !selected.has(item.uid));
            active.buzzerNumber = null;
          }
        } else {
          if (engine.getActiveCartSummary().grandTotalPayable !== opts.expectedTotal) throw error('Tổng tiền đã đổi. Kiểm tra lại đơn.',409);
          result = engine.checkoutActiveCart(accepted);
        }
        if (!result) throw error(engine.getLastOrderError() || 'Chưa ghi được đơn.',409);
        result.loyaltySynced = Boolean(result.sharedMemberId);
      } else if (name === 'openShift') {
        result = engine.openShift(args[0], actor.username);
      } else if (name === 'refundOrder') {
        if (typeof args[2] !== 'boolean' || (args[3] !== undefined && typeof args[3] !== 'boolean')) throw error('Yêu cầu hoàn tiền không hợp lệ.');
        if (args[2] && !managers.includes(actor.role)) throw error('Cần quyền quản lý để ghi nhận hoàn tiền.',403);
        result = engine.refundOrder(args[0], args[1], args[2], args[3]);
      } else if (name === 'createPurchaseOrderReceipt') {
        if (!args[0] || (args[0].receiptId !== undefined && !uuid.test(args[0].receiptId))) throw error('Mã phiếu nhập không hợp lệ.');
        result = engine.createPurchaseOrderReceipt(args[0]);
      } else if (name === 'saveStoreSettings') {
        const [settings, expected] = args;
        if (!settings || typeof settings !== 'object' || Array.isArray(settings) ||
            (shop.storeSettings && (!expected || typeof expected !== 'object' || Array.isArray(expected)))) {
          throw error('Tải lại giao diện để lưu cài đặt với dữ liệu mới nhất.',409);
        }
        result = engine.saveStoreSettings(settings, expected);
        if (!result) throw error('Cài đặt không hợp lệ hoặc vừa đổi trên máy khác. Tải lại biểu mẫu rồi kiểm tra trước khi lưu.',409);
      } else if (name === 'saveDelivery') {
        const patch = {};
        for (const field of ['status','partnerCode','recipient','phone','address','courier','note']) {
          if (Object.hasOwn(args[1] || {},field)) patch[field]=String(args[1][field]).slice(0,300);
        }
        result=engine.saveDelivery(args[0],patch);
      } else if (name === 'updateTaxConfig') {
        const { defaultBeverageVatPct, vatPriceMode, taxMethod } = args[0] || {};
        if (![0,8,10].includes(defaultBeverageVatPct) || !['INCLUSIVE','EXCLUSIVE'].includes(vatPriceMode) ||
            !['DEDUCTION','DIRECT_HKD'].includes(taxMethod)) throw error('Cấu hình thuế không hợp lệ.');
        const expenses = args[1];
        if (expenses !== undefined && ![expenses?.rent, expenses?.utilities].every(value => Number.isSafeInteger(value) && value >= 0)) {
          throw error('Chi phí cố định phải là số nguyên không âm.');
        }
        result=engine.updateTaxConfig({defaultBeverageVatPct,vatPriceMode,taxMethod}, expenses);
      } else if (name === 'recordCashDrawerRequest') {
        result=engine.recordCashDrawerRequest();
      } else {
        result=engine[name](...args);
      }
      if (result === null) throw error('Dữ liệu đã thay đổi. Kiểm tra lại trước khi thao tác.',409);
      if (draftCommands.has(name)) {
        const version = register.version + 1;
        const checkout = name === 'checkoutActiveCart' || name === 'splitCheckout';
        shop.registers[actor.username] = { ...register, cart: shop.activeCart, held: shop.heldOrders, version,
          ...(checkout ? { lastOrderId: result.id, lastOrderVersion: version } : {}) };
      }
      for (const entry of shop.auditLogs) {
        if (!olderAudit.has(entry.id)) { entry.actor = actor.username; entry.role = actor.role; }
      }
      shop.activeCart = baseCart;
      shop.heldOrders = [];
      const created = new Date().toISOString();
      const writes = [
        statement(`UPDATE cafe_shop SET revision=revision+1,last_op=?,document=? WHERE id=1 AND revision=?
          AND (? IS NULL OR EXISTS (SELECT 1 FROM counter_item_requests r JOIN counter_screens s ON s.id=r.screen_id
            WHERE r.id=? AND s.username=? AND r.status='PENDING' AND r.expires_at>?))`,
          operationId,JSON.stringify(shop),revision,requestId ?? null,requestId ?? null,actor.username,started),
        statement(`INSERT INTO cafe_operations SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM cafe_shop WHERE id=1 AND last_op=?)
          ON CONFLICT(id) DO NOTHING`, operationId,actor.username,created,operationId)
      ];
      if (requestId !== undefined) {
        writes.push(statement(`UPDATE counter_item_requests SET status=? WHERE id=?
          AND EXISTS(SELECT 1 FROM cafe_shop WHERE id=1 AND last_op=?)`,
          name === 'addToCart' ? 'ADDED' : 'DISMISSED', requestId, operationId));
      }
      if (name === 'checkoutActiveCart' || name === 'clearCart') {
        writes.push(statement(`UPDATE counter_item_requests SET status='DISMISSED' WHERE status='PENDING' AND created_at<=?
          AND screen_id=(SELECT id FROM counter_screens WHERE username=?)
          AND EXISTS(SELECT 1 FROM cafe_shop WHERE id=1 AND last_op=?)`, started, actor.username, operationId));
      }
      if (name === 'checkoutActiveCart' || name === 'splitCheckout') {
        writes.push(statement(`INSERT INTO cafe_order_ledger SELECT ?,?,?,?,?,?,?,? WHERE EXISTS
          (SELECT 1 FROM cafe_shop WHERE id=1 AND last_op=?) ON CONFLICT(id) DO NOTHING`,
          result.id, actor.username, created, result.total, result.paymentMethod, result.channel,
          result.buzzerNumber, JSON.stringify(result), operationId));
      }
      if ((name === 'checkoutActiveCart' || name === 'splitCheckout') && result.sharedMemberId) {
        writes.push(statement(`INSERT INTO vip_credits SELECT ?,?,?,?,? WHERE EXISTS(SELECT 1 FROM cafe_shop WHERE id=1 AND last_op=?)
          ON CONFLICT(order_id) DO NOTHING`,result.id,result.sharedMemberId,result.total,Math.floor(result.total/10000),created,operationId));
      }
      if (['bumpKdsTicket','setOrderPriority','notifyPickup','collectPickup','refundOrder'].includes(name)) {
        const order = name === 'bumpKdsTicket' ? shop.completedOrders.find(entry => entry.id === result.orderId) : result;
        if (order) {
          writes.push(statement(`UPDATE cafe_order_ledger SET chip=?,document=? WHERE id=? AND
            EXISTS(SELECT 1 FROM cafe_shop WHERE id=1 AND last_op=?)`, order.buzzerNumber, JSON.stringify(order), order.id, operationId));
          writes.push(statement(`INSERT INTO cafe_fulfillment_events SELECT ?,?,?,?,?,? WHERE
            EXISTS(SELECT 1 FROM cafe_shop WHERE id=1 AND last_op=?) ON CONFLICT(id) DO NOTHING`,
            operationId, order.id, actor.username, name, created, JSON.stringify({ status: order.pickupStatus,
              priority: Boolean(order.priority), notifiedAt: order.pickupNotifiedAt, collectedAt: order.collectedAt }), operationId));
          if (name === 'refundOrder' && order.refund.status === 'REFUNDED') {
            writes.push(statement(`INSERT INTO cafe_refunds SELECT ?,?,?,?,?,? WHERE
              EXISTS(SELECT 1 FROM cafe_shop WHERE id=1 AND last_op=?) ON CONFLICT(order_id) DO NOTHING`,
              order.id, actor.username, created, order.total, order.paymentMethod, JSON.stringify(order.refund), operationId));
          }
        }
      }
      const committed=await database.batch(writes);
      if (Number(committed[0].rowsAffected) === 1) return view({revision:revision+1,shop},actor);
    }
    throw error('Có nhiều thao tác đồng thời. Thử lại sau ít giây.',409);
  }

  async function route(method, path, request, body, actor) {
    if (method === 'POST' && path === '/auth/login') return { status:200,data:await login(await body(),request) };
    if (method === 'GET' && (path === '/pickup' || path === '/catalog')) {
      const { shop } = await snapshot();
      if (path === '/pickup') return {status:200,data:{rows:shop.completedOrders.filter(order => ['PREPARING','READY'].includes(order.pickupStatus) && order.buzzerNumber)
        .map(({buzzerNumber,estimatedReadyAt,pickupStatus,pickupNotifiedAt})=>({buzzerNumber,estimatedReadyAt,pickupStatus,pickupNotifiedAt}))}};
      const { storeName, branchName, tagline } = shop.storeSettings || {};
      const engine = await model(shop);
      return {status:200,data:{ brand: { storeName, branchName, tagline },
        menu: shop.menuItems.filter(item => !item.archived && !item.isOutOfStock)
          .map(({ id, name, iconType, prices, photoUrl, description }) => ({ id, name, iconType, prices, photoUrl, description })),
        offers: engine.publishedOffers().map(({ code, title, type, value, minOrder, endsOn }) => ({ code, title, type, value, minOrder, endsOn })) }};
    }
    if (!actor) throw error('Cần đăng nhập bằng tài khoản nhân viên.',401);
    if (method === 'POST' && path === '/auth/logout') {
      await run('DELETE FROM staff_sessions WHERE token_hash=?', tokenHash(request.headers.authorization.slice(7)));
      return {status:200,data:{ready:true}};
    }
    if (method === 'GET' && path === '/store') {
      const known = new URL(request.url, 'http://localhost').searchParams.get('revision');
      if (known !== null && /^\d+$/.test(known) && Number((await first('SELECT revision FROM cafe_shop WHERE id=1'))?.revision) === Number(known)) {
        return { status:200, data:{ unchanged:true } };
      }
      return {status:200,data:await view(await snapshot(),actor)};
    }
    if (method === 'POST' && path === '/store') return {status:200,data:await perform(actor,await body())};
    if (path.startsWith('/accounts')) {
      if (actor.role !== 'ADMIN') throw error('Cần quyền quản trị tài khoản.',403);
      if (path === '/accounts' && method === 'GET') return {status:200,data:{rows:(await run('SELECT username,role,enabled FROM staff_accounts ORDER BY username')).rows}};
      if (path === '/accounts' && method === 'POST') {
        const input = await body();
        const username = String(input.username || '').trim().toLowerCase();
        if (!loginName.test(username) || username === '__proto__' || !roles.includes(input.role) || typeof input.password!=='string' ||
            input.password.length<12 || input.password.length>200 || username === 'admin') throw error('Kiểm tra tên tài khoản, vai trò và mật khẩu từ 12 ký tự.');
        if (await first('SELECT username FROM staff_accounts WHERE username=?',username)) throw error('Tên tài khoản đã có.',409);
        try {
          await database.batch([
            statement('INSERT INTO staff_accounts (username,password_hash,role) VALUES (?,?,?)', username, encodePassword(input.password), input.role),
            accountAudit(actor, 'CREATE_STAFF_ACCOUNT', username, {}, { role:input.role, enabled:true }),
            statement('UPDATE cafe_shop SET revision=revision+1 WHERE id=1')
          ], 'write');
        } catch (failure) {
          if (await first('SELECT username FROM staff_accounts WHERE username=?',username)) throw error('Tên tài khoản đã có.',409);
          throw failure;
        }
        return {status:201,data:{ready:true}};
      }
      const target=path.match(/^\/accounts\/([a-z0-9_.-]{3,32})$/)?.[1];
      if (target && method === 'PATCH') {
        if (target === 'admin' || target === actor.username) throw error('Không thể khóa tài khoản khởi tạo hoặc tài khoản đang dùng.',409);
        const { enabled, role, password } = await body();
        if ((enabled !== undefined && typeof enabled !== 'boolean') || (role !== undefined && !roles.includes(role)) ||
            (password !== undefined && (typeof password !== 'string' || password.length < 12 || password.length > 200)) ||
            [enabled, role, password].every(value => value === undefined)) throw error('Kiểm tra trạng thái, vai trò và mật khẩu của tài khoản.');
        const current = await first('SELECT role,enabled FROM staff_accounts WHERE username=?',target);
        if (!current) throw error('Không tìm thấy tài khoản.',404);
        const patch = { ...(enabled !== undefined && { enabled }), ...(role !== undefined && { role }),
          ...(password !== undefined && { passwordChanged:true }) };
        await database.batch([
          statement('UPDATE staff_accounts SET enabled=COALESCE(?,enabled),role=COALESCE(?,role),password_hash=COALESCE(?,password_hash) WHERE username=?',
            enabled === undefined ? null : Number(enabled), role ?? null, password === undefined ? null : encodePassword(password), target),
          statement('DELETE FROM staff_sessions WHERE username=?',target),
          accountAudit(actor, 'UPDATE_STAFF_ACCOUNT', target, { role:current.role, enabled:Boolean(current.enabled) }, patch),
          statement('UPDATE cafe_shop SET revision=revision+1 WHERE id=1')
        ], 'write');
        return {status:200,data:{ready:true}};
      }
    }
    throw error('Không tìm thấy thao tác.',404);
  }

  function counterItems(items, menu) {
    return items.slice(0, 100).map(({ itemId, name, qty, size, sugar, ice, toppings, lineTotal }) =>
      ({ itemId, name, qty, size, sugar, ice, iconType:menu.find(item => item.id === itemId)?.iconType,
        toppings: (toppings || []).map(topping => topping.name || topping), lineTotal }));
  }

  function bankDetails(shop) {
    const { bankBin, bankAccount, bankOwner, bankName } = shop.storeSettings || {};
    return { bank: bankBin || '', account: bankAccount || '', owner: bankOwner || '', bankName: bankName || '' };
  }

  async function paymentDetails(shop, register, lineIds) {
    if (!register?.cart.items.length || shop.shiftInfo.status === 'CLOSED') return null;
    let cart = register.cart;
    if (cart.sharedMember?.id) {
      const member = await first(`SELECT ${memberColumns} FROM vip_members m WHERE m.id=?`, cart.sharedMember.id);
      if (member) cart = { ...cart, sharedMember:publicMember(member) };
    }
    const selected = lineIds && new Set(lineIds);
    const items = selected ? cart.items.filter(item => selected.has(item.uid)) : cart.items;
    if (!items.length || selected && selected.size !== items.length) return null;
    const engine = await model(shop);
    return engine.computeCartSummary(items.length === cart.items.length ? cart : { ...cart, items, voucherCode: '', manualDiscount: 0 });
  }

  async function prepareCounterPayment(username, display) {
    const { shop } = await snapshot();
    const register = Object.hasOwn(shop.registers, username) ? shop.registers[username] : null;
    const summary = await paymentDetails(shop, register, display.lineIds);
    if (!summary || summary.grandTotalPayable !== display.total) throw error('Đơn đã đổi. Mở lại thanh toán.',409);
    const bank = display.method === 'VIETQR' ? bankDetails(shop) : {};
    if (display.method === 'VIETQR' && !bank.bank) throw error('Chưa cấu hình tài khoản nhận tiền.',409);
    return {
      phase: 'PENDING', method: display.method, reference: display.reference, lineIds: display.lineIds,
      total: summary.grandTotalPayable, registerVersion: register.version, ...bank
    };
  }

  async function counterDisplay(username, payment) {
    const { shop } = await snapshot();
    if (!Object.hasOwn(shop.registers, username)) return null;
    const register = shop.registers[username];
    if (payment?.phase === 'PENDING' && payment.registerVersion === register.version && payment.expiresAt > Date.now()) {
      const summary = await paymentDetails(shop, register, payment.lineIds);
      const currentBank = payment.method === 'VIETQR' ? bankDetails(shop) : {};
      if (summary && summary.grandTotalPayable === payment.total
          && currentBank.bank === payment.bank && currentBank.account === payment.account && currentBank.owner === payment.owner) {
        return {
          phase: 'PENDING', method: payment.method, reference: payment.reference, total: payment.total,
          orderNumber: summary.cart.orderNumber, items: counterItems(summary.cart.items, shop.menuItems),
          pricing: summary.customerPricing, ...currentBank
        };
      }
    }
    if (register.lastOrderVersion === register.version && register.lastOrderId) {
      const order = shop.completedOrders.find(entry => entry.id === register.lastOrderId);
      if (order && !order.refund && ['PREPARING', 'READY'].includes(order.pickupStatus)) {
        const { orderNumber, total, paymentMethod, pickupStatus } = order;
        const pricing = order.customerPricing || (await model(shop)).customerOrderPricing(order);
        return { phase: 'PAID', method: paymentMethod, orderNumber, total, pickupStatus, items: counterItems(order.items || [], shop.menuItems), pricing };
      }
    }
    const summary = await paymentDetails(shop, register);
    return summary ? { phase: 'DRAFT', orderNumber: summary.cart.orderNumber, total: summary.grandTotalPayable,
      items: counterItems(summary.cart.items, shop.menuItems), pricing: summary.customerPricing } : null;
  }

  return { route, authenticate, prepareCounterPayment, counterDisplay, counterRequests, submitCustomerRequest };
}
