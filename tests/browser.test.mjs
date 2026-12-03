import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import jsQR from 'jsqr';
import { PNG } from 'pngjs';
import { addItem, browserFixture, tab } from './browser-fixture.mjs';

test('UI: đăng nhập thực tế và điều hướng theo vai trò', async t => {
  const { account, visit } = await browserFixture(t);
  const cashier = await account('CASHIER');
  const { token: barista } = await account('BARISTA');
  const { token: manager } = await account('MANAGER');
  const { page, errors } = await visit();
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
    await page.getByText('Đơn vẫn ở giỏ. Chờ kết nối trước khi ghi nhận thanh toán.', { exact: true }).waitFor();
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

test('UI: màn hình khách cập nhật món, giảm giá, QR, thanh toán và giao hàng', async t => {
  const { account, admin, call, op, ready, state, visit } = await browserFixture(t);
  const { token } = await account('CASHIER');
  await op(admin, 'saveStoreSettings', [{ storeName: 'Quầy Cà Phê QA', branchName: 'Chi nhánh QA', bankBin: '970418',
    bankAccount: '111222333', bankOwner: 'QA TEST ACCOUNT', bankName: 'BIDV' }]);
  await op(admin, 'saveOffer', [{ code: 'QA7000', title: 'Ưu đãi QA', type: 'FIXED', value: 7000, minOrder: 0 }, null]);
  const { member } = await call('/members', { token: admin, body: { phone: '0900000036', name: 'Khách QA riêng', tier: 'GOLD' }, status: 201 });
  const { screen } = await call('/counter-screen', { token, body: {} });
  const { page: pos, errors: posErrors } = await visit('/', { token });
  const { page: guest, errors: guestErrors } = await visit(`/?role=customer&view=guest&live=1&tab=counter&screen=${screen}`);
  const basket = guest.locator('#customerBasket');
  const total = basket.locator('#customerOrderTotal');
  const menu = guest.locator('#qrMobileMenuContainer');
  const idle = 'Đơn sẽ hiển thị khi thu ngân chọn món.';
  const line = '1 × Phin Sữa Đá Highlands';
  await menu.locator('.customer-menu-item').first().waitFor();
  await basket.getByText(idle).waitFor();
  assert.equal(await guest.locator('#view-customer .customer-page').count(), 1);
  assert.equal(await guest.locator('#view-customer [data-customer-tab]').count(), 0);
  assert.equal((await total.textContent()).trim(), '0đ');
  const menuBox = await menu.boundingBox();
  assert.ok((await basket.boundingBox()).x >= menuBox.x + menuBox.width - 1);
  assert.ok(await total.evaluate(el => parseFloat(getComputedStyle(el).fontSize) >= 35));
  await addItem(pos);
  await basket.getByText(line).waitFor();
  await op(token, 'setCartMeta', [{ customerId: member.id, voucherCode: 'QA7000' }]);
  const breakdown = basket.locator('#customerPriceBreakdown');
  await breakdown.getByText('Khuyến mãi · QA7000', { exact: true }).waitFor();
  assert.match(await breakdown.textContent(), /39\.000.*−7\.000.*−1\.950/s);
  assert.equal((await total.textContent()).trim(), '30.050đ');
  const tea = menu.getByRole('button', { name: 'Trà', exact: true });
  await tea.click();
  await menu.getByText('Trà Đào Cam Sả', { exact: false }).waitFor();

  await pos.locator('#btnPayQrF10').click();
  const canvas = guest.locator('#cfdPaymentCard canvas');
  const image = PNG.sync.read(await canvas.screenshot());
  const qr = jsQR(new Uint8ClampedArray(image.data), image.width, image.height)?.data;
  assert.match(qr, /9704180109111222333/);
  assert.match(qr, /540530050/);
  assert.equal((await total.textContent()).trim(), '30.050đ');
  await pos.locator('#cancelQrPayment').click();
  await canvas.waitFor({ state: 'hidden' });
  await basket.getByText(line).waitFor();
  assert.equal((await state(token)).activeCart.items.length, 1);
  assert.equal(await pos.locator('#receiptModal.open').count(), 0);

  await pos.locator('#btnPayQrF10').click();
  await pos.locator('#confirmQrPayment').click();
  await pos.locator('#receiptModal.open').waitFor();
  await basket.getByText('Đã thanh toán', { exact: false }).waitFor();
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

test('UI: menu và tổng tiền vừa màn hình điện thoại, khách đặt đơn mẫu', async t => {
  const { visit } = await browserFixture(t);
  const { page: mobile } = await visit('/?role=customer&view=guest&live=1', { width: 420 });
  await mobile.locator('.customer-menu-item').first().waitFor();
  await mobile.getByRole('link', { name: 'Xem đơn và tổng tiền' }).click();
  await mobile.locator('#customerBasket').getByRole('heading', { name: 'Đơn của bạn' }).waitFor();
  assert.ok(await mobile.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  const { page: demo, errors } = await visit('/?role=customer', { width: 980 });
  await demo.locator('#demoEntry').click();
  await demo.locator('button.customer-menu-item').first().click();
  await demo.locator('#itemEditorSubmit').click();
  await demo.locator('#qrReviewButton').click();
  await demo.getByRole('button', { name: 'Gửi đơn thử nghiệm' }).click();
  await demo.locator('#qrOrderStatus').getByText(/Đã gửi đơn/).waitFor();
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
    inventory: '#inventoryAvtTableBody tr', payroll: '#payrollTableBody tr', pnl: '#pnlStatementTableBody tr' };
  for (const [name, selector] of Object.entries(sections)) {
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

  const { page: adminPage, errors } = await visit('/', { token: admin });
  for (const name of ['accounts', 'general', 'audit', 'taxconfig', 'sync']) await tab(adminPage, 'admin', name);
  await adminPage.locator('#sqlTestSize').selectOption('5000');
  await adminPage.getByRole('button', { name: 'Chạy kiểm thử' }).click();
  await adminPage.locator('#sqlTestResult').getByText(/chênh lệch 0/).waitFor();
  const sqliteDownload = adminPage.waitForEvent('download');
  await adminPage.getByRole('button', { name: /Tải bản sao SQLite/ }).click();
  const db = new DatabaseSync(await (await sqliteDownload).path(), { readOnly: true });
  try {
    assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
    assert.ok(db.prepare('SELECT COUNT(*) count FROM orders').get().count > 0);
  } finally {
    db.close();
  }
  assert.deepEqual(errors, []);
});
