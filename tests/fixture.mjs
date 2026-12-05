import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { createClient } from '@libsql/client';
import { makeHandler } from '../server/shared.mjs';

export async function listen(t, handler) {
  const server = createServer(handler);
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  t.after(() => new Promise((resolve, reject) => {
    server.close(error => error ? reject(error) : resolve());
    server.closeAllConnections();
  }));
  return `http://127.0.0.1:${server.address().port}`;
}

export async function fixture(t, { origin, opening = 0, paymentAccount } = {}) {
  const db = createClient({ url: 'file::memory:' });
  const staffKey = randomBytes(24).toString('hex');
  let url;
  try {
    const handler = await makeHandler(db, { staffKey, allowedOrigins: new Set(origin ? [origin] : []), paymentAccount });
    url = await listen(t, handler);
  } catch (error) {
    db.close();
    throw error;
  }
  t.after(() => db.close());

  async function call(route, { token, body, method = body ? 'POST' : 'GET', status = 200 } = {}) {
    const response = await fetch(`${url}/api/shared?${new URLSearchParams({ route })}`, {
      method,
      headers: {
        ...(token && { authorization: `Bearer ${token}` }),
        ...(body && { 'content-type': 'application/json' })
      },
      body: body && JSON.stringify(body)
    });
    const data = await response.json();
    assert.equal(response.status, status, `${method} ${route} ${body?.name ?? ''}: ${data.error ?? ''}`);
    return data;
  }

  const login = (username, password, status) => call('/auth/login', { body: { username, password }, status });
  const { token: admin } = await login('admin', staffKey);
  const store = token => call('/store', { token });
  const state = async token => (await store(token)).state;
  async function op(token, name, args = [], status, operationId = randomUUID()) {
    const { draftVersion } = await store(token);
    return call('/store', { token, body: { name, args, draftVersion, operationId }, status });
  }
  async function account(role, username = role.toLowerCase()) {
    const password = randomBytes(18).toString('hex');
    await call('/accounts', { token: admin, body: { username, password, role }, status: 201 });
    const { token } = await login(username, password);
    return { username, password, token };
  }
  const add = (token, options = {}, channel = 'DINE_IN', product = 'MN-01') =>
    op(token, 'addToCart', [product, { size: 'M', qty: 1, ...options }, channel]);
  async function pay(token, paymentMethod = 'CASH', expectedTotal = 39000, buzzerNumber = 1) {
    const operationId = randomUUID();
    const { state: updated } = await op(token, 'checkoutActiveCart', [{ paymentMethod, expectedTotal, buzzerNumber }], 200, operationId);
    const order = updated.completedOrders.find(row => row.id === `ORD-${operationId}`);
    assert.ok(order, 'Checkout returns the order created by this operation');
    return order;
  }
  async function ready(token, order) {
    const ticket = (await state(token)).kdsTickets.find(row => row.orderId === order.id);
    assert.ok(ticket, 'Paid order has a preparation ticket');
    await op(token, 'bumpKdsTicket', [ticket.id]);
  }
  await op(admin, 'openShift', [opening]);
  return { account, add, admin, call, db, login, op, pay, ready, state, store, url };
}
