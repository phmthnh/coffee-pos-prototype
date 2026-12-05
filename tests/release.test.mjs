import assert from 'node:assert/strict';
import test from 'node:test';
import { addItem, browserFixture, tab } from './browser-fixture.mjs';

test('Phát hành: thanh toán lần lượt hai đơn riêng tại quầy', async t => {
  const { account, state, visit } = await browserFixture(t);
  const { token } = await account('CASHIER');
  const { page, errors } = await visit('/', { token });
  await page.locator('.product-select').first().waitFor();
  assert.equal(await page.locator('#btnSplitBillF7, #splitBillModal').count(), 0);
  assert.equal(await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { key:'F7', cancelable:true }))), true);
  assert.equal(await page.locator('#hotkeyModal').getByText(/Tách Bill|F7/).count(), 0);

  for (const product of ['MN-01', 'MN-02']) {
    await addItem(page, { product });
    if (product === 'MN-01') {
      await page.locator('#posCartItemsList').getByRole('button', { name:'Thao tác món' }).click();
      const menu = page.locator('#customContextMenu.open');
      await menu.getByRole('button', { name:/Xóa \/ Hủy món/ }).waitFor();
      assert.equal(await menu.getByText(/Tách món/).count(), 0);
      await page.keyboard.press('Escape');
    }
    await page.locator('#btnPayCashF9').click();
    await page.locator('#confirmQrPayment').click();
    await page.locator('#receiptModal.open .util-btn').click();
    await page.locator('#posCartItemsList').getByText('Chưa có món').waitFor();
  }

  const { completedOrders, kdsTickets } = await state(token);
  const orders = completedOrders.filter(order => order.isSessionOrder);
  assert.equal(orders.length, 2);
  assert.notEqual(orders[0].orderNumber, orders[1].orderNumber);
  assert.deepEqual(orders.map(order => order.items.map(item => item.itemId)), [['MN-02'], ['MN-01']]);
  await tab(page, 'staff', 'history');
  for (const order of orders) {
    await page.locator('#historyOrders tr', { hasText:order.orderNumber }).waitFor();
    assert.ok(kdsTickets.some(ticket => ticket.orderId === order.id));
  }
  assert.deepEqual(errors, []);
});

test('Phát hành: lưu yêu cầu mở két từ POS vào nhật ký máy chủ', async t => {
  const { account, admin, state, visit } = await browserFixture(t);
  const { token } = await account('CASHIER');
  const { page, errors } = await visit('/', { token });
  const requests = async () => (await state(admin)).auditLogs.filter(entry => entry.action === 'NO_SALE_OPEN_DRAWER');
  const before = (await requests()).length;
  await page.getByRole('button', { name: /Mở két/ }).click();
  try {
    await page.locator('#toastContainer').getByText('Đã ghi yêu cầu mở két', { exact: true }).waitFor();
  } catch (error) {
    assert.deepEqual(errors, [], 'Mở két phát sinh lỗi giao diện');
    throw error;
  }
  const [last, ...older] = await requests();
  assert.equal(older.length, before);
  assert.equal(last.actor, 'cashier');
  assert.equal(JSON.parse(last.afterJson).drawerStatus, 'REQUESTED');
});

test('Phát hành: in lại phiếu mở thao tác in', async t => {
  const { account, add, pay, visit } = await browserFixture(t);
  const { token } = await account('CASHIER');
  await add(token);
  const order = await pay(token);
  const { page } = await visit('/', { token, print: true });
  await page.getByRole('button', { name: 'In lại phiếu', exact: true }).click();
  const printed = () => page.evaluate(() => window.testPrintCount > 0);
  if (await printed()) return;
  const receipt = page.locator('#receiptModal.open');
  await receipt.waitFor();
  const print = receipt.getByRole('button', { name: /^In(?:\s|$)/i });
  assert.ok(await print.count(), 'Bản xem trước phiếu thiếu nút in');
  await print.first().click();
  assert.ok(await printed(), 'Nút in chưa gửi phiếu tới hộp thoại in');
  const printedPages = await page.evaluate(() => window.testPrintedPages);
  assert.equal(printedPages.length, 1);
  assert.ok(printedPages[0].includes(order.orderNumber));
  assert.match(printedPages[0], /39\.000đ/);
  assert.ok(await page.locator('#posPrintDocument').evaluate(node => node.childElementCount === 0));
});

test('Phát hành: thao tác in tem pha chế kích hoạt in', async t => {
  const { account, add, admin, pay, visit } = await browserFixture(t);
  const { token } = await account('BARISTA');
  await add(admin, { qty: 2, note: 'QA đá riêng' });
  const order = await pay(admin, 'CASH', 78000);
  const { page } = await visit('/', { token, print: true });
  await tab(page, 'staff', 'kds');
  const ticket = page.locator('.kds-ticket-card', { hasText: order.orderNumber });
  await ticket.getByRole('button', { name: /In Tem/ }).click();
  await page.locator('#kdsLiveCupStickerPreview').getByText(order.orderNumber, { exact: false }).waitFor();
  assert.ok(await page.evaluate(() => window.testPrintCount > 0), 'Nút In Tem mới cập nhật bản xem trước, chưa kích hoạt in từ trình duyệt');
  const labels = await page.evaluate(() => window.testPrintedPages);
  assert.equal(labels.length, 2);
  assert.match(labels[0], /Ly 1\/2.*QA đá riêng/);
  assert.match(labels[1], /Ly 2\/2.*QA đá riêng/);
});

