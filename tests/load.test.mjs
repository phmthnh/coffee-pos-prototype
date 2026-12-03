import assert from 'node:assert/strict';
import test from 'node:test';
import { fixture } from './fixture.mjs';

test('Tải cục bộ: 12 máy thu ngân, 48 đơn, kiểm tra số chip và tổng thu', async t => {
  const { account, add, admin, db, op, pay, ready, state } = await fixture(t);
  const registers = [];
  for (let index = 0; index < 12; index++) registers.push(await account('CASHIER', `cash-${index}`));

  const paidIds = new Set();
  const latencies = [];
  for (let round = 0; round < 4; round++) {
    await Promise.all(registers.map(({ token }) => add(token)));
    const orders = await Promise.all(registers.map(async ({ token }, index) => {
      const start = performance.now();
      const order = await pay(token, index % 2 ? 'CASH' : 'VIETQR');
      latencies.push(performance.now() - start);
      paidIds.add(order.id);
      return order;
    }));
    const active = (await state(admin)).completedOrders.filter(order => order.pickupStatus === 'PREPARING');
    assert.equal(active.length, registers.length);
    assert.ok(active.every(order => Number.isInteger(order.buzzerNumber) && order.buzzerNumber > 0));
    assert.equal(new Set(active.map(order => order.buzzerNumber)).size, active.length);
    for (const [index, order] of orders.entries()) {
      await ready(admin, order);
      await op(registers[index].token, 'collectPickup', [order.id]);
    }
  }

  const { rows: [ledger] } = await db.execute('SELECT COUNT(*) count, SUM(total) total FROM cafe_order_ledger');
  assert.equal(paidIds.size, 48);
  assert.equal(ledger.count, 48);
  assert.equal(ledger.total, 1872000);
  const { rows: [integrity] } = await db.execute('PRAGMA integrity_check');
  assert.equal(integrity.integrity_check, 'ok');
  latencies.sort((first, second) => first - second);
  const percentile = value => Math.round(latencies[Math.ceil(latencies.length * value) - 1]);
  t.diagnostic(`SQLite nội bộ: p50 ${percentile(0.5)} ms, p95 ${percentile(0.95)} ms`);
});
