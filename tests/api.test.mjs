import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { fixture } from './fixture.mjs';

test('API: màn hình khách chỉ đọc đơn của quầy được ghép', async t => {
  const { account, call, op, state } = await fixture(t);
  const a = await account('CASHIER','counter-a');
  const b = await account('CASHIER','counter-b');
  const { screen } = await call('/counter-screen', { token:a.token, body:{} });
  const { screen:otherScreen } = await call('/counter-screen', { token:b.token, body:{} });
  await call('/display/' + screen + '/requests', { body:{ id:randomUUID(), itemId:'MN-01' }, status:401 });
  await call('/counter-requests', { token:a.token, status:404 });
  assert.equal((await state(a.token)).activeCart.items.length, 0);
  await op(a.token, 'addToCart', ['MN-01', { size:'M', sugar:'70', qty:2 }, 'DINE_IN']);
  const client = await call('/display/' + screen);
  assert.equal(Object.hasOwn(client, 'requests'), false);
  assert.equal(client.display.items[0].sugar, '70');
  assert.equal(client.display.items[0].qty, 2);
  assert.equal((await call('/display/' + otherScreen)).display, null);
});

test('API: lịch sử thành viên và ưu đãi tự lên hạng theo đơn chưa hoàn tiền', async t => {
  const { account, admin, add, call, op, pay } = await fixture(t);
  const { token } = await account('CASHIER');
  const { member } = await call('/members', { token, body:{ name:'Khách QA Hạng', phone:'0900000901', tier:'MEMBER' }, status:201 });
  await op(admin, 'saveOffer', [{ code:'QASILVER', title:'Ưu đãi hạng Bạc', type:'FIXED', value:1000, minOrder:0,
    minimumTier:'SILVER' }]);
  assert.equal((await call('/catalog')).offers.some(offer => offer.code === 'QASILVER'), false);
  const find = async () => (await call('/members/find', { token, body:{ phone:member.phone } })).member;
  let last;
  for (let i = 0; i < 5; i++) {
    await add(token);
    await op(token, 'setCartMeta', [{ customerId:member.id, voucherCode:'QASILVER' }]);
    last = await pay(token, 'CASH', 39000, i + 1);
  }
  const upgraded = await find();
  assert.equal(upgraded.paidOrders, 5);
  assert.equal(upgraded.tier, 'SILVER');
  assert.equal(upgraded.discountPct, 2);
  const path = '/members/' + member.id + '/orders';
  await call(path, { token, status:403 });
  const history = await call(path, { token:admin });
  assert.equal(history.orders.length, 5);
  assert.equal(history.orders[0].orderNumber, last.orderNumber);
  await add(token);
  await op(token, 'setCartMeta', [{ customerId:member.id, voucherCode:'QASILVER' }]);
  const discounted = await pay(token, 'CASH', 37220, 6);
  assert.equal(discounted.discount, 1780);
  for (const order of [last,discounted]) {
    await op(admin, 'refundOrder', [order.id,'QA hủy đơn',false]);
    await op(admin, 'refundOrder', [order.id,'QA hoàn tiền',true]);
  }
  assert.equal((await find()).tier, 'MEMBER');
  const updated = await call(path, { token:admin });
  assert.equal(updated.member.paidOrders, 4);
  assert.equal(updated.member.totalSpent, 156000);
  assert.equal(updated.orders.filter(order=>order.status==='REFUNDED').length, 2);
});

test('API: tài khoản VietQR cố định áp dụng cho mọi thu ngân và màn hình khách', async t => {
  const paymentAccount = { bank:'970418', account:'111222333', owner:'QA TEST ACCOUNT', bankName:'BIDV' };
  const { account, add, admin, call, db, op, state } = await fixture(t, { paymentAccount });
  await db.execute("UPDATE cafe_shop SET document=json_set(document,'$.storeSettings.bankBin','970436','$.storeSettings.bankAccount','0000000000','$.storeSettings.bankOwner','QA CŨ') WHERE id=1");
  assert.deepEqual((await call('/payment-account')).receiver, paymentAccount);
  await op(admin, 'saveStoreSettings', [{ bankAccount:'0000000001' }, { bankAccount:paymentAccount.account }], 409);
  for (const username of ['quay-qa-a','quay-qa-b']) {
    const { token } = await account('CASHIER', username);
    assert.equal((await state(token)).storeSettings.bankAccount, paymentAccount.account);
    const { state: draft } = await add(token);
    const { screen } = await call('/counter-screen', { token, body:{} });
    await call('/display/' + screen, { token, method:'PUT', body:{ display:{
      phase:'PENDING', method:'VIETQR', total:39000, reference:'QC QA 123', lineIds:draft.activeCart.items.map(item => item.uid)
    } } });
    const { display } = await call('/display/' + screen);
    assert.deepEqual({ bank:display.bank, account:display.account, owner:display.owner, bankName:display.bankName }, paymentAccount);
    assert.equal(display.total, 39000);
  }
});

