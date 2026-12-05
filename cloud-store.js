(function (window) {
  'use strict';
  const localHost = ['localhost','127.0.0.1'].includes(location.hostname);
  const endpoint = localHost ? 'http://127.0.0.1:8791' : 'https://coffee-pos-shared-sql.vercel.app';
  const sessionKey = 'cafe-staff-session-v5';
  const $ = id => document.getElementById(id);
  let token = sessionStorage.getItem(sessionKey) || '';
  let actor;
  let committed;
  let queued = 0;
  let tail = Promise.resolve();
  let lastError;
  let working = false;
  let actions;
  const guestParams = new URLSearchParams(location.search);
  const guestLive = () => guestParams.get('role') === 'customer' && guestParams.get('view') === 'guest' && guestParams.get('live') === '1';
  let catalog = null;
  let catalogMarker = '';
  let catalogRefreshedAt = 0;
  let polling = false;
  let online = false;
  const mutationNames = [
    'addToCart','updateCartItem','removeCartItem','setCartMeta','clearCart','holdCart','restoreHeldCart','deleteHeldCart',
    'checkoutActiveCart','bumpKdsTicket','collectPickup','notifyPickup','setOrderPriority','refundOrder','openShift','saveDelivery','saveOffer','saveCatalogItem','setProductArchived','updateCatalogRecipe',
    'updateRawMaterialMarketPrice','updateIngredientProfile','createPurchaseOrderReceipt','recordInventoryWasteOrStocktake','reconcileStocktake','updateStaffPayroll','incrementStaffBonus',
    'toggleMenuItemOutOfStock','closeShiftZReport','saveStoreSettings','updateTaxConfig','recordCashDrawerRequest'
  ];
  const roleLabels = { CASHIER:'Thu ngân', BARISTA:'Pha chế', MANAGER:'Quản lý', ADMIN:'Quản trị viên' };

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
    badge.hidden = !actor;
    badge.textContent = !online ? 'Mất kết nối' : queued ? 'Đang đồng bộ…' : 'Đã đồng bộ';
    badge.dataset.offline = String(!online);
  }

  function viewAllowed(role) {
    if (!actor || role === 'customer') return true;
    if (role === 'staff') return true;
    return role === 'manager' ? ['MANAGER','ADMIN'].includes(actor.role) : actor.role === 'ADMIN';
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
    document.querySelectorAll('[data-admin-tab="rbac"]').forEach(button => { button.hidden = Boolean(actor); });
    const settingsButton = document.querySelector('.top-utilities button[onclick="window.openGeneralSettings()"]');
    if (settingsButton) settingsButton.hidden = !viewAllowed('admin');
    $('btnAccount').textContent = actor ? actor.username + ' · ' + roleLabels[actor.role] : 'Đăng nhập';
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
    if (queued === 1) lastError = null;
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
      if (!queued && committed) applySnapshot(committed);
      status();
    });
  }

  async function flush() {
    await tail;
    if (lastError) throw lastError;
  }

  function activate(reply) {
    if (!working) { wrapMutations(); working = true; }
    online=true;
    applySnapshot(reply);
    actions.enter(actor.role);
  }

  function openLogin() {
    if (actor) {
      actions.modal('Phiên làm việc', '<p>' + actions.escape(actor.username) + ' · ' + roleLabels[actor.role] + '</p>',
        '<button class="btn-touch btn-outline" type="button" id="logoutCloud">Đăng xuất</button>');
      $('logoutCloud').onclick=async () => {
        try { await flush(); await request('/auth/logout',{method:'POST'}); }
        catch { /* Local logout still clears the credential on this terminal. */ }
        sessionStorage.removeItem(sessionKey);
        location.reload();
      };
      return;
    }
    $('staffLogin').showModal();
  }

  async function bind(config) {
    actions = config;
    window.openStaffLogin = openLogin;
    $('staffLogin').addEventListener('cancel', event => event.preventDefault());
    $('demoEntry').onclick = () => {
      sessionStorage.setItem('cafe-local-demo','1');
      $('staffLogin').close();
    };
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
        sessionStorage.setItem(sessionKey,token);
        form.reset();
        $('staffLogin').close();
        activate(reply);
      } catch (failure) {
        $('staffLoginStatus').textContent=failure.message;
      } finally { button.disabled=false; }
    };
    const guest = new URLSearchParams(location.search).get('role') === 'customer' && document.body.classList.contains('guest-display');
    if (token && !guest) {
      try { activate(await request('/store')); }
      catch { token=''; sessionStorage.removeItem(sessionKey); openLogin(); }
    } else if (!guest && sessionStorage.getItem('cafe-local-demo')!=='1') {
      openLogin();
    }
    async function poll() {
      if (polling || document.hidden) return;
      if (!actor && !guest) return;
      polling=true;
      try {
        if (actor && !queued) await refresh();
        if (guestLive()) {
          if (Date.now() - catalogRefreshedAt >= 10000) {
            const next = await request('/catalog', { authenticated: false });
            catalogRefreshedAt = Date.now();
            const marker = JSON.stringify(next);
            if (catalogMarker !== marker) {
              catalog = next;
              catalogMarker = marker;
              actions.publicUpdate();
            }
          }
        }
      } catch (failure) {
        if (actor) {
          online=false;
          status();
          if (failure.status===401) {
            sessionStorage.removeItem(sessionKey);
            sessionStorage.removeItem('cafe-local-demo');
            location.reload();
          }
        }
      } finally { polling=false; }
    }
    poll();
    setInterval(poll, 2500);
  }

  async function renderAccounts() {
    const body=$('staffAccounts');
    if (actor?.role!=='ADMIN') {
      body.innerHTML='<tr><td colspan="4">Đăng nhập quản trị viên để cấp tài khoản thật.</td></tr>';
      $('createStaffAccount').disabled=true;
      return;
    }
    $('createStaffAccount').disabled=false;
    try {
      const { rows } = await request('/accounts');
      body.innerHTML=rows.map(account => `<tr><td>${actions.escape(account.username)}</td><td>${roleLabels[account.role]}</td>
        <td>${account.enabled?'Đang hoạt động':'Đã khóa'}</td><td>${account.username==='admin'||account.username===actor.username?'':`
          <button class="util-btn" type="button" data-edit-account="${actions.escape(account.username)}">Sửa</button>
          <button class="util-btn" type="button" data-account="${actions.escape(account.username)}" data-enabled="${Boolean(account.enabled)}">${account.enabled?'Khóa':'Mở khóa'}</button>`}</td></tr>`).join('');
      body.querySelectorAll('[data-account]').forEach(button => { button.onclick=async () => {
        button.disabled = true;
        try { await request('/accounts/'+button.dataset.account,{method:'PATCH',body:{enabled:button.dataset.enabled!=='true'}}); renderAccounts(); }
        catch (failure) { button.disabled = false; actions.toast('Chưa đổi được tài khoản',failure.message,'warning'); }
      }; });
      body.querySelectorAll('[data-edit-account]').forEach(button => {
        button.onclick = () => openAccountEditor(rows.find(account => account.username === button.dataset.editAccount));
      });
      $('createStaffAccount').onclick = () => openAccountEditor();
    } catch (failure) { body.textContent=failure.message; }
  }

  function openAccountEditor(account) {
    const editing = Boolean(account);
    actions.modal(editing ? 'Sửa tài khoản · ' + account.username : 'Thêm tài khoản nhân viên',
      `<form id="newAccountForm" class="ops-form modal-ops-form">
        ${editing ? '' : '<label>Tài khoản<input name="username" required minlength="3" maxlength="32"></label>'}
        <label>Vai trò<select name="role">${Object.entries(roleLabels).map(([id,label]) =>
          `<option value="${id}"${account?.role === id ? ' selected' : ''}>${label}</option>`).join('')}</select></label>
        <label class="form-note">${editing ? 'Mật khẩu mới (bỏ trống để giữ mật khẩu hiện tại)' : 'Mật khẩu từ 12 ký tự'}
          <input name="password" type="password" ${editing ? '' : 'required'} minlength="12" maxlength="200" autocomplete="new-password"></label>
        ${editing ? '<p class="form-note">Thay đổi vai trò hoặc mật khẩu sẽ đăng xuất tài khoản khỏi các máy đang sử dụng.</p>' : ''}
        <output aria-live="polite"></output></form>`,
      '<button id="accountSubmit" type="submit" form="newAccountForm" class="btn-touch btn-primary">' + (editing ? 'Lưu tài khoản' : 'Cấp tài khoản') + '</button>');
    $('newAccountForm').onsubmit = async event => {
      event.preventDefault();
      const form = event.currentTarget;
      const button = $('accountSubmit');
      if (button.disabled) return;
      button.disabled = true;
      try {
        const data = Object.fromEntries(new FormData(form));
        if (editing) {
          const body = { ...(data.role !== account.role && { role:data.role }), ...(data.password && { password:data.password }) };
          if (Object.keys(body).length) await request('/accounts/' + account.username, { method:'PATCH', body });
        } else {
          await request('/accounts', { method:'POST', body:data });
        }
        form.reset();
        if (button.isConnected) window.closeModal('dynamicActionModal');
        renderAccounts();
      } catch (error) { form.querySelector('output').textContent = error.message; }
      finally { button.disabled = false; }
    };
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

  window.CafeCloud = { bind, isolateGuestWindow, renderAccounts, viewAllowed, tabAllowed, flush, splitCheckout,
    isActive:()=>working, actor:()=>actor, token:()=>token, endpoint,
    request, guestLive, publicCatalog:()=>catalog };
})(window);
