(function (global) {
  'use strict';

  const dbName = 'FnBCoffeePOS';
  const storeName = 'database';
  const moneyColumns = ['subtotal', 'discount', 'net_before_tax', 'vat_amount', 'total',
    'accounting_cogs', 'market_cogs', 'channel_fee', 'payment_fee'];
  const schema = `
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS app_state (
      id INTEGER PRIMARY KEY CHECK (id = 1), document TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS ingredients (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, unit TEXT NOT NULL,
      opening_micros INTEGER NOT NULL, received_micros INTEGER NOT NULL,
      used_micros INTEGER NOT NULL, waste_micros INTEGER NOT NULL, counted_micros INTEGER NOT NULL,
      accounting_price INTEGER NOT NULL, market_price INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS market_quotes (
      ingredient_id TEXT NOT NULL REFERENCES ingredients(id),
      sequence INTEGER NOT NULL, quoted_on TEXT NOT NULL, source TEXT NOT NULL,
      price INTEGER NOT NULL CHECK (price > 0), PRIMARY KEY (ingredient_id, sequence)
    );
    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY, order_number TEXT NOT NULL, created_at TEXT NOT NULL,
      channel TEXT NOT NULL, service_location TEXT NOT NULL, payment_method TEXT NOT NULL,
      subtotal INTEGER NOT NULL, discount INTEGER NOT NULL, net_before_tax INTEGER NOT NULL,
      vat_amount INTEGER NOT NULL, total INTEGER NOT NULL, accounting_cogs INTEGER NOT NULL,
      market_cogs INTEGER NOT NULL, channel_fee INTEGER, payment_fee INTEGER,
      items_count INTEGER NOT NULL, is_sample INTEGER NOT NULL CHECK (is_sample IN (0, 1))
    );
    CREATE INDEX IF NOT EXISTS idx_order_report ON orders (is_sample, created_at, channel);
    CREATE TABLE IF NOT EXISTS order_refunds (
      order_id TEXT PRIMARY KEY REFERENCES orders(id) ON DELETE CASCADE,
      confirmed_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_order_refunds_date ON order_refunds (confirmed_at);
    CREATE TABLE IF NOT EXISTS order_refund_stock (
      order_id TEXT PRIMARY KEY REFERENCES order_refunds(order_id) ON DELETE CASCADE,
      accounting_cost INTEGER NOT NULL, market_cost INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS order_items (
      order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      position INTEGER NOT NULL, product_id TEXT NOT NULL, product_name TEXT NOT NULL,
      quantity INTEGER NOT NULL CHECK (quantity > 0), size TEXT NOT NULL, sugar TEXT NOT NULL,
      ice TEXT NOT NULL, toppings TEXT NOT NULL, note TEXT NOT NULL, line_total INTEGER,
      PRIMARY KEY (order_id, position)
    );
    CREATE TABLE IF NOT EXISTS inventory_movements (
      id TEXT PRIMARY KEY, ingredient_id TEXT NOT NULL REFERENCES ingredients(id),
      kind TEXT NOT NULL, quantity_micros INTEGER NOT NULL, unit_cost INTEGER NOT NULL,
      reference_id TEXT NOT NULL, created_at TEXT NOT NULL, note TEXT NOT NULL
    );
  `;

  let sql;
  let db;
  let cloudDb;
  let cloudState;
  let cloudScope;
  let storage;
  let revision = 0;
  let committedDocument;
  let queued;
  let persisting;
  let onChange;
  let onError;
  let channel;
  let lastError;

  function getRows(database, sqlText, values = []) {
    const statement = database.prepare(sqlText);
    try {
      statement.bind(values);
      const rows = [];
      while (statement.step()) rows.push(statement.getAsObject());
      return rows;
    } finally {
      statement.free();
    }
  }

  function transaction(database, write) {
    database.run('BEGIN');
    try {
      write();
      database.run('COMMIT');
    } catch (error) {
      database.run('ROLLBACK');
      throw error;
    }
  }

  function writeOrder(database, order) {
    database.run('INSERT INTO orders VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [
      order.id, order.orderNumber, order.timestamp, order.channel, order.tableName || '',
      order.paymentMethod, order.subtotal || 0, order.discount || 0, order.netBeforeTax || 0,
      order.vatOutput ?? order.taxAmount ?? 0, order.total || 0, order.accountingCogs || 0,
      order.marketCogs || 0, order.channelCommission ?? null, order.paymentMdrFee ?? null,
      order.itemsCount || 0, Number(!order.isSessionOrder)
    ]);
    (order.items || []).forEach(function (item, position) {
      database.run('INSERT INTO order_items VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [
        order.id, position, item.itemId, item.name, item.qty, item.size || 'M', item.sugar ?? '100',
        item.ice || 'NORMAL', JSON.stringify(item.toppings || []), item.note || '', item.lineTotal ?? null
      ]);
    });
  }

  function localDatabase() { return db; }

  function setCloudReadModel(state, scope) {
    const next = { ...state,
      rawMaterials: state.rawMaterials.filter(raw => Number.isFinite(raw.openingStock)),
      completedOrders: state.completedOrders.filter(order => order.timestamp && order.paymentMethod),
      inventoryMovements: state.inventoryMovements || []
    };
    if (!cloudDb) {
      cloudDb = new sql.Database();
      cloudDb.run(schema);
    }
    const previous = scope && scope === cloudScope ? cloudState : null;
    const ids = new Set(next.completedOrders.map(order => order.id));
    const reset = !previous || previous.completedOrders.some(order => !ids.has(order.id));
    writeChanges(next, reset ? null : previous, reset, cloudDb, false);
    cloudState = next;
    cloudScope = scope;
  }

  function writeChanges(next, previous, reset, db = localDatabase(), saveDocument = true) {
    const oldIngredients = new Map((previous?.rawMaterials || []).map(raw => [raw.id, raw]));
    const oldOrders = new Map((previous?.completedOrders || []).map(order => [order.id, order]));
    const oldMovements = new Set((previous?.inventoryMovements || []).map(move => move.id));

    transaction(db, function () {
      if (reset) db.run('DELETE FROM order_refunds; DELETE FROM orders; DELETE FROM inventory_movements; DELETE FROM market_quotes; DELETE FROM ingredients;');
      next.rawMaterials.forEach(function (raw) {
        if (JSON.stringify(oldIngredients.get(raw.id)) === JSON.stringify(raw)) return;
        db.run(`INSERT INTO ingredients VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET name=excluded.name, unit=excluded.unit,
          opening_micros=excluded.opening_micros, received_micros=excluded.received_micros,
          used_micros=excluded.used_micros, waste_micros=excluded.waste_micros,
          counted_micros=excluded.counted_micros, accounting_price=excluded.accounting_price,
          market_price=excluded.market_price`, [
          raw.id, raw.name, raw.stockUnit, ...[raw.openingStock, raw.purchasedStock, raw.theoreticalUsed,
            raw.recordedWaste, raw.actualPhysicalCount].map(value => Math.round(value * 1e6)),
          raw.movingWeightedAvgCost, raw.currentMarketPrice
        ]);
        (raw.priceHistory || []).forEach(function (quote, sequence) {
          if (!quote.userEntered || sequence < (oldIngredients.get(raw.id)?.priceHistory?.length || 0)) return;
          db.run('INSERT INTO market_quotes VALUES (?, ?, ?, ?, ?)', [
            raw.id, sequence, quote.date, quote.source, quote.marketPrice
          ]);
        });
      });
      next.completedOrders.forEach(function (order) {
        if (!oldOrders.has(order.id)) writeOrder(db, order);
        if (order.refund?.status === 'REFUNDED' && oldOrders.get(order.id)?.refund?.status !== 'REFUNDED') {
          db.run('INSERT INTO order_refunds VALUES (?, ?) ON CONFLICT(order_id) DO NOTHING', [order.id, order.refund.confirmedAt]);
          if (order.refund.stockReturned) db.run('INSERT INTO order_refund_stock VALUES (?, ?, ?) ON CONFLICT(order_id) DO NOTHING',
            [order.id, order.refund.accountingCogsReversed || 0, order.refund.marketCogsReversed || 0]);
        }
      });
      (next.inventoryMovements || []).forEach(function (move) {
        if (oldMovements.has(move.id)) return;
        db.run('INSERT INTO inventory_movements VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [
          move.id, move.rawId, move.kind, move.quantityMicros, move.unitCost,
          move.referenceId || '', move.createdAt, move.note || ''
        ]);
      });
      if (saveDocument) db.run('INSERT OR REPLACE INTO app_state VALUES (1, ?)', [JSON.stringify(next)]);
    });
  }

  function openStorage() {
    return new Promise(function (resolve, reject) {
      const request = indexedDB.open(dbName, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(storeName);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  function storedDatabase() {
    return new Promise(function (resolve, reject) {
      const request = storage.transaction(storeName).objectStore(storeName).get('main');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  function writeBinary(binary, expectedRevision) {
    return new Promise(function (resolve, reject) {
      const tx = storage.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      let updated = false;
      const request = store.get('main');
      request.onsuccess = function () {
        if ((request.result?.revision || 0) !== expectedRevision) return;
        store.put({ binary, revision: expectedRevision + 1 }, 'main');
        updated = true;
      };
      tx.oncomplete = () => resolve(updated);
      tx.onabort = () => reject(tx.error || new Error('SQLite storage transaction aborted'));
    });
  }

  function openBinary(stored) {
    if (db) db.close();
    db = new sql.Database(stored?.binary);
    db.run(schema);
    revision = stored?.revision || 0;
    committedDocument = getRows(db, 'SELECT document FROM app_state WHERE id = 1')[0]?.document;
    return committedDocument ? JSON.parse(committedDocument) : null;
  }

  async function syncOtherTab() {
    if (persisting) await persisting;
    const stored = await storedDatabase();
    if (stored?.revision > revision && !persisting) onChange(openBinary(stored));
  }

  async function persist() {
    try {
      while (queued) {
        const { document, reset } = queued;
        queued = null;
        writeChanges(JSON.parse(document), reset ? null : JSON.parse(committedDocument), reset);
        const updated = await writeBinary(db.export(), revision);
        db.run('PRAGMA foreign_keys = ON');
        if (!updated) throw new Error('Cửa sổ khác vừa ghi dữ liệu. Thao tác này cần thực hiện lại.');
        revision += 1;
        committedDocument = document;
        channel?.postMessage(revision);
        global.dispatchEvent(new Event('fnb-sql-commit'));
      }
    } catch (error) {
      lastError = error;
      queued = null;
      try {
        onChange(openBinary(await storedDatabase()));
      } finally {
        onError(error);
      }
    } finally {
      persisting = null;
    }
  }

  function save(state, reset) {
    queued = { document: JSON.stringify(state), reset: Boolean(reset || queued?.reset) };
    if (!persisting) {
      lastError = null;
      persisting = Promise.resolve().then(persist);
    }
  }

  async function flush() {
    if (global.CafeCloud?.isActive()) return global.CafeCloud.flush();
    if (persisting) await persisting;
    if (lastError) throw lastError;
  }

  async function init(createState, change, error) {
    onChange = change;
    onError = error;
    const wasmPath = new URL('vendor/', document.baseURI);
    [sql, storage] = await Promise.all([
      global.initSqlJs({ locateFile: file => new URL(file, wasmPath).href }),
      openStorage()
    ]);
    let state = openBinary(await storedDatabase());
    if (!state) {
      state = createState();
      writeChanges(state, null, true);
      const initialized = await writeBinary(db.export(), revision);
      db.run('PRAGMA foreign_keys = ON');
      if (initialized) {
        revision += 1;
        committedDocument = JSON.stringify(state);
      } else {
        state = openBinary(await storedDatabase());
      }
    }
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel('fnb-sql-changes');
      channel.onmessage = () => syncOtherTab().catch(onError);
    }
    global.addEventListener('focus', () => syncOtherTab().catch(onError));
    return state;
  }

  function ledger(database, from = '', to = '', channelCode = '', limit = -1, offset = 0) {
    const conditions = "WHERE is_sample = 0 AND (? = '' OR created_at >= ?) AND (? = '' OR created_at < date(?, '+1 day')) AND (? = '' OR channel = ?)";
    const parameters = [from, from, to, to, channelCode, channelCode];
    const totals = getRows(database, `SELECT COUNT(*) AS orders, COALESCE(SUM(items_count), 0) AS items,
      COUNT(*) FILTER (WHERE channel_fee IS NULL OR payment_fee IS NULL) AS orders_with_unknown_fees,
      ${moneyColumns.map(column => 'COALESCE(SUM(' + column + '), 0) AS ' + column).join(', ')}
      FROM orders ${conditions}`, parameters)[0];
    const refunds = getRows(database, `SELECT COUNT(*) AS count, COALESCE(SUM(total), 0) AS total,
      COALESCE(SUM(net_before_tax), 0) AS net_before_tax, COALESCE(SUM(vat_amount), 0) AS vat,
      COALESCE(SUM(accounting_cost), 0) AS accounting_reversed
      FROM order_refunds JOIN orders ON orders.id = order_refunds.order_id
      LEFT JOIN order_refund_stock ON order_refund_stock.order_id = orders.id
      ${conditions.replaceAll('created_at', 'confirmed_at')}`, parameters)[0];
    const events = limit === 0 ? [] : getRows(database, `
      SELECT 'SALE' AS kind, order_number, created_at AS event_at, channel, service_location, payment_method,
        subtotal, discount, net_before_tax, vat_amount, total, accounting_cogs, market_cogs, channel_fee, payment_fee,
        '' AS refunded_at, 0 AS refund_amount, orders.rowid AS sequence
      FROM orders ${conditions}
      UNION ALL
      SELECT 'REFUND', order_number, confirmed_at, channel, service_location, payment_method,
        -subtotal, -discount, -net_before_tax, -vat_amount, -total, -COALESCE(accounting_cost, 0), -COALESCE(market_cost, 0), 0, 0,
        confirmed_at, total, orders.rowid
      FROM order_refunds JOIN orders ON orders.id = order_refunds.order_id
      LEFT JOIN order_refund_stock ON order_refund_stock.order_id = orders.id
      ${conditions.replaceAll('created_at', 'confirmed_at')}
      ORDER BY event_at DESC, sequence DESC, kind LIMIT ? OFFSET ?`, [...parameters, ...parameters, limit, offset]);
    return {
      totals: { ...totals, refunded: refunds.total, refund_count: refunds.count, net_collected: totals.total - refunds.total,
        after_refunds_before_tax: totals.net_before_tax - refunds.net_before_tax, after_refunds_vat: totals.vat_amount - refunds.vat,
        net_accounting_cogs: totals.accounting_cogs - refunds.accounting_reversed },
      events
    };
  }

  function dashboard(database) {
    return {
      totals: ledger(database, '', '', '', 0).totals,
      channels: getRows(database, `SELECT channel, COUNT(*) AS count,
        COALESCE(SUM(CASE WHEN confirmed_at IS NULL THEN total ELSE 0 END), 0) AS total,
        COALESCE(SUM(channel_fee), 0) AS fees FROM orders
        LEFT JOIN order_refunds ON order_refunds.order_id = orders.id WHERE is_sample = 0 GROUP BY channel`),
      orders: getRows(database, `SELECT order_number, created_at, service_location, total FROM orders
        WHERE is_sample = 0 ORDER BY created_at DESC, rowid DESC LIMIT 5`)
    };
  }

  function stressTest(count) {
    if (!Number.isInteger(count) || count < 1 || count > 5000) throw new Error('Số đơn phải từ 1 đến 5.000.');
    const testDb = new sql.Database();
    const start = performance.now();
    try {
      testDb.run(schema);
      let expectedTotal = 0;
      transaction(testDb, function () {
        for (let i = 1; i <= count; i += 1) {
          const price = 39000 + (i % 3) * 6000;
          const quantity = 1 + (i % 3);
          const subtotal = price * quantity;
          const discount = i % 2 ? 0 : 5000;
          const total = subtotal - discount;
          const vat = Math.round(total * 8 / 108);
          expectedTotal += total;
          writeOrder(testDb, {
            id: 'TEST-' + i, orderNumber: '#TEST-' + i, timestamp: '2026-01-01 12:00',
            channel: 'DINE_IN', paymentMethod: 'CASH', subtotal, discount, total,
            netBeforeTax: total - vat, vatOutput: vat, isSessionOrder: true,
            itemsCount: quantity, items: [{ itemId: 'TEST', name: 'Cà phê', qty: quantity, lineTotal: subtotal }]
          });
        }
      });
      const report = ledger(testDb, '', '', '', 0).totals;
      const mismatches = getRows(testDb, `SELECT COUNT(*) AS count FROM orders o
        JOIN order_items i ON i.order_id = o.id
        WHERE o.total <> o.net_before_tax + o.vat_amount OR o.subtotal <> i.line_total OR o.items_count <> i.quantity`)[0].count;
      const rowCount = getRows(testDb, 'SELECT COUNT(*) AS count FROM order_items')[0].count;
      const integrity = getRows(testDb, 'PRAGMA integrity_check')[0].integrity_check === 'ok';
      if (report.orders !== count || rowCount !== count || report.total !== expectedTotal || mismatches || !integrity) {
        throw new Error('Kết quả đối soát SQLite không khớp.');
      }
      return { count, total: report.total, milliseconds: Math.round(performance.now() - start) };
    } finally {
      testDb.close();
    }
  }

  global.FnBSQL = {
    init, save, flush, stressTest,
    setCloudReadModel,
    report: (from, to, channelCode, limit, offset) => ledger(cloudDb || db, from, to, channelCode, limit, offset),
    dashboard: () => dashboard(cloudDb || db),
    quotes: id => getRows(cloudDb || db, 'SELECT * FROM market_quotes WHERE ingredient_id = ? ORDER BY quoted_on DESC, sequence DESC', [id]),
    export: () => {
      const source = cloudDb || db;
      if (cloudDb) source.run('INSERT OR REPLACE INTO app_state VALUES (1, ?)', [JSON.stringify(cloudState)]);
      const binary = source.export();
      source.run('PRAGMA foreign_keys = ON');
      return binary;
    }
  };
})(window);
