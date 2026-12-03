import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { fixture } from './fixture.mjs';

test('API: đăng nhập, phân quyền, khóa và thu hồi phiên', async t => {
  const { account, admin, call, login, op, state } = await fixture(t);
  const cashier = await account('CASHIER');
  const barista = await account('BARISTA');
  const manager = await account('MANAGER');
  await call('/store', { status: 401 });
  await login(cashier.username, 'wrong-test-password', 401);
  for (const token of [cashier.token, manager.token]) await call('/accounts', { token, status: 403 });
  await op(barista.token, 'openShift', [50000], 403);
  await op(barista.token, 'recordCashDrawerRequest', [], 403);
  await op(cashier.token, 'updateTaxConfig', [{ defaultBeverageVatPct: 8 }], 403);
  assert.equal((await state(cashier.token)).staffPayroll.length, 0);
  assert.equal((await state(barista.token)).storeSettings.bankAccount, undefined);
  const user = `/accounts/${cashier.username}`;
  await call(user, { token: admin, method: 'PATCH', body: { enabled: false } });
  await call('/store', { token: cashier.token, status: 401 });
  await login(cashier.username, cashier.password, 401);
  await call(user, { token: admin, method: 'PATCH', body: { enabled: true } });
  const { token } = await login(cashier.username, cashier.password);
  await call('/auth/logout', { token, body: {} });
  await call('/store', { token, status: 401 });
});

test('API: cấu hình thuế và chi phí lưu cùng nhau, tương thích thao tác cũ', async t => {
  const { admin, op, state } = await fixture(t);
  const config = { defaultBeverageVatPct: 10, vatPriceMode: 'INCLUSIVE', taxMethod: 'DEDUCTION' };
  const before = await state(admin);
  await op(admin, 'updateTaxConfig', [config, { rent: 55000000, utilities: 1.5 }], 400);
  const rejected = await state(admin);
  assert.equal(rejected.taxConfig.defaultBeverageVatPct, before.taxConfig.defaultBeverageVatPct);
  assert.deepEqual(rejected.fixedOpexItems, before.fixedOpexItems);
  const expenses = { rent: 55123456, utilities: 0 };
  await op(admin, 'updateTaxConfig', [config, expenses]);
  await op(admin, 'updateTaxConfig', [{ ...config, vatPriceMode: 'EXCLUSIVE' }]);
  const saved = await state(admin);
  assert.equal(saved.taxConfig.vatPriceMode, 'EXCLUSIVE');
  assert.equal(saved.fixedOpexItems.find(item => item.id === 'OPEX-01').monthlyAmount, expenses.rent);
  assert.equal(saved.fixedOpexItems.find(item => item.id === 'OPEX-02').monthlyAmount, expenses.utilities);
});

test('API: thêm và ẩn món, áp dụng ưu đãi theo lịch', async t => {
  const { account, call, op, state } = await fixture(t);
  const { token } = await account('MANAGER');
  await op(token, 'saveCatalogItem', [{ name: 'Cold Brew QA', sku: 'QACOLD', iconType: 'coffee',
    templateId: 'MN-01', prices: { S: 39000, M: 49000, L: 59000 }, photoUrl: '' }, null]);
  const product = (await state(token)).menuItems.find(item => item.sku === 'QACOLD');
  assert.equal((await call('/catalog')).menu.find(item => item.id === product.id).prices.M, 49000);
  await op(token, 'setProductArchived', [product.id, true]);
  assert.equal((await call('/catalog')).menu.some(item => item.id === product.id), false);
  const offer = { code: 'QALICH', title: 'Ưu đãi QA', type: 'PERCENT', value: 10, minOrder: 50000 };
  await op(token, 'saveOffer', [{ ...offer, endsOn: '2000-01-01' }, null]);
  assert.equal((await call('/catalog')).offers.some(item => item.code === offer.code), false);
  await op(token, 'saveOffer', [offer, offer.code]);
  assert.equal((await call('/catalog')).offers.some(item => item.code === offer.code), true);
});

test('API: tồn kho, giá vốn bình quân và hao hụt', async t => {
  const { account, op, state } = await fixture(t);
  const { token } = await account('MANAGER');
  const raw = (await state(token)).rawMaterials.find(item => item.openingStock > 0 && item.actualPhysicalCount > 1);
  const units = quantity => Math.round(quantity * 1e6);
  const before = units(raw.actualPhysicalCount);
  const received = 2.5;
  const price = raw.movingWeightedAvgCost + 1000;
  const book = units(raw.openingStock + raw.purchasedStock - raw.theoreticalUsed - raw.recordedWaste);
  const expected = Math.round((book * raw.movingWeightedAvgCost + units(received) * price) / (book + units(received)));
  const { state: updated } = await op(token, 'createPurchaseOrderReceipt', [{ rawId: raw.id, qty: received,
    unitPrice: price, reference: 'QA-PO' }]);
  const after = updated.rawMaterials.find(item => item.id === raw.id);
  assert.equal(units(after.actualPhysicalCount), before + units(received));
  assert.equal(after.movingWeightedAvgCost, expected);
  await op(token, 'recordInventoryWasteOrStocktake', [{ rawId: raw.id, wasteQty: 0.25, reason: 'QA kiểm kê' }]);
  const adjusted = (await state(token)).rawMaterials.find(item => item.id === raw.id);
  assert.equal(units(adjusted.actualPhysicalCount), before + units(2.25));
  await op(token, 'recordInventoryWasteOrStocktake', [{ rawId: raw.id, wasteQty: 1e7 }], 409);
});