test('API: cấu hình VietQR dùng mốc từng trường và che số tài khoản trong audit', async t => {
  const { admin, op, state } = await fixture(t);
  const original = { storeName:'QA', branchName:'QA', bankBin:'970436', bankAccount:'0000000000', bankOwner:'QA',
    bankName:'QA', tagline:'Cũ', chipCount:30, minPrepMinutes:4 };
  await op(admin, 'saveStoreSettings', [original]);
  await op(admin, 'saveStoreSettings', [{ bankAccount:'0000000001' }, { bankAccount:original.bankAccount }]);
  await op(admin, 'saveStoreSettings', [{ tagline:'Mới' }, { tagline:original.tagline }]);
  await op(admin, 'saveStoreSettings', [{ bankAccount:'0000000002' }, { bankAccount:original.bankAccount }], 409);
  const updated = await state(admin);
  assert.equal(updated.storeSettings.bankAccount, '0000000001');
  assert.equal(updated.storeSettings.tagline, 'Mới');
  assert.equal(updated.auditLogs.filter(log => log.action === 'SAVE_STORE_SETTINGS').length, 3);
  assert.doesNotMatch(JSON.stringify(updated.auditLogs), /000000000[012]/);
});

test('API: nhập kho chống ghi lặp, cộng thưởng đồng thời và sửa định lượng có đối chiếu', async t => {
  const { admin, account, op, state } = await fixture(t);
  const [a, b] = await Promise.all([account('MANAGER', 'qa-a'), account('MANAGER', 'qa-b')]);
  const before = await state(admin);
  const raw = before.rawMaterials[0];
  const target = before.staffPayroll[0];
  const receipt = { rawId:raw.id, qty:1, unitPrice:10000, receiptId:randomUUID(), reference:'QA' };
  await Promise.all([op(a.token, 'createPurchaseOrderReceipt', [receipt]), op(b.token, 'createPurchaseOrderReceipt', [receipt])]);
  await Promise.all([op(a.token, 'incrementStaffBonus', [target.id,100000]), op(b.token, 'incrementStaffBonus', [target.id,200000])]);
  const original = before.menuItems[0];
  const replacement = original.bomBaseM.map((line,i) => ({ rawId:line.rawId, qty:line.qty + (i === 0 ? 1 : 0),
    isSugarAdjustable:Boolean(line.isSugarAdjustable) }));
  await op(a.token, 'updateCatalogRecipe', [original.id, original.bomBaseM, replacement]);
  await op(b.token, 'updateCatalogRecipe', [original.id, original.bomBaseM, replacement], 409);
  const saved = await state(admin);
  assert.equal(saved.rawMaterials[0].purchasedStock, raw.purchasedStock + 1);
  assert.equal(saved.inventoryMovements.filter(move => move.referenceId === 'PO-' + receipt.receiptId).length, 1);
  assert.equal(saved.staffPayroll[0].kpiBonus, target.kpiBonus + 300000);
  assert.equal(saved.menuItems[0].bomBaseM[0].qty, replacement[0].qty);
});

test('API: hoàn kho khi chưa pha, cân đối tồn và không gửi số tiền ca cho pha chế', async t => {
  const { admin, account, add, op, pay, state } = await fixture(t);
  const kitchen = await account('BARISTA');
  const before = await state(admin);
  await add(admin);
  const order = await pay(admin);
  const kitchenOrder = (await state(kitchen.token)).completedOrders.find(row => row.id === order.id);
  assert.ok(kitchenOrder);
  assert.equal(kitchenOrder.items[0].lineAccountingCogs, undefined);
  assert.equal(kitchenOrder.items[0].lineTotal, undefined);
  await op(admin, 'refundOrder', [order.id, 'Chưa sử dụng nguyên liệu', false]);
  await op(admin, 'refundOrder', [order.id, 'Phiếu hoàn QA', true, true]);
  const refunded = await state(admin);
  const sales = refunded.inventoryMovements.filter(move => move.referenceId === order.id);
  assert.ok(sales.some(move => move.kind === 'SALE_RETURN'));
  assert.equal(sales.reduce((sum,move) => sum + move.quantityMicros, 0), 0);
  assert.equal(refunded.completedOrders.find(row => row.id === order.id).refund.accountingCogsReversed, order.accountingCogs);
  const raw = before.rawMaterials[0];
  const book = Math.round((raw.openingStock + raw.purchasedStock - raw.theoreticalUsed - raw.recordedWaste) * 1e6);
  const counted = book + 1000000;
  await op(admin, 'recordInventoryWasteOrStocktake', [{ rawId:raw.id, actualPhysicalCount:counted / 1e6 }]);
  await op(admin, 'reconcileStocktake', [raw.id, { book, counted }, 'Kiểm kê lại nguyên liệu']);
  assert.equal((await state(admin)).rawMaterials[0].stocktakeAdjustment, 1);
  await op(admin, 'closeShiftZReport', [0]);
  assert.equal((await state(kitchen.token)).closedShiftsArchive, undefined);
});

test('API: đổi vai trò, đặt mật khẩu và ghi audit khi quản trị tài khoản', async t => {
  const { admin, account, call, login, store } = await fixture(t);
  const staff = await account('CASHIER');
  const before = await store(admin);
  const password = randomUUID();
  await call('/accounts/' + staff.username, { token:admin, method:'PATCH', body:{ role:'BARISTA', password } });
  await call('/store', { token:staff.token, status:401 });
  await login(staff.username, staff.password, 401);
  const updated = await login(staff.username, password);
  assert.equal(updated.actor.role, 'BARISTA');
  const after = await store(admin);
  assert.ok(after.revision > before.revision);
  assert.ok(after.state.auditLogs.some(log => log.action === 'UPDATE_STAFF_ACCOUNT' && log.entity === staff.username));
  assert.doesNotMatch(JSON.stringify(after.state.auditLogs), new RegExp(password));
});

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
