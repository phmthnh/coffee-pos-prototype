import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import jsQR from 'jsqr';
import { PNG } from 'pngjs';
import { addItem, browserFixture, tab } from './browser-fixture.mjs';

test('UI: trung tâm thông báo lưu mục chưa đọc, lọc theo nhóm và mở lại được', async t => {
  const { visit } = await browserFixture(t);
  const { page, errors } = await visit('/', { width:420, height:780 });
  const toggle = page.locator('#notificationCenterToggle');
  const badge = page.locator('#notificationUnreadBadge');
  const dialog = page.locator('#notificationCenterDialog');
  const list = page.locator('#notificationCenterList');
  await page.locator('.product-select').first().waitFor();
  assert.equal(await badge.isVisible(), false);

  await page.locator('#btnParkedOrders').click();
  await page.locator('#toastContainer .toast-item').getByText('Không có đơn lưu tạm', { exact:true }).waitFor();
  await badge.waitFor({ state:'visible' });
  assert.equal((await badge.textContent()).trim(), '1');

  await toggle.click();
  await dialog.waitFor({ state:'visible' });
  const panel = await page.locator('.notification-center-panel').boundingBox();
  assert.ok(panel.x >= 0 && panel.y >= 0 && panel.x + panel.width <= 420 && panel.y + panel.height <= 780);
  const orderNotice = list.locator('.notification-entry', { hasText:'Không có đơn lưu tạm' });
  await orderNotice.waitFor();
  await page.locator('[data-notification-filter="inventory"]').click();
  await list.getByText('Chưa có thông báo trong mục này.', { exact:true }).waitFor();
  await page.locator('[data-notification-filter="orders"]').click();
  await orderNotice.getByRole('button', { name:/Đánh dấu đã đọc/ }).click();
  await badge.waitFor({ state:'hidden' });
  await page.locator('#notificationCenterClose').click();
  await dialog.waitFor({ state:'hidden' });
  await toggle.click();
  await orderNotice.waitFor();
  await page.locator('#notificationCenterClose').click();

  await page.reload({ waitUntil:'domcontentloaded' });
  await page.locator('.product-select').first().waitFor();
  await toggle.click();
  await list.getByText('Không có đơn lưu tạm', { exact:true }).waitFor();
  assert.deepEqual(errors, []);
});

test('UI: hai phiên lưu hai trường cửa hàng độc lập', async t => {
  const { admin, op, state, visit } = await browserFixture(t);
  await op(admin, 'saveStoreSettings', [{ storeName:'QA', branchName:'QA', bankBin:'970436',
    bankAccount:'0000000000', bankOwner:'QA', chipCount:30, minPrepMinutes:4 }]);
  const [{ page:a }, { page:b }] = await Promise.all([visit('/', { token:admin }), visit('/', { token:admin })]);
  for (const page of [a,b]) {
    await tab(page, 'mgr', 'general');
  }
  assert.equal(await a.locator('#storeSettingsForm [name=bankAccount]').count(), 0);
  await a.locator('#storeSettingsForm [name=branchName]').fill('Chi nhánh QA đổi');
  await b.locator('#storeSettingsForm [name=tagline]').fill('QA mới');
  await a.locator('#storeSettingsForm [type=submit]').click();
  await a.locator('#storeSettingsStatus').getByText('Đã lưu cài đặt cửa hàng.').waitFor();
  await b.locator('#storeSettingsForm [type=submit]').click();
  await b.locator('#storeSettingsStatus').getByText('Đã lưu cài đặt cửa hàng.').waitFor();
  const saved = (await state(admin)).storeSettings;
  assert.equal(saved.branchName, 'Chi nhánh QA đổi');
  assert.equal(saved.tagline, 'QA mới');
});

test('UI: sổ bán hàng theo ngày hoàn và SQLite xuất đủ biến động kho', async t => {
  const { admin, add, pay, op, visit } = await browserFixture(t);
  await add(admin);
  const order = await pay(admin);
  await op(admin, 'refundOrder', [order.id, 'QA chưa pha', false]);
  await op(admin, 'refundOrder', [order.id, 'QA xác nhận', true, true]);
  const { page } = await visit('/', { token:admin });
  await page.locator('#roleBtnManager').click();
  await tab(page, 'mgr', 'pnl');
  await page.evaluate(id => {
    const snapshot = structuredClone(FnBDB.getState());
    const sale = snapshot.completedOrders.find(row => row.id === id);
    sale.timestamp = '2026-11-01 08:00:00';
    sale.refund.confirmedAt = '2026-11-02 08:00:00';
    FnBSQL.setCloudReadModel(snapshot);
  }, order.id);
  await page.locator('#ledgerFrom').fill('2026-11-02');
  await page.locator('#ledgerTo').fill('2026-11-02');
  await page.locator('#ledgerBody').getByText(/Hoàn tiền/).waitFor();
  const csvDownload = page.waitForEvent('download');
  await page.getByRole('button', { name:'Xuất CSV' }).click();
  const csv = await readFile(await (await csvDownload).path(), 'utf8');
  assert.match(csv, /Hoàn tiền.*-39000/);
  assert.equal(csv.split('\r\n').length, 2);
  await page.evaluate(() => FnBSQL.flush());
  const [movementCount, refundCost] = await page.evaluate(async id => {
    const SQL = await initSqlJs({ locateFile: name => '/vendor/' + name });
    const db = new SQL.Database(FnBSQL.export());
    try {
      return [
        db.exec('SELECT count(*) FROM inventory_movements')[0].values[0][0],
        db.exec('SELECT accounting_cost FROM order_refund_stock WHERE order_id = ?', [id])[0].values[0][0]
      ];
    } finally { db.close(); }
  }, order.id);
  assert.ok(movementCount > 0);
  assert.equal(refundCost, order.accountingCogs);
});