test('API: giỏ nháp đa thiết bị, lưu tạm, tách đơn và chống ghi lặp', async t => {
  const { account, add, call, login, op, state, store } = await fixture(t);
  const { username, password, token } = await account('CASHIER');
  const second = (await login(username, password)).token;
  const request = { name: 'addToCart', args: ['MN-01', { size: 'M', qty: 2, note: 'QA nháp' }, 'TAKEAWAY'],
    operationId: randomUUID(), draftVersion: (await store(token)).draftVersion };
  await call('/store', { token, body: request });
  await call('/store', { token: second, body: request });
  await call('/store', { token: second, body: { ...request, operationId: randomUUID() }, status: 409 });
  const held = await op(token, 'holdCart');
  assert.equal(held.state.activeCart.items.length, 0);
  await op(second, 'restoreHeldCart', [held.state.heldOrders[0].orderId]);
  const items = (await state(token)).activeCart.items;
  assert.equal(items.length, 1);
  assert.equal(items[0].qty, 2);
  assert.equal(items[0].note, 'QA nháp');
  await add(token, {}, 'TAKEAWAY', 'MN-02');
  const split = await op(second, 'splitCheckout', [[items[0].uid], { paymentMethod: 'CASH', expectedTotal: 78000, buzzerNumber: 2 }]);
  assert.equal(split.state.completedOrders[0].total, 78000);
  assert.equal(split.state.activeCart.items.length, 1);
});

test('API: thanh toán hai máy, pha chế, vận chuyển và sổ giao dịch', async t => {
  const { account, add, db, op, pay, ready, state } = await fixture(t);
  const { token: cash } = await account('CASHIER');
  const { token: second } = await account('CASHIER', 'cashier-two');
  const { token: barista } = await account('BARISTA');
  await Promise.all([add(cash, {}, 'TAKEAWAY'), add(second, {}, 'GRABFOOD')]);
  await op(cash, 'checkoutActiveCart', [{ paymentMethod: 'CASH', expectedTotal: 38999 }], 409);
  assert.equal((await state(cash)).activeCart.items.length, 1);
  const [counter, delivery] = await Promise.all([pay(cash), pay(second, 'VIETQR')]);
  assert.notEqual(counter.buzzerNumber, delivery.buzzerNumber);
  await op(second, 'saveDelivery', [delivery.id, { partnerCode: 'QA-GRAB', recipient: 'Người thử', address: 'Địa chỉ QA' }]);
  assert.equal((await state(second)).delivery[delivery.id].partnerCode, 'QA-GRAB');
  await op(second, 'collectPickup', [delivery.id], 409);
  for (const [token, order] of [[cash, counter], [second, delivery]]) {
    await ready(barista, order);
    await op(token, 'collectPickup', [order.id]);
  }
  assert.equal((await state(second)).delivery[delivery.id].status, 'HANDED_OFF');
  const { rows: [ledger] } = await db.execute('SELECT COUNT(*) count, SUM(total) total FROM cafe_order_ledger');
  assert.equal(ledger.count, 2);
  assert.equal(ledger.total, 78000);
});

test('API: tạo VIP, cộng điểm, hoàn tiền và đối soát dữ liệu', async t => {
  const { account, add, call, db, op, pay } = await fixture(t);
  const { token } = await account('CASHIER');
  const { token: manager } = await account('MANAGER');
  const { token: barista } = await account('BARISTA');
  const phone = '0900000036';
  const body = { phone, name: 'Thành viên QA', tier: 'MEMBER' };
  await call('/members/find', { token: barista, body: { phone }, status: 403 });
  await call('/members', { token, body: { ...body, tier: 'GOLD' }, status: 403 });
  const { member } = await call('/members', { token, body, status: 201 });
  await call('/members', { token, body, status: 409 });
  const find = async () => (await call('/members/find', { token, body: { phone } })).member;
  assert.equal((await find()).id, member.id);
  await op(token, 'setCartMeta', [{ customerId: member.id }]);
  await add(token);
  const { screen } = await call('/counter-screen', { token, body: {} });
  const order = await pay(token);
  assert.equal((await find()).points, 3);
  assert.equal((await call(`/display/${screen}`)).display.phase, 'PAID');
  await op(token, 'refundOrder', [order.id, 'Khách đổi ý', false]);
  assert.equal((await call(`/display/${screen}`)).display, null);
  await op(token, 'refundOrder', [order.id, 'QA-REFUND', true], 403);
  await op(manager, 'refundOrder', [order.id, 'QA-REFUND', true]);
  await op(manager, 'refundOrder', [order.id, 'QA-REFUND', true], 409);
  assert.equal((await find()).points, 0);
  const { rows: [refund] } = await db.execute({ sql: 'SELECT total FROM cafe_refunds WHERE order_id = ?', args: [order.id] });
  assert.equal(refund.total, 39000);
  const { rows: [integrity] } = await db.execute('PRAGMA integrity_check');
  assert.equal(integrity.integrity_check, 'ok');
});

test('API: chốt ca có đơn tồn, ghi chênh lệch và mở ca mới', async t => {
  const { account, add, op, pay, ready, state } = await fixture(t, { opening: 100000 });
  const { token } = await account('CASHIER');
  const { token: barista } = await account('BARISTA');
  await add(token);
  const order = await pay(token);
  await op(token, 'closeShiftZReport', [100000], 409);
  await ready(barista, order);
  await op(token, 'collectPickup', [order.id]);
  const expected = (await state(token)).shiftInfo.cashInDrawerExpected;
  await op(token, 'closeShiftZReport', [expected - 3000]);
  const closed = await state(token);
  assert.equal(closed.shiftInfo.status, 'CLOSED');
  assert.equal(closed.closedShiftsArchive[0].variance, -3000);
  await op(token, 'openShift', [800000]);
  assert.equal((await state(token)).shiftInfo.cashInDrawerExpected, 800000);
});