test('Phát hành: chốt ca tự điền phải khớp tới đơn vị đồng', async t => {
  const { account, add, admin, op, pay, ready, state, visit } = await browserFixture(t, { opening: 800000 });
  const { token } = await account('CASHIER');
  await op(admin, 'saveOffer', [{ code: 'QAODD', title: 'Chiết khấu số lẻ', type: 'FIXED', value: 50, minOrder: 0 }, null]);
  await add(token);
  await op(token, 'setCartMeta', [{ voucherCode: 'QAODD' }]);
  const order = await pay(token, 'CASH', 38950);
  await ready(admin, order);
  await op(token, 'collectPickup', [order.id]);
  const expected = (await state(token)).shiftInfo.cashInDrawerExpected;
  assert.equal(expected, 838950);
  const { page } = await visit('/', { token });
  await tab(page, 'staff', 'zreport');
  await page.getByRole('button', { name: /Điền Nhanh Khớp Quỹ/ }).click();
  const summary = await page.locator('#zReportSummaryPanel').textContent();
  assert.match(summary, /\(KHỚP 100%\)/, `Tiền lý thuyết ${expected}đ, tổng thực đếm phải khớp khi dùng nút tự điền`);
  assert.equal(await page.locator('#zReportOtherCash').inputValue(), '950');
  await page.locator('#closeShiftButton').click();
  await page.locator('#toastContainer').getByText(/^Đã chốt CA-/).waitFor();
  const [closed] = (await state(token)).closedShiftsArchive;
  assert.equal(closed.actualCountedCash, expected);
  assert.equal(closed.variance, 0);
});

test('Phát hành: tiền thuê được lưu dùng chung và giữ nguyên qua tải lại', async t => {
  const { admin, state, visit } = await browserFixture(t);
  const { page } = await visit('/', { token: admin });
  await tab(page, 'mgr', 'general');
  await page.locator('#mgrTaxOptions summary').click();
  const rent = page.locator('#cfgRentMonthly');
  const utilities = page.locator('#cfgUtilitiesMonthly');
  const newRent = Number((await state(admin)).fixedOpexItems[0].monthlyAmount) + 123456;
  await rent.fill(String(newRent));
  await utilities.fill('123456');
  await page.locator('#cfgVatRate').selectOption('10');
  await page.locator('#taxAndOpexForm button').last().click();
  await page.locator('#toastContainer').getByText('Đã lưu cấu hình thuế và chi phí cố định', { exact: true }).waitFor();
  const saved = await state(admin);
  assert.equal(saved.fixedOpexItems.find(item => item.id === 'OPEX-01').monthlyAmount, newRent);
  assert.equal(saved.fixedOpexItems.find(item => item.id === 'OPEX-02').monthlyAmount, 123456);
  assert.equal(saved.taxConfig.defaultBeverageVatPct, 10);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => CafeCloud.isActive());
  await tab(page, 'mgr', 'general');
  await page.locator('#mgrTaxOptions summary').click();
  assert.equal(await rent.inputValue(), String(newRent));
  assert.equal(await utilities.inputValue(), '123456');
});

test('Phát hành: giữ tiêu điểm bàn phím trong hộp thanh toán và khôi phục khi đóng', async t => {
  const { account, visit } = await browserFixture(t);
  const { token } = await account('CASHIER');
  const { page } = await visit('/', { token });
  await addItem(page);
  await page.locator('#btnPayCashF9').focus();
  await page.keyboard.press('Enter');
  await page.locator('#dynamicActionModal.open').waitFor();
  assert.ok(await page.evaluate(() => document.activeElement.closest('#dynamicActionModal') !== null),
    'Tiêu điểm bàn phím phải nằm trong hộp thanh toán');
  assert.equal(await page.locator('#cancelQrPayment').evaluate(button => button === document.activeElement), true);
  await page.locator('#confirmQrPayment').focus();
  await page.keyboard.press('Tab');
  assert.equal(await page.locator('#dynamicActionModal .modal-header button').evaluate(button => button === document.activeElement), true);
  await page.keyboard.press('Shift+Tab');
  assert.equal(await page.locator('#confirmQrPayment').evaluate(button => button === document.activeElement), true);
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#btnPayCashF9').evaluate(button => button === document.activeElement), true);
  assert.equal((await page.locator('#posCartItemsList').getByText(/Phin Sữa Đá Highlands/).count()), 1);
});