test('UI: kiểm kê giữ số đang nhập khi đồng bộ và thao tác kho vừa màn hình hẹp', async t => {
  const { admin, account, op, visit } = await browserFixture(t);
  const manager = await account('MANAGER');
  const { page, errors } = await visit('/', { token:manager.token, width:420 });
  for (const name of ['market-bom', 'inventory']) {
    if (name === 'market-bom') await page.locator('.manager-tools summary').click();
    await tab(page, 'mgr', name);
    const bounds = await page.locator('#mgr-panel-' + name + ' .erp-card-actions button').evaluateAll(
      buttons => buttons.map(button => button.getBoundingClientRect().right));
    assert.ok(bounds.length && bounds.every(right => right <= 420));
  }
  const input = page.locator('#inventoryAvtTableBody [data-stock-count]').first();
  await input.fill('123.45');
  const refreshed = page.waitForResponse(async response => {
    if (new URL(response.url()).searchParams.get('route') !== '/store' || response.request().method() !== 'GET') return false;
    return Boolean((await response.json()).state);
  });
  await op(admin, 'recordCashDrawerRequest');
  await refreshed;
  assert.equal(await input.inputValue(), '123.45');
  await page.locator('#stockFilterSearch').focus();
  await page.evaluate(() => FnBSQL.flush());
  assert.equal(await input.inputValue(), '123.45');
  assert.deepEqual(errors, []);
});

test('UI: nhập kho một lần dù bấm đúp và giữ phiếu xuất hủy khi lưu thất bại', async t => {
  const { account, state, visit } = await browserFixture(t);
  const { token } = await account('MANAGER');
  const { page } = await visit('/', { token });
  await tab(page, 'mgr', 'inventory');
  await page.getByRole('button', { name:'Nhập kho', exact:true }).click();
  const rawId = await page.locator('#poRawSelect').inputValue();
  const before = (await state(token)).rawMaterials.find(raw => raw.id === rawId);
  await page.locator('#poQtyInput').fill('1');
  await page.locator('#poUnitPriceInput').fill('20000');
  await page.locator('#poReference').fill('QA-PO');
  await page.locator('#confirmPoReceipt').dblclick();
  await page.evaluate(() => FnBSQL.flush());
  const saved = await state(token);
  assert.equal(saved.rawMaterials.find(raw => raw.id === rawId).purchasedStock, before.purchasedStock + 1);
  assert.equal(saved.inventoryMovements.filter(move => move.kind === 'RECEIPT' && move.note === 'QA-PO').length, 1);

  await page.route('**/api/shared?*', route => route.request().postDataJSON()?.name === 'recordInventoryWasteOrStocktake'
    ? route.fulfill({ status:409, json:{ error:'Không ghi được phiếu QA' } }) : route.fallback());
  await page.getByRole('button', { name:'Ghi nhận xuất hủy', exact:true }).click();
  await page.locator('#wasteQtyInput').fill('1');
  await page.locator('#confirmWaste').click();
  await page.locator('#wasteStatus').getByText('Không ghi được phiếu QA').waitFor();
  assert.equal(await page.locator('#wasteQtyInput').inputValue(), '1');
  assert.equal((await state(token)).rawMaterials.find(raw => raw.id === rawId).recordedWaste, before.recordedWaste);
});

test('UI: dự phóng chỉ tính một lần giá vốn món mới', async t => {
  const { admin, add, op, pay, state, visit } = await browserFixture(t);
  const { page } = await visit('/', { token:admin });
  await op(admin, 'saveCatalogItem', [{ name:'QA Món mới', sku:'QA-NEW', iconType:'coffee',
    prices:{ S:29000,M:39000,L:49000 }, templateId:'MN-01' }]);
  const product = (await state(admin)).menuItems.find(row => row.sku === 'QA-NEW');
  await page.waitForFunction(id => FnBDB.getState().menuItems.some(row => row.id === id), product.id);
  const cost = () => page.evaluate(() => FnBDB.calculatePnLReport({ costMode:'ACCOUNTING' }).metrics.theoreticalBomCogs);
  const before = await cost();
  await add(admin, {}, 'DINE_IN', product.id);
  const order = await pay(admin);
  await page.waitForFunction(id => FnBDB.getState().completedOrders.some(row => row.id === id), order.id);
  assert.equal(await cost() - before, order.accountingCogs);
});

