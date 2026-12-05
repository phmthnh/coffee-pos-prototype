(function (window) {
  'use strict';

  const $ = id => document.getElementById(id);
  const settingsDefaults = { storeName: 'Quầy Cà Phê', branchName: 'CN01 · Nguyễn Huệ', bankBin: '', bankAccount: '', bankOwner: '', bankName: '', tagline: '', chipCount: 30, minPrepMinutes: 4 };
  const bankFields = ['bankBin', 'bankAccount', 'bankOwner', 'bankName'];
  const deliveryChannels = { GRABFOOD: 'GrabFood', SHOPEEFOOD: 'ShopeeFood' };
  const deliveryStates = { PREPARING: 'Đang pha', READY: 'Chờ bàn giao', HANDED_OFF: 'Đã bàn giao', CANCELLED: 'Đã hủy', HISTORY: 'Đơn lịch sử' };
  const productGroups = { coffee: 'Cà phê', tea: 'Trà', freeze: 'Đá xay', bakery: 'Bánh' };
  const vipTiers = { MEMBER: 'Thành viên · 0%', SILVER: 'Bạc · 0%', GOLD: 'Vàng · 5%', DIAMOND: 'Kim cương · 10%' };
  const stored = (storage, name) => {
    try { return storage.getItem(name) || ''; } catch { return ''; }
  };
  const screenStorage = 'cafe-counter-screen';
  const counterStorage = 'cafe-counter-payment';

  window.createCafeOperations = function ({ escapeHtml, formatVND, openDynamicModal, showToast, menuPhoto, itemModifiers }) {
    const state = () => window.FnBDB.getState();
    const settings = () => ({ ...settingsDefaults, ...Object.fromEntries(Object.entries(
      (window.CafeCloud?.guestLive() ? window.CafeCloud.publicCatalog()?.brand : state().storeSettings) || {}
    ).filter(([, value]) => value != null)) });
    const select = (options, selected) => Object.entries(options).map(([value, label]) =>
      `<option value="${escapeHtml(value)}"${selected === value ? ' selected' : ''}>${escapeHtml(label)}</option>`).join('');
    const closeButton = '<button type="button" class="btn-touch btn-outline" onclick="window.closeModal(\'dynamicActionModal\')">Đóng</button>';
    const submitButton = (form, label) => `<button type="submit" form="${form}" class="btn-touch btn-primary">${label}</button>`;
    let pairedScreen;
    let pairing;
    let pendingPayment = null;
    let localPaidOrder = null;
    let settingsBaseline = null;
    const customerParams = new URLSearchParams(location.search);
    const counterRequested = customerParams.get('role') === 'customer' && customerParams.get('tab') === 'counter';
    const customerCanOrder = () => !counterRequested && !remoteScreen && !window.CafeCloud.guestLive() && !window.CafeCloud.isActive();
    let remoteScreen;
    let remoteDisplay = null;
    let counterConnection = 'connecting';
    let displayUpdate = Promise.resolve();
    const counterChannel = 'BroadcastChannel' in window ? new BroadcastChannel('cafe-counter-payment') : null;

    function baseUrl(value) {
      const url = new URL(value);
      if (url.username || url.password || url.search || url.hash) throw new Error('Kiểm tra địa chỉ máy chủ.');
      if (url.protocol !== 'https:' &&
          !(url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname) && location.protocol === 'http:')) {
        throw new Error('Máy chủ dùng chung cần HTTPS.');
      }
      return url.href.replace(/\/$/, '');
    }

    function activeCredentials() {
      return window.CafeCloud?.isActive()
        ? { endpoint:window.CafeCloud.endpoint, key:window.CafeCloud.token() }
        : { endpoint:'', key:'' };
    }
    function connected() { const current=activeCredentials(); return Boolean(current.key && current.endpoint); }

    async function request(path, options = {}, credentials = activeCredentials()) {
      if (!credentials.endpoint) throw new Error('Kết nối máy chủ trong Cài đặt chung.');
      const { method = 'GET', body } = options;
      const response = await fetch(credentials.endpoint + '/api/shared?' + new URLSearchParams({ route: path }), {
        method, cache: 'no-store', signal: AbortSignal.timeout(6500),
        headers: { ...(credentials.key ? { Authorization: 'Bearer ' + credentials.key } : {}),
          ...(body ? { 'Content-Type': 'application/json' } : {}) },
        ...(body ? { body: JSON.stringify(body) } : {})
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Không kết nối được máy chủ.');
      return data;
    }

    async function submit(form, handler) {
      if (form.dataset.saving) return;
      const button = document.querySelector('[form="' + form.id + '"][type="submit"]') || form.querySelector('[type="submit"]');
      const data = Object.fromEntries(new FormData(form));
      form.dataset.saving = '1';
      if (button) button.disabled = true;
      try {
        await handler(data);
      } catch (error) {
        const output = form.querySelector('output');
        if (output) output.textContent = error.message;
        else showToast('Chưa lưu được', error.message, 'warning');
      } finally {
        delete form.dataset.saving;
        if (button) button.disabled = false;
      }
    }

    function formModal(title, formId, fields, handler) {
      openDynamicModal(title, `<form id="${formId}" class="ops-form modal-ops-form">${fields}<output aria-live="polite"></output></form>`,
        closeButton + submitButton(formId, 'Lưu'));
      $(formId).onsubmit = event => { event.preventDefault(); submit(event.currentTarget, handler); };
    }

    function applyStoreSettings() {
      const current = settings();
      $('storeNameDisplay').textContent = current.storeName;
      $('storeBranchDisplay').textContent = current.branchName;
      document.querySelectorAll('[data-customer-brand]').forEach(node => { node.textContent = current.storeName; });
      document.querySelectorAll('[data-customer-branch]').forEach(node => { node.textContent = current.branchName; });
      $('customerTagline').textContent = current.tagline || 'Cà phê, trà và bánh tại quầy.';
    }

    function renderSettings() {
      const form = $('storeSettingsForm');
      if (!form.dataset.dirty) {
        settingsBaseline = settings();
        for (const [name, value] of Object.entries(settingsBaseline)) {
          if (form.elements[name]) form.elements[name].value = value;
        }
      }
      $('sharedSettingsStatus').textContent = window.CafeCloud?.isActive()
        ? 'Phiên này dùng Turso để đồng bộ hồ sơ, đơn hàng và hàng đợi nhận đồ.'
        : 'Phiên dữ liệu mẫu lưu trên thiết bị. Mở Đăng nhập để dùng tài khoản nhân viên.';
    }

    function setSettingsEvents() {
      const form = $('storeSettingsForm');
      form.oninput = () => { form.dataset.dirty = '1'; $('storeSettingsStatus').textContent = ''; };
      $('reloadStoreSettings').onclick = () => {
        delete form.dataset.dirty;
        $('storeSettingsStatus').textContent = '';
        renderSettings();
      };
      form.onsubmit = event => {
        event.preventDefault();
        submit(form, async data => {
          for (const field of Object.keys(settingsDefaults)) data[field] = data[field].trim();
          if (!data.storeName || !data.branchName) throw new Error('Nhập tên cửa hàng và chi nhánh.');
          if ((data.bankBin || data.bankAccount || data.bankOwner) &&
              (!/^\d{6}$/.test(data.bankBin) || !/^\d{4,19}$/.test(data.bankAccount) || !data.bankOwner)) {
            throw new Error('Điền đủ mã BIN, số tài khoản và tên chủ tài khoản.');
          }
          const original = settingsBaseline || settings();
          const changed = Object.keys(settingsDefaults).filter(field => data[field] !== String(original[field]));
          if (bankFields.some(field => changed.includes(field))) {
            changed.push(...bankFields.filter(field => !changed.includes(field)));
          }
          const patch = Object.fromEntries(changed.map(field => [field, data[field]]));
          const expected = Object.fromEntries(changed.map(field => [field, original[field]]));
          try {
            if (changed.length) {
              if (!window.FnBDB.saveStoreSettings(patch, expected)) throw new Error('Thông tin vừa đổi trên máy khác hoặc không hợp lệ. Dùng nút Tải lại cấu hình để kiểm tra.');
              await window.FnBSQL.flush();
            }
          } catch (error) {
            $('storeSettingsStatus').textContent = error.message;
            throw error;
          }
          delete form.dataset.dirty;
          renderSettings();
          $('storeSettingsStatus').textContent = 'Đã lưu cài đặt cửa hàng.';
        });
      };
    }

    function currentDelivery(order) {
      return state().delivery?.[order.id] || { status: state().kdsTickets.some(ticket => ticket.orderId === order.id) ? 'PREPARING' : 'HISTORY' };
    }

    function renderDelivery() {
      const orders = state().completedOrders.filter(order => Object.hasOwn(deliveryChannels, order.channel))
        .sort((a, b) => Number(Boolean(b.priority)) - Number(Boolean(a.priority)));
      const statuses = orders.map(order => currentDelivery(order).status);
      const pending = statuses.filter(status => status === 'PREPARING' || status === 'READY').length;
      $('activeDeliveryCount').textContent = String(pending);
      if (!$('staff-panel-delivery').classList.contains('active')) return;
      $('deliveryTotals').innerHTML = [['Tổng số đơn', orders.length], ...['PREPARING', 'READY', 'HANDED_OFF'].map(status =>
        [deliveryStates[status], statuses.filter(entry => entry === status).length])]
        .map(([label, count]) => `<div><span>${label}</span><strong>${count}</strong></div>`).join('');
      const channel = $('deliveryChannel').value;
      const status = $('deliveryStatus').value;
      const search = $('deliverySearch').value.trim().toLocaleLowerCase('vi');
      $('deliveryOrders').innerHTML = orders.filter(order => {
        const delivery = currentDelivery(order);
        return (!channel || channel === order.channel) && (!status || status === delivery.status)
          && [order.orderNumber, delivery.partnerCode, delivery.recipient, delivery.address]
            .join(' ').toLocaleLowerCase('vi').includes(search);
      }).map(order => {
        const delivery = currentDelivery(order);
        return `<tr><td><strong>${escapeHtml(order.orderNumber)}</strong><small>${escapeHtml(deliveryChannels[order.channel])} · ${escapeHtml(order.timestamp)}</small>
          ${delivery.partnerCode ? `<small>Mã đối tác ${escapeHtml(delivery.partnerCode)}</small>` : ''}</td>
          <td>${escapeHtml(delivery.recipient || '—')}<small>${escapeHtml(delivery.phone || '')}</small></td>
          <td>${escapeHtml(delivery.address || 'Chưa có địa chỉ')}<small>${escapeHtml(delivery.courier || '')}</small></td>
          <td><strong>${formatVND(order.total)}</strong><small>${escapeHtml(order.paymentMethod)}</small></td>
          <td><span class="delivery-state ${delivery.status}">${deliveryStates[delivery.status]}</span>${order.buzzerNumber ? '<small>Chip #' + order.buzzerNumber + '</small>' : ''}</td>
          <td><button type="button" class="util-btn" onclick="window.editDelivery('${escapeHtml(order.id)}')">Chi tiết</button>
          ${fulfillmentButtons(order, 'Xác nhận bàn giao')}</td></tr>`;
      }).join('') || '<tr><td colspan="6">Chưa có đơn phù hợp.</td></tr>';
    }

    const field = (name, label, value = '', attrs = '') =>
      `<label>${label}<input name="${name}" value="${escapeHtml(value)}" ${attrs} /></label>`;
    const note = (name, label, value = '') =>
      `<label class="form-note">${label}<textarea name="${name}" maxlength="300" rows="2">${escapeHtml(value)}</textarea></label>`;

    window.editDelivery = id => {
      const order = state().completedOrders.find(entry => entry.id === id);
      if (!order) return;
      const record = currentDelivery(order);
      formModal('Giao hàng · ' + order.orderNumber, 'deliveryForm',
        field('partnerCode', 'Mã đơn đối tác', record.partnerCode, 'maxlength="60"') +
        field('recipient', 'Người nhận', record.recipient, 'maxlength="100"') +
        field('phone', 'Điện thoại', record.phone, 'type="tel" maxlength="22"') +
        field('address', 'Địa chỉ', record.address, 'maxlength="250"') +
        field('courier', 'Tài xế hoặc đơn vị giao', record.courier, 'maxlength="100"') +
        note('note', 'Ghi chú giao hàng', record.note) +
        `<div class="form-note delivery-detail"><strong>${deliveryStates[record.status]} · ${formatVND(order.total)}</strong>
        ${(order.items || []).map(item => `<p>${item.qty} × ${escapeHtml(item.name)} · ${escapeHtml(itemModifiers(item))}</p>`).join('')}</div>`,
        async data => {
          window.FnBDB.saveDelivery(id, data);
          await window.FnBSQL.flush();
          window.closeModal('dynamicActionModal');
        });
    };

    function renderCatalog() {
      const query = $('catalogSearch').value.trim().toLocaleLowerCase('vi');
      const status = $('catalogStatus').value;
      $('catalogScope').textContent = 'Lưu thay đổi thực đơn trong SQLite của quầy này.';
      $('catalogRows').innerHTML = state().menuItems.filter(item =>
        (!status || (item.archived ? 'ARCHIVED' : 'ACTIVE') === status)
        && (item.name + ' ' + item.sku).toLocaleLowerCase('vi').includes(query)
      ).map(item => `<tr>
        <td><div class="catalog-product">${menuPhoto(item, 'order-photo')}<div><strong>${escapeHtml(item.name)}</strong><small>${escapeHtml(item.sku)}</small></div></div></td>
        <td>${productGroups[item.iconType]}</td><td>${formatVND(item.prices.M)}</td>
        <td>${item.archived ? 'Đã ẩn' : item.isOutOfStock ? 'Tạm hết món' : 'Đang bán'}</td>
        <td><button class="util-btn" type="button" onclick="window.editCatalogItem('${escapeHtml(item.id)}')">Sửa</button>
        <button class="util-btn" type="button" onclick="window.archiveCatalogItem('${escapeHtml(item.id)}', ${!item.archived})">${item.archived ? 'Mở bán' : 'Ẩn món'}</button></td>
      </tr>`).join('') || '<tr><td colspan="5">Chưa có món phù hợp.</td></tr>';
      $('offerRows').innerHTML = state().vouchers.map(offer => `<tr><td><strong>${escapeHtml(offer.code)}</strong><small>${escapeHtml(offer.title)}</small></td>
        <td>${offer.type === 'FIXED' ? formatVND(offer.value) : offer.value + '%'}</td><td>${formatVND(offer.minOrder)}</td>
        <td>${offer.disabled ? 'Đã tắt' : escapeHtml(offer.startsOn || 'Không giới hạn') + ' → ' + escapeHtml(offer.endsOn || 'Không giới hạn')}</td>
        <td><button type="button" class="util-btn" onclick="window.editOffer('${escapeHtml(offer.code)}')">Sửa</button></td></tr>`).join('');
    }

    window.editCatalogItem = id => {
      const item = state().menuItems.find(product => product.id === id);
      const templates = { '': item ? 'Giữ định lượng hiện tại' : 'Chọn món mẫu' };
      state().menuItems.filter(product => !product.archived && product.id !== id).forEach(product => { templates[product.id] = product.name; });
      formModal(item ? 'Sửa món' : 'Thêm món', 'productForm',
        field('name', 'Tên món', item?.name, 'required maxlength="100"') +
        field('sku', 'SKU', item?.sku, 'required maxlength="24"') +
        `<label>Danh mục<select name="iconType">${select(productGroups, item?.iconType)}</select></label>` +
        `<label>Định lượng từ món mẫu<select name="templateId" ${item ? '' : 'required'}>${select(templates, '')}</select></label>` +
        ['S','M','L'].map(size => field('price' + size, 'Giá ' + size + ' (VND)', item?.prices[size], 'type="number" min="1" step="1" required')).join('') +
        field('photoUrl', 'Ảnh món (HTTPS)', item?.photoUrl || '', 'type="url" maxlength="500"') +
        '<p class="form-note">Giá cỡ M áp dụng cho món bánh. Món mới cần chọn định lượng để tính giá vốn và trừ kho.</p>',
        async data => {
          window.FnBDB.saveCatalogItem({
            ...data, prices: { S: Number(data.priceS || data.priceM), M: Number(data.priceM), L: Number(data.priceL || data.priceM) }
          }, id);
          await window.FnBSQL.flush();
          window.closeModal('dynamicActionModal');
        });
      const form = $('productForm');
      const toggleSizes = () => ['S','L'].forEach(size => {
        const input = form.elements['price' + size];
        input.closest('label').hidden = form.elements.iconType.value === 'bakery';
        input.required = !input.closest('label').hidden;
      });
      form.elements.iconType.onchange = toggleSizes;
      toggleSizes();
    };

    window.archiveCatalogItem = async (id, archived) => {
      if (window.FnBDB.setProductArchived(id, archived) === null) {
        showToast('Không tìm thấy món', 'Tải lại thực đơn và thử lại.', 'warning');
        return;
      }
      try { await window.FnBSQL.flush(); } catch { return; }
      showToast(archived ? 'Đã ẩn món' : 'Đã hiển thị món', '', 'success');
    };

    window.editOffer = code => {
      const offer = state().vouchers.find(entry => entry.code === code);
      formModal(offer ? 'Sửa ưu đãi' : 'Tạo ưu đãi', 'offerForm',
        field('code', 'Mã ưu đãi', offer?.code, 'required maxlength="24"') +
        field('title', 'Tên chương trình', offer?.title, 'required maxlength="100"') +
        `<label>Loại giảm<select name="type">${select({ FIXED: 'Số tiền (VND)', PERCENT: 'Phần trăm (%)' }, offer?.type)}</select></label>` +
        field('value', 'Mức giảm', offer?.value, 'type="number" min="1" step="1" required') +
        field('minOrder', 'Đơn tối thiểu (VND)', offer?.minOrder ?? 0, 'type="number" min="0" step="1" required') +
        field('startsOn', 'Từ ngày', offer?.startsOn, 'type="date"') +
        field('endsOn', 'Đến hết ngày', offer?.endsOn, 'type="date"') +
        `<label class="ops-check"><input type="checkbox" name="disabled"${offer?.disabled ? ' checked' : ''} /> Tạm tắt chương trình</label>`,
        async data => {
          window.FnBDB.saveOffer({ ...data, code: data.code.trim().toUpperCase(), value: Number(data.value),
            minOrder: Number(data.minOrder), disabled: Boolean(data.disabled) }, code);
          await window.FnBSQL.flush();
          window.closeModal('dynamicActionModal');
        });
    };

    function openOffers() {
      const { cart, subtotal } = window.FnBDB.getActiveCartSummary();
      const offers = window.FnBDB.activeOffers(cart, subtotal);
      openDynamicModal('Ưu đãi cho đơn này',
        (offers.length ? offers.map((offer, i) => `<button class="offer-choice" type="button" data-offer="${i}">
          <strong>${escapeHtml(offer.code)}</strong><span>${escapeHtml(offer.title)}</span></button>`).join('')
          : '<p>Chưa có ưu đãi đủ điều kiện. Kiểm tra giá trị đơn và thời gian áp dụng.</p>'),
        closeButton + (cart.voucherCode ? '<button type="button" class="btn-touch btn-outline" id="removeOffer">Gỡ ưu đãi</button>' : ''));
      $('dynamicModalBody').querySelectorAll('[data-offer]').forEach(button => {
        button.onclick = () => {
          window.FnBDB.setCartMeta({ voucherCode: offers[Number(button.dataset.offer)].code });
          window.closeModal('dynamicActionModal');
        };
      });
      if ($('removeOffer')) $('removeOffer').onclick = () => {
        window.FnBDB.setCartMeta({ voucherCode: '' });
        window.closeModal('dynamicActionModal');
      };
    }

    function attachMember(member, shared) {
      window.FnBDB.setCartMeta({
        customerId: member?.id || null,
        customerName: shared ? 'Khách thành viên' : member?.name || 'Khách lẻ',
        customerPhone: shared ? '' : member?.phone || '',
        customerTier: member?.tier || '',
        sharedMember: shared && member ? { id: member.id, tier: member.tier, discountPct: member.discountPct, endpoint: activeCredentials().endpoint } : null
      });
      window.closeModal('dynamicActionModal');
    }

    function showMember(member, shared, typedPhone) {
      const result = $('vipResult');
      if (!result) return;
      if (!member) {
        result.innerHTML = '<p>Chưa tìm thấy hồ sơ.</p>';
        {
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'btn-touch btn-primary';
          button.textContent = 'Tạo hồ sơ';
          button.onclick = () => editMember(null, typedPhone, shared);
          result.append(button);
        }
        return;
      }
      result.innerHTML = `<div class="vip-card"><strong>${escapeHtml(member.name)}</strong><span>${escapeHtml(member.phone)} · ${escapeHtml(vipTiers[member.tier] || member.tier)}</span>
        <span>${member.points.toLocaleString('vi-VN')} điểm · Chi tiêu ${formatVND(member.totalSpent)}</span></div>
        <div class="ops-form-actions"><button type="button" class="btn-touch btn-primary" id="attachVip">Gắn vào đơn</button>
        ${shared && window.CafeCloud.actor()?.role !== 'CASHIER' ? '<button type="button" class="btn-touch btn-outline" id="editVip">Sửa hồ sơ</button>' : ''}</div>`;
      $('attachVip').onclick = () => attachMember(member, shared);
      if ($('editVip')) $('editVip').onclick = () => editMember(member, member.phone, true);
    }

    function editMember(member, phone, shared) {
      formModal(member ? 'Sửa hồ sơ VIP' : 'Tạo hồ sơ VIP', 'memberForm',
        field('name', 'Họ và tên', member?.name, 'required maxlength="100"') +
        field('phone', 'Số điện thoại', phone, 'type="tel" maxlength="20" required') +
        `<label>Hạng<select name="tier">${select(shared && window.CafeCloud.actor()?.role === 'CASHIER' ? { MEMBER: vipTiers.MEMBER } : vipTiers, member?.tier || 'MEMBER')}</select></label>`,
        async data => {
          const result = shared ? await request(member ? '/members/' + member.id : '/members', {
            method: member ? 'PATCH' : 'POST', body: data
          }) : { member: window.FnBDB.upsertDemoMember(data, member?.id) };
          openMembers();
          $('vipLookupForm').elements.phone.value = result.member.phone;
          showMember(result.member, shared);
        });
    }

    function openMembers() {
      const shared = Boolean(window.CafeCloud?.isActive());
      openDynamicModal('Khách hàng VIP',
        `<form id="vipLookupForm" class="ops-form modal-ops-form">
          ${field('phone', 'Số điện thoại', '', 'type="tel" maxlength="20" required')}
          <div class="ops-form-actions"><button type="submit" class="btn-touch btn-primary">Tra cứu</button>
          <button type="button" class="btn-touch btn-outline" id="createVip">Tạo hồ sơ mới</button>
          <output aria-live="polite"></output></div>
          <p class="form-note">${shared ? '1 điểm cho mỗi 10.000đ đã ghi nhận.' : 'Hồ sơ mẫu để kiểm thử. Kết nối máy chủ trong Cài đặt chung để lưu hồ sơ thật.'}</p>
        </form><div id="vipResult"></div>`,
        closeButton + (state().activeCart.customerId ? '<button type="button" class="btn-touch btn-outline" id="detachVip">Bỏ khách khỏi đơn</button>' : ''));
      const form = $('vipLookupForm');
      form.onsubmit = event => {
        event.preventDefault();
        submit(form, async data => {
          const phone = data.phone.trim().replace(/[ .-]/g, '').replace(/^(?:\+84|84)/, '0');
          if (!/^0[0-9]{9,10}$/.test(phone)) throw new Error('Số điện thoại không hợp lệ.');
          const member = shared ? (await request('/members/find', { method: 'POST', body: { phone } })).member
            : state().loyaltyMembers.find(entry => entry.phone === phone);
          showMember(member, shared, phone);
        });
      };
      $('createVip').onclick = () => editMember(null, form.elements.phone.value, shared);
      if ($('detachVip')) $('detachVip').onclick = () => attachMember(null, false);
    }

    const orderItems = items => items.map(({ itemId, name, qty, size, sugar, ice, toppings, lineTotal }) =>
      ({ itemId, name, qty, size, sugar, ice, toppings: (toppings || []).map(topping => topping.name || topping), lineTotal }));

    function paymentSnapshot(method, summary) {
      const config = settings();
      const { cart, grandTotalPayable: total } = summary;
      return {
        method, phase: 'PENDING', total, orderNumber: cart.orderNumber, draftId: cart.orderId,
        reference: 'QC ' + (cart.orderNumber || '').replace(/[^A-Za-z0-9]/g, '') + ' ' + window.crypto.randomUUID().slice(0, 6).toUpperCase(),
        bank: config.bankBin, account: config.bankAccount, owner: config.bankOwner, bankName: config.bankName,
        lineIds: cart.items.map(item => item.uid), items: orderItems(cart.items), pricing: summary.customerPricing,
        expiresAt: Date.now() + 300000
      };
    }

    function ensureScreen() {
      if (pairedScreen) return Promise.resolve(pairedScreen);
      pairing ||= request('/counter-screen', { method: 'POST', body: { previousScreen: stored(sessionStorage, screenStorage) } })
        .then(({ screen }) => {
          pairedScreen = screen;
          try { sessionStorage.setItem(screenStorage, screen); } catch {}
          return screen;
        }).finally(() => { pairing = null; });
      return pairing;
    }

    function publishPayment(display, reference = display?.reference) {
      if (connected()) {
        const credentials = activeCredentials();
        displayUpdate = displayUpdate.catch(() => {}).then(async () => {
          const screen = await ensureScreen();
          if (display) await window.FnBSQL.flush();
          const featured = display && { method: display.method, phase: display.phase, total: display.total,
            reference: display.reference, lineIds: display.lineIds };
          await request('/display/' + screen, { method: 'PUT', body: { display: featured, reference } }, credentials);
        });
        displayUpdate.catch(error => showToast('Màn hình quầy chưa nhận thông tin thanh toán', error.message, 'warning'));
      } else {
        try {
          const current = JSON.parse(stored(localStorage, counterStorage) || 'null');
          if (display) localStorage.setItem(counterStorage, JSON.stringify(display));
          else if (current?.reference === reference) localStorage.removeItem(counterStorage);
        } catch {}
        counterChannel?.postMessage('display');
      }
      renderCounter();
    }

    async function counterUrl() {
      const url = new URL(location.pathname, location.href);
      url.search = '?role=customer&tab=counter&view=guest';
      if (connected()) {
        url.searchParams.set('live','1');
        url.searchParams.set('screen', await ensureScreen());
      }
      return url.href;
    }

    function vietnamTransferPayload(display) {
      const tag = (id, value) => id + String(value.length).padStart(2, '0') + value;
      const account = tag('00', display.bank) + tag('01', display.account);
      const merchant = tag('00', 'A000000727') + tag('01', account) + tag('02', 'QRIBFTTA');
      const payload = tag('00', '01') + tag('01', '12') + tag('38', merchant) + tag('53', '704') +
        tag('54', String(display.total)) + tag('58', 'VN') + tag('62', tag('08', display.reference)) + '6304';
      let checksum = 0xffff;
      for (const character of payload) {
        checksum ^= character.charCodeAt(0) << 8;
        for (let bit = 0; bit < 8; bit++) checksum = ((checksum << 1) ^ ((checksum & 0x8000) ? 0x1021 : 0)) & 0xffff;
      }
      return payload + checksum.toString(16).toUpperCase().padStart(4, '0');
    }

    function drawQr(canvas, payload) {
      if (typeof window.qrcode !== 'function') return;
      const code = window.qrcode(0, 'M');
      code.addData(payload);
      code.make();
      const size = (code.getModuleCount() + 8) * 5;
      canvas.width = canvas.height = size;
      const brush = canvas.getContext('2d');
      brush.fillStyle = '#ffffff';
      brush.fillRect(0, 0, size, size);
      brush.fillStyle = '#162b22';
      for (let row = 0; row < code.getModuleCount(); row++) {
        for (let col = 0; col < code.getModuleCount(); col++) {
          if (code.isDark(row, col)) brush.fillRect((col + 4) * 5, (row + 4) * 5, 5, 5);
        }
      }
    }

    function drawPayment(container, display, showAmount = true) {
      const qr = display.method === 'VIETQR' && display.phase === 'PENDING';
      const bank = qr && /^\d{6}$/.test(display.bank || '') && /^\d{4,19}$/.test(display.account || '') && display.owner;
      const phase = display.phase === 'PAID' ? 'Đã ghi nhận' : display.method === 'CASH' ? 'Chờ thu tiền mặt' : bank ? 'Chờ chuyển khoản' : 'Mã minh họa · Không chuyển tiền';
      container.innerHTML = `<div class="payment-amount"><span>${display.method === 'CASH' ? 'Tiền mặt' : 'VietQR'} · ${escapeHtml(display.orderNumber)}</span>
        ${showAmount ? '<strong>' + formatVND(display.total) + '</strong>' : ''}<span>${phase}</span></div>`;
      if (!qr) return;
      const canvas = document.createElement('canvas');
      canvas.setAttribute('role', 'img');
      canvas.setAttribute('aria-label', bank ? 'Mã VietQR chuyển khoản' : 'Mã QR minh họa');
      container.append(canvas);
      drawQr(canvas, bank ? vietnamTransferPayload(display) : 'CAFE DEMO ' + display.reference + ' ' + display.total + ' VND');
      if (bank) container.insertAdjacentHTML('beforeend', `<dl class="bank-details">
        <div><dt>Ngân hàng</dt><dd>${escapeHtml(display.bankName || (display.bank === '970418' ? 'BIDV' : display.bank))}</dd></div>
        <div><dt>Người nhận</dt><dd>${escapeHtml(display.owner)}</dd></div>
        <div><dt>Số tài khoản</dt><dd>${escapeHtml(display.account)}</dd></div>
        <div><dt>Nội dung chuyển khoản</dt><dd>${escapeHtml(display.reference)}</dd></div></dl>`);
    }

    function localCounterDisplay() {
      const summary = window.FnBDB.getActiveCartSummary();
      let payment = pendingPayment;
      let paid = localPaidOrder;
      if (!connected()) {
        try {
          payment ||= JSON.parse(stored(localStorage, counterStorage) || 'null');
          paid ||= payment?.phase === 'PAID' ? payment : null;
        } catch {}
      }
      const { cart, grandTotalPayable: total } = summary;
      if (payment?.phase === 'PENDING' && payment.expiresAt > Date.now() && payment.draftId === cart.orderId) {
        const lines = cart.items.filter(item => payment.lineIds.includes(item.uid));
        const current = lines.length === cart.items.length ? summary : window.FnBDB.computeCartSummary({ ...cart, items: lines,
          voucherCode: '', manualDiscount: 0 });
        if (current.grandTotalPayable === payment.total && lines.length === payment.lineIds.length
            && JSON.stringify(orderItems(lines)) === JSON.stringify(payment.items)) return payment;
      }
      if (cart.items.length) return { phase: 'DRAFT', orderNumber: cart.orderNumber, total,
        items: orderItems(cart.items), pricing: summary.customerPricing };
      const order = paid?.draftId === cart.orderId && state().completedOrders.find(entry => entry.id === paid.orderId);
      if (!order || order.refund || !['PREPARING', 'READY'].includes(order.pickupStatus)) return null;
      const { orderNumber, paymentMethod: method, pickupStatus } = order;
      return { phase: 'PAID', orderNumber, method, total: order.total, pickupStatus,
        items: orderItems(order.items || []), pricing: window.FnBDB.customerOrderPricing(order) };
    }

    function renderCustomerOrder(display, message = '') {
      const panel = $('customerBasket');
      const marker = JSON.stringify([display, message]);
      if (panel.dataset.displayMarker === marker) return;
      panel.dataset.displayMarker = marker;

      const stateLabel = display?.phase === 'PAID' && display.pickupStatus === 'READY' ? 'Sẵn sàng nhận đồ'
        : { DRAFT: 'Đang chọn món', PENDING: 'Chờ thanh toán', PAID: 'Đã thanh toán' }[display?.phase];
      $('customerOrderState').textContent = display ? [stateLabel, display.orderNumber].filter(Boolean).join(' · ') : message;
      const list = $('customerOrderItems');
      list.innerHTML = (display?.items || []).map(item => {
        const options = itemModifiers(item);
        return `<div class="basket-line"><div><strong>${Number(item.qty)} × ${escapeHtml(item.name)}</strong>
          ${options ? '<small>' + escapeHtml(options) + '</small>' : ''}</div><strong>${formatVND(item.lineTotal)}</strong></div>`;
      }).join('');
      const payment = $('cfdPaymentCard');
      payment.hidden = !['PENDING', 'PAID'].includes(display?.phase);
      if (payment.hidden) payment.replaceChildren();
      else drawPayment(payment, display, false);

      const { subtotal = display?.total || 0, promotionDiscount = 0, promoCode, memberDiscount = 0,
        otherDiscount = 0, taxAmount = 0, taxIncluded, total = display?.total || 0 } = display?.pricing || {};
      const rows = [
        ['Tạm tính', subtotal, false],
        ['Khuyến mãi' + (promoCode ? ' · ' + promoCode : ''), promotionDiscount, true]
      ];
      if (memberDiscount) rows.push(['Chiết khấu thành viên', memberDiscount, true]);
      if (!memberDiscount || otherDiscount) rows.push([memberDiscount ? 'Chiết khấu khác' : 'Chiết khấu', otherDiscount, true]);
      if (taxAmount) rows.push([taxIncluded ? 'Thuế đã gồm trong giá' : 'Thuế', taxAmount, false]);
      $('customerPriceBreakdown').innerHTML = rows.map(([label, amount, discount]) => `<div>
        <dt>${escapeHtml(label)}</dt><dd class="${discount && amount ? 'customer-savings' : ''}">${discount && amount ? '−' : ''}${formatVND(amount)}</dd></div>`).join('');
      $('customerOrderTotal').textContent = formatVND(total);
    }

    function renderSelfOrder(summary) {
      const display = summary.totalQty ? { phase: 'DRAFT', total: summary.grandTotalPayable,
        items: summary.cart.items, pricing: summary.customerPricing } : null;
      renderCustomerOrder(display, 'Chọn món từ thực đơn.');
    }

    function renderCounter() {
      if (!$('view-customer').classList.contains('active') || customerCanOrder()) return;
      const live = window.CafeCloud.guestLive();
      const display = remoteScreen ? remoteDisplay : live ? null : localCounterDisplay();
      const message = live && !remoteScreen ? 'Đơn đang chọn hiển thị trên màn hình ghép với quầy.'
        : counterConnection === 'offline' ? 'Mất kết nối với quầy. Đang thử lại…'
        : counterConnection === 'unpaired' ? 'Mở lại màn hình từ nút Mở màn hình quầy trên máy bán hàng.'
        : counterConnection === 'connecting' && remoteScreen ? 'Đang kết nối với quầy…'
        : 'Đơn sẽ hiển thị khi thu ngân chọn món.';
      renderCustomerOrder(display, message);
    }

    function showPayment(summary, method, onConfirm, currentSummary = () => window.FnBDB.getActiveCartSummary()) {
      const display = paymentSnapshot(method, summary);
      const chips = window.FnBDB.pickupChipOptions();
      display.buzzerNumber = chips.includes(Number(summary.cart.buzzerNumber)) ? Number(summary.cart.buzzerNumber) : chips[0];
      if (!display.buzzerNumber) return showToast('Hết chip trống', 'Thu lại chip đã giao trước khi nhận tiền.', 'warning');
      if (connected() && method === 'VIETQR' && !display.bank) return showToast('Chưa cấu hình VietQR', 'Quản trị viên cần lưu tài khoản nhận tiền.', 'warning');
      const signature = JSON.stringify(summary.cart);
      openDynamicModal(method === 'CASH' ? 'Kiểm tra đơn thu tiền mặt' : 'Kiểm tra đơn VietQR',
        '<div class="payment-review">' + summary.cart.items.map(item =>
          '<p><strong>' + item.qty + ' × ' + escapeHtml(item.name) + '</strong><small>' + escapeHtml(itemModifiers(item)) + '</small></p>').join('') +
        '</div><section class="counter-payment" id="staffPaymentCard"></section>',
        '<button type="button" class="btn-touch btn-outline" id="cancelQrPayment" data-modal-focus>Quay lại sửa đơn</button>' +
        '<button type="button" class="btn-touch btn-outline" id="copyCounterLink">Sao chép link màn hình quầy</button>' +
        '<button type="button" class="btn-touch btn-primary" id="confirmQrPayment">Xác nhận đã nhận tiền</button>');
      drawPayment($('staffPaymentCard'), display);
      pendingPayment = display;
      publishPayment(display);
      $('cancelQrPayment').onclick = () => window.closeModal('dynamicActionModal');
      $('copyCounterLink').onclick = async () => {
        try {
          await navigator.clipboard.writeText(await counterUrl());
          showToast('Đã sao chép', connected() ? 'Mở link trên thiết bị hiển thị tại quầy.' : 'Link hoạt động trong cùng hồ sơ trình duyệt.', 'info');
        } catch { showToast('Chưa sao chép được', 'Mở màn hình quầy từ thanh công cụ.', 'warning'); }
      };
      $('confirmQrPayment').onclick = async event => {
        const button = event.currentTarget;
        const current = currentSummary();
        if (current.grandTotalPayable !== summary.grandTotalPayable || JSON.stringify(current.cart) !== signature
            || display.expiresAt <= Date.now()) {
          window.closeModal('dynamicActionModal');
          showToast('Cần tạo lại mã', 'Đơn đã thay đổi hoặc mã hết hạn.', 'warning');
          return;
        }
        button.disabled = true;
        $('cancelQrPayment').disabled = true;
        try {
          const completed = await onConfirm(display.buzzerNumber, display.reference);
          if (completed) {
            window.closeModal('dynamicActionModal');
            if (!connected()) {
              localPaidOrder = { phase: 'PAID', orderId: completed.id, draftId: state().activeCart.orderId, reference: display.reference };
              publishPayment(localPaidOrder);
            }
          }
        } finally {
          button.disabled = false;
          if ($('cancelQrPayment')) $('cancelQrPayment').disabled = false;
        }
      };
    }

    function clearPendingPayment(modalId) {
      if (modalId !== 'dynamicActionModal' || !pendingPayment) return;
      const { reference } = pendingPayment;
      pendingPayment = null;
      publishPayment(null, reference);
    }

    function formatReadyTime(timestamp) {
      return Number.isFinite(Number(timestamp)) && timestamp
        ? new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' }).format(timestamp)
        : 'đang cập nhật';
    }

    function fulfillmentButtons(order, completion = 'Xác nhận đã giao') {
      if (!['PREPARING', 'READY'].includes(order.pickupStatus)) return '';
      const id = escapeHtml(order.id);
      return `<div class="fulfillment-actions">
        <button type="button" class="util-btn" aria-pressed="${Boolean(order.priority)}" onclick="window.updateOrderPriority('${id}', ${!order.priority})">${order.priority ? 'Bỏ ưu tiên' : 'Ưu tiên'}</button>
        ${order.pickupStatus === 'READY' ? `<button type="button" class="btn-touch btn-primary" onclick="window.collectPickup('${id}')">${completion}</button>` : ''}
      </div>`;
    }

    function pickupTicket(order, details = true) {
      return `<article class="erp-card pickup-ticket" data-priority="${Boolean(order.priority)}">
        <strong class="pickup-number">#${Number(order.buzzerNumber)}</strong>
        <div><h2>${escapeHtml(order.orderNumber)} · ${order.pickupStatus === 'READY' ? 'Đã pha xong' : 'Đang pha'}</h2>
        <p>${order.priority ? 'Ưu tiên · ' : ''}${order.pickupStatus === 'READY' ? 'Có thể xác nhận bàn giao.' : 'Dự kiến ' + formatReadyTime(order.estimatedReadyAt)}</p>
        ${details ? order.items.map(item => `<small>${item.qty} × ${escapeHtml(item.name)} · ${escapeHtml(itemModifiers(item))}</small>`).join('') : ''}</div>
        ${fulfillmentButtons(order, 'Đã giao và thu chip')}
      </article>`;
    }

    function renderPickup() {
      const active = state().completedOrders.filter(order => ['PREPARING','READY'].includes(order.pickupStatus))
        .sort((a, b) => Number(Boolean(b.priority)) - Number(Boolean(a.priority)) || a.estimatedReadyAt - b.estimatedReadyAt);
      $('pickupQueue').innerHTML = active.map(order => pickupTicket(order)).join('') || '<p>Chưa có đơn đang chờ nhận đồ.</p>';
      $('kdsReadyList').innerHTML = active.filter(order => order.pickupStatus === 'READY').map(order => pickupTicket(order, false)).join('');
      const chips = window.FnBDB.pickupChipOptions();
      const selected = Number(state().activeCart.buzzerNumber);
      $('posChipSelect').innerHTML = select({ '0': 'Chọn tự động', ...Object.fromEntries(chips.map(chip => [chip, 'Chip #' + chip])) }, String(selected || 0));
      if (selected && !chips.includes(selected)) $('posChipSelect').value = '0';
      $('posEstimatedReady').textContent = formatReadyTime(window.FnBDB.pickupEstimate(window.FnBDB.getActiveCartSummary().totalQty));
    }

    async function fulfillmentAction(name, ...args) {
      try {
        if (!window.FnBDB[name](...args)) throw new Error('Trạng thái đơn đã thay đổi. Kiểm tra lại hàng đợi.');
        await window.FnBSQL.flush();
      } catch (error) { showToast('Chưa cập nhật đơn', error.message, 'warning'); }
    }
    window.collectPickup = id => fulfillmentAction('collectPickup', id);
    window.updateOrderPriority = (id, priority) => fulfillmentAction('setOrderPriority', id, priority);

    function openRefunds() {
      const orders = state().completedOrders.filter(order => order.isSessionOrder && !order.isHistoricalSeed);
      const list = orders.map(order => `<article class="refund-order"><div><strong>${escapeHtml(order.orderNumber)} · ${formatVND(order.total)}</strong>
        <small>${escapeHtml(order.timestamp)} · ${escapeHtml(order.paymentMethod)} · ${order.itemsCount} món</small></div>
        <button class="btn-touch btn-outline" type="button" data-order="${escapeHtml(order.id)}"
          ${order.refund?.status === 'REFUNDED' ? 'disabled' : ''}>${order.refund?.status === 'REFUNDED' ? 'Đã hoàn tiền' :
          order.refund ? 'Xem yêu cầu' : 'Hủy và yêu cầu hoàn'}</button></article>`).join('');
      openDynamicModal('Hủy đơn và hoàn tiền', `<label class="refund-search">Tìm mã đơn<input id="refundSearch" type="search" placeholder="#093" /></label>
        <div class="refund-list">${list || '<p>Chưa có đơn đã thanh toán.</p>'}</div>`, closeButton);
      const buttons = $('dynamicActionModal').querySelectorAll('[data-order]');
      buttons.forEach(button => { button.onclick = () => editRefund(orders.find(order => order.id === button.dataset.order)); });
      $('refundSearch').oninput = event => buttons.forEach(button => {
        button.closest('article').hidden = !button.closest('article').textContent.toLowerCase().includes(event.target.value.trim().toLowerCase());
      });
    }

    function editRefund(order) {
      const canConfirm = !connected() || ['MANAGER','ADMIN'].includes(window.CafeCloud.actor()?.role);
      if (order.refund && !canConfirm) {
        openDynamicModal('Đang chờ hoàn tiền', '<p>' + escapeHtml(order.refund.reason) + '</p><p>Quản lý xác nhận sau khi khách đã nhận tiền.</p>', closeButton);
        return;
      }
      const confirming = order.refund?.status === 'PENDING';
      const guidance = confirming ? (order.paymentMethod === 'CASH' ? 'Trả tiền mặt cho khách trước khi xác nhận.' :
        'Thực hiện hoàn tiền tại ngân hàng và nhập mã giao dịch hoàn.') :
        'Thu lại chip nếu đã giao. Sau khi hủy, đơn rời hàng đợi. Quản lý ghi nhận hoàn tiền sau khi khách nhận tiền.';
      formModal((confirming ? 'Ghi nhận hoàn tiền · ' : 'Hủy đơn · ') + order.orderNumber, 'refundForm',
        `<p class="form-note"><strong>${formatVND(order.total)}</strong> · ${guidance}</p>` +
        (confirming && order.refund.mayReturnStock
          ? '<label class="ops-check form-note"><input type="checkbox" name="returnStock"> Xác nhận chưa pha chế và chưa sử dụng nguyên liệu. Hoàn lại tồn kho.</label>' : '') +
        field('detail', confirming ? 'Mã giao dịch hoặc số phiếu hoàn' : 'Lý do hủy', '', 'required minlength="3" maxlength="160"'),
        async data => {
          if (!window.FnBDB.refundOrder(order.id, data.detail, confirming, Boolean(data.returnStock))) throw new Error('Kiểm tra trạng thái đơn, tồn kho và ca đang mở.');
          await window.FnBSQL.flush();
          openRefunds();
        });
    }

    window.openRefundOrders = openRefunds;

    function bind() {
      applyStoreSettings();
      setSettingsEvents();
      ['deliveryChannel', 'deliveryStatus', 'deliverySearch'].forEach(id => $(id).addEventListener('input', renderDelivery));
      ['catalogSearch', 'catalogStatus'].forEach(id => $(id).addEventListener('input', renderCatalog));
      if (counterChannel) counterChannel.onmessage = renderCounter;
      window.addEventListener('storage', event => { if (event.key === counterStorage) renderCounter(); });
      if (customerParams.get('role') === 'customer' && /^[A-Za-z0-9_-]{20,80}$/.test(customerParams.get('screen') || '')) {
        try { remoteScreen = { id: customerParams.get('screen'), endpoint: baseUrl(window.CafeCloud.endpoint) }; } catch {}
      }
      async function pollCounter() {
        if (remoteScreen && $('view-customer').classList.contains('active')) {
          try {
            const reply = await request('/display/' + remoteScreen.id, {}, { endpoint: remoteScreen.endpoint, key: '' });
            remoteDisplay = reply.display;
            counterConnection = reply.paired ? 'online' : 'unpaired';
          } catch {
            remoteDisplay = null;
            counterConnection = 'offline';
          }
        }
        renderCounter();
        setTimeout(pollCounter, 1500);
      }
      pollCounter();

    }

    return { bind, settings, applyStoreSettings, renderSettings, renderDelivery, renderCatalog, renderPickup, openMembers, openOffers,
      showPayment, clearPendingPayment, counterUrl, renderCounter, renderSelfOrder, customerCanOrder };
  };
})(window);
