(function (window) {
  'use strict';
  const localHost = ['localhost','127.0.0.1'].includes(location.hostname);
  const endpoint = localHost ? 'http://127.0.0.1:8791' : 'https://coffee-pos-shared-sql.vercel.app';
  const sessionKey = 'cafe-staff-session-v5';
  const deviceKey = 'quay-ca-phe-connected-device-v1';
  const reconnectRequired = 'reconnect';
  const $ = id => document.getElementById(id);
  function loadCredential(storage, key) {
    try { return window[storage].getItem(key) || ''; }
    catch { return ''; }
  }
  const savedDevice = () => loadCredential('localStorage', deviceKey);
  const remembered = savedDevice();
  let token = remembered === reconnectRequired ? '' : remembered || loadCredential('sessionStorage', sessionKey);
  let actor;
  let committed;
  let queued = 0;
  let tail = Promise.resolve();
  let lastError;
  let working = false;
  let actions;
  let polling = false;
  let online = false;
  const mutationNames = [
    'addToCart','updateCartItem','removeCartItem','setCartMeta','clearCart','holdCart','restoreHeldCart','deleteHeldCart',
    'checkoutActiveCart','bumpKdsTicket','collectPickup','notifyPickup','setOrderPriority','refundOrder','openShift','saveDelivery','saveOffer','saveCatalogItem','setProductArchived','updateCatalogRecipe',
    'updateRawMaterialMarketPrice','updateIngredientProfile','createPurchaseOrderReceipt','recordInventoryWasteOrStocktake','reconcileStocktake','updateStaffPayroll','incrementStaffBonus',
    'toggleMenuItemOutOfStock','closeShiftZReport','saveStoreSettings','updateTaxConfig','recordCashDrawerRequest'
  ];
  const roleLabels = { CASHIER:'Thu ngân', BARISTA:'Pha chế', MANAGER:'Quản lý', ADMIN:'Quản trị viên' };

  function rememberDevice() {
    try {
      window.localStorage.setItem(deviceKey, token);
      window.sessionStorage.removeItem(sessionKey);
    } catch {
      try { window.sessionStorage.setItem(sessionKey, token); } catch { /* The open page can still work. */ }
    }
  }

  function forgetDevice(reconnect = false) {
    try {
      const saved = savedDevice();
      if (!saved || saved === token || !token && saved === reconnectRequired) {
        if (reconnect) window.localStorage.setItem(deviceKey, reconnectRequired);
        else window.localStorage.removeItem(deviceKey);
      }
    } catch { /* Storage may be blocked. */ }
    try { window.sessionStorage.removeItem(sessionKey); } catch { /* Storage may be blocked. */ }
    token = '';
  }

  async function request(route, { method = 'GET', body, authenticated = true, revision } = {}) {
    const response = await fetch(endpoint + '/api/shared?' + new URLSearchParams({ route, ...(revision !== undefined && { revision }) }), {
      method, cache: 'no-store', signal: AbortSignal.timeout(6500),
      headers: { ...(authenticated && token ? { Authorization: 'Bearer ' + token } : {}),
        ...(body ? { 'Content-Type':'application/json' } : {}) },
      ...(body ? { body:JSON.stringify(body) } : {})
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw Object.assign(new Error(data.error || 'Máy chủ hiện chưa phản hồi.'),{status:response.status});
    return data;
  }

  function status() {
    const badge = $('connectionBadge');
    badge.hidden = false;
    badge.textContent = !actor ? 'Lưu trên máy này' : !online ? 'Mất kết nối' : queued ? 'Đang đồng bộ…' : 'Đã đồng bộ';
    badge.dataset.offline = String(Boolean(actor) && !online);
  }

  function viewAllowed(role) {
    return !actor || role === 'staff' || ['MANAGER','ADMIN'].includes(actor.role);
  }

  function tabAllowed(tab) {
    if (!actor) return true;
    if (actor.role === 'BARISTA') return ['kds','pickup'].includes(tab);
    if (actor.role === 'CASHIER') return true;
    return true;
  }

  function applyAccess() {
    document.querySelectorAll('.role-tab-btn').forEach(button => {
      button.hidden = !viewAllowed(button.dataset.role);
    });
    document.querySelectorAll('[data-staff-tab]').forEach(button => {
      button.hidden = !tabAllowed(button.dataset.staffTab);
    });
    $('btnAccount').textContent = actor ? 'Dữ liệu chung · ' + actor.username : 'Kết nối dữ liệu chung';
    document.body.classList.toggle('signed-in', Boolean(actor));
    status();
  }

  function applySnapshot(reply) {
    committed = reply;
    actor = reply.actor;
    window.FnBSQL.setCloudReadModel(reply.state, actor.username + ':' + actor.role);
    window.FnBDB.replaceFromCloud(structuredClone(reply.state));
    applyAccess();
  }

  async function refresh() {
    const reply = await request('/store', { revision: committed?.revision });
    online = true;
    if (!queued && !reply.unchanged && (reply.revision > (committed?.revision ?? -1) || reply.actor.role !== actor?.role)) applySnapshot(reply);
    status();
    return reply;
  }

  function wrapMutations() {
    for (const name of mutationNames) {
      const original = window.FnBDB[name];
      if (typeof original !== 'function') continue;
      window.FnBDB[name] = function (...args) {
        const operationId = crypto.randomUUID();
        if (name === 'addToCart') args[1] = { ...args[1], lineId: 'CI-' + operationId };
        if (name === 'checkoutActiveCart') {
          if (!online) { actions.toast('Mất kết nối', 'Đơn vẫn ở giỏ. Chờ kết nối trước khi ghi nhận thanh toán.', 'warning'); return null; }
          args[0] = { ...args[0], operationId, expectedTotal: window.FnBDB.getActiveCartSummary().grandTotalPayable };
        }
        const result = original(...args);
        if (result === null && name !== 'restoreHeldCart') return result;
        enqueue(name, args, operationId);
        return result;
      };
    }
    for (const name of ['toggleRbacPermission','resetDemoData','checkoutCustomOrder','upsertDemoMember']) {
      window.FnBDB[name] = () => { throw new Error('Thao tác này chỉ dùng trong bản dữ liệu mẫu hoặc cần quyền được cấp tại máy chủ.'); };
    }
  }

  function enqueue(name,args,id) {
    queued++;
    if (queued === 1) {
      lastError = null;
      window.addEventListener('beforeunload', warnBeforeLeaving);
    }
    status();
    tail = tail.then(async () => {
      if (lastError) return;
      const body = { name, args, operationId:id, draftVersion:committed.draftVersion };
      for (let attempt=0; attempt<3; attempt++) {
        try {
          committed = await request('/store',{method:'POST',body});
          online=true;
          return;
        } catch (failure) {
          if (failure.status && failure.status < 500 || attempt === 2) throw failure;
          online=false;
          status();
          await new Promise(resolve => setTimeout(resolve, 800 * (attempt+1)));
        }
      }
    }).catch(async failure => {
      lastError=failure;
      try { committed=await request('/store'); online=true; }
      catch { online=false; }
      actions.toast('Chưa đồng bộ thao tác', failure.message, 'warning');
    }).finally(() => {
      queued--;
      if (!queued) {
        window.removeEventListener('beforeunload', warnBeforeLeaving);
        if (committed) applySnapshot(committed);
      }
      status();
    });
  }

  async function flush() {
    await tail;
    if (lastError) throw lastError;
  }

  function warnBeforeLeaving(event) {
    event.preventDefault();
    event.returnValue = true;
  }

  function activate(reply) {
    if (!working) { wrapMutations(); working = true; }
    online=true;
    applySnapshot(reply);
    actions.enter(actor.role);
  }

  function openLogin() {
    $('workstationUtilities').open = false;
    if (actor) {
      actions.modal('Dữ liệu chung', '<p>' + actions.escape(actor.username) + ' · ' + roleLabels[actor.role] + '</p>',
        '<button class="btn-touch btn-outline" type="button" id="logoutCloud">Ngắt kết nối</button>');
      $('logoutCloud').onclick=async () => {
        $('logoutCloud').disabled = true;
        try { await flush(); } catch { /* A failed operation does not prevent disconnecting. */ }
        try { await request('/auth/logout',{method:'POST'}); }
        catch { /* Local logout still clears the credential on this terminal. */ }
        forgetDevice();
        location.reload();
      };
      return;
    }
    $('staffLogin').showModal();
  }

  async function bind(config) {
    actions = config;
    status();
    const restoring = $('cloudRestore');
    const reconnect = $('cloudRestoreReconnect');
    const useLocal = $('cloudRestoreLocal');
    const restoreStatus = $('cloudRestoreStatus');
    function showReconnect() {
      restoreStatus.textContent = 'Phiên đã hết hiệu lực. Kết nối lại để tiếp tục với giỏ đã lưu.';
      reconnect.hidden = false;
      useLocal.hidden = false;
    }
    restoring.addEventListener('cancel', event => event.preventDefault());
    useLocal.onclick = () => {
      forgetDevice();
      restoring.close();
      status();
    };
    reconnect.onclick = () => {
      restoring.close();
      openLogin();
    };
    $('staffLogin').addEventListener('close', () => {
      if (savedDevice() === reconnectRequired && !token && !restoring.open) restoring.showModal();
    });
    window.openStaffLogin = openLogin;
    $('demoEntry').onclick = () => $('staffLogin').close();
    const form = $('staffLoginForm');
    form.onsubmit=async event => {
      event.preventDefault();
      const button=form.querySelector('[type="submit"]');
      button.disabled=true;
      $('staffLoginStatus').textContent='Đang đăng nhập…';
      try {
        const data = Object.fromEntries(new FormData(form));
        const reply = await request('/auth/login',{method:'POST',body:data,authenticated:false});
        token=reply.token;
        rememberDevice();
        form.reset();
        $('staffLogin').close();
        activate(reply);
      } catch (failure) {
        $('staffLoginStatus').textContent=failure.message;
      } finally { button.disabled=false; }
    };
    async function poll() {
      if (polling || document.hidden || !token || queued) return;
      const activeToken = token;
      polling=true;
      try {
        if (actor) {
          await refresh();
        } else {
          const reply = await request('/store');
          if (token !== activeToken) return;
          rememberDevice();
          activate(reply);
          restoring.close();
        }
      } catch (failure) {
        if (token !== activeToken) return;
        online=false;
        status();
        if (failure.status===401) {
          forgetDevice(true);
          if (actor) location.reload();
          else showReconnect();
        } else if (!actor) {
          restoreStatus.textContent = 'Chưa kết nối được. Hệ thống đang tự thử lại.';
          useLocal.hidden = false;
        }
      } finally { polling=false; }
    }
    if (token || remembered === reconnectRequired) restoring.showModal();
    if (remembered === reconnectRequired) showReconnect();
    window.addEventListener('online', poll);
    window.addEventListener('focus', poll);
    document.addEventListener('visibilitychange', poll);
    window.addEventListener('storage', async event => {
      if (event.key !== deviceKey || !token || event.newValue === token) return;
      try { await flush(); } catch { /* Switch after the current requests settle. */ }
      location.reload();
    });
    poll();
    setInterval(poll, 2500);
  }

  async function splitCheckout(selected, expectedTotal, buzzerNumber, paymentReference) {
    const id=crypto.randomUUID();
    enqueue('splitCheckout',[selected,{paymentMethod:'CASH',expectedTotal,buzzerNumber,paymentReference}],id);
    await flush();
    return window.FnBDB.getState().completedOrders.find(order=>order.id==='ORD-'+id);
  }

  function isolateGuestWindow(screen) {
    screen.opener = null;
    screen.sessionStorage.removeItem(sessionKey);
  }

  window.CafeCloud = { bind, isolateGuestWindow, viewAllowed, tabAllowed, flush, splitCheckout,
    isActive:()=>working, actor:()=>actor, token:()=>token, endpoint,
    request };
})(window);