test('UI: đăng nhập thực tế và điều hướng theo vai trò', async t => {
  const { account, visit } = await browserFixture(t);
  const cashier = await account('CASHIER');
  const { token: barista } = await account('BARISTA');
  const { token: manager } = await account('MANAGER');
  const { page, errors } = await visit();
  assert.equal(await page.locator('#staffLogin').isVisible(), false);
  await page.locator('#workstationUtilities summary').click();
  await page.locator('#btnAccount').click();
  const form = page.locator('#staffLogin');
  await form.locator('[name=username]').fill(cashier.username);
  await form.locator('[name=password]').fill('wrong-test-password');
  await form.locator('button[type=submit]').click();
  await page.locator('#staffLoginStatus').getByText(/không hợp lệ/).waitFor();
  await form.locator('[name=password]').fill(cashier.password);
  await form.locator('button[type=submit]').click();
  await page.waitForFunction(() => CafeCloud.actor()?.role === 'CASHIER');
  assert.equal(await page.locator('#roleBtnAdmin').isVisible(), false);
  const { page: prep } = await visit('/', { token: barista });
  assert.equal(await prep.locator('[data-staff-tab=pos]').isVisible(), false);
  assert.equal(await prep.locator('[data-staff-tab=history]').isVisible(), false);
  const { page: backoffice } = await visit('/', { token: manager });
  assert.equal(await backoffice.locator('#roleBtnAdmin').isVisible(), false);
  assert.deepEqual(errors, []);
});

test('UI: đồng bộ giỏ qua hai phiên và khôi phục sau khi đóng trang lúc mất mạng', async t => {
  const { account, call, state, visit } = await browserFixture(t);
  const cashier = await account('CASHIER');
  const [{ page: first }, { page: second }] = await Promise.all([visit(), visit()]);
  async function connect(page) {
    await page.locator('#staffLogin [name=username]').fill(cashier.username);
    await page.locator('#staffLogin [name=password]').fill(cashier.password);
    await page.locator('#staffLogin button[type=submit]').click();
    await page.waitForFunction(() => CafeCloud.isActive());
  }
  for (const page of [first, second]) {
    await page.locator('#workstationUtilities summary').click();
    await page.locator('#btnAccount').click();
    await connect(page);
  }
  assert.notEqual(await first.evaluate(() => CafeCloud.token()), await second.evaluate(() => CafeCloud.token()));
  await addItem(first, { note:'Giỏ dùng chung QA' });
  await second.locator('#posCartItemsList').getByText('Giỏ dùng chung QA', { exact:false }).waitFor();

  const url = second.url();
  const context = second.context();
  await second.close();
  const block = route => route.abort('failed');
  const urlPattern = 'http://127.0.0.1:8791/**';
  await context.route(urlPattern, block);
  const reopened = await context.newPage();
  reopened.setDefaultTimeout(10000);
  await reopened.goto(url, { waitUntil:'domcontentloaded' });
  await reopened.locator('#cloudRestoreStatus').getByText(/Hệ thống đang tự thử lại/).waitFor();
  assert.equal(await reopened.evaluate(() => CafeCloud.isActive()), false);
  await addItem(first, { product:'MN-02', note:'Đã ghi trên máy thứ nhất' });
  await context.unroute(urlPattern, block);
  await reopened.locator('#posCartItemsList').getByText('Đã ghi trên máy thứ nhất', { exact:false }).waitFor();
  assert.equal(await reopened.locator('#cloudRestore, #staffLogin').evaluateAll(dialogs => dialogs.some(dialog => dialog.open)), false);
  await reopened.locator('.cart-item-card', { hasText:'Phin Sữa Đá Highlands' }).getByRole('button', { name:'Tăng số lượng' }).click();
  await reopened.evaluate(() => FnBSQL.flush());
  assert.equal((await state(cashier.token)).activeCart.items.find(item => item.itemId === 'MN-01').qty, 2);
  await first.locator('.cart-item-card', { hasText:'Phin Sữa Đá Highlands' }).locator('.qty-num').getByText('2').waitFor();

  await call('/auth/logout', { token:await reopened.evaluate(() => CafeCloud.token()), body:{} });
  await reopened.reload({ waitUntil:'domcontentloaded' });
  await reopened.locator('#cloudRestoreStatus').getByText(/Phiên đã hết hiệu lực/).waitFor();
  await reopened.locator('#cloudRestoreReconnect').click();
  await connect(reopened);
  await reopened.locator('#posCartItemsList').getByText('Đã ghi trên máy thứ nhất', { exact:false }).waitFor();
});

test('UI: tìm realtime, ghi chú, lưu tạm và giữ giỏ khi mất kết nối', async t => {
  const { account, state, visit } = await browserFixture(t);
  const { token } = await account('CASHIER');
  const { page, errors } = await visit('/', { token });
  await page.locator('#posSearchInput').fill('phin sua da');
  await page.locator('[data-product-id=MN-02]').waitFor({ state: 'hidden' });
  const items = page.locator('#posCartItemsList');
  await addItem(page, { note: 'QA ít đá' });
  await items.getByText(/QA ít đá/).waitFor();
  await page.locator('#btnHoldOrderF8').click();
  await items.getByText('Chưa có món', { exact: true }).waitFor();
  await page.evaluate(() => FnBSQL.flush());
  await page.locator('#btnParkedOrders').click();
  await page.getByRole('button', { name: 'Khôi phục', exact: true }).click();
  await items.getByText(/QA ít đá/).waitFor();
  await page.evaluate(() => FnBSQL.flush());
  const blockApi = route => route.abort('failed');
  const request = 'http://127.0.0.1:8791/**';
  await page.route(request, blockApi);
  try {
    await page.locator('#connectionBadge').getByText('Mất kết nối', { exact: true }).waitFor();
    await page.locator('#btnPayCashF9').click();
    await page.locator('#confirmQrPayment').click();
    await page.locator('#toastContainer').getByText('Đơn vẫn ở giỏ. Chờ kết nối trước khi ghi nhận thanh toán.', { exact: true }).waitFor();
    assert.equal(await page.locator('#receiptModal.open').count(), 0);
    await page.locator('#cancelQrPayment').click();
    await items.getByText(/QA ít đá/).waitFor();
  } finally {
    await page.unroute(request, blockApi);
  }
  await page.locator('#connectionBadge').getByText('Đã đồng bộ', { exact: true }).waitFor();
  const persisted = await state(token);
  assert.equal(persisted.activeCart.items[0].note, 'QA ít đá');
  assert.equal(persisted.completedOrders.length, 0);
  assert.deepEqual(errors, []);
});

test('UI: thu ngân dùng cảm ứng và mở màn hình khách cùng máy ngay từ phiên cục bộ', async t => {
  const { visit } = await browserFixture(t);
  const { page: pos, errors } = await visit('/', { width:1024, height:650, touch:true });
  await pos.locator('.product-select').first().waitFor();
  assert.equal(await pos.locator('#staffLogin').isVisible(), false);
  assert.equal(await pos.locator('#view-admin, #managerPinModal').count(), 0);
  const popup = pos.waitForEvent('popup');
  await pos.locator('#btnMultiWindowSync').tap();
  const guest = await popup;
  await guest.waitForURL('**/customer.html?local=*');
  const basket = guest.locator('#customerBasket');
  await basket.getByText('Đơn sẽ hiển thị khi thu ngân chọn món.').waitFor();
  const card = pos.locator('[data-product-id=MN-01]');
  const select = card.getByRole('button', { name:'Chọn món Phin Sữa Đá Highlands' });
  const actions = card.getByRole('button', { name:'Thao tác món Phin Sữa Đá Highlands' });
  await card.locator('.product-media').tap();
  assert.equal(await pos.locator('#itemEditor').isVisible(), false);
  const [selectBox, actionBox] = await Promise.all([select.boundingBox(), actions.boundingBox()]);
  assert.ok(selectBox.height >= 52 && actionBox.height >= 48);
  assert.ok(actionBox.x - (selectBox.x + selectBox.width) >= 8);
  await actions.tap();
  await pos.locator('#customContextMenu.open').waitFor();
  assert.equal(await pos.locator('#itemEditor').isVisible(), false);
  await pos.keyboard.press('Escape');
  await select.tap();
  await pos.locator('#itemEditorTitle').getByText('Phin Sữa Đá Highlands').waitFor();
  await pos.locator('#itemEditor label:has(input[name=sugar][value="70"])').tap();
  await pos.touchscreen.tap(6, 6);
  assert.equal(await pos.locator('#itemEditor [name=sugar][value="70"]').isChecked(), true);
  await pos.locator('#itemEditorSubmit').tap();
  await basket.getByText(/70% đường/).waitFor();
  await pos.getByRole('button', { name:'Tăng số lượng' }).tap();
  await basket.locator('#customerOrderTotal').filter({ hasText:'78.000đ' }).waitFor();
  await pos.getByRole('button', { name:'Giảm số lượng' }).tap();
  await pos.locator('#btnClearCart').tap();
  await pos.getByRole('button', { name:'Giữ đơn', exact:true }).tap();
  await basket.getByText('Phin Sữa Đá Highlands').waitFor();

  for (const selector of ['#posSearchInput', '#btnPayCashF9', '#btnPayQrF10', '.cart-qty-controls .qty-touch-btn']) {
    const box = await pos.locator(selector).first().boundingBox();
    assert.ok(box.width >= 44 && box.height >= 44, selector);
  }
  const cash = pos.locator('#btnPayCashF9');
  const cashBox = await cash.boundingBox();
  assert.ok(cashBox.y + cashBox.height <= 650);
  await cash.tap();
  await basket.getByText(/Chờ thanh toán/).waitFor();
  await pos.locator('#cancelQrPayment').tap();
  await basket.getByText(/Đang chọn món/).waitFor();
  await guest.reload();
  await basket.getByText('Phin Sữa Đá Highlands').waitFor();
  await cash.tap();
  await pos.locator('#confirmQrPayment').tap();
  await basket.getByText(/Đã thanh toán ·/).waitFor();
  assert.deepEqual(errors, []);
});

test('UI: màn hình khách cập nhật món, giảm giá, QR, thanh toán và giao hàng', async t => {
  const paymentAccount = { bank:'970418', account:'111222333', owner:'QA TEST ACCOUNT', bankName:'BIDV' };
  const { account, admin, call, op, ready, state, visit } = await browserFixture(t, { paymentAccount });
  const { username, password, token } = await account('CASHIER');
  await op(admin, 'saveStoreSettings', [{ storeName:'Quầy Cà Phê QA', branchName:'Chi nhánh QA' }]);
  await op(admin, 'saveOffer', [{ code: 'QA7000', title: 'Ưu đãi QA', type: 'FIXED', value: 7000, minOrder: 0 }, null]);
  const { member } = await call('/members', { token: admin, body: { phone: '0900000036', name: 'Khách QA riêng', tier: 'GOLD' }, status: 201 });
  const { screen } = await call('/counter-screen', { token, body: {} });
  const { page: pos, errors: posErrors } = await visit('/');
  const openCustomer = pos.getByRole('button', { name:'Mở màn hình khách', exact:true });
  await pos.locator('#workstationUtilities summary').click();
  await pos.locator('#btnAccount').click();
  const login = pos.locator('#staffLogin');
  await login.locator('[name=username]').fill(username);
  await login.locator('[name=password]').fill(password);
  await login.getByRole('button', { name:'Kết nối' }).click();
  await pos.waitForFunction(() => CafeCloud.isActive());
  const opened = pos.waitForEvent('popup');
  await openCustomer.click();
  const popup = await opened;
  await popup.waitForURL(`**/customer.html?screen=${screen}`);
  await popup.locator('.customer-menu-item').first().waitFor();
  assert.deepEqual(await popup.evaluate(() => [opener, sessionStorage.getItem('cafe-staff-session-v5')]), [null, null]);
  await popup.close();
  const { page: guest, errors: guestErrors } = await visit(`/customer.html?screen=${screen}`);
  const basket = guest.locator('#customerBasket');
  const total = basket.locator('#customerOrderTotal');
  const menu = guest.locator('#qrMobileMenuContainer');
  const idle = 'Đơn sẽ hiển thị khi thu ngân chọn món.';
  const line = 'Phin Sữa Đá Highlands';
  await menu.locator('.customer-menu-item').first().waitFor();
  await basket.getByText(idle).waitFor();
  assert.equal(await guest.locator('.customer-page').count(), 1);
  assert.equal(await guest.locator('#roleBtnStaff, #staffLogin, #itemEditor').count(), 0);
  assert.equal((await total.textContent()).trim(), '0đ');
  const menuBox = await menu.boundingBox();
  assert.ok((await basket.boundingBox()).x >= menuBox.x + menuBox.width - 1);
  assert.ok(await total.evaluate(el => parseFloat(getComputedStyle(el).fontSize) >= 35));
  await menu.locator('[data-item=MN-01]').click();
  const introduction = guest.locator('#customerProduct');
  await introduction.getByRole('heading', { name:'Phin Sữa Đá Highlands' }).waitFor();
  await introduction.locator('img').waitFor();
  assert.match(await introduction.locator('#customerProductDescription').textContent(), /cà phê phin/i);
  assert.equal((await state(token)).activeCart.items.length, 0);
  assert.equal(await introduction.getByRole('button').count(), 1);
  await introduction.getByRole('button', { name:'Đóng' }).click();
  assert.equal((await state(token)).activeCart.items.length, 0);
  await pos.locator('[data-product-id=MN-01] .product-select').click();
  await pos.locator('#itemEditor label:has(input[name=sugar][value="70"])').click();
  await pos.locator('#itemEditor textarea[name=note]').fill('Đá để riêng');
  await pos.locator('#itemEditorSubmit').click();
  await basket.getByText(line).waitFor();
  assert.equal((await basket.locator('.customer-order-line > span').textContent()).trim(), '1');
  await basket.getByText(/70% đường/).waitFor();
  await op(token, 'setCartMeta', [{ customerId: member.id, voucherCode: 'QA7000' }]);
  const breakdown = basket.locator('#customerPriceBreakdown');
  await breakdown.getByText('Khuyến mãi · QA7000', { exact: true }).waitFor();
  assert.match(await breakdown.textContent(), /39\.000.*−7\.000.*−1\.950/s);
  assert.equal((await total.textContent()).trim(), '30.050đ');
  await guest.reload();
  await basket.getByText('30.050đ', { exact:true }).waitFor();
  const tea = guest.locator('#customerCategories').getByRole('button', { name: 'Trà', exact: true });
  await tea.click();
  await menu.getByText('Trà Đào Cam Sả', { exact: false }).waitFor();

  // The test updates the cart from a different terminal via the API.
  await pos.waitForFunction(() => FnBDB.getActiveCartSummary().grandTotalPayable === 30050);
  await pos.locator('#btnPayQrF10').click();
  await pos.locator('#staffPaymentCard').getByText(paymentAccount.account, { exact:true }).waitFor();
  await guest.setViewportSize({ width: 800, height: 600 });
  const paymentDialog = guest.locator('#customerPaymentDialog');
  await paymentDialog.waitFor({ state:'visible' });
  assert.equal(await paymentDialog.evaluate(el => el.open), true);
  const dialogBox = await guest.locator('.customer-payment-dialog-card').boundingBox();
  const paymentBox = await guest.locator('#cfdPaymentCard canvas').boundingBox();
  assert.ok(dialogBox.x >= 0 && dialogBox.y >= 0 && dialogBox.x + dialogBox.width <= 800 && dialogBox.y + dialogBox.height <= 600);
  assert.ok(paymentBox.width >= 270 && paymentBox.width <= 320);
  assert.ok(await guest.locator('.customer-payment-dialog .payment-amount strong').evaluate(el => parseFloat(getComputedStyle(el).fontSize) >= 48));
  await guest.setViewportSize({ width: 420, height: 780 });
  const mobileDialogBox = await guest.locator('.customer-payment-dialog-card').boundingBox();
  const mobilePaymentBox = await guest.locator('#cfdPaymentCard canvas').boundingBox();
  assert.ok(mobileDialogBox.x >= 0 && mobileDialogBox.y >= 0 && mobileDialogBox.x + mobileDialogBox.width <= 420 && mobileDialogBox.y + mobileDialogBox.height <= 780);
  assert.ok(mobilePaymentBox.width >= 300 && mobilePaymentBox.width <= 320);
  const canvas = guest.locator('#cfdPaymentCard canvas');
  const image = PNG.sync.read(await canvas.screenshot());
  const qr = jsQR(new Uint8ClampedArray(image.data), image.width, image.height)?.data;
  assert.match(qr, /9704180109111222333/);
  assert.match(qr, /540530050/);
  assert.equal((await total.textContent()).trim(), '30.050đ');
  await pos.locator('#cancelQrPayment').click();
  await canvas.waitFor({ state: 'hidden' });
  await paymentDialog.waitFor({ state:'hidden' });
  await basket.getByText(line).waitFor();
  assert.equal((await state(token)).activeCart.items.length, 1);
  assert.equal(await pos.locator('#receiptModal.open').count(), 0);

  await pos.locator('#btnPayQrF10').click();
  await pos.locator('#confirmQrPayment').click();
  await pos.locator('#receiptModal.open').waitFor();
  await basket.locator('#customerOrderState').getByText('Đã thanh toán', { exact: false }).waitFor();
  assert.match(await breakdown.textContent(), /Đã thanh toán30\.050đ/);
  assert.equal((await total.textContent()).trim(), '0đ');
  assert.equal(await basket.locator('#customerTotalLabel').textContent(), 'Còn phải trả');
  const { display } = await call(`/display/${screen}`);
  assert.equal(display.pricing.total, 30050);
  for (const field of ['buzzerNumber', 'pickupNotifiedAt', 'customerName', 'customerPhone']) {
    assert.equal(Object.hasOwn(display, field), false);
  }
  const order = (await state(token)).completedOrders[0];
  await ready(admin, order);
  await basket.getByText('Sẵn sàng nhận đồ', { exact: false }).waitFor();
  await pos.locator('#receiptModal .util-btn').click();
  await pos.getByRole('button', { name: 'Nhận đồ', exact: true }).click();
  await pos.locator('#pickupQueue').getByRole('button', { name: /Đã giao/ }).click();
  await basket.getByText(idle).waitFor();
  assert.equal((await total.textContent()).trim(), '0đ');
  assert.equal(await tea.getAttribute('aria-pressed'), 'true');
  assert.equal(await guest.getByText(/Theo dõi chip|Chip #/).count(), 0);
  await tab(pos, 'staff', 'history');
  const row = pos.locator('#historyOrders tr', { hasText: order.orderNumber });
  await row.getByText('30.050đ', { exact: false }).waitFor();
  assert.deepEqual([...posErrors, ...guestErrors], []);
});

test('UI: menu giới thiệu vừa điện thoại và liên kết cũ chuyển sang màn hình khách riêng', async t => {
  const { visit } = await browserFixture(t);
  const { page: mobile } = await visit('/?role=customer&view=guest&live=1', { width: 420 });
  await mobile.locator('.customer-menu-item').first().waitFor();
  await mobile.getByRole('link', { name:'Thông tin đơn tại quầy' }).click();
  const basket = mobile.locator('#customerBasket');
  await basket.getByText(/đang xem thực đơn.*máy thu ngân/).waitFor();
  assert.equal(await basket.locator('#customerLivePrice').isVisible(), false);
  assert.equal(await basket.locator('#customerLiveOrder').isVisible(), false);
  assert.ok(await mobile.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  const { page: demo, errors } = await visit('/?role=customer', { width: 980 });
  await demo.waitForURL('**/customer.html');
  await demo.locator('button.customer-menu-item').first().click();
  assert.equal(await demo.locator('#customerProduct').getByRole('button').count(), 1);
  await demo.locator('#customerProduct').getByRole('heading', { name:'Phin Sữa Đá Highlands' }).waitFor();
  assert.equal(await demo.locator('#staffLogin, #itemEditor').count(), 0);
  assert.deepEqual(errors, []);
});

test('UI: 22 món có giới thiệu riêng và ưu tiên mô tả do quản lý lưu', async t => {
  const { admin, call, op, state, visit } = await browserFixture(t);
  const { menu } = await call('/catalog');
  const { page, errors } = await visit('/customer.html', { width:420 });
  const dialog = page.locator('#customerProduct');
  const introductions = new Set();
  assert.equal(menu.length, 22);
  for (const item of menu) {
    await page.locator('[data-item="' + item.id + '"]').click();
    await dialog.getByRole('heading', { name:item.name, exact:true }).waitFor();
    const summary = await dialog.locator('#customerProductDescription').textContent();
    const detail = await dialog.locator('#customerProductDetail').textContent();
    assert.ok(summary.length > 35 && detail.length > 35, item.id);
    introductions.add(summary);
    await dialog.getByRole('button', { name:'Đóng' }).click();
  }
  assert.equal(introductions.size, menu.length);

  const item = (await state(admin)).menuItems[0];
  const description = 'Mô tả do quản lý viết cho món kiểm thử.';
  await op(admin, 'saveCatalogItem', [{ name:item.name, sku:item.sku, prices:item.prices, iconType:item.iconType, description }, item.id]);
  await page.reload();
  await page.locator('[data-item="' + item.id + '"]').click();
  assert.equal(await dialog.locator('#customerProductDescription').textContent(), description);
  assert.equal(await dialog.locator('#customerProductDetail').textContent(), '');
  assert.deepEqual(errors, []);
});

test('UI: quảng bá khi quầy trống, thoát bằng chạm hoặc khi thu ngân nhập món', async t => {
  const { account, add, call, visit } = await browserFixture(t);
  const { token } = await account('CASHIER');
  const { screen } = await call('/counter-screen', { token, body:{} });
  const { page, errors } = await visit('/customer.html?screen=' + screen, { clock:true });
  const intro = page.locator('#customerProduct');
  const promo = page.locator('#customerPromotion');
  await page.locator('#customerOrderState').getByText('Đơn sẽ hiển thị khi thu ngân chọn món.').waitFor();
  await page.locator('[data-item=MN-01]').click();
  await page.clock.fastForward(43_000);
  assert.ok(await intro.isVisible());
  assert.equal(await promo.isVisible(), false);
  await page.clock.fastForward(3000);
  await promo.waitFor();
  const video = promo.locator('video');
  await page.waitForFunction(() => document.querySelector('#customerPromotionVideo').readyState >= 2);
  assert.match(await video.getAttribute('src'), /cafe-menu\.mp4/);
  await promo.evaluate(dialog => {
    dialog.addEventListener('close', () => { dialog.dataset.testClosed = '1'; }, { once:true });
  });
  await promo.getByRole('button', { name:'Chạm để xem thực đơn' }).click();
  await page.locator('#customerPromotion[data-test-closed="1"]').waitFor({ state:'attached' });
  await page.clock.fastForward(46_000);
  await promo.waitFor();
  await add(token);
  await page.clock.fastForward(1300);
  await promo.waitFor({ state:'hidden' });
  await page.locator('#customerOrderItems').getByText('Phin Sữa Đá Highlands').waitFor();
  await page.clock.fastForward(50_000);
  assert.equal(await promo.isVisible(), false);
  assert.deepEqual(errors, []);
});

test('UI: thanh điều hướng quản lý nổi, thu gọn/mở rộng và ghi nhớ lựa chọn', async t => {
  const { account, visit } = await browserFixture(t);
  const { token } = await account('MANAGER');
  const { page, errors } = await visit('/', { token, width:1280 });
  const view = page.locator('#view-manager.active');
  const toggle = page.locator('#managerNavToggle');
  const label = page.locator('[data-mgr-tab="dashboard"] .manager-nav-label');
  const navStyle = await page.locator('#view-manager .backoffice-nav').evaluate(element => {
    const style = getComputedStyle(element);
    return { borderRadius:style.borderRadius, boxShadow:style.boxShadow };
  });

  await view.waitFor();
  await toggle.waitFor();
  assert.notEqual(navStyle.borderRadius, '0px');
  assert.notEqual(navStyle.boxShadow, 'none');
  assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
  assert.equal(await label.isVisible(), true);

  await toggle.click();
  await page.locator('#view-manager.manager-nav-collapsed').waitFor();
  assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
  assert.equal(await label.isVisible(), false);
  assert.equal(await page.locator('[data-mgr-tab="dashboard"]').getAttribute('aria-label'), 'Tổng quan');
  assert.equal(await page.evaluate(() => localStorage.getItem('cafe-manager-nav-collapsed-v1')), 'true');

  await page.reload();
  await page.locator('#view-manager.manager-nav-collapsed').waitFor();
  assert.equal(await page.locator('#managerNavToggle').getAttribute('aria-expanded'), 'false');
  await page.locator('#managerNavToggle').click();
  await page.locator('#view-manager.active:not(.manager-nav-collapsed)').waitFor();
  assert.equal(await page.locator('[data-mgr-tab="dashboard"] .manager-nav-label').isVisible(), true);
  assert.deepEqual(errors, []);
});

test('UI: quản lý đăng ký hồ sơ mới, sau đó tra lịch sử theo hồ sơ', async t => {
  const { account, add, call, op, pay, visit } = await browserFixture(t);
  const manager = await account('MANAGER');
  const cashier = await account('CASHIER');
  const { page, errors } = await visit('/', { token:manager.token });
  await page.locator('#roleBtnMembers').click();
  await page.getByRole('button', { name:'Đăng ký khách hàng' }).click();
  const form = page.locator('#memberForm');
  await form.getByLabel('Họ và tên').fill('Khách Thành Viên QA');
  await form.getByLabel('Số điện thoại').fill('0900000902');
  await page.locator('[type=submit][form=memberForm]').click();
  const row = page.locator('#memberDirectoryRows tr', { hasText:'Khách Thành Viên QA' });
  await row.waitFor();
  const { member } = await call('/members/find', { token:cashier.token, body:{ phone:'0900000902' } });
  await add(cashier.token);
  await op(cashier.token,'setCartMeta',[{ customerId:member.id }]);
  const order = await pay(cashier.token);
  await row.getByRole('button',{ name:'Lịch sử mua' }).click();
  await page.locator('#dynamicModalBody').getByText(order.orderNumber,{ exact:false }).waitFor();
  await page.locator('#dynamicModalBody').getByText(/1 đơn hợp lệ/).waitFor();
  assert.deepEqual(errors, []);
});

test('UI: tạo VIP tại quầy, giữ giỏ khi quay lại và cộng điểm sau thu tiền mặt', async t => {
  const { account, call, state, visit } = await browserFixture(t);
  const { token } = await account('CASHIER');
  const { page, errors } = await visit('/', { token });
  await addItem(page);
  await page.locator('#memberCrmBar').click();
  const phone = '0900000126';
  const find = page.locator('#vipLookupForm');
  await find.getByLabel('Số điện thoại').fill(phone);
  await find.getByRole('button', { name: 'Tra cứu' }).click();
  await page.locator('#vipResult').getByRole('button', { name: 'Tạo hồ sơ', exact: true }).click();
  const form = page.locator('#memberForm');
  assert.equal(await form.getByLabel('Số điện thoại').inputValue(), phone);
  await form.getByLabel('Họ và tên').fill('Khách mới QA');
  await page.locator('[type=submit][form=memberForm]').click();
  await page.locator('#vipResult').getByText('Khách mới QA').waitFor();
  await page.locator('#attachVip').click();
  await page.evaluate(() => FnBSQL.flush());
  await page.locator('#btnPayCashF9').click();
  await page.locator('#cancelQrPayment').click();
  const draft = await state(token);
  assert.equal(draft.activeCart.items.length, 1);
  assert.ok(draft.activeCart.customerId);
  await page.locator('#btnPayCashF9').click();
  await page.locator('#confirmQrPayment').click();
  await page.locator('#receiptModal.open').waitFor();
  const { member } = await call('/members/find', { token, body: { phone } });
  assert.equal(member.id, draft.activeCart.customerId);
  assert.equal(member.points, 3);
  assert.deepEqual(errors, []);
});

test('UI: quản lý, lọc báo cáo, xuất CSV và kiểm tra SQLite 5.000 đơn mẫu', async t => {
  const { account, add, admin, call, pay, visit } = await browserFixture(t);
  const { token: manager } = await account('MANAGER');
  await add(admin);
  await pay(admin);
  const { page } = await visit('/', { token: manager });
  const sections = { dashboard: '#dashboardSales div', catalog: '#catalogRows tr', 'market-bom': '#marketPriceTableBody tr',
    inventory: '#inventoryAvtTableBody tr', pnl: '#pnlStatementTableBody tr' };
  for (const [name, selector] of Object.entries(sections)) {
    if (name === 'market-bom') await page.locator('.manager-tools summary').click();
    await tab(page, 'mgr', name);
    if (name === 'pnl') await page.getByText('Dự phóng P&L với dữ liệu mẫu', { exact: true }).click();
    await page.locator(selector).first().waitFor();
  }
  await tab(page, 'mgr', 'catalog');
  await page.getByRole('button', { name: 'Thêm ưu đãi' }).click();
  const offer = page.locator('#offerForm');
  await offer.getByLabel('Mã ưu đãi').fill('QAMENU');
  await offer.getByLabel('Tên chương trình').fill('Ưu đãi kiểm thử trên menu');
  await offer.getByLabel('Mức giảm').fill('3000');
  await page.locator('[type=submit][form=offerForm]').click();
  await page.locator('#dynamicActionModal').waitFor({ state: 'hidden' });
  assert.ok((await call('/catalog')).offers.some(entry => entry.code === 'QAMENU'));
  const { page: guest } = await visit('/?role=customer&view=guest&live=1');
  await guest.locator('#customerOfferSection summary').click();
  await guest.locator('#customerOffers').getByText('Ưu đãi kiểm thử trên menu').waitFor();

  await tab(page, 'mgr', 'pnl');
  const csvDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Xuất CSV', exact: true }).click();
  const csv = await readFile(await (await csvDownload).path(), 'utf8');
  assert.match(csv, /Đơn.*Thời gian.*Số tiền hoàn/);
  assert.match(csv, /39000/);
  await page.locator('#ledgerFrom').fill('2000-01-01');
  await page.locator('#ledgerTo').fill('2000-01-01');
  await page.locator('#ledgerBody').getByText('Chưa có đơn trong khoảng đã chọn.').waitFor();

  const { page: managerPage, errors } = await visit('/', { token:admin });
  await tab(managerPage, 'mgr', 'general');
  assert.equal(await managerPage.locator('#view-admin').count(), 0);
  const checked = await managerPage.evaluate(() => FnBSQL.stressTest(5000));
  assert.equal(checked.count, 5000);
  assert.deepEqual(errors, []);
});
