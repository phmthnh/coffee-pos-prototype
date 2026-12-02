/**
 * HIGHLANDS / THE COFFEE HOUSE ENTERPRISE POS & ERP (.NET 9 Hybrid Web Prototype)
 * File: e:\Antigravity\web-prototype\app.js
 * Role: Full Interactive Application Controller (4 Roles, Hybrid Touch + F1-F12 Keyboard + Touch/Right-Click Context Menu)
 * Connects window.FnBDB (db-seed.js v3_fixed) with index.html & styles.css
 */

(function () {
  'use strict';

  // ============================================================================
  // 1. UI STATE & CONFIGURATION
  // ============================================================================
  let operations;
  const uiState = {
    activeRole: 'staff',          // 'staff' | 'customer' | 'manager' | 'admin'
    activeStaffTab: 'pos',        // 'pos' | 'tables' | 'kds' | 'zreport'
    activeManagerTab: 'dashboard',// 'dashboard' | 'market-bom' | 'inventory' | 'payroll' | 'pnl'
    activeAdminTab: 'rbac',       // 'rbac' | 'sync' | 'audit' | 'taxconfig'
    selectedCategory: 'ALL',      // 'ALL' | 'COFFEE' | 'TEA' | 'FREEZE' | 'PASTRY'
    qrSelectedCategory: 'ALL',    // 'ALL' | 'COFFEE' | 'TEA' | 'FREEZE' | 'PASTRY'
    searchQuery: '',
    selectedCartUid: null,
    customerTab: 'menu',
    editor: null,
    buzzerNumber: 12,
    pendingPinCallback: null,
    pendingPinReason: '',
    splitSelectedUids: {},
    splitMode: 'ITEMS',           // 'ITEMS' | 'EQUAL'
    splitEqualParts: 2,
    zReportCounts: {
      500000: 0,
      200000: 0,
      100000: 0,
      50000: 0,
      20000: 0,
      10000: 0,
      5000: 0,
      2000: 0,
      1000: 0
    },
    qrCart: [],
    qrTableName: 'Bàn 09',
    qrMember: null,
    lastQrOrder: null,
    qrSubmitting: false
  };

  const CATEGORY_MAP = {
    ALL: null,
    COFFEE: 'coffee',
    TEA: 'tea',
    FREEZE: 'freeze',
    PASTRY: 'bakery'
  };

  const CATEGORY_LABELS = {
    ALL: 'Tất cả', COFFEE: 'Cà phê', TEA: 'Trà', FREEZE: 'Đá xay', PASTRY: 'Bánh'
  };

  const MANAGER_HEADINGS = {
    dashboard: 'Tổng quan bán hàng', catalog: 'Thực đơn & ưu đãi', 'market-bom': 'Giá & định lượng', inventory: 'Kho nguyên liệu',
    payroll: 'Nhân sự', pnl: 'Báo cáo bán hàng'
  };

  const ADMIN_HEADINGS = {
    general: 'Cài đặt chung', rbac: 'Phân quyền thử nghiệm', sync: 'Cơ sở dữ liệu', audit: 'Nhật ký hệ thống', taxconfig: 'Cấu hình mô phỏng'
  };

  // ============================================================================
  // 2. HELPER UTILITIES & TOAST NOTIFICATIONS
  // ============================================================================
  function $(id) {
    return document.getElementById(id);
  }

  function menuPhoto(product, cssClass) {
    const item = typeof product === 'string' ? window.FnBDB.getState().menuItems.find(entry => entry.id === product) : product;
    const fallback = /^MN-(0[1-9]|1[0-9]|2[0-2])$/.test(item?.id)
      ? 'assets/menu/' + item.id.toLowerCase() + '.webp?v=20261202' : '';
    const categoryPhoto = { coffee: '01', tea: '10', freeze: '15', bakery: '21' };
    const backup = fallback || ('assets/menu/mn-' + (categoryPhoto[item?.iconType] || '01') + '.webp?v=20261202');
    return '<img class="' + cssClass + '" src="' + escapeHtml(item?.photoUrl || backup) +
      '" data-fallback="' + escapeHtml(backup) + '" width="256" height="256" alt="" decoding="async" loading="lazy" />';
  }

  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatVND(val) {
    if (window.FnBDB && typeof window.FnBDB.formatVND === 'function') {
      return window.FnBDB.formatVND(val);
    }
    return Math.round(Number(val) || 0).toLocaleString('vi-VN') + 'đ';
  }

  function parsePositiveNumberStrict(rawVal, allowZero) {
    if (rawVal === null || rawVal === undefined) return null;
    const str = String(rawVal).trim();
    if (str === '') return null;
    const num = Number(str);
    if (!Number.isFinite(num)) return null;
    if (allowZero ? num < 0 : num <= 0) return null;
    return num;
  }

  function showToast(title, message, type) {
    const container = $('toastContainer');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = 'toast-item ' + (type || 'info');
    const iconMap = {
      success: '✅',
      warning: '⚠️',
      danger: '🚨',
      info: '💡'
    };
    const ic = iconMap[type] || '💡';

    toast.innerHTML =
      '<div style="display:flex; align-items:flex-start; gap:10px;">' +
        '<span style="font-size:18px; line-height:1.2;">' + ic + '</span>' +
        '<div style="flex:1;">' +
          '<div style="font-weight:800; font-size:13px; margin-bottom:2px;">' + escapeHtml(title) + '</div>' +
          '<div style="font-size:12px; opacity:0.92; line-height:1.4;">' + escapeHtml(message) + '</div>' +
        '</div>' +
      '</div>';

    container.appendChild(toast);
    setTimeout(function () {
      toast.style.opacity = '0';
      toast.style.transform = 'translateX(30px)';
      toast.style.transition = 'all 0.25s ease';
      setTimeout(function () {
        if (toast.parentNode) toast.parentNode.removeChild(toast);
      }, 260);
    }, 3600);
  }

  function openDynamicModal(title, bodyHtml, footerHtml) {
    const t = $('dynamicModalTitle');
    const b = $('dynamicModalBody');
    const f = $('dynamicModalFooter');
    if (t) t.textContent = title || 'THAO TÁC';
    if (b) b.innerHTML = bodyHtml || '';
    if (f) f.innerHTML = footerHtml || '';
    window.openModal('dynamicActionModal');
  }

  // ============================================================================
  // 3. ROLE & SUB-TAB NAVIGATION (WITH RBAC ENFORCEMENT)
  // ============================================================================
  function applyRoleUiSwitch(role) {
    uiState.activeRole = role;
    document.querySelectorAll('.role-tab-btn').forEach(function (btn) {
      const active = btn.dataset.role === role;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', active);
    });
    document.querySelectorAll('.role-view').forEach(function (sec) {
      sec.classList.toggle('active', sec.getAttribute('data-role-view') === role);
    });
    renderAll();
  }

  window.switchRole = function (role) {
    if (!['staff', 'customer', 'manager', 'admin'].includes(role)) return;

    // Enforce RBAC for Manager P&L & System Admin if restricted in RBAC matrix
    if (role === 'manager' && uiState.activeRole !== 'manager') {
      const chk = window.FnBDB.checkPermission('PERM_VIEW_PNL', 'MANAGER');
      if (!chk.allowed) {
        requireManagerPinOrExecute('PERM_VIEW_PNL', 'Truy cập phân hệ Quản lý & Báo cáo Lãi/Lỗ P&L', function () {
          applyRoleUiSwitch('manager');
        }, 'MANAGER');
        return;
      }
    }
    if (role === 'admin' && uiState.activeRole !== 'admin') {
      const chk = window.FnBDB.checkPermission('PERM_SYS_CONFIG', 'ADMIN');
      if (!chk.allowed) {
        requireManagerPinOrExecute('PERM_SYS_CONFIG', 'Truy cập Bảng điều khiển System Admin', function () {
          applyRoleUiSwitch('admin');
        }, 'ADMIN');
        return;
      }
    }

    applyRoleUiSwitch(role);
  };

  window.switchStaffTab = function (tab) {
    uiState.activeStaffTab = tab;
    document.querySelectorAll('[data-staff-tab]').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-staff-tab') === tab);
    });
    ['pos', 'tables', 'kds', 'delivery', 'zreport'].forEach(function (t) {
      const panel = $('staff-panel-' + t);
      if (panel) panel.classList.toggle('active', t === tab);
    });
    renderStaffView();
  };

  window.switchManagerTab = function (tab) {
    if (tab === 'pnl') {
      const chk = window.FnBDB.checkPermission('PERM_VIEW_PNL', 'MANAGER');
      if (!chk.allowed) {
        requireManagerPinOrExecute('PERM_VIEW_PNL', 'Xem Báo cáo Tài chính Lãi/Lỗ P&L', function () {
          activateManagerTabInternal(tab);
        }, 'MANAGER');
        return;
      }
    }
    activateManagerTabInternal(tab);
  };

  function activateManagerTabInternal(tab) {
    uiState.activeManagerTab = tab;
    $('managerPageHeading').textContent = MANAGER_HEADINGS[tab];
    document.querySelectorAll('[data-mgr-tab]').forEach(function (btn) {
      const active = btn.dataset.mgrTab === tab;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', active);
    });
    ['dashboard', 'catalog', 'market-bom', 'inventory', 'payroll', 'pnl'].forEach(function (t) {
      const panel = $('mgr-panel-' + t);
      if (panel) panel.classList.toggle('active', t === tab);
    });
    renderManagerView();
  }

  window.switchAdminTab = function (tab) {
    uiState.activeAdminTab = tab;
    $('adminPageHeading').textContent = ADMIN_HEADINGS[tab];
    document.querySelectorAll('[data-admin-tab]').forEach(function (btn) {
      const active = btn.dataset.adminTab === tab;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', active);
    });
    ['general', 'rbac', 'sync', 'audit', 'taxconfig'].forEach(function (t) {
      const panel = $('admin-panel-' + t);
      if (panel) panel.classList.toggle('active', t === tab);
    });
    renderAdminView();
  };

  // ============================================================================
  // 4. MODAL, THEME, DUAL-WINDOW & FULL 8/8 RBAC PIN VERIFICATION
  // ============================================================================
  window.openModal = function (modalId) {
    const el = $(modalId);
    if (el) el.classList.add('open');
  };

  window.closeModal = function (modalId) {
    operations?.clearPendingPayment(modalId);
    const el = $(modalId);
    if (el) el.classList.remove('open');
  };

  window.toggleTheme = function () {
    const html = document.documentElement;
    const current = html.getAttribute('data-theme') || 'dark';
    const next = current === 'dark' ? 'light' : 'dark';
    html.setAttribute('data-theme', next);
    const label = $('themeIconText');
    if (label) {
      label.textContent = next === 'dark' ? 'Giao diện sáng' : 'Giao diện tối';
    }
  };

  window.openDualWindow = function () {
    window.open(operations.counterUrl(), 'quay-ca-phe-customer');
  };

  window.openGeneralSettings = function () {
    requireManagerPinOrExecute('PERM_SYS_CONFIG', 'Mở cài đặt chung', function () {
      applyRoleUiSwitch('admin');
      window.switchAdminTab('general');
    }, 'ADMIN');
  };

  function requireManagerPinOrExecute(permId, reasonText, actionCallback, roleKeyOverride) {
    const roleKey = roleKeyOverride || 'CASHIER';
    const check = window.FnBDB.checkPermission(permId, roleKey);
    if (check.allowed) {
      actionCallback({ approvedByPin: false });
      return;
    }
    if (!check.requirePin) {
      showToast('Bị từ chối quyền truy cập (RBAC)', 'Vai trò ' + roleKey + ' không được cấp quyền "' + check.permissionName + '".', 'danger');
      return;
    }
    uiState.pendingPinCallback = actionCallback;
    uiState.pendingPinReason = reasonText || ('Chức năng "' + check.permissionName + '" yêu cầu Mã PIN Quản lý');
    const reasonEl = $('pinModalReasonText');
    if (reasonEl) {
      reasonEl.innerHTML = escapeHtml(uiState.pendingPinReason) + '<br/><span style="font-size:11px; color:var(--text-muted);">(Vui lòng nhập Mã PIN Quản lý — Mã PIN kiểm thử mặc định: 1234)</span>';
    }
    const pinInput = $('managerPinInput');
    if (pinInput) {
      pinInput.value = '';
      setTimeout(function () { pinInput.focus(); }, 60);
    }
    window.openModal('managerPinModal');
  }

  window.verifyManagerPinAndExecute = function () {
    const pinInput = $('managerPinInput');
    const entered = pinInput ? pinInput.value.trim() : '';
    const st = window.FnBDB.getState();
    const validPin = (st.taxConfig && st.taxConfig.managerOverridePin) ? String(st.taxConfig.managerOverridePin) : '1234';

    if (!entered || entered !== validPin) {
      showToast('Sai hoặc thiếu Mã PIN Quản lý!', 'Vui lòng nhập đúng Mã PIN Quản lý (Mặc định kiểm thử: 1234).', 'danger');
      if (pinInput) { pinInput.value = ''; pinInput.focus(); }
      return;
    }
    window.closeModal('managerPinModal');
    const cb = uiState.pendingPinCallback;
    uiState.pendingPinCallback = null;
    if (typeof cb === 'function') {
      cb({ approvedByPin: true, actor: 'Nhân viên (Duyệt PIN Quản lý #1234)' });
    }
  };

  // ============================================================================
  // 5. TOP NAVBAR & GLOBAL BADGES RENDERING
  // ============================================================================
  function renderTopBar() {
    const st = window.FnBDB.getState();
    $('parkedCountText').textContent = String(st.heldOrders.length);
    $('kdsPendingTabBadge').textContent = st.kdsTickets.length + ' đơn chờ';
    const occupied = st.tables.filter(table => table.status === 'OCCUPIED').length;
    $('occupiedTableCountBadge').textContent = occupied + '/' + st.tables.length + ' bàn';
  }

  function renderStaffView() {
    renderPosCategoriesAndMenu();
    renderPosActiveCart();
    renderFloorPlanTables();
    renderKdsWorkspace();
    renderZReportPanel();
    operations.renderDelivery();
  }

  window.filterCategory = function (catCode) {
    uiState.selectedCategory = catCode || 'ALL';
    renderPosCategoriesAndMenu();
  };

  window.setOrderChannel = function (channelCode) {
    window.FnBDB.setCartMeta({ channel: channelCode });
    const chLabels = {
      DINE_IN: 'Tại Quán (Dine-in)',
      TAKEAWAY: 'Mang Đi (Cộng Bao Bì BOM)',
      GRABFOOD: 'GrabFood (Chiết khấu 22%)',
      SHOPEEFOOD: 'ShopeeFood (Chiết khấu 20%)'
    };
    showToast('Đã chuyển kênh bán hàng (F3)', 'Kênh hiện tại: ' + (chLabels[channelCode] || channelCode) + ' — Tự động cập nhật định lượng bao bì BOM!', 'info');
  };

  window.cycleBuzzerNumber = function () {
    uiState.buzzerNumber = (uiState.buzzerNumber % 30) + 1;
    window.FnBDB.setCartMeta({ buzzerNumber: uiState.buzzerNumber });
    showToast('Đã đổi Số thẻ rung (Buzzer)', 'Thẻ rung báo khách hiện tại: #' + String(uiState.buzzerNumber).padStart(2, '0') + ' (đã gắn vào đơn)', 'info');
  };

  function renderPosCategoriesAndMenu() {
    const st = window.FnBDB.getState();
    const activeChannel = (st.activeCart && st.activeCart.channel) ? st.activeCart.channel : 'DINE_IN';
    const enrichedMenu = st.menuItems.filter(item => !item.archived);

    const counts = { ALL: enrichedMenu.length, COFFEE: 0, TEA: 0, FREEZE: 0, PASTRY: 0 };
    enrichedMenu.forEach(function (m) {
      if (m.iconType === 'coffee') counts.COFFEE++;
      else if (m.iconType === 'tea') counts.TEA++;
      else if (m.iconType === 'freeze') counts.FREEZE++;
      else if (m.iconType === 'bakery') counts.PASTRY++;
    });

    document.querySelectorAll('#posCategoriesList .cat-touch-btn').forEach(function (btn) {
      const cat = btn.getAttribute('data-category');
      const countSpan = btn.querySelector('.cat-count');
      if (countSpan && counts[cat] !== undefined) {
        countSpan.textContent = String(counts[cat]);
      }
      const active = cat === uiState.selectedCategory;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', active);
    });

    document.querySelectorAll('#posChannelGroup .channel-pill-btn').forEach(function (btn) {
      const active = btn.dataset.channel === activeChannel;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', active);
    });

    const targetIconType = CATEGORY_MAP[uiState.selectedCategory];
    const q = (uiState.searchQuery || '').trim().toLowerCase();

    const filtered = enrichedMenu.filter(function (item) {
      if (targetIconType && item.iconType !== targetIconType) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.sku.toLowerCase().includes(q) ||
        (item.shortcut && item.shortcut.toLowerCase().includes(q)) ||
        (item.category && item.category.toLowerCase().includes(q))
      );
    });

    const grid = $('posMenuGrid');
    if (!grid) return;

    if (!filtered.length) {
      grid.innerHTML =
        '<div style="grid-column:1/-1; padding:36px; text-align:center; color:var(--text-secondary);">' +
          '<div style="font-size:28px; margin-bottom:8px;">🔍</div>' +
          '<div style="font-weight:700;">Không tìm thấy món phù hợp với từ khóa "' + escapeHtml(uiState.searchQuery) + '"</div>' +
          '<div style="font-size:12px; margin-top:4px;">Thử gõ mã tắt như <code>psd</code>, <code>tsv</code>, <code>tdcs</code>, <code>ftx</code>, <code>bmq</code> hoặc bấm Esc để xóa lọc.</div>' +
        '</div>';
      return;
    }

    grid.innerHTML = filtered.map(function (item) {
      const price = Math.min(...Object.values(item.prices));
      return `
        <article class="product-touch-card${item.isOutOfStock ? ' sold-out' : ''}"
          data-product-id="${escapeHtml(item.id)}" oncontextmenu="window.onProductCardContextMenu(event, '${item.id}')">
          <button type="button" class="product-select" onclick="window.quickAddProduct('${item.id}', 'M')" ${item.isOutOfStock ? 'disabled' : ''}>
            <span class="product-media">${menuPhoto(item, 'menu-photo')}</span>
            <span class="product-copy">
              <span class="product-title">${escapeHtml(item.name)}</span>
              <span class="product-price-range">${item.isOutOfStock ? 'Hết hàng' : (item.iconType === 'bakery' ? '' : 'Từ ') + formatVND(price)}</span>
            </span>
            <span class="product-add" aria-hidden="true">+</span>
          </button>
          <button type="button" class="product-actions" aria-label="Thao tác món ${escapeHtml(item.name)}"
            onclick="window.openTouchContextMenuForButton(event, 'PRODUCT', '${item.id}')">⋯</button>
        </article>`;
    }).join('');
  }

  function showItemEditor(itemId, options = {}) {
    const st = window.FnBDB.getState();
    const product = st.menuItems.find(item => item.id === itemId);
    if (!product || product.archived || product.isOutOfStock) {
      showToast('Món đang hết hàng', 'Chọn món khác hoặc kiểm tra lại tình trạng bán.', 'warning');
      return;
    }
    const current = options.line || {};
    const drink = product.iconType !== 'bakery';
    const checked = (value, currentValue) => value === currentValue ? ' checked' : '';
    const radioGroup = (title, name, entries, selected) => `
      <fieldset><legend>${title}</legend><div class="editor-choices">
        ${entries.map(entry => `<label><input type="radio" name="${name}" value="${entry.code}"${checked(entry.code, selected)} />
          <span>${escapeHtml(entry.label)}${entry.detail ? `<small>${escapeHtml(entry.detail)}</small>` : ''}</span></label>`).join('')}
      </div></fieldset>`;
    const size = current.size || options.size || 'M';
    const sizes = st.modifiers.sizes.map(entry => ({
      code: entry.code, label: entry.code + ' · ' + entry.volumeMl + ' ml', detail: formatVND(product.prices[entry.code])
    }));
    const selectedToppings = new Set((current.toppings || []).map(topping => topping.id));
    $('itemEditorTitle').textContent = product.name;
    $('itemEditorMode').textContent = options.line ? 'Chỉnh món' : 'Tùy chỉnh món';
    $('itemEditorOptions').innerHTML = `
      ${drink ? radioGroup('Cỡ ly', 'size', sizes, size) : ''}
      ${drink ? radioGroup('Lượng đường', 'sugar', st.modifiers.sugarLevels.map(entry => ({ code: entry.code, label: entry.code + '%' })), current.sugar || '100') : ''}
      ${drink ? radioGroup('Lượng đá', 'ice', st.modifiers.iceLevels, current.ice || 'NORMAL') : ''}
      ${drink ? `<fieldset><legend>Topping</legend><div class="editor-toppings">
        ${st.modifiers.toppings.map(topping => `<label><input type="checkbox" name="topping" value="${topping.id}"${selectedToppings.has(topping.id) ? ' checked' : ''} />
          <span>${escapeHtml(topping.name)}</span><small>+${formatVND(topping.price)}</small></label>`).join('')}
      </div></fieldset>` : ''}
      <div class="editor-fields">
        <label>Số lượng<input name="quantity" type="number" required min="1" max="${Math.max(999, current.qty || 1)}" value="${current.qty || 1}" /></label>
        ${options.customer ? '' : `<label>Hình thức cho cả đơn
          <select name="channel">${st.modifiers.channels.map(entry => `<option value="${entry.code}"${entry.code === st.activeCart.channel ? ' selected' : ''}>${escapeHtml(entry.label.split(' (')[0])}</option>`).join('')}</select>
        </label>`}
      </div>
      <label class="editor-note">Ghi chú pha chế<textarea name="note" maxlength="250" rows="2" placeholder="Ví dụ: để đá riêng">${escapeHtml(current.note || '')}</textarea></label>`;
    uiState.editor = { product, ...options };
    updateItemEditorTotal();
    $('itemEditor').showModal();
  }

  function readItemEditor() {
    const data = new FormData($('itemEditorForm'));
    const toppingIds = new Set(data.getAll('topping'));
    const toppings = window.FnBDB.getState().modifiers.toppings.filter(topping => toppingIds.has(topping.id));
    return {
      size: data.get('size') || 'M', sugar: data.get('sugar') || '100', ice: data.get('ice') || 'NORMAL',
      qty: Number(data.get('quantity')), toppings, note: data.get('note').trim(), channel: data.get('channel')
    };
  }

  function updateItemEditorTotal() {
    const { product, line } = uiState.editor;
    const selection = readItemEditor();
    const price = line?.isComplimentary ? 0
      : product.prices[selection.size] + selection.toppings.reduce((sum, topping) => sum + topping.price, 0);
    $('itemEditorSubmit').textContent = (line ? 'Lưu thay đổi' : 'Thêm vào đơn') + ' · ' + formatVND(price * selection.qty);
  }

  function bindItemEditor() {
    const editor = $('itemEditor');
    const form = $('itemEditorForm');
    $('itemEditorClose').onclick = $('itemEditorCancel').onclick = () => editor.close();
    editor.addEventListener('click', event => { if (event.target === editor) editor.close(); });
    form.addEventListener('input', updateItemEditorTotal);
    form.addEventListener('submit', function (event) {
      event.preventDefault();
      const { product, line, customer, qrIndex } = uiState.editor;
      const { channel, ...selection } = readItemEditor();
      if (customer) {
        if (line) uiState.qrCart[qrIndex] = { ...line, ...selection };
        else window.addQrMobileItem(product.id, selection.size, selection);
        renderCustomerView();
      } else if (line) {
        window.FnBDB.updateCartItem(line.uid, selection, channel);
      } else {
        window.FnBDB.addToCart(product.id, selection, channel);
      }
      editor.close();
      if (customer && line) window.openQrCartReviewModal();
    });
  }

  window.quickAddProduct = function (itemId, sizeCode) {
    requireManagerPinOrExecute('PERM_POS_SELL', 'Thêm món vào đơn', function () {
      showItemEditor(itemId, { size: sizeCode });
    }, 'CASHIER');
  };

  function itemModifiers(item) {
    const st = window.FnBDB.getState();
    const bakery = st.menuItems.find(product => product.id === item.itemId)?.iconType === 'bakery';
    const ice = st.modifiers.iceLevels.find(entry => entry.code === item.ice)?.label || item.ice;
    return [
      ...(bakery ? [] : [item.size, item.sugar + '% đường', ice]),
      ...(item.toppings || []).map(topping => topping.name || topping),
      item.note
    ].filter(Boolean).join(' · ');
  }

  function renderPosActiveCart() {
    const st = window.FnBDB.getState();
    const summary = window.FnBDB.getActiveCartSummary();
    const cart = summary.cart;

    if (cart.items.length && (!uiState.selectedCartUid || !cart.items.some(function (i) { return i.uid === uiState.selectedCartUid; }))) {
      uiState.selectedCartUid = cart.items[cart.items.length - 1].uid;
    }

    const orderCodeEl = $('currentOrderCode');
    if (orderCodeEl) orderCodeEl.textContent = cart.orderNumber || '#093';

    const tblText = $('selectedTableText');
    if (tblText) tblText.textContent = cart.channel === 'DINE_IN' ? cart.tableName || 'Tại quầy' : 'Không dùng bàn';

    const buzzerEl = $('selectedBuzzerText');
    const activeBuzzer = cart.buzzerNumber || uiState.buzzerNumber;
    if (buzzerEl) buzzerEl.textContent = String(activeBuzzer).padStart(2, '0');

    // Member Loyalty Bar
    const memNameEl = $('activeMemberName');
    const memTierEl = $('activeMemberTier');
    if (cart.sharedMember) {
      memNameEl.textContent = 'Khách VIP';
      memTierEl.textContent = cart.sharedMember.tier + ' · Ưu đãi ' + cart.sharedMember.discountPct + '%';
    } else if (cart.customerId) {
      const mem = st.loyaltyMembers.find(function (m) { return m.id === cart.customerId; });
      if (mem) {
        if (memNameEl) memNameEl.textContent = mem.name + ' (' + mem.phone + ')';
        if (memTierEl) {
          memTierEl.textContent = 'Hạng ' + mem.tier + ' ★ • ' + mem.points.toLocaleString('vi-VN') + ' Beans • Ưu đãi -' + mem.discountPct + '% (' + formatVND(summary.memberDiscount) + ')' +
            (cart.voucherCode ? ' + Voucher ' + cart.voucherCode : '');
        }
      }
    } else {
      if (memNameEl) memNameEl.textContent = 'Thêm khách thành viên';
      if (memTierEl) memTierEl.textContent = cart.voucherCode ? ('Đã áp mã Voucher: ' + cart.voucherCode) : '';
    }

    const listEl = $('posCartItemsList');
    listEl.innerHTML = cart.items.map(function (item) {
      return `<div class="cart-item-card" oncontextmenu="window.onCartItemContextMenu(event, '${item.uid}')">
        <div class="cart-item-main">
          <button type="button" class="cart-edit" onclick="window.selectCartItem('${item.uid}')">
            ${menuPhoto(item.itemId, 'order-photo')}
            <span class="order-item-copy"><strong>${escapeHtml(item.name)}</strong>
            <span>${escapeHtml(itemModifiers(item))}</span></span>
          </button>
          <div class="cart-qty-controls">
            <button type="button" class="qty-touch-btn" aria-label="Giảm số lượng" onclick="window.adjustCartItemQty('${item.uid}', -1)">−</button>
            <span class="qty-num">${item.qty}</span>
            <button type="button" class="qty-touch-btn" aria-label="Tăng số lượng" onclick="window.adjustCartItemQty('${item.uid}', 1)">+</button>
          </div>
          <div class="cart-item-price">${formatVND(item.lineTotal)}</div>
          <button type="button" class="qty-touch-btn" aria-label="Thao tác món" onclick="window.openTouchContextMenuForButton(event, 'CART', '${item.uid}')">⋯</button>
        </div>
      </div>`;
    }).join('') || '<div class="cart-empty"><strong>Chưa có món</strong><span>Chọn món từ thực đơn để tạo đơn.</span></div>';

    // Smart Cash Denominations
    const totalPay = summary.grandTotalPayable;
    const denomRow = $('smartCashDenominations');
    if (denomRow) {
      const suggestions = [
        { label: formatVND(totalPay) + ' (Đủ)', val: totalPay },
        { label: '100.000đ', val: 100000 },
        { label: '200.000đ', val: 200000 },
        { label: '500.000đ', val: 500000 }
      ];
      denomRow.innerHTML = suggestions.filter(entry => totalPay > 0 && entry.val >= totalPay).map(function (s) {
        return '<button type="button" class="cash-denom-btn" onclick="window.quickCashCheckout(' + s.val + ')">' + escapeHtml(s.label) + '</button>';
      }).join('');
    }

    // Totals Box
    if ($('cartTotalQty')) $('cartTotalQty').textContent = String(summary.totalQty);
    if ($('cartSubtotalText')) $('cartSubtotalText').textContent = formatVND(summary.subtotal);
    if ($('cartDiscountText')) $('cartDiscountText').textContent = '-' + formatVND(summary.totalDiscount);
    if ($('cartVatRateLabel')) {
      $('cartVatRateLabel').textContent = summary.vatRatePct + '% ' + (st.taxConfig.vatPriceMode === 'INCLUSIVE' ? 'đã gồm trong giá' : 'cộng thêm');
    }
    if ($('cartTaxAmountText')) $('cartTaxAmountText').textContent = formatVND(summary.vatAmount);
    if ($('cartGrandTotalText')) $('cartGrandTotalText').textContent = formatVND(summary.grandTotalPayable);
  }

  window.selectCartItem = function (uid) {
    uiState.selectedCartUid = uid;
    const line = window.FnBDB.getState().activeCart.items.find(item => item.uid === uid);
    if (line) showItemEditor(line.itemId, { line });
  };

  window.adjustCartItemQty = function (uid, delta) {
    const st = window.FnBDB.getState();
    const item = st.activeCart.items.find(function (i) { return i.uid === uid; });
    if (!item) return;
    if (item.qty + delta <= 0) {
      window.requestRemoveCartItem(uid);
      return;
    }
    window.FnBDB.updateCartItem(uid, { qty: item.qty + delta });
  };

  window.changeCartItemSize = function (uid, sizeCode) {
    window.FnBDB.updateCartItem(uid, { size: sizeCode });
  };

  window.requestRemoveCartItem = function (uid) {
    const st = window.FnBDB.getState();
    const target = st.activeCart.items.find(function (i) { return i.uid === uid; });
    if (!target) return;

    requireManagerPinOrExecute(
      'PERM_VOID_ITEM',
      'Xóa / Hủy món "' + target.name + ' (Size ' + target.size + ')" khỏi hóa đơn đang mở',
      function (actorInfo) {
        window.FnBDB.removeCartItem(uid, actorInfo);
        showToast('Đã xóa món khỏi giỏ hàng', 'Đã xóa "' + target.name + '"' + (actorInfo.approvedByPin ? ' (Đã ghi nhận Audit Log duyệt PIN Quản lý)' : ''), 'warning');
      },
      'CASHIER'
    );
  };

  window.openMemberLookupModal = () => operations.openMembers();
  window.openVoucherModal = () => operations.openOffers();

  // ============================================================================
  // SPLIT BILL (F7) - FIXED CRIT-04: EXACT LINE TOTAL + REAL CHECKOUT + EQUAL SPLIT
  // ============================================================================
  window.openSplitBillModal = function () {
    const summary = window.FnBDB.getActiveCartSummary();
    if (!summary.cart.items.length) {
      showToast('Giỏ hàng trống', 'Vui lòng thêm món trước khi tách hóa đơn (F7).', 'warning');
      return;
    }
    uiState.splitMode = 'ITEMS';
    uiState.splitEqualParts = 2;
    uiState.splitSelectedUids = {};
    summary.cart.items.forEach(function (ci, i) {
      if (i === 0) uiState.splitSelectedUids[ci.uid] = true;
    });
    renderSplitBillModalContent();
    window.openModal('splitBillModal');
  };

  window.setSplitMode = function (mode) {
    uiState.splitMode = mode === 'EQUAL' ? 'EQUAL' : 'ITEMS';
    renderSplitBillModalContent();
  };

  window.setSplitEqualParts = function (delta) {
    uiState.splitEqualParts = Math.max(2, Math.min(10, (uiState.splitEqualParts || 2) + delta));
    renderSplitBillModalContent();
  };

  function renderSplitBillModalContent() {
    const summary = window.FnBDB.getActiveCartSummary();
    const body = $('splitBillModalBody');
    if (!body) return;

    const modeTabs =
      '<div style="display:flex; gap:8px; margin-bottom:4px;">' +
        '<button type="button" class="btn-touch ' + (uiState.splitMode === 'ITEMS' ? 'btn-primary' : 'btn-outline') + '" style="flex:1; min-height:38px; font-size:12px;" onclick="window.setSplitMode(\'ITEMS\')">🧾 Tách Theo Món Đã Chọn</button>' +
        '<button type="button" class="btn-touch ' + (uiState.splitMode === 'EQUAL' ? 'btn-primary' : 'btn-outline') + '" style="flex:1; min-height:38px; font-size:12px;" onclick="window.setSplitMode(\'EQUAL\')">👥 Chia Đều Theo Đầu Người</button>' +
      '</div>';

    if (uiState.splitMode === 'EQUAL') {
      const n = uiState.splitEqualParts || 2;
      const perPerson = Math.floor(summary.grandTotalPayable / n);
      const remainder = summary.grandTotalPayable % n;
      const shares = remainder
        ? (n - remainder) + ' × ' + formatVND(perPerson) + ' · ' + remainder + ' × ' + formatVND(perPerson + 1)
        : n + ' × ' + formatVND(perPerson);
      body.innerHTML =
        '<div style="display:flex; flex-direction:column; gap:12px;">' +
          modeTabs +
          '<div style="padding:12px; border-radius:8px; background:var(--bg-surface-2); display:flex; justify-content:space-between; align-items:center;">' +
            '<span>Tổng bill gốc <strong>' + escapeHtml(summary.cart.orderNumber) + '</strong>:</span>' +
            '<strong class="mono" style="font-size:16px;">' + formatVND(summary.grandTotalPayable) + '</strong>' +
          '</div>' +
          '<div style="display:flex; justify-content:space-between; align-items:center; padding:12px; border-radius:8px; background:var(--bg-surface-3);">' +
            '<span style="font-weight:700;">Số khách chia đều hóa đơn:</span>' +
            '<div style="display:flex; align-items:center; gap:10px;">' +
              '<button type="button" class="qty-touch-btn" onclick="window.setSplitEqualParts(-1)">−</button>' +
              '<strong class="mono" style="font-size:18px;">' + n + ' người</strong>' +
              '<button type="button" class="qty-touch-btn" onclick="window.setSplitEqualParts(1)">+</button>' +
            '</div>' +
          '</div>' +
          '<div style="padding:14px; border-radius:8px; background:var(--brand-accent-light); border:1px solid var(--brand-accent); display:flex; justify-content:space-between; align-items:center;">' +
            '<span style="font-weight:700;">Số tiền mỗi phần</span>' +
            '<span class="mono" style="font-weight:800; font-size:20px; color:var(--brand-accent);">' + shares + '</span>' +
          '</div>' +
          '<div style="font-size:12px; color:var(--text-secondary);">Xác nhận sẽ hoàn tất thanh toán toàn bộ đơn gốc (' + formatVND(summary.grandTotalPayable) + '), in phiếu chia ' + n + ' phần, trừ kho BOM và đẩy xuống KDS!</div>' +
        '</div>';
      return;
    }

    // ITEMS mode: Build temporary summary for selected items using FnBDB.computeCartSummary
    const selectedItems = summary.cart.items.filter(function (ci) { return Boolean(uiState.splitSelectedUids[ci.uid]); });
    const subSummary = window.FnBDB.computeCartSummary({
      channel: summary.cart.channel,
      customerId: summary.cart.customerId,
      sharedMember: summary.cart.sharedMember,
      voucherCode: '',
      items: selectedItems
    });

    const rowsHtml = summary.cart.items.map(function (ci) {
      const checked = Boolean(uiState.splitSelectedUids[ci.uid]);
      const tops = (ci.toppings || []).map(function (t) { return '+' + t.name; }).join(', ');
      return (
        '<label style="display:flex; align-items:center; justify-content:space-between; padding:10px 12px; border-radius:8px; background:var(--bg-surface-2); border:1px solid ' + (checked ? 'var(--brand-accent)' : 'var(--border-subtle)') + '; cursor:pointer;">' +
          '<div style="display:flex; align-items:center; gap:10px;">' +
            '<input type="checkbox" ' + (checked ? 'checked' : '') + ' onchange="window.toggleSplitItemSelection(\'' + ci.uid + '\')" style="width:18px; height:18px;" />' +
            '<div>' +
              '<div style="font-weight:700; font-size:13px;">' + escapeHtml(ci.name) + ' (Size ' + escapeHtml(ci.size) + ') x' + ci.qty + (ci.isComplimentary ? ' [TẶNG 0đ]' : '') + '</div>' +
              '<div style="font-size:11px; color:var(--text-secondary);">' + ci.sugar + '% Đường • ' + escapeHtml(ci.ice) + (tops ? ' • ' + escapeHtml(tops) : '') + '</div>' +
            '</div>' +
          '</div>' +
          '<span class="mono" style="font-weight:800;">' + formatVND(ci.lineTotal) + '</span>' +
        '</label>'
      );
    }).join('');

    body.innerHTML =
      '<div style="display:flex; flex-direction:column; gap:12px;">' +
        modeTabs +
        '<div style="display:flex; justify-content:space-between; align-items:center; padding:10px 12px; border-radius:8px; background:var(--bg-surface-3);">' +
          '<span>Tổng đơn gốc <strong>' + escapeHtml(summary.cart.orderNumber) + '</strong>: <strong class="mono">' + formatVND(summary.grandTotalPayable) + '</strong></span>' +
          '<span class="status-pill info">Đã chọn ' + selectedItems.length + '/' + summary.cart.items.length + ' dòng</span>' +
        '</div>' +
        '<div style="font-size:12px; font-weight:700; color:var(--text-secondary);">Chọn các món muốn tách sang Hóa đơn phụ để thanh toán trước:</div>' +
        '<div style="display:flex; flex-direction:column; gap:8px;">' + rowsHtml + '</div>' +
        '<div style="padding:12px; border-radius:8px; background:var(--brand-accent-light); border:1px solid var(--brand-accent); display:flex; justify-content:space-between; align-items:center;">' +
          '<div>' +
            '<div style="font-weight:700;">TỔNG TIỀN BILL TÁCH PHỤ (ĐÃ GỒM TOPPING &amp; ƯU ĐÃI):</div>' +
            '<div style="font-size:11px; color:var(--text-secondary);">Tạm tính: ' + formatVND(subSummary.subtotal) + ' | Giảm thành viên: -' + formatVND(subSummary.totalDiscount) + ' | Giá vốn BOM: ' + formatVND(subSummary.totalMarketCogs) + '</div>' +
          '</div>' +
          '<span class="mono" style="font-weight:800; font-size:18px; color:var(--brand-accent);">' + formatVND(subSummary.grandTotalPayable) + '</span>' +
        '</div>' +
      '</div>';
  }

  window.toggleSplitItemSelection = function (uid) {
    uiState.splitSelectedUids[uid] = !uiState.splitSelectedUids[uid];
    renderSplitBillModalContent();
  };

  window.confirmSplitBillAction = async function () {
    const st = window.FnBDB.getState();

    if (uiState.splitMode === 'EQUAL') {
      window.closeModal('splitBillModal');
      const summary = window.FnBDB.getActiveCartSummary();
      window.processPayment('CASH', summary.grandTotalPayable, 0);
      return;
    }

    const selectedUids = Object.keys(uiState.splitSelectedUids).filter(function (k) { return uiState.splitSelectedUids[k]; });
    if (!selectedUids.length) {
      showToast('Chưa chọn món cần tách', 'Vui lòng tích chọn ít nhất 1 món để tách bill.', 'warning');
      return;
    }
    if (selectedUids.length === st.activeCart.items.length) {
      window.closeModal('splitBillModal');
      window.processPayment('CASH');
      return;
    }

    const splitItems = st.activeCart.items
      .filter(function (ci) { return selectedUids.includes(ci.uid); })
      .map(function (ci) { return JSON.parse(JSON.stringify(ci)); });

    // Checkout sub-bill cleanly via checkoutCustomOrder (CRIT-04 fix: records order, depletes BOM, pushes KDS, updates Z-Report & P&L!)
    const completedSub = window.FnBDB.checkoutCustomOrder({
      channel: st.activeCart.channel,
      tableId: st.activeCart.tableId,
      tableName: (st.activeCart.tableName || 'Tại quầy') + ' (Tách Bill)',
      customerId: st.activeCart.customerId,
      customerName: st.activeCart.customerName,
      customerPhone: st.activeCart.customerPhone,
      sharedMember: st.activeCart.sharedMember,
      voucherCode: '',
      items: splitItems
    }, {
      paymentMethod: 'CASH',
      source: 'Thu ngân (Tách Bill F7)',
      skipTableUpdate: true,
      auditAction: 'SPLIT_BILL_CHECKOUT'
    });

    if (!completedSub) return confirmStoredOrder(null);

    // Remove only the split items from original cart
    st.activeCart.items = st.activeCart.items.filter(function (ci) { return !selectedUids.includes(ci.uid); });
    window.FnBDB.setCartMeta({});
    if (!await confirmStoredOrder(completedSub)) return;

    window.closeModal('splitBillModal');
    showReceiptPreviewModal(completedSub, completedSub.total, 0);
    showToast(
      'Đã tách & thanh toán Bill phụ ' + completedSub.orderNumber + '!',
      'Đã thu ' + formatVND(completedSub.total) + ' (gồm Topping), cộng quỹ Z-Report, trừ kho BOM và đẩy KDS. Các món còn lại vẫn giữ trong đơn gốc.',
      'success'
    );
    renderAll();
  };

  // ============================================================================
  // HOLD / PARK ORDER (F8) - FIXED CRIT-05: NON-DESTRUCTIVE + SELECTABLE MODAL
  // ============================================================================
  window.holdCurrentOrder = function () {
    const st = window.FnBDB.getState();
    if (!st.activeCart.items.length) {
      window.openParkedOrdersModal();
      return;
    }
    const copy = JSON.parse(JSON.stringify(st.activeCart));
    copy.parkedAt = new Date().toLocaleTimeString('vi-VN');
    st.heldOrders = st.heldOrders || [];
    st.heldOrders.unshift(copy);
    window.FnBDB.clearCart();
    showToast('Đã lưu tạm đơn hàng (F8)', 'Đơn ' + copy.orderNumber + ' (' + copy.items.length + ' món) đã được giữ trong danh sách Đơn lưu tạm.', 'info');
    renderAll();
  };

  window.openParkedOrdersModal = function () {
    const st = window.FnBDB.getState();
    st.heldOrders = st.heldOrders || [];
    if (!st.heldOrders.length) {
      showToast('Không có đơn lưu tạm', 'Bấm nút "Lưu tạm (F8)" khi có món trong giỏ để giữ đơn cho khách chờ bạn.', 'info');
      return;
    }

    const listHtml = st.heldOrders.map(function (ho, idx) {
      const calc = window.FnBDB.computeCartSummary(ho);
      const itemsDesc = (ho.items || []).map(function (it) { return it.qty + 'x ' + it.name + ' (' + it.size + ')'; }).join(', ');
      return (
        '<div style="display:flex; justify-content:space-between; align-items:center; padding:12px; border-radius:10px; background:var(--bg-surface-2); border:1px solid var(--border-subtle); gap:12px;">' +
          '<div style="flex:1;">' +
            '<div style="font-weight:800; font-size:14px;">📌 ' + escapeHtml(ho.orderNumber || ('#HOLD-' + (idx + 1))) + ' • ' + escapeHtml(ho.tableName || 'Tại quầy') + ' <span style="font-size:11px; color:var(--text-muted);">(Lưu lúc ' + escapeHtml(ho.parkedAt || 'vừa xong') + ')</span></div>' +
            '<div style="font-size:12px; color:var(--text-secondary); margin-top:2px;">' + escapeHtml(itemsDesc) + '</div>' +
          '</div>' +
          '<div style="text-align:right; display:flex; align-items:center; gap:8px;">' +
            '<span class="mono" style="font-weight:800; color:var(--brand-accent);">' + formatVND(calc.grandTotalPayable) + '</span>' +
            '<button type="button" class="btn-touch btn-primary" style="min-height:36px; padding:0 12px; font-size:12px;" onclick="window.restoreHeldOrderByIndex(' + idx + ')">Khôi phục</button>' +
            '<button type="button" class="qty-touch-btn" style="color:var(--status-danger);" onclick="window.deleteHeldOrderByIndex(' + idx + ')" title="Xóa đơn lưu tạm">✕</button>' +
          '</div>' +
        '</div>'
      );
    }).join('');

    const warningNote = st.activeCart.items.length > 0
      ? '<div style="padding:10px 12px; border-radius:8px; background:rgba(245,158,11,0.14); border:1px solid var(--status-warning); font-size:12px;">⚠️ Giỏ hàng hiện tại đang có <strong>' + st.activeCart.items.length + ' dòng món</strong>. Khi khôi phục đơn lưu tạm, hệ thống sẽ <strong>tự động cất giỏ hiện tại vào Đơn Lưu Tạm</strong> để không mất dữ liệu!</div>'
      : '';

    openDynamicModal(
      '📌 DANH SÁCH ĐƠN HÀNG ĐANG LƯU TẠM (HOLD ORDERS - F8)',
      '<div style="display:flex; flex-direction:column; gap:10px;">' + warningNote + listHtml + '</div>',
      '<button type="button" class="btn-touch btn-outline" onclick="window.closeModal(\'dynamicActionModal\')">Đóng</button>'
    );
  };

  window.restoreHeldOrderByIndex = function (idx) {
    const st = window.FnBDB.getState();
    if (!st.heldOrders || !st.heldOrders[idx]) return;

    const restored = st.heldOrders.splice(idx, 1)[0];

    // Park activeCart automatically if it currently has items (Fixes CRIT-05 data loss!)
    if (st.activeCart && st.activeCart.items && st.activeCart.items.length > 0) {
      const currentCopy = JSON.parse(JSON.stringify(st.activeCart));
      currentCopy.parkedAt = new Date().toLocaleTimeString('vi-VN');
      st.heldOrders.unshift(currentCopy);
    }

    window.FnBDB.setCartMeta(restored);
    window.closeModal('dynamicActionModal');
    showToast('Đã khôi phục đơn ' + (restored.orderNumber || ''), 'Đơn lưu tạm đã được đưa vào giỏ hàng POS.', 'success');
    renderAll();
  };

  window.deleteHeldOrderByIndex = function (idx) {
    const st = window.FnBDB.getState();
    if (!st.heldOrders || !st.heldOrders[idx]) return;
    requireManagerPinOrExecute('PERM_VOID_ITEM', 'Xóa đơn lưu tạm khỏi hàng chờ F8', function () {
      st.heldOrders.splice(idx, 1);
      window.FnBDB.setCartMeta({});
      if (st.heldOrders.length > 0) {
        window.openParkedOrdersModal();
      } else {
        window.closeModal('dynamicActionModal');
      }
      showToast('Đã xóa đơn lưu tạm', 'Danh sách đơn lưu tạm đã được cập nhật.', 'warning');
    }, 'CASHIER');
  };

  window.clearCurrentCart = function () {
    const st = window.FnBDB.getState();
    if (!st.activeCart.items.length) return;
    requireManagerPinOrExecute('PERM_VOID_ITEM', 'Hủy toàn bộ các món đang chọn trong giỏ hàng hiện tại', function () {
      window.FnBDB.clearCart();
      showToast('Đã làm mới giỏ hàng', 'Giỏ hàng đã được xóa trắng để phục vụ khách tiếp theo.', 'info');
    }, 'CASHIER');
  };

  // ============================================================================
  // CHECKOUT & THERMAL RECEIPT MODAL (F9 & F10)
  // ============================================================================
  window.quickCashCheckout = function (cashGiven) {
    requireManagerPinOrExecute('PERM_POS_SELL', 'Thanh toán đơn hàng tại quầy POS', function () {
      const summary = window.FnBDB.getActiveCartSummary();
      if (!summary.cart.items.length) {
        showToast('Giỏ hàng trống!', 'Vui lòng chọn ít nhất 1 món trước khi thanh toán.', 'warning');
        return;
      }
      const paid = cashGiven === 'EXACT' ? summary.grandTotalPayable : Number(cashGiven) || summary.grandTotalPayable;
      if (paid < summary.grandTotalPayable) {
        showToast('Tiền khách đưa chưa đủ', 'Số cần thu ' + formatVND(summary.grandTotalPayable), 'warning');
        return;
      }
      const change = Math.max(0, paid - summary.grandTotalPayable);
      window.processPayment('CASH', paid, change);
    }, 'CASHIER');
  };

  async function confirmStoredOrder(order) {
    if (!order) {
      showToast('Chưa ghi được đơn', window.FnBDB.getLastOrderError() || 'Kiểm tra lại giỏ hàng.', 'warning');
      return false;
    }
    try {
      await window.FnBSQL.flush();
      operations.syncCredits();
      return true;
    } catch {
      return false;
    }
  }

  async function completePayment(method, cashGiven, changeAmount) {
    const completed = window.FnBDB.checkoutActiveCart({
      paymentMethod: method, source: 'POS Thu Ngân', buzzerNumber: uiState.buzzerNumber
    });
    if (!await confirmStoredOrder(completed)) return null;
    const given = cashGiven ?? completed.total;
    const change = changeAmount ?? Math.max(0, given - completed.total);
    showReceiptPreviewModal(completed, given, change);
    showToast('Đã ghi đơn ' + completed.orderNumber, 'Đã chuyển đơn đến quầy pha chế.', 'success');
    return completed;
  }

  window.processPayment = function (method = 'CASH', cashGiven, changeAmount) {
    if ($('staffPaymentCard') && $('dynamicActionModal').classList.contains('open')) return;
    requireManagerPinOrExecute('PERM_POS_SELL', 'Thanh toán tại quầy', async function () {
      const summary = window.FnBDB.getActiveCartSummary();
      if (!summary.totalQty) {
        showToast('Giỏ hàng đang trống', 'Chọn món trước khi thanh toán.', 'warning');
        return;
      }
      if (method === 'VIETQR') {
        operations.showQr(summary, () => completePayment('VIETQR'));
        return;
      }
      const completed = await completePayment(method, cashGiven, changeAmount);
      if (completed) operations.publishCounter(operations.paymentSnapshot('CASH', 'PAID', completed, completed.total));
    }, 'CASHIER');
  };

  function showReceiptPreviewModal(order, cashGiven, changeAmount) {
    const body = $('receiptModalBody');
    if (!body) return;

    const itemsRows = (order.items || []).map(function (ci, i) {
      const tops = (ci.toppings || []).map(function (t) { return '+' + (t.name || t); }).join(', ');
      return (
        '<div style="display:flex; justify-content:space-between; font-size:12px; padding:4px 0; border-bottom:1px dashed #ccc;">' +
          '<div>' +
            '<strong>' + (i + 1) + '. ' + escapeHtml(ci.name) + ' (' + escapeHtml(ci.size) + ') x' + ci.qty + '</strong>' +
            '<div style="font-size:11px; color:#444;">' + ci.sugar + '% Đường | ' + escapeHtml(ci.ice) + (tops ? ' | ' + escapeHtml(tops) : '') + (ci.note ? ' | "' + escapeHtml(ci.note) + '"' : '') + '</div>' +
          '</div>' +
          '<span class="mono" style="font-weight:700;">' + formatVND(ci.lineTotal ?? (ci.unitPrice * ci.qty)) + '</span>' +
        '</div>'
      );
    }).join('');

    const stickers = (order.cupStickers && order.cupStickers.length)
      ? order.cupStickers
      : window.FnBDB.buildCupStickersForOrder(order);
    const firstSticker = stickers[0] || {
      cupNumber: 1, totalCups: 1, orderNumber: order.orderNumber, tableName: order.tableName,
      itemName: 'Phin Sữa Đá', size: 'M', sugar: '100', ice: 'NORMAL', toppingsText: '', note: ''
    };

    body.innerHTML =
      '<div style="display:flex; flex-direction:column; gap:14px;">' +
        '<div style="background:#FFF; color:#111; padding:16px; border-radius:10px; font-family:var(--font-mono); box-shadow:var(--shadow-md);">' +
          '<div style="text-align:center; border-bottom:2px dashed #222; padding-bottom:8px; margin-bottom:8px;">' +
            '<div style="font-weight:800; font-size:15px;">' + escapeHtml(operations.settings().storeName) + '</div>' +
            '<div style="font-size:11px;">' + escapeHtml(operations.settings().branchName) + '</div>' +
            '<div style="font-weight:800; font-size:13px; margin-top:4px;">PHIẾU THỬ NGHIỆM ' + escapeHtml(order.orderNumber) + ' (' + escapeHtml(order.tableName) + (order.buzzerNumber ? ' • Rung #' + order.buzzerNumber : '') + ')</div>' +
            '<div style="font-size:11px;">' + escapeHtml(order.timestamp) + ' • Phương thức: ' + escapeHtml(order.paymentMethod) + '</div>' +
          '</div>' +
          itemsRows +
          '<div style="margin-top:8px; font-size:12px; display:flex; flex-direction:column; gap:3px;">' +
            '<div style="display:flex; justify-content:space-between;"><span>Tạm tính:</span><span>' + formatVND(order.subtotal) + '</span></div>' +
            '<div style="display:flex; justify-content:space-between;"><span>Chiết khấu / Voucher:</span><span>-' + formatVND(order.discount) + '</span></div>' +
            '<div style="display:flex; justify-content:space-between;"><span>Thuế GTGT (VAT đã bóc tách):</span><span>' + formatVND(order.vatOutput) + '</span></div>' +
            '<div style="display:flex; justify-content:space-between; font-weight:800; font-size:15px; border-top:1px solid #222; padding-top:4px;"><span>TỔNG THANH TOÁN:</span><span>' + formatVND(order.total) + '</span></div>' +
            '<div style="display:flex; justify-content:space-between; font-size:11px;"><span>Khách đưa: ' + formatVND(cashGiven || order.total) + '</span><span>Tiền thừa: ' + formatVND(changeAmount || 0) + '</span></div>' +
          '</div>' +
        '</div>' +
        '<div style="background:#FFFDF7; color:#111; padding:12px; border-radius:8px; border:2px dashed #B22830; font-family:var(--font-mono);">' +
          '<div style="font-size:11px; font-weight:800; color:#B22830;">🏷️ TEM NHÃN DÁN LY TỰ ĐỘNG (' + stickers.length + ' TEM VẬT LÝ): Ly ' + firstSticker.cupNumber + '/' + firstSticker.totalCups + '</div>' +
          '<div style="font-weight:800; font-size:13px; margin-top:4px;">' + escapeHtml(firstSticker.orderNumber) + ' • ' + escapeHtml(firstSticker.itemName) + ' (SIZE ' + escapeHtml(firstSticker.size) + ')</div>' +
          '<div style="font-size:11px;">• ' + firstSticker.sugar + '% Đường | ' + escapeHtml(firstSticker.ice) + (firstSticker.toppingsText ? ' | +' + escapeHtml(firstSticker.toppingsText) : '') + '</div>' +
        '</div>' +
      '</div>';

    window.openModal('receiptModal');
  }

  window.triggerOpenCashDrawer = function () {
    requireManagerPinOrExecute(
      'PERM_OPEN_DRAWER',
      'Mở két đựng tiền mặt không qua giao dịch thanh toán (No-Sale Cash Drawer Open - F11)',
      function (actorInfo) {
        window.FnBDB.addAuditLog(
          actorInfo.actor || 'Thu ngân POS',
          'CASHIER',
          'NO_SALE_OPEN_DRAWER',
          'CASH_DRAWER_RJ11_PORT',
          'Kích hoạt xung điện RJ11 mở két tiền mặt tại quầy (F11)',
          { drawerStatus: 'LOCKED' },
          { drawerStatus: 'OPENED_PULSE_SENT', approvedByPin: actorInfo.approvedByPin }
        );
        showToast('Đã mở Két đựng tiền (F11)', 'Lệnh mở két RJ11 đã thực thi và lưu vết vào Nhật ký hệ thống (Audit Logs).', 'info');
        renderAll();
      },
      'CASHIER'
    );
  };

  window.reprintLastReceipt = function () {
    const st = window.FnBDB.getState();
    const last = (st.completedOrders || [])[0];
    if (!last) {
      showToast('Chưa có hóa đơn', 'Chưa có đơn hàng nào hoàn tất trong ca để in lại.', 'warning');
      return;
    }
    showReceiptPreviewModal(last, last.total, 0);
  };

  // ============================================================================
  // FLOOR PLAN & MERGE TABLES (F4) - FIXED CRIT-06: REAL TABLE ITEMS + SELECTABLE MERGE MODAL
  // ============================================================================
  function renderFloorPlanTables() {
    const st = window.FnBDB.getState();
    const grid = $('floorplanTablesGrid');
    if (!grid) return;

    const statusLabelMap = {
      OCCUPIED: { text: 'ĐANG PHỤC VỤ', cls: 'occupied', pill: 'danger' },
      AVAILABLE: { text: 'BÀN TRỐNG', cls: 'available', pill: 'success' },
      CLEANING: { text: 'ĐANG DỌN BÀN', cls: 'cleaning', pill: 'warning' },
      RESERVED: { text: 'ĐÃ ĐẶT TRƯỚC', cls: 'reserved', pill: 'info' }
    };

    const zones = new Map();
    for (const table of st.tables) {
      if (!zones.has(table.zone)) zones.set(table.zone, []);
      zones.get(table.zone).push(table);
    }
    grid.innerHTML = Array.from(zones, ([zone, tables]) => `
      <section class="table-zone">
        <h3>${escapeHtml(zone)} <span>${tables.length} bàn</span></h3>
        <div class="zone-tables">
          ${tables.map(tb => {
            const meta = statusLabelMap[tb.status] || statusLabelMap.AVAILABLE;
            const isCurrent = st.activeCart.tableId === tb.id;
            const isPaid = st.completedOrders.some(order => order.id === tb.activeOrderId && order.isSessionOrder);
            const itemsCount = (tb.activeItems || []).reduce((count, item) => count + item.qty, 0);
            return `<article class="table-touch-card ${meta.cls}${isCurrent ? ' selected' : ''}"
                oncontextmenu="window.onTableCardContextMenu(event, '${escapeHtml(tb.id)}')">
              <div class="table-tile-head"><strong>${escapeHtml(tb.name.split(' (')[0])}</strong>
                <span class="status-pill ${meta.pill}">${meta.text}</span></div>
              <small>${tb.seats} ghế${isCurrent ? ' · Đang chọn' : ''}</small>
              <div class="table-tile-detail">
                ${tb.status === 'OCCUPIED' ? `<span>${itemsCount} món${tb.occupiedSince ? ' · Từ ' + escapeHtml(tb.occupiedSince) : ''}</span>
                  <strong>${formatVND(tb.currentTotal)}${isPaid ? ' · Đã ghi đơn' : ''}</strong>` :
                  '<span>' + (tb.status === 'AVAILABLE' ? 'Sẵn sàng đón khách' : meta.text) + '</span>'}
              </div>
              <div class="table-tile-actions">
                <button type="button" class="btn-touch btn-primary" onclick="window.selectTableForPos('${escapeHtml(tb.id)}')">${isPaid ? 'Gọi thêm' : tb.status === 'OCCUPIED' ? 'Mở đơn' : 'Chọn bàn'}</button>
                ${tb.status !== 'AVAILABLE' ? `<button type="button" class="btn-touch btn-outline" onclick="window.markTableAvailable('${escapeHtml(tb.id)}')">Trả bàn</button>` : ''}
              </div></article>`;
          }).join('')}
        </div>
      </section>`).join('');
  }

  window.selectTableForPos = function (tableId) {
    const st = window.FnBDB.getState();
    const tb = st.tables.find(function (t) { return t.id === tableId; });
    if (!tb) return;

    // If switching to an OCCUPIED table with activeItems, park current cart if needed and load table's activeItems!
    if (tb.status === 'OCCUPIED' && !st.completedOrders.some(order => order.id === tb.activeOrderId && order.isSessionOrder) && tb.activeItems && tb.activeItems.length > 0 && st.activeCart.tableId !== tb.id) {
      if (st.activeCart.items && st.activeCart.items.length > 0) {
        const currentCopy = JSON.parse(JSON.stringify(st.activeCart));
        currentCopy.parkedAt = new Date().toLocaleTimeString('vi-VN');
        st.heldOrders = st.heldOrders || [];
        st.heldOrders.unshift(currentCopy);
      }
      const clonedItems = JSON.parse(JSON.stringify(tb.activeItems)).map(function (it, idx) {
        return Object.assign({ uid: 'TB-ITEM-' + Date.now() + '-' + idx, sugar: '100', ice: 'NORMAL', toppings: [], note: '' }, it);
      });
      window.FnBDB.setCartMeta({
        orderId: tb.activeOrderId || st.activeCart.orderId,
        customerId: null, customerName: 'Khách lẻ', customerPhone: '', customerTier: '', sharedMember: null, voucherCode: '',
        channel: 'DINE_IN',
        tableId: tb.id,
        tableName: tb.name,
        items: clonedItems
      });
      showToast('Đã nạp đơn của ' + tb.name, 'Đã nạp ' + clonedItems.length + ' dòng món đang phục vụ tại ' + tb.name + ' vào giỏ POS để gọi thêm hoặc thanh toán.', 'success');
    } else {
      window.FnBDB.setCartMeta({
        channel: 'DINE_IN',
        tableId: tb.id,
        tableName: tb.name
      });
      showToast('Đã chọn ' + tb.name, 'Đơn hàng trên POS đã gắn với ' + tb.name + ' (' + tb.zone + ').', 'success');
    }

    window.switchStaffTab('pos');
  };

  window.markTableAvailable = function (tableId) {
    const st = window.FnBDB.getState();
    const tb = st.tables.find(function (t) { return t.id === tableId; });
    if (!tb) return;
    tb.status = 'AVAILABLE';
    tb.currentTotal = 0;
    tb.activeOrderId = null;
    tb.activeItems = [];
    if (st.activeCart && st.activeCart.tableId === tb.id) {
      window.FnBDB.setCartMeta({ tableId: 'TB-02', tableName: 'Bàn 02' });
    } else {
      window.FnBDB.setCartMeta({});
    }
    showToast('Đã dọn & mở trống ' + tb.name, tb.name + ' đã chuyển sang trạng thái Bàn trống sẵn sàng đón khách.', 'info');
  };

  window.openMergeTablesModal = function (preselectSourceId) {
    const st = window.FnBDB.getState();
    const occupied = (st.tables || []).filter(function (t) { return t.status === 'OCCUPIED'; });
    if (occupied.length < 2) {
      showToast('Cần ít nhất 2 bàn đang có khách', 'Hiện chỉ có ' + occupied.length + ' bàn đang phục vụ để gộp.', 'warning');
      return;
    }

    const defaultSource = preselectSourceId || occupied[1].id;
    const defaultTarget = occupied.find(function (t) { return t.id !== defaultSource; }).id;

    const optionsSource = occupied.map(function (t) {
      return '<option value="' + escapeHtml(t.id) + '"' + (t.id === defaultSource ? ' selected' : '') + '>' + escapeHtml(t.name) + ' (' + formatVND(t.currentTotal) + ' - ' + (t.activeItems ? t.activeItems.length : 0) + ' món)</option>';
    }).join('');
    const optionsTarget = occupied.map(function (t) {
      return '<option value="' + escapeHtml(t.id) + '"' + (t.id === defaultTarget ? ' selected' : '') + '>' + escapeHtml(t.name) + ' (' + formatVND(t.currentTotal) + ' - ' + (t.activeItems ? t.activeItems.length : 0) + ' món)</option>';
    }).join('');

    openDynamicModal(
      '🔗 GỘP BÀN & GỘP DANH SÁCH MÓN TRÊN SƠ ĐỒ BÀN (F4)',
      '<div style="display:flex; flex-direction:column; gap:14px;">' +
        '<div>' +
          '<label style="display:block; font-size:12px; font-weight:700; margin-bottom:6px;">1. Chọn Bàn Nguồn (Sẽ chuyển toàn bộ món &amp; trả trống bàn này):</label>' +
          '<select id="mergeSourceTableSelect" class="search-input" style="padding:0 12px;">' + optionsSource + '</select>' +
        '</div>' +
        '<div>' +
          '<label style="display:block; font-size:12px; font-weight:700; margin-bottom:6px;">2. Chọn Bàn Đích (Nhận toàn bộ món gộp chung 1 hóa đơn):</label>' +
          '<select id="mergeTargetTableSelect" class="search-input" style="padding:0 12px;">' + optionsTarget + '</select>' +
        '</div>' +
      '</div>',
      '<button type="button" class="btn-touch btn-outline" onclick="window.closeModal(\'dynamicActionModal\')">Hủy</button>' +
      '<button type="button" class="btn-touch btn-primary" onclick="window.confirmMergeSelectedTables()">✓ Xác Nhận Gộp 2 Bàn</button>'
    );
  };

  window.confirmMergeSelectedTables = function () {
    const srcId = $('mergeSourceTableSelect') ? $('mergeSourceTableSelect').value : '';
    const dstId = $('mergeTargetTableSelect') ? $('mergeTargetTableSelect').value : '';
    if (!srcId || !dstId || srcId === dstId) {
      showToast('Chọn sai bàn gộp!', 'Bàn nguồn và Bàn đích phải là 2 bàn khác nhau.', 'warning');
      return;
    }
    const st = window.FnBDB.getState();
    const source = st.tables.find(function (t) { return t.id === srcId; });
    const target = st.tables.find(function (t) { return t.id === dstId; });
    if (!source || !target) return;

    const beforeTotal = target.currentTotal;
    target.currentTotal += source.currentTotal;
    target.guestCount = (target.guestCount || 2) + (source.guestCount || 2);
    target.activeItems = (target.activeItems || []).concat(JSON.parse(JSON.stringify(source.activeItems || [])));

    source.status = 'AVAILABLE';
    source.currentTotal = 0;
    source.activeOrderId = null;
    source.activeItems = [];

    window.FnBDB.addAuditLog(
      'Thu ngân POS',
      'CASHIER',
      'MERGE_TABLES',
      source.name + ' -> ' + target.name,
      'Gộp bàn & danh sách món từ ' + source.name + ' vào ' + target.name + ' -> Tổng bill gộp: ' + formatVND(target.currentTotal) + ' (' + target.activeItems.length + ' dòng món)',
      { targetTable: target.name, totalBefore: beforeTotal, mergedFrom: source.name },
      { targetTable: target.name, totalAfter: target.currentTotal, totalItemLines: target.activeItems.length }
    );
    window.FnBDB.setCartMeta({});
    window.closeModal('dynamicActionModal');
    showToast('Đã gộp bàn thành công!', 'Đã gộp món và bill của ' + source.name + ' sang ' + target.name + ' (Tổng mới: ' + formatVND(target.currentTotal) + ').', 'success');
    renderAll();
  };

  // ============================================================================
  // KDS BARISTA DISPLAY SYSTEM (FIXED MED-04: CUP STICKER SEQUENCE + REAL GRAB ORDER)
  // ============================================================================
  function kdsTiming(createdAt, now) {
    const elapsed = Math.max(0, Math.floor((now - createdAt) / 1000));
    const minutes = String(Math.floor(elapsed / 60)).padStart(2, '0');
    const seconds = String(elapsed % 60).padStart(2, '0');
    if (elapsed > 300) return { tone: 'danger', level: 'sla-urgent', text: minutes + ':' + seconds + ' · Trễ' };
    if (elapsed > 180) return { tone: 'warning', level: 'sla-warning', text: minutes + ':' + seconds + ' · Ưu tiên' };
    return { tone: 'success', level: 'sla-normal', text: minutes + ':' + seconds };
  }

  function updateKdsTimers() {
    const now = Date.now();
    document.querySelectorAll('#kdsTicketsContainer [data-created-at]').forEach(card => {
      const timing = kdsTiming(Number(card.dataset.createdAt), now);
      const clock = card.querySelector('.kds-clock');
      card.classList.toggle('sla-warning', timing.level === 'sla-warning');
      card.classList.toggle('sla-urgent', timing.level === 'sla-urgent');
      clock.className = 'status-pill kds-clock ' + timing.tone;
      clock.textContent = timing.text;
    });
  }

  function renderKdsWorkspace() {
    const st = window.FnBDB.getState();
    const tickets = st.kdsTickets || [];
    const container = $('kdsTicketsContainer');
    const batchList = $('kdsBatchSummaryList');
    if (!container) return;

    if (!tickets.length) {
      container.innerHTML =
        '<div style="grid-column:1/-1; padding:48px; text-align:center; color:var(--text-secondary);">' +
          '<div style="font-size:38px; margin-bottom:10px;">🍹</div>' +
          '<div style="font-weight:800; font-size:16px;">Tất cả đơn pha chế đã hoàn tất (Queue Empty)!</div>' +
          '<div style="font-size:13px; margin-top:6px;">Bấm nút "+ Giả Lập Đơn GrabFood Mới" hoặc thanh toán đơn mới bên tab POS để kiểm thử KDS.</div>' +
        '</div>';
    } else {
      const now = Date.now();
      container.innerHTML = tickets.map(function (tk) {
        const createdAt = tk.createdAt || now;
        const timing = kdsTiming(createdAt, now);
        const slaPill = '<span class="status-pill kds-clock ' + timing.tone + '">' + timing.text + '</span>';

        const itemsHtml = (tk.items || []).map(function (it, idx) {
          const tops = (it.toppings || []).join(', ');
          return (
            '<div class="kds-order-line">' +
              '<div>' +
                '<div class="kds-item-name">' + it.qty + 'x ' + escapeHtml(it.name) + ' <span class="cart-size-pill">Size ' + escapeHtml(it.size) + '</span></div>' +
                '<div class="kds-item-modifiers">' + escapeHtml(it.sugar) + '% đường · ' + escapeHtml(st.modifiers.iceLevels.find(ice => ice.code === it.ice)?.label || it.ice) + (tops ? ' | <strong>+' + escapeHtml(tops) + '</strong>' : '') + '</div>' +
                (it.note ? '<div class="kds-note">Ghi chú: ' + escapeHtml(it.note) + '</div>' : '') +
              '</div>' +
              '<button type="button" class="util-btn" style="padding:4px 8px; font-size:11px;" onclick="window.previewKdsCupSticker(\'' + escapeHtml(tk.id) + '\', ' + idx + ')">🏷️ In Tem</button>' +
            '</div>'
          );
        }).join('');

        return (
          '<article class="kds-ticket-card ' + timing.level + '" data-created-at="' + createdAt + '">' +
            '<div class="kds-ticket-header">' +
              '<div>' +
                '<div class="kds-ticket-title">' + escapeHtml(tk.orderNumber) + ' • ' + escapeHtml(tk.tableName) + (tk.buzzerNumber ? ' • 🔔#' + tk.buzzerNumber : '') + '</div>' +
                '<div class="kds-ticket-meta">Kênh: ' + escapeHtml(tk.channel) + ' • Tạo bởi: ' + escapeHtml(tk.cashierName) + '</div>' +
              '</div>' +
              slaPill +
            '</div>' +
            '<div class="kds-ticket-body" style="padding:12px 14px; flex:1;">' + itemsHtml + '</div>' +
            '<div style="padding:12px 14px; border-top:1px solid var(--border-subtle); display:flex; gap:8px;">' +
              '<button type="button" class="btn-touch btn-success" style="width:100%; min-height:44px; font-weight:800;" onclick="window.bumpSingleKdsTicket(\'' + escapeHtml(tk.id) + '\')">' +
                '<span>✓ HOÀN TẤT ĐƠN ' + escapeHtml(tk.orderNumber) + ' (BUMP)</span>' +
              '</button>' +
            '</div>' +
          '</article>'
        );
      }).join('');
    }

    // All-Day Batch View Aggregation
    if (batchList) {
      const batchCounts = {};
      tickets.forEach(function (tk) {
        (tk.items || []).forEach(function (it) {
          const key = it.name + ' (Size ' + it.size + ')';
          batchCounts[key] = (batchCounts[key] || 0) + (Number(it.qty) || 1);
        });
      });
      const keys = Object.keys(batchCounts);
      if (!keys.length) {
        batchList.innerHTML = '<div style="font-size:12px; color:var(--text-muted);">Không có món đang chờ gom mẻ.</div>';
      } else {
        batchList.innerHTML = keys.map(function (k) {
          return (
            '<div style="display:flex; justify-content:space-between; align-items:center; padding:8px 10px; border-radius:8px; background:var(--bg-surface-2); border:1px solid var(--border-subtle);">' +
              '<span style="font-size:12px; font-weight:700;">' + escapeHtml(k) + '</span>' +
              '<span class="status-pill warning" style="font-size:13px; font-weight:800;">' + batchCounts[k] + ' ly</span>' +
            '</div>'
          );
        }).join('');
      }
    }
  }

  window.previewKdsCupSticker = function (ticketId, itemIdx) {
    const st = window.FnBDB.getState();
    const tk = (st.kdsTickets || []).find(function (k) { return k.id === ticketId; });
    if (!tk || !tk.items[itemIdx]) return;

    // Use FnBDB.buildCupStickersForOrder so cup index accurately accounts for qty > 1!
    const stickers = window.FnBDB.buildCupStickersForOrder(tk);
    let offset = 0;
    for (let i = 0; i < itemIdx; i++) {
      offset += (Number(tk.items[i].qty) || 1);
    }
    const targetSticker = stickers[offset] || stickers[0];
    const itemQty = Number(tk.items[itemIdx].qty) || 1;
    const cupRangeLabel = itemQty > 1
      ? ('Ly ' + (offset + 1) + '–' + (offset + itemQty) + '/' + targetSticker.totalCups)
      : ('Ly ' + targetSticker.cupNumber + '/' + targetSticker.totalCups);

    const stickerEl = $('kdsLiveCupStickerPreview');
    if (stickerEl && targetSticker) {
      stickerEl.innerHTML =
        '<div style="display:flex; justify-content:space-between; font-weight:800; font-size:13px; border-bottom:1px solid #333; padding-bottom:3px;">' +
          '<span>' + escapeHtml(targetSticker.orderNumber) + ' (' + escapeHtml(targetSticker.tableName) + ')</span>' +
          '<span>' + escapeHtml(cupRangeLabel) + '</span>' +
        '</div>' +
        '<div style="font-weight:800; font-size:14px; margin:4px 0;">' + escapeHtml(targetSticker.itemName.toUpperCase()) + ' (SIZE ' + escapeHtml(targetSticker.size) + ')</div>' +
        '<div style="font-size:11px;">• ' + escapeHtml(targetSticker.sugar) + '% Đường | ' + escapeHtml(targetSticker.ice) + '</div>' +
        (targetSticker.toppingsText ? '<div style="font-size:11px; font-weight:700;">• + ' + escapeHtml(targetSticker.toppingsText) + '</div>' : '') +
        (targetSticker.note ? '<div style="font-size:10px; font-style:italic;">• "' + escapeHtml(targetSticker.note) + '"</div>' : '') +
        '<div style="font-size:10px; color:#555; margin-top:4px;">' + new Date().toLocaleTimeString('vi-VN') + ' • CN Nguyễn Huệ</div>';
    }
    showToast('Đã in ' + itemQty + ' Tem dán ly (' + cupRangeLabel + ')', 'Đã gửi lệnh in TSPL 50x30mm cho món: ' + targetSticker.itemName + ' (Size ' + targetSticker.size + ').', 'info');
  };

  window.bumpSingleKdsTicket = function (kdsId) {
    requireManagerPinOrExecute('PERM_KDS_BUMP', 'Hoàn tất đơn pha chế trên KDS', function () {
      const bumped = window.FnBDB.bumpKdsTicket(kdsId);
      if (bumped) {
        showToast('Đã hoàn tất pha chế đơn ' + bumped.orderNumber + ' (' + (bumped.preparationSeconds || 0) + 's)', 'Đã lưu thời gian pha chế SLA và báo ra màn hình gọi số khách hàng.', 'success');
      }
    }, 'BARISTA');
  };

  window.bumpAllReadyTickets = function () {
    requireManagerPinOrExecute('PERM_KDS_BUMP', 'Hoàn tất toàn bộ đơn trên KDS', function () {
      const st = window.FnBDB.getState();
      const ids = (st.kdsTickets || []).map(function (k) { return k.id; });
      if (!ids.length) {
        showToast('Hàng đợi KDS đang trống', 'Không có đơn hàng nào đang chờ pha chế.', 'info');
        return;
      }
      ids.forEach(function (id) { window.FnBDB.bumpKdsTicket(id); });
      showToast('Đã hoàn tất toàn bộ ' + ids.length + ' đơn KDS', 'Quầy Bar đã trả xong toàn bộ đồ uống và ghi nhận thời gian SLA.', 'success');
    }, 'BARISTA');
  };

  window.simulateIncomingGrabOrder = async function () {
    const completed = window.FnBDB.checkoutCustomOrder({
      channel: 'GRABFOOD',
      tableName: 'GrabFood Delivery',
      customerName: 'Khách GrabFood App',
      items: [
        { itemId: 'MN-08', name: 'Trà Sen Vàng (Hạt Sen & Kem Macchiato)', size: 'L', qty: 2, sugar: '70', ice: 'SEPARATE', toppings: [{ id: 'TOP-CUNANG', name: 'Củ Năng Giòn', price: 10000 }], note: 'Đá để riêng cho tài xế Grab' },
        { itemId: 'MN-01', name: 'Phin Sữa Đá Highlands', size: 'M', qty: 1, sugar: '100', ice: 'NORMAL', toppings: [], note: '' }
      ]
    }, {
      paymentMethod: 'EWALLET',
      source: 'GrabFood · đơn mô phỏng',
      sample: true,
      skipTableUpdate: true
    });
    if (await confirmStoredOrder(completed)) {
      showToast('Đơn GrabFood mới ' + completed.orderNumber + ' vừa nổ!', 'Đã đẩy vào KDS Quầy Bar, tự động trừ kho BOM (kèm bao bì mang đi) và trích 22% phí sàn GrabFood vào P&L.', 'info');
    }
  };

  // ============================================================================
  // Z-REPORT SHIFT CLOSING & BLIND CASH DROP (F12) - FIXED HIGH-09: RECORD VARIANCE & RESET SHIFT
  // ============================================================================
  function renderZReportPanel() {
    const st = window.FnBDB.getState();
    const shift = st.shiftInfo || {};
    const denomBody = $('zReportDenomBody');
    const summaryPanel = $('zReportSummaryPanel');
    if (!denomBody || !summaryPanel) return;

    const denoms = [500000, 200000, 100000, 50000, 20000, 10000, 5000, 2000, 1000];
    let actualCountedTotal = 0;

    denomBody.innerHTML = denoms.map(function (d) {
      const count = Number(uiState.zReportCounts[d] || 0);
      const lineVal = d * count;
      actualCountedTotal += lineVal;
      return (
        '<tr>' +
          '<td style="font-weight:700;" class="mono">' + formatVND(d) + '</td>' +
          '<td>' +
            '<div style="display:flex; align-items:center; gap:6px;">' +
              '<button type="button" class="qty-touch-btn" onclick="window.updateZDenomCount(' + d + ', -1)">−</button>' +
              '<input type="number" min="0" class="market-price-input mono" style="width:76px; height:34px; text-align:center;" value="' + count + '" onchange="window.setZDenomCount(' + d + ', this.value)" />' +
              '<button type="button" class="qty-touch-btn" onclick="window.updateZDenomCount(' + d + ', 1)">+</button>' +
            '</div>' +
          '</td>' +
          '<td style="text-align:right; font-weight:700;" class="mono">' + formatVND(lineVal) + '</td>' +
        '</tr>'
      );
    }).join('');

    const expectedCash = shift.cashInDrawerExpected !== undefined ? shift.cashInDrawerExpected : 2000000;
    const variance = actualCountedTotal - expectedCash;
    const totalShiftSales = (shift.cashSalesToday || 0) + (shift.vietQrSalesToday || 0) + (shift.cardSalesToday || 0) + (shift.eWalletSalesToday || 0);
    const closedCount = (st.closedShiftsArchive || []).length;

    summaryPanel.innerHTML =
      '<div style="display:flex; flex-direction:column; gap:10px; font-size:13px;">' +
        '<div style="display:flex; justify-content:space-between; padding:8px 0; border-bottom:1px solid var(--border-subtle);"><span>Mã Ca &amp; Thu ngân:</span><strong>' + escapeHtml(shift.shiftCode) + ' • ' + escapeHtml(shift.cashierName) + '</strong></div>' +
        '<div style="display:flex; justify-content:space-between; padding:8px 0; border-bottom:1px solid var(--border-subtle);"><span>1. Quỹ tiền mặt đầu ca (Opening Float):</span><strong class="mono">' + formatVND(shift.openingFloatCash) + '</strong></div>' +
        '<div style="display:flex; justify-content:space-between; padding:8px 0; border-bottom:1px solid var(--border-subtle);"><span>2. Doanh thu Tiền mặt trong ca (Cash Sales):</span><strong class="mono">' + formatVND(shift.cashSalesToday) + '</strong></div>' +
        '<div style="display:flex; justify-content:space-between; padding:8px 0; border-bottom:1px solid var(--border-subtle);"><span>3. Doanh thu Chuyển khoản VietQR:</span><strong class="mono">' + formatVND(shift.vietQrSalesToday) + '</strong></div>' +
        '<div style="display:flex; justify-content:space-between; padding:8px 0; border-bottom:1px solid var(--border-subtle);"><span>4. Doanh thu Thẻ POS &amp; Ví điện tử:</span><strong class="mono">' + formatVND((shift.cardSalesToday || 0) + (shift.eWalletSalesToday || 0)) + '</strong></div>' +
        '<div style="display:flex; justify-content:space-between; padding:10px; border-radius:8px; background:var(--bg-surface-2);"><span>TỔNG DOANH THU CA:</span><strong class="mono" style="font-size:16px; color:var(--status-info);">' + formatVND(totalShiftSales) + '</strong></div>' +
        '<div style="display:flex; justify-content:space-between; padding:10px; border-radius:8px; background:var(--bg-surface-2);"><span>Tiền mặt Lý thuyết phải có trong két (1 + 2):</span><strong class="mono" style="font-size:15px;">' + formatVND(expectedCash) + '</strong></div>' +
        '<div style="display:flex; justify-content:space-between; padding:10px; border-radius:8px; background:var(--bg-surface-2);"><span>Tiền mặt Kiểm đếm Thực tế (Blind Count):</span><strong class="mono" style="font-size:16px; color:var(--brand-accent);">' + formatVND(actualCountedTotal) + '</strong></div>' +
        '<div style="display:flex; justify-content:space-between; padding:12px; border-radius:8px; background:' + (variance === 0 ? 'rgba(16,185,129,0.15)' : 'rgba(239,68,68,0.15)') + '; border:1px solid ' + (variance === 0 ? 'var(--status-success)' : 'var(--status-danger)') + ';">' +
          '<span style="font-weight:800;">CHÊNH LỆCH QUỸ TIỀN MẶT (VARIANCE):</span>' +
          '<strong class="mono" style="font-size:16px; color:' + (variance === 0 ? 'var(--status-success)' : 'var(--status-danger)') + ';">' + (variance >= 0 ? '+' : '') + formatVND(variance) + (variance === 0 ? ' (KHỚP 100%)' : '') + '</strong>' +
        '</div>' +
        (closedCount > 0 ? '<div style="font-size:12px; color:var(--text-secondary);">📁 Số ca đã chốt trong ngày: <strong>' + closedCount + ' ca</strong> (Ca gần nhất: ' + escapeHtml(st.closedShiftsArchive[0].shiftCode) + ' • Lệch: ' + formatVND(st.closedShiftsArchive[0].variance) + ')</div>' : '') +
      '</div>';
  }

  window.updateZDenomCount = function (denom, delta) {
    const curr = Number(uiState.zReportCounts[denom] || 0);
    uiState.zReportCounts[denom] = Math.max(0, curr + delta);
    renderZReportPanel();
  };

  window.setZDenomCount = function (denom, val) {
    const parsed = parsePositiveNumberStrict(val, true);
    if (parsed === null) {
      showToast('Số lượng tờ tiền không hợp lệ', 'Vui lòng nhập số nguyên >= 0.', 'warning');
      renderZReportPanel();
      return;
    }
    uiState.zReportCounts[denom] = Math.floor(parsed);
    renderZReportPanel();
  };

  window.autoFillExactCashCount = function () {
    const st = window.FnBDB.getState();
    let rem = (st.shiftInfo && st.shiftInfo.cashInDrawerExpected !== undefined) ? st.shiftInfo.cashInDrawerExpected : 2000000;
    const denoms = [500000, 200000, 100000, 50000, 20000, 10000, 5000, 2000, 1000];
    denoms.forEach(function (d) {
      uiState.zReportCounts[d] = Math.floor(rem / d);
      rem = rem % d;
    });
    renderZReportPanel();
    showToast('Đã điền nhanh số tờ theo quỹ', 'Tổng tiền mặt kiểm đếm đã khớp 100% với quỹ tiền mặt lý thuyết trong ca.', 'success');
  };

  window.submitShiftClosingZReport = function () {
    const denoms = [500000, 200000, 100000, 50000, 20000, 10000, 5000, 2000, 1000];
    const actualCountedTotal = denoms.reduce(function (sum, d) {
      return sum + d * Number(uiState.zReportCounts[d] || 0);
    }, 0);

    const closedRecord = window.FnBDB.closeShiftZReport(actualCountedTotal);
    // Reset denomination counter to default 2,000,000 VND opening float for the newly opened shift
    uiState.zReportCounts = { 500000: 4, 200000: 0, 100000: 0, 50000: 0, 20000: 0, 10000: 0, 5000: 0, 2000: 0, 1000: 0 };

    showToast(
      'Đã chốt ca ' + closedRecord.shiftCode + ' & Mở ca mới!',
      'Thực đếm: ' + formatVND(closedRecord.actualCountedCash) + ' | Chênh lệch: ' + (closedRecord.variance >= 0 ? '+' : '') + formatVND(closedRecord.variance) + '. Doanh thu ca đã reset cho ca tiếp theo.',
      'success'
    );
    renderAll();
  };

  // ============================================================================
  // 7. ROLE 2: CUSTOMER VIEW (CFD DUAL SCREEN & FULL 22-ITEM QR ORDER) - FIXED CRIT-07 & HIGH-08
  // ============================================================================
  function qrSummary() {
    return window.FnBDB.computeCartSummary({
      channel: 'DINE_IN', customerId: uiState.qrMember?.id, items: uiState.qrCart
    });
  }

  window.switchCustomerTab = function (tab) {
    uiState.customerTab = tab;
    $('customerMenuPage').hidden = tab !== 'menu';
    $('customerCounterPage').hidden = tab !== 'counter';
    operations?.renderCounter();
    document.querySelectorAll('[data-customer-tab]').forEach(function (button) {
      const active = button.dataset.customerTab === tab;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', active);
    });
  };

  function basketRows(items) {
    return items.map(item => `
      <div class="basket-line"><div><strong>${item.qty} × ${escapeHtml(item.name)}</strong>
      <small>${escapeHtml(itemModifiers(item))}</small></div><strong>${formatVND(item.lineTotal)}</strong></div>`).join('');
  }

  function renderCustomerView() {
    const st = window.FnBDB.getState();
    const { cart, grandTotalPayable, totalDiscount } = window.FnBDB.getActiveCartSummary();
    const location = cart.channel === 'DINE_IN' ? cart.tableName || 'Tại quầy' :
      st.modifiers.channels.find(entry => entry.code === cart.channel)?.label.split(' (')[0];
    $('cfdOrderMetaBadge').textContent = cart.orderNumber + ' · ' + location;
    $('cfdCartMirrorList').innerHTML = basketRows(cart.items) || '<p>Đơn của bạn sẽ hiển thị tại đây.</p>';
    $('cfdGrandTotalDisplay').textContent = formatVND(grandTotalPayable);
    $('cfdMemberName').textContent = cart.customerId ? cart.customerName : '';
    $('cfdMemberPoints').textContent = totalDiscount ? 'Ưu đãi ' + formatVND(totalDiscount) : '';
    $('qrLoyaltyStatusText').textContent = uiState.qrMember
      ? uiState.qrMember.name + ' · Ưu đãi ' + uiState.qrMember.discountPct + '%' : '';
    const icon = CATEGORY_MAP[uiState.qrSelectedCategory];
    const menu = st.menuItems.filter(item => !item.archived && !item.isOutOfStock && (!icon || icon === item.iconType));
    $('qrMobileMenuContainer').innerHTML = `
      <nav class="customer-categories" aria-label="Danh mục thực đơn">
      ${Object.entries(CATEGORY_LABELS).map(([key, label]) => `<button type="button"
        aria-pressed="${uiState.qrSelectedCategory === key}" onclick="window.setQrCategoryFilter('${key}')">${label}</button>`).join('')}
      </nav>
      <div class="customer-menu-grid">
      ${menu.map(item => `<button type="button" class="customer-menu-item" onclick="window.openQrCustomizeModal('${item.id}')">
        <span class="customer-item-media">${menuPhoto(item, 'menu-photo')}</span>
        <span><strong>${escapeHtml(item.name)}</strong><small>${item.iconType === 'bakery' ? '' : 'Từ '}${formatVND(Math.min(...Object.values(item.prices)))}</small></span>
        <span class="customer-item-add" aria-hidden="true">+</span>
      </button>`).join('') || '<p>Danh mục này hiện chưa có món.</p>'}
      </div>`;
    const summary = qrSummary();
    $('qrBasketPreview').innerHTML = basketRows(summary.cart.items) || '<p>Giỏ hàng trống.</p>';
    $('qrCartCount').textContent = summary.totalQty;
    $('qrCartTotalAmount').textContent = formatVND(summary.grandTotalPayable);
    $('qrReviewButton').disabled = summary.totalQty === 0;
    operations.renderCounter();
  }

  window.setQrCategoryFilter = function (category) {
    uiState.qrSelectedCategory = category;
    renderCustomerView();
    $('qrMobileMenuContainer').querySelector('[aria-pressed="true"]')?.focus();
  };

  window.updateQrTableNumber = function (val) {
    uiState.qrTableName = val || 'Bàn 09';
    showToast('Đã chọn vị trí QR Order', 'Khách đang đặt món từ mã QR tại: ' + uiState.qrTableName, 'info');
  };

  window.lookupQrLoyaltyMember = function () {
    const phoneInput = $('qrCustomerPhoneInput');
    const phone = phoneInput ? phoneInput.value.trim() : '';
    const st = window.FnBDB.getState();
    const found = (st.loyaltyMembers || []).find(function (m) { return phone && m.phone === phone; });
    if (found) {
      uiState.qrMember = found;
      renderCustomerView();
      showToast('Tra cứu Thành viên thành công!', 'Xin chào ' + found.name + ' (Hạng ' + found.tier + ' -' + found.discountPct + '% • ' + found.points + ' Beans).', 'success');
    } else {
      uiState.qrMember = null;
      renderCustomerView();
      showToast('Không tìm thấy SĐT thành viên', 'Thử SĐT mẫu: 0901234567 (Diamond) hoặc 0912345678 (Gold).', 'warning');
    }
  };

  window.addQrMobileItem = function (itemId, sizeCode, customOpts) {
    const st = window.FnBDB.getState();
    const item = st.menuItems.find(function (m) { return m.id === itemId; });
    if (!item) return;
    const sz = sizeCode || 'M';
    const price = item.prices[sz] || item.prices.M;
    const opts = customOpts || {};
    const sugar = opts.sugar || '100';
    const ice = opts.ice || 'NORMAL';
    const toppings = opts.toppings || [];
    const note = opts.note || '';

    const topSig = toppings.map(function (t) { return t.id; }).sort().join(',');
    const existing = uiState.qrCart.find(function (x) {
      const xTop = (x.toppings || []).map(function (t) { return t.id; }).sort().join(',');
      return x.itemId === itemId && x.size === sz && x.sugar === sugar && x.ice === ice && xTop === topSig && (x.note || '') === note;
    });
    if (existing) {
      existing.qty += opts.qty || 1;
    } else {
      uiState.qrCart.push({
        itemId: item.id,
        name: item.name,
        size: sz,
        price: price,
        qty: opts.qty || 1,
        sugar: sugar,
        ice: ice,
        toppings: toppings,
        note: note
      });
    }
    renderCustomerView();
    showToast('Đã thêm vào giỏ QR Order', '+1 ' + item.name + ' (Size ' + sz + ', ' + sugar + '% Đường)', 'info');
  };

  window.openQrCustomizeModal = function (itemId) {
    showItemEditor(itemId, { customer: true });
  };

  window.editQrItem = function (idx) {
    const line = uiState.qrCart[idx];
    if (!line) return;
    window.closeModal('dynamicActionModal');
    showItemEditor(line.itemId, { customer: true, line, qrIndex: idx });
  };

  window.openQrCartReviewModal = function () {
    const summary = qrSummary();
    if (!summary.totalQty) return;
    const rows = summary.cart.items.map((item, i) => `
      <div class="basket-line">
        <div><strong>${item.qty} × ${escapeHtml(item.name)}</strong><small>${escapeHtml(itemModifiers(item))}</small></div>
        <div><strong>${formatVND(item.lineTotal)}</strong>
          <button type="button" class="util-btn" onclick="window.editQrItem(${i})">Sửa</button>
          <button type="button" class="util-btn" onclick="window.removeQrCartItem(${i})">Xóa</button></div>
      </div>`).join('');
    openDynamicModal(
      'Đơn của bạn · ' + uiState.qrTableName,
      rows + `<div class="customer-total"><span>Tổng cộng</span><strong>${formatVND(summary.grandTotalPayable)}</strong></div>
        <p class="customer-order-status">Đặt món thử nghiệm. Hệ thống ghi đơn vào quầy pha chế trên trình duyệt này.</p>`,
      `<button type="button" class="btn-touch btn-outline" onclick="window.closeModal('dynamicActionModal')">Chọn thêm</button>` +
      '<button type="button" class="btn-touch btn-primary" onclick="window.submitCustomerQrOrder()">Gửi đơn thử nghiệm</button>'
    );
  };

  window.removeQrCartItem = function (idx) {
    uiState.qrCart.splice(idx, 1);
    renderCustomerView();
    if (uiState.qrCart.length) window.openQrCartReviewModal();
    else window.closeModal('dynamicActionModal');
  };

  window.submitCustomerQrOrder = async function () {
    if (!uiState.qrCart.length || uiState.qrSubmitting) return;
    uiState.qrSubmitting = true;
    try {
      const completed = window.FnBDB.checkoutCustomOrder({
        channel: 'DINE_IN',
        tableName: uiState.qrTableName,
        customerId: uiState.qrMember?.id,
        customerName: uiState.qrMember?.name || 'Khách tại bàn',
        items: uiState.qrCart
      }, { paymentMethod: 'VIETQR', source: 'QR tại bàn · thử nghiệm', skipTableUpdate: true });
      if (!await confirmStoredOrder(completed)) return;
      uiState.lastQrOrder = completed;
      uiState.qrCart = [];
      $('qrOrderStatus').textContent = 'Đã gửi đơn ' + completed.orderNumber + ' đến quầy pha chế.';
      window.closeModal('dynamicActionModal');
      renderCustomerView();
    } finally {
      uiState.qrSubmitting = false;
    }
  };

  window.submitVatInvoiceRequest = async function () {
    const order = uiState.lastQrOrder;
    const taxCode = $('vatTaxCodeInput').value.trim();
    const company = $('vatCompanyNameInput').value.trim();
    const email = $('vatEmailInput').value.trim();
    if (!order || !taxCode || !company || !email || !$('vatEmailInput').checkValidity()) {
      showToast('Cần thông tin hóa đơn', 'Gửi đơn trước và nhập mã số thuế, tên đơn vị và email hợp lệ.', 'warning');
      return;
    }
    const request = window.FnBDB.requestVatInvoice({ taxCode, buyerCompany: company, email, orderId: order.id });
    if (!request) {
      showToast('Đơn không còn trong dữ liệu thiết bị', 'Kiểm tra lại đơn trước khi yêu cầu hóa đơn.', 'warning');
      return;
    }
    try { await window.FnBSQL.flush(); } catch { return; }
    window.closeModal('vatInvoiceModal');
    showToast('Đã ghi yêu cầu hóa đơn thử nghiệm', 'Đơn ' + order.orderNumber, 'success');
  };

  // ============================================================================
  // 8. ROLE 3: STORE MANAGER (DASHBOARD, MARKET PRICE & BOM, INVENTORY AvT, PAYROLL, 11-LINE P&L)
  // ============================================================================
  function renderManagerView() {
    renderManagerDashboard();
    if (uiState.activeManagerTab === 'catalog') operations.renderCatalog();
    renderMarketPriceAndBomPanel();
    renderInventoryAvtPanel();
    renderPayrollPanel();
    window.renderPnlStatement();
    renderSalesLedger();
  }

  function renderManagerDashboard() {
    const { totals, orders } = window.FnBSQL.report();
    $('dashboardSales').innerHTML = [
      ['Tổng thu', formatVND(totals.total)],
      ['Đơn đã ghi nhận', totals.orders],
      ['Món đã bán', totals.items],
      ['Giá vốn WAC', formatVND(totals.accounting_cogs)]
    ].map(([label, value]) => `<div><span>${label}</span><strong>${value}</strong></div>`).join('');
    const channels = window.FnBDB.getState().modifiers.channels.map(channel => {
      const sales = orders.filter(order => order.channel === channel.code);
      return {
        name: channel.label.split(' (')[0],
        count: sales.length,
        total: sales.reduce((sum, order) => sum + order.total, 0),
        fees: sales.reduce((sum, order) => sum + order.channel_fee, 0)
      };
    });
    const max = Math.max(1, ...channels.map(channel => channel.total));
    $('dashboardChannels').innerHTML = channels.map(channel => `
      <div class="channel-bar">
        <span>${escapeHtml(channel.name)}</span><strong>${formatVND(channel.total)}</strong>
        <div class="channel-bar-track" aria-hidden="true"><span style="width:${channel.total / max * 100}%"></span></div>
      </div>`).join('');
    $('mgrChannelMixBody').innerHTML = channels.map(channel => `
      <tr><td>${escapeHtml(channel.name)}</td><td>${channel.count}</td>
      <td>${formatVND(channel.total)}</td><td>${formatVND(channel.fees)}</td></tr>`).join('');
    $('dashboardRecentOrders').innerHTML = orders.slice(0, 5).map(order => `
      <tr><td>${escapeHtml(order.order_number)}</td><td>${escapeHtml(order.created_at)}</td>
        <td>${escapeHtml(order.service_location)}</td><td>${formatVND(order.total)}</td></tr>`).join('')
      || '<tr><td colspan="4">Chưa có đơn ghi nhận.</td></tr>';
  }

  function renderMarketPriceAndBomPanel() {
    const st = window.FnBDB.getState();
    const inv = window.FnBDB.getInventoryAndMarketAnalysis();
    const priceAlert = $('mgrPriceCreepBadge');
    priceAlert.textContent = inv.summary.priceCreepCount + ' cảnh báo giá';
    priceAlert.title = priceAlert.textContent;
    priceAlert.dataset.hasAlerts = String(inv.summary.priceCreepCount > 0);

    const mktBody = $('marketPriceTableBody');
    if (mktBody) {
      mktBody.innerHTML = inv.items.map(function (raw) {
        const creepSign = raw.priceCreepPct > 0 ? '▲ +' : '';
        const badgeCls = raw.isPriceCreepAlert ? 'danger' : (raw.priceCreepPct > 0 ? 'warning' : 'success');
        return (
          '<tr>' +
            '<td class="mono" style="font-weight:700;">' + escapeHtml(raw.sku) + '</td>' +
            '<td>' +
              '<div style="font-weight:700;">' + escapeHtml(raw.name) + '</div>' +
              '<div style="font-size:11px; color:var(--text-muted);">' + (raw.quoteDate ? 'Cập nhật ' + escapeHtml(raw.lastUpdated) : 'Giá tham chiếu mẫu') + '</div>' +
            '</td>' +
            '<td><span class="status-pill info">1 ' + escapeHtml(raw.stockUnit) + ' = ' + raw.conversionToRecipe + ' ' + escapeHtml(raw.recipeUnit) + ' (Yield ' + raw.yieldPct + '%)</span></td>' +
            '<td style="font-size:12px;">' + escapeHtml(raw.marketSource) + '</td>' +
            '<td class="mono" style="font-weight:700;">' + formatVND(raw.movingWeightedAvgCost) + ' / ' + escapeHtml(raw.stockUnit) + '</td>' +
            '<td>' +
              '<div class="market-quote-cell"><strong>' + formatVND(raw.currentMarketPrice) + '/' + escapeHtml(raw.stockUnit) + '</strong>' +
              '<button type="button" class="util-btn" onclick="window.openMarketQuote(\'' + raw.id + '\')">Báo giá</button></div>' +
            '</td>' +
            '<td>' +
              '<span class="status-pill ' + badgeCls + '">' +
                creepSign + raw.priceCreepPct + '% ' + (raw.isPriceCreepAlert ? '(Cảnh báo trượt giá!)' : '(Ổn định)') +
              '</span>' +
            '</td>' +
          '</tr>'
        );
      }).join('');
    }

    const prodSelect = $('bomProductSelect');
    if (prodSelect) {
      const currentVal = prodSelect.value || 'MN-01';
      prodSelect.innerHTML = st.menuItems.map(function (m) {
        return '<option value="' + escapeHtml(m.id) + '"' + (m.id === currentVal ? ' selected' : '') + '>' + escapeHtml(m.sku + ' — ' + m.name) + '</option>';
      }).join('');
    }

    window.renderBomRecipeBreakdown();
  }

  window.openMarketQuote = function (rawId) {
    requireManagerPinOrExecute('PERM_EDIT_MARKET_PRICE', 'Ghi nhận báo giá nguyên liệu', function () {
      const materials = window.FnBDB.getState().rawMaterials;
      const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });
      openDynamicModal('Nhập báo giá',
        `<form id="marketQuoteForm" class="quote-form">
          <label>Nguyên liệu<select id="quoteIngredient" name="ingredient" onchange="window.renderQuoteHistory()">
            ${materials.map(raw => `<option value="${raw.id}"${raw.id === rawId ? ' selected' : ''}>${escapeHtml(raw.name)}</option>`).join('')}
          </select></label>
          <label id="quotePriceLabel" for="quotePrice">Đơn giá</label>
          <input id="quotePrice" name="price" type="number" min="1" step="1" required />
          <label>Ngày báo giá<input name="quotedOn" type="date" value="${today}" max="${today}" required /></label>
          <label>Nguồn báo giá<input name="source" maxlength="250" placeholder="Tên nhà cung cấp, số báo giá hoặc URL" required /></label>
          <div id="quoteHistory"></div>
        </form>`,
        `<button type="button" class="btn-touch btn-outline" onclick="window.closeModal('dynamicActionModal')">Hủy</button>
         <button type="submit" class="btn-touch btn-primary" form="marketQuoteForm">Lưu báo giá</button>`);
      window.renderQuoteHistory();
      $('marketQuoteForm').onsubmit = async function (event) {
        event.preventDefault();
        const form = event.currentTarget;
        const data = new FormData(form);
        const updated = window.FnBDB.updateRawMaterialMarketPrice(data.get('ingredient'), Number(data.get('price')), data.get('source'), data.get('quotedOn'));
        if (!updated) {
          showToast('Báo giá chưa hợp lệ', 'Kiểm tra nguồn, ngày và đơn giá nguyên VND.', 'warning');
          return;
        }
        try { await window.FnBSQL.flush(); } catch { return; }
        form.elements.price.value = '';
        form.elements.source.value = '';
        window.renderQuoteHistory();
        showToast('Đã lưu báo giá', updated.name, 'success');
      };
    }, 'MANAGER');
  };

  window.renderQuoteHistory = function () {
    const id = $('quoteIngredient').value;
    const material = window.FnBDB.getState().rawMaterials.find(raw => raw.id === id);
    $('quotePriceLabel').textContent = 'Đơn giá (VND/' + material.stockUnit + ')';
    $('quoteHistory').innerHTML = '<h4>Lịch sử báo giá</h4>' +
      (window.FnBSQL.quotes(id).map(quote => `<div class="quote-entry"><span>${escapeHtml(quote.quoted_on + ' · ' + quote.source)}</span>
         <strong>${formatVND(quote.price)}</strong></div>`).join('') || '<p>Chưa có báo giá đã nhập.</p>');
  };

  // Fixed MED-05 / BUG-12: Interactive Modal for PO Goods Receipt
  window.openPurchaseOrderModal = function () {
    requireManagerPinOrExecute('PERM_EDIT_MARKET_PRICE', 'Tạo Phiếu Nhập Kho PO mới', function () {
      const st = window.FnBDB.getState();
      const opts = st.rawMaterials.map(function (r) {
        return '<option value="' + escapeHtml(r.id) + '">' + escapeHtml(r.sku + ' — ' + r.name + ' (WAC: ' + formatVND(r.movingWeightedAvgCost) + '/' + r.stockUnit + ')') + '</option>';
      }).join('');

      openDynamicModal(
        '📥 TẠO PHIẾU NHẬP KHO PO & TÍNH LẠI GIÁ VỐN BÌNH QUÂN GIA QUYỀN (WAC)',
        '<div style="display:flex; flex-direction:column; gap:12px;">' +
          '<div><label style="font-size:12px; font-weight:700;">Chọn Nguyên Vật Liệu / Bao Bì nhập kho:</label>' +
            '<select id="poRawSelect" class="search-input" style="padding:0 10px; margin-top:4px;" onchange="window.onPoRawSelectChange()">' + opts + '</select></div>' +
          '<div style="display:grid; grid-template-columns:1fr 1fr; gap:12px;">' +
            '<div><label style="font-size:12px; font-weight:700;">Số lượng nhập (ĐVT kho):</label>' +
              '<input type="number" min="0.000001" step="0.000001" id="poQtyInput" class="search-input mono" style="padding:0 10px; margin-top:4px;" placeholder="Số lượng" /></div>' +
            '<div><label style="font-size:12px; font-weight:700;">Đơn giá nhập trên Hóa đơn PO (VNĐ):</label>' +
              '<input type="number" min="1" step="1" id="poUnitPriceInput" class="search-input mono" style="padding:0 10px; margin-top:4px;" placeholder="Đơn giá theo phiếu" /></div>' +
          '</div>' +
          '<label>Mã phiếu hoặc nhà cung cấp<input type="text" id="poReference" class="search-input" placeholder="Ví dụ: PO-102"></label>' +
        '</div>',
        '<button type="button" class="btn-touch btn-outline" onclick="window.closeModal(\'dynamicActionModal\')">Hủy</button>' +
        '<button type="button" class="btn-touch btn-primary" onclick="window.confirmCreatePoReceipt()">✓ Nhập Kho &amp; Tính Lại WAC</button>'
      );
    }, 'MANAGER');
  };

  window.onPoRawSelectChange = function () {
    const rawId = $('poRawSelect') ? $('poRawSelect').value : '';
    const st = window.FnBDB.getState();
    const raw = st.rawMaterials.find(function (r) { return r.id === rawId; });
    if (raw && $('poUnitPriceInput')) {
      $('poUnitPriceInput').value = '';
    }
  };

  window.confirmCreatePoReceipt = async function () {
    const rawId = $('poRawSelect') ? $('poRawSelect').value : '';
    const qty = parsePositiveNumberStrict($('poQtyInput') ? $('poQtyInput').value : '', false);
    const price = parsePositiveNumberStrict($('poUnitPriceInput') ? $('poUnitPriceInput').value : '', false);

    if (qty === null || !Number.isSafeInteger(price) || price <= 0) {
      showToast('Số lượng hoặc đơn giá PO không hợp lệ!', 'Vui lòng nhập số dương > 0.', 'danger');
      return;
    }
    const st = window.FnBDB.getState();
    const beforeRaw = st.rawMaterials.find(function (r) { return r.id === rawId; });
    const oldWac = beforeRaw ? beforeRaw.movingWeightedAvgCost : 0;

    const updated = window.FnBDB.createPurchaseOrderReceipt({
      rawId: rawId,
      qty: qty,
      unitPrice: price,
      reference: $('poReference').value.trim()
    });
    if (!updated) {
      showToast('Phiếu nhập chưa hợp lệ', 'Kiểm tra số lượng và giá nhập.', 'warning');
      return;
    }
    try { await window.FnBSQL.flush(); } catch { return; }
    window.closeModal('dynamicActionModal');
    showToast('Đã lưu phiếu nhập kho',
      updated.name + ' · ' + qty + ' ' + updated.stockUnit + ' · WAC ' + formatVND(updated.movingWeightedAvgCost) +
      ' (trước đó ' + formatVND(oldWac) + ')', 'success');
  };

  window.renderBomRecipeBreakdown = function () {
    const prodSelect = $('bomProductSelect');
    const sizeSelect = $('bomSizeSelect');
    const body = $('bomBreakdownTableBody');
    const badgesEl = $('bomSummaryBadges');
    if (!prodSelect || !body) return;

    const itemId = prodSelect.value || 'MN-01';
    const sizeCode = sizeSelect ? sizeSelect.value : 'M';
    const st = window.FnBDB.getState();
    const menuItem = st.menuItems.find(function (m) { return m.id === itemId; });
    const sfgBatch = (menuItem && menuItem.semiFinishedBatchId)
      ? (st.semiFinishedBatches || []).find(function (b) { return b.id === menuItem.semiFinishedBatchId; })
      : null;

    const calc = window.FnBDB.calculateItemRecipeCost(itemId, {
      size: sizeCode,
      sugar: '100',
      channel: 'TAKEAWAY',
      toppings: []
    });

    if (badgesEl) {
      badgesEl.innerHTML =
        (sfgBatch ? '<span class="status-pill info">Tầng 2 (Sơ chế): <strong>' + escapeHtml(sfgBatch.name) + '</strong></span>' : '') +
        '<span class="status-pill info">Giá bán: <strong>' + formatVND(calc.sellPrice) + '</strong></span>' +
        '<span class="status-pill warning">Giá vốn WAC: <strong>' + formatVND(calc.accountingCost) + ' (' + calc.accountingCogsPct + '%)</strong></span>' +
        '<span class="status-pill danger">Giá vốn Thị trường: <strong>' + formatVND(calc.marketCost) + ' (' + calc.marketCogsPct + '%)</strong></span>' +
        '<span class="status-pill success">Biên lãi gộp thực tế: <strong>' + calc.marketGrossMarginPct + '%</strong></span>';
    }

    body.innerHTML = (calc.lines || []).map(function (ln) {
      const raw = st.rawMaterials.find(function (r) { return r.id === ln.rawId; });
      const sku = raw ? raw.sku : ln.rawId;
      const wacPerStock = raw ? formatVND(raw.movingWeightedAvgCost) + '/' + raw.stockUnit : '--';
      const mktPerStock = raw ? formatVND(raw.currentMarketPrice) + '/' + raw.stockUnit : '--';

      return (
        '<tr>' +
          '<td class="mono" style="font-weight:700;">' + escapeHtml(sku) + '</td>' +
          '<td><strong>' + escapeHtml(ln.rawName) + '</strong> <span style="font-size:11px; color:var(--text-muted);">(' + escapeHtml(ln.note) + ')</span></td>' +
          '<td class="mono" style="font-weight:800;">' + ln.qty + '</td>' +
          '<td>' + escapeHtml(ln.unit) + ' (Yield ' + ln.yieldPct + '%)</td>' +
          '<td class="mono">' + wacPerStock + ' → <strong>' + formatVND(ln.accountingCost) + '</strong></td>' +
          '<td class="mono">' + mktPerStock + '</td>' +
          '<td class="mono" style="font-weight:800; color:var(--brand-accent);">' + formatVND(ln.marketCost) + '</td>' +
        '</tr>'
      );
    }).join('');
  };

  function renderInventoryAvtPanel() {
    const inv = window.FnBDB.getInventoryAndMarketAnalysis();
    const body = $('inventoryAvtTableBody');
    if (!body) return;

    body.innerHTML = inv.items.map(function (r) {
      const statusPill = r.isLowStock
        ? '<span class="status-pill danger">🚨 Chạm ngưỡng tối thiểu</span>'
        : (r.isHighVarianceAlert
          ? '<span class="status-pill warning">⚠️ Hao hụt > 2%</span>'
          : '<span class="status-pill success">🟢 Tồn kho an toàn</span>');

      return (
        '<tr>' +
          '<td class="mono" style="font-weight:700;">' + escapeHtml(r.sku) + '</td>' +
          '<td><strong>' + escapeHtml(r.name) + '</strong></td>' +
          '<td class="mono">' + r.openingStock + ' ' + escapeHtml(r.stockUnit) + '</td>' +
          '<td class="mono">+' + r.purchasedStock + ' ' + escapeHtml(r.stockUnit) + '</td>' +
          '<td class="mono" style="color:var(--status-info); font-weight:700;">-' + r.theoreticalUsed + ' ' + escapeHtml(r.stockUnit) + '</td>' +
          '<td class="mono">' + r.theoreticalEnding + ' ' + escapeHtml(r.stockUnit) + '</td>' +
          '<td>' +
            '<input type="number" min="0" step="0.5" class="market-price-input mono" style="width:95px;" value="' + r.actualPhysicalCount + '" ' +
              'onchange="window.onPhysicalStocktakeChange(\'' + escapeHtml(r.id) + '\', this.value)" /> ' +
            '<span style="font-size:11px;">' + escapeHtml(r.stockUnit) + '</span>' +
          '</td>' +
          '<td class="mono" style="color:' + (r.unexplainedVarianceQty < 0 ? 'var(--status-danger)' : 'var(--status-success)') + '; font-weight:700;">' +
            r.unexplainedVarianceQty + ' ' + escapeHtml(r.stockUnit) + ' (' + formatVND(r.shrinkageCostAcc) + ')' +
          '</td>' +
          '<td>' + statusPill + '</td>' +
        '</tr>'
      );
    }).join('');
  }

  window.onPhysicalStocktakeChange = function (rawId, newActualVal) {
    const parsed = parsePositiveNumberStrict(newActualVal, true);
    if (parsed === null) {
      showToast('Số lượng kiểm kê không hợp lệ!', 'Không được xóa trắng, nhập chữ hoặc số âm. Đã khôi phục số tồn thực tế cũ.', 'danger');
      renderInventoryAvtPanel();
      return;
    }
    const updated = window.FnBDB.recordInventoryWasteOrStocktake({
      rawId: rawId,
      actualPhysicalCount: parsed,
      reason: 'Kiểm kê thực tế trên bảng Quản lý Kho'
    });
    if (updated) {
      showToast('Đã cập nhật Tồn thực tế kiểm kê!', 'Chênh lệch hao hụt (AvT Variance) của ' + updated.name + ' đã tự động kết chuyển vào Dòng số 5 của Báo cáo P&L.', 'info');
    }
  };

  // Fixed MED-05 / BUG-12: Interactive Modal for Waste/Spoilage
  window.recordWasteSpoilage = function () {
    const st = window.FnBDB.getState();
    const opts = st.rawMaterials.map(function (r) {
      return '<option value="' + escapeHtml(r.id) + '">' + escapeHtml(r.sku + ' — ' + r.name + ' (' + r.stockUnit + ')') + '</option>';
    }).join('');

    openDynamicModal(
      '⚠️ GHI NHẬN PHIẾU XUẤT HỦY / HAO HỤT NGUYÊN LIỆU',
      '<div style="display:flex; flex-direction:column; gap:12px;">' +
        '<div><label style="font-size:12px; font-weight:700;">Nguyên vật liệu bị hủy / hỏng:</label>' +
          '<select id="wasteRawSelect" class="search-input" style="padding:0 10px; margin-top:4px;">' + opts + '</select></div>' +
        '<div><label style="font-size:12px; font-weight:700;">Số lượng xuất hủy:</label>' +
          '<input type="number" min="0.1" step="0.5" id="wasteQtyInput" class="search-input mono" style="padding:0 10px; margin-top:4px;" value="2" /></div>' +
        '<div><label style="font-size:12px; font-weight:700;">Lý do xuất hủy (Lưu Audit Log):</label>' +
          '<input type="text" id="wasteReasonInput" class="search-input" style="padding:0 10px; margin-top:4px;" value="Hủy nguyên liệu mở nắp hết hạn cuối ca SOP" /></div>' +
      '</div>',
      '<button type="button" class="btn-touch btn-outline" onclick="window.closeModal(\'dynamicActionModal\')">Hủy</button>' +
      '<button type="button" class="btn-touch btn-primary" onclick="window.confirmWasteSpoilage()">✓ Ghi Nhận Hao Hụt Vào P&amp;L</button>'
    );
  };

  window.confirmWasteSpoilage = function () {
    const rawId = $('wasteRawSelect') ? $('wasteRawSelect').value : '';
    const qty = parsePositiveNumberStrict($('wasteQtyInput') ? $('wasteQtyInput').value : '', false);
    const reason = $('wasteReasonInput') ? $('wasteReasonInput').value.trim() : '';
    if (qty === null) {
      showToast('Số lượng xuất hủy phải > 0', 'Vui lòng nhập số hợp lệ.', 'danger');
      return;
    }
    const updated = window.FnBDB.recordInventoryWasteOrStocktake({
      rawId: rawId,
      wasteQty: qty,
      reason: reason || 'Xuất hủy nguyên liệu cuối ca'
    });
    if (!updated) {
      showToast('Không thể xuất hủy', 'Số lượng vượt tồn kho hoặc không hợp lệ.', 'warning');
      return;
    }
    window.closeModal('dynamicActionModal');
    if (updated) {
      showToast('Đã ghi nhận Phiếu xuất hủy nguyên liệu!', 'Đã trừ ' + qty + ' ' + updated.stockUnit + ' ' + updated.name + ' vào Hao hụt định mức và cập nhật tức thì vào Báo cáo P&L.', 'warning');
    }
  };

  function renderPayrollPanel() {
    const payroll = window.FnBDB.getPayrollSummary();
    const body = $('payrollTableBody');
    if (!body) return;

    const rowsHtml = payroll.staff.map(function (emp) {
      const rateDisplay = emp.type === 'FULL_TIME'
        ? (formatVND(emp.baseSalary) + '/tháng')
        : (formatVND(emp.hourlyRate) + '/giờ');

      return (
        '<tr>' +
          '<td class="mono" style="font-weight:700;">' + escapeHtml(emp.code) + '</td>' +
          '<td><strong>' + escapeHtml(emp.name) + '</strong><div style="font-size:11px; color:var(--text-muted);">' + escapeHtml(emp.shiftName) + '</div></td>' +
          '<td><span class="status-pill info">' + escapeHtml(emp.role) + '</span></td>' +
          '<td class="mono">' + emp.hoursWorked + 'h / ' + (emp.standardMonthlyHours || 208) + 'h</td>' +
          '<td class="mono">' + rateDisplay + '</td>' +
          '<td class="mono">' + emp.overtimeHours + 'h (' + formatVND(emp.otPay) + ')</td>' +
          '<td class="mono" style="color:var(--status-success);">+' + formatVND(emp.allowance + emp.kpiBonus) + '</td>' +
          '<td class="mono" style="font-size:12px;">DN: ' + formatVND(emp.employerInsurance) + '<br/><span style="color:var(--text-muted);">NV: -' + formatVND(emp.employeeInsuranceDeduction) + '</span></td>' +
          '<td class="mono" style="text-align:right; font-weight:700; color:var(--status-success);">' + formatVND(emp.netTakeHomePay) + '</td>' +
          '<td class="mono" style="text-align:right; font-weight:800; font-size:14px;">' + formatVND(emp.totalCompanyCost) + '</td>' +
        '</tr>'
      );
    }).join('');

    const totalRow =
      '<tr style="background:var(--bg-surface-3); font-weight:800;">' +
        '<td colspan="5">TỔNG QUỸ LƯƠNG &amp; CHI PHÍ NHÂN SỰ KẾT CHUYỂN VÀO P&amp;L (DÒNG 08)</td>' +
        '<td class="mono">' + formatVND(payroll.totals.totalOtPay) + '</td>' +
        '<td class="mono">+' + formatVND(payroll.totals.totalAllowance + payroll.totals.totalKpiBonus) + '</td>' +
        '<td class="mono" style="font-size:12px;">DN: ' + formatVND(payroll.totals.totalEmployerInsurance) + '<br/>NV: -' + formatVND(payroll.totals.totalEmployeeInsurance) + '</td>' +
        '<td class="mono" style="text-align:right; color:var(--status-success);">' + formatVND(payroll.totals.grandTotalNetTakeHome) + '</td>' +
        '<td class="mono" style="text-align:right; font-size:16px; color:var(--brand-accent);">' + formatVND(payroll.totals.grandTotalLaborCost) + '</td>' +
      '</tr>';

    body.innerHTML = rowsHtml + totalRow;
  }

  // Fixed MED-05 / BUG-12: Interactive Modal for KPI Bonus
  window.addBonusKpiToStaff = function () {
    const st = window.FnBDB.getState();
    const opts = st.staffPayroll.map(function (emp) {
      return '<option value="' + escapeHtml(emp.id) + '">' + escapeHtml(emp.code + ' — ' + emp.name + ' (' + emp.role + ')') + '</option>';
    }).join('');

    openDynamicModal(
      '🏆 THƯỞNG NÓNG KPI DOANH SỐ & CHẤT LƯỢNG CA CHO NHÂN VIÊN',
      '<div style="display:flex; flex-direction:column; gap:12px;">' +
        '<div><label style="font-size:12px; font-weight:700;">Chọn nhân viên nhận thưởng:</label>' +
          '<select id="kpiStaffSelect" class="search-input" style="padding:0 10px; margin-top:4px;">' + opts + '</select></div>' +
        '<div><label style="font-size:12px; font-weight:700;">Số tiền thưởng KPI cộng thêm (VNĐ):</label>' +
          '<input type="number" min="50000" step="100000" id="kpiBonusAmountInput" class="search-input mono" style="padding:0 10px; margin-top:4px;" value="1000000" /></div>' +
      '</div>',
      '<button type="button" class="btn-touch btn-outline" onclick="window.closeModal(\'dynamicActionModal\')">Hủy</button>' +
      '<button type="button" class="btn-touch btn-success" onclick="window.confirmKpiBonus()">✓ Cộng Thưởng &amp; Cập Nhật P&amp;L</button>'
    );
  };

  window.confirmKpiBonus = function () {
    const empId = $('kpiStaffSelect') ? $('kpiStaffSelect').value : '';
    const amount = parsePositiveNumberStrict($('kpiBonusAmountInput') ? $('kpiBonusAmountInput').value : '', false);
    if (amount === null) {
      showToast('Số tiền thưởng không hợp lệ!', 'Vui lòng nhập số dương > 0.', 'danger');
      return;
    }
    const st = window.FnBDB.getState();
    const target = st.staffPayroll.find(function (e) { return e.id === empId; });
    if (!target) return;
    window.FnBDB.updateStaffPayroll(target.id, { kpiBonus: (target.kpiBonus || 0) + Math.round(amount) });
    window.closeModal('dynamicActionModal');
    showToast('Đã cộng Thưởng nóng KPI Doanh số!', 'Đã cộng +' + formatVND(amount) + ' cho ' + target.name + ' -> Quỹ lương nhân sự & Báo cáo P&L đã tự động cập nhật.', 'success');
  };

  function filteredLedger() {
    const from = $('ledgerFrom').value;
    const to = $('ledgerTo').value;
    if (from && to && from > to) return null;
    return window.FnBSQL.report(from, to, $('ledgerChannel').value);
  }

  function renderSalesLedger() {
    const report = filteredLedger();
    const body = $('ledgerBody');
    if (!report) {
      $('ledgerSummary').textContent = 'Ngày kết thúc phải bằng hoặc sau ngày bắt đầu.';
      body.innerHTML = '';
      $('ledgerFeeStatus').textContent = '';
      return;
    }
    const totals = report.totals;
    const margin = totals.net_before_tax - totals.accounting_cogs - totals.channel_fee - totals.payment_fee;
    $('ledgerSummary').innerHTML = [
      ['Đơn đã ghi nhận', totals.orders],
      ['Tổng thu', formatVND(totals.total)],
      ['Doanh thu chưa VAT', formatVND(totals.net_before_tax)],
      ['Giá vốn WAC', formatVND(totals.accounting_cogs)],
      ['Phí kênh và thanh toán đã ghi', formatVND(totals.channel_fee + totals.payment_fee)],
      ['Còn lại sau giá vốn và phí đã ghi', formatVND(margin)]
    ].map(([label, value]) => `<div><span>${label}</span><strong>${value}</strong></div>`).join('');
    if (totals.orders_with_unknown_fees) {
      $('ledgerFeeStatus').textContent = totals.orders_with_unknown_fees + ' đơn chuyển từ bản cũ chưa có dữ liệu phí.';
    } else {
      $('ledgerFeeStatus').textContent = '';
    }
    body.innerHTML = report.orders.map(order => `
      <tr><td>${escapeHtml(order.order_number)}</td><td>${escapeHtml(order.created_at)}</td>
      <td>${escapeHtml(order.service_location)}</td><td>${formatVND(order.discount)}</td>
      <td>${formatVND(order.vat_amount)}</td><td>${formatVND(order.total)}</td><td>${formatVND(order.accounting_cogs)}</td></tr>`
    ).join('') || '<tr><td colspan="7">Chưa có đơn trong khoảng đã chọn.</td></tr>';
  }

  function downloadFile(content, type, filename) {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
  }

  window.exportSalesCsv = async function () {
    try { await window.FnBSQL.flush(); } catch { return; }
    const report = filteredLedger();
    if (!report) return;
    const headers = ['Đơn', 'Thời gian', 'Kênh', 'Vị trí', 'Thanh toán', 'Tạm tính', 'Giảm giá',
      'Doanh thu trước VAT', 'VAT', 'Tổng thu', 'Giá vốn WAC', 'Giá vốn tham chiếu', 'Phí kênh', 'Phí thanh toán'];
    const rows = report.orders.map(o => [o.order_number, o.created_at, o.channel, o.service_location,
      o.payment_method, o.subtotal, o.discount, o.net_before_tax, o.vat_amount,
      o.total, o.accounting_cogs, o.market_cogs, o.channel_fee, o.payment_fee]);
    const csvCell = value => {
      const cell = String(value ?? '');
      return '"' + (typeof value === 'string' && /^[=+@-]/.test(cell.trimStart()) ? "'" : '') + cell.replaceAll('"', '""') + '"';
    };
    const csv = [headers, ...rows].map(row => row.map(csvCell).join(',')).join('\r\n');
    downloadFile('﻿' + csv, 'text/csv;charset=utf-8', 'so-ban-hang.csv');
  };

  window.downloadSqlite = async function () {
    try {
      await window.FnBSQL.flush();
      downloadFile(window.FnBSQL.export(), 'application/vnd.sqlite3', 'quay-ca-phe.sqlite');
    } catch { /* The database status handler reports the write error. */ }
  };

  window.runSqlStress = function () {
    const output = $('sqlTestResult');
    try {
      const result = window.FnBSQL.stressTest(Number($('sqlTestSize').value));
      output.textContent = 'Đã đối soát ' + result.count.toLocaleString('vi-VN') + ' đơn trong ' +
        result.milliseconds.toLocaleString('vi-VN') + ' ms. Tổng thu ' + formatVND(result.total) + ', chênh lệch 0 đ.';
    } catch (error) {
      output.textContent = error.message;
    }
  };

  window.renderPnlStatement = function () {
    const modeSelect = $('pnlCogsModeSelect');
    const mode = (modeSelect && modeSelect.value === 'WAC') ? 'ACCOUNTING' : 'MARKET';
    const pnl = window.FnBDB.calculatePnLReport({ costMode: mode });
    const body = $('pnlStatementTableBody');
    if (!body) return;

    body.innerHTML = pnl.lines.map(function (ln) {
      const isHighlight = ln.status === 'HIGHLIGHT' || ln.status === 'SUCCESS';
      const rowStyle = isHighlight ? 'background:var(--bg-surface-3); font-weight:800;' : '';
      const amtColor = ln.amount < 0
        ? 'color:var(--status-warning);'
        : (ln.code === 'TAX_NET' ? 'color:var(--status-success); font-size:16px;' : '');

      return (
        '<tr style="' + rowStyle + '">' +
          '<td>' +
            '<div style="font-weight:' + (isHighlight ? '800' : '700') + '; font-size:' + (isHighlight ? '14px' : '13px') + ';">' + escapeHtml(ln.title) + '</div>' +
          '</td>' +
          '<td style="font-size:12px; color:var(--text-secondary);">' +
            '<div>' + escapeHtml(ln.note) + '</div>' +
            '<div style="font-size:11px; color:var(--text-muted);">Chuẩn ngành F&amp;B: ' + escapeHtml(ln.benchmark) + '</div>' +
          '</td>' +
          '<td class="mono" style="text-align:right; font-weight:800; ' + amtColor + '">' +
            (ln.amount < 0 ? '−' + formatVND(Math.abs(ln.amount)) : formatVND(ln.amount)) +
          '</td>' +
          '<td class="mono" style="text-align:right;">' +
            '<span class="status-pill ' + (ln.status === 'SUCCESS' || ln.status === 'GOOD' ? 'success' : (ln.status === 'HIGHLIGHT' ? 'info' : 'warning')) + '">' +
              ln.pctOfNet + '%' +
            '</span>' +
          '</td>' +
        '</tr>'
      );
    }).join('');
  };

  // ============================================================================
  // 9. ROLE 4: SYSTEM ADMIN (RBAC MATRIX, CLOUD-EDGE SYNC, AUDIT LOGS, TAX CONFIG)
  // ============================================================================
  function renderAdminView() {
    if (uiState.activeAdminTab === 'general') operations.renderSettings();
    const st = window.FnBDB.getState();

    // 4A. RBAC Matrix
    const rbacBody = $('rbacMatrixTableBody');
    if (rbacBody) {
      const roleKeys = ['CASHIER', 'BARISTA', 'MANAGER', 'ADMIN'];
      rbacBody.innerHTML = (st.rbacPermissions || []).map(function (perm) {
        const togglesHtml = roleKeys.map(function (rk) {
          const allowed = Boolean(perm.roles[rk]);
          return (
            '<td style="text-align:center;">' +
              '<button type="button" class="btn-touch ' + (allowed ? 'btn-success' : 'btn-outline') + '" ' +
                'style="min-height:34px; padding:4px 12px; font-size:11px;" ' +
                'onclick="window.onToggleRbac(\'' + escapeHtml(perm.id) + '\', \'' + rk + '\')">' +
                (allowed ? '✅ Cho phép' : (perm.requirePinIfDenied ? '🔒 Cần PIN 1234' : '❌ Khóa')) +
              '</button>' +
            '</td>'
          );
        }).join('');

        return (
          '<tr>' +
            '<td class="mono" style="font-weight:700;">' + escapeHtml(perm.id) + '</td>' +
            '<td><strong>' + escapeHtml(perm.name) + '</strong><div style="font-size:11px; color:var(--text-muted);">Phân hệ: ' + escapeHtml(perm.module) + '</div></td>' +
            togglesHtml +
          '</tr>'
        );
      }).join('');
    }

    // 4C. Immutable Audit Logs
    const auditBody = $('auditLogsTableBody');
    if (auditBody) {
      auditBody.innerHTML = (st.auditLogs || []).slice(0, 25).map(function (log) {
        return (
          '<tr>' +
            '<td class="mono" style="font-size:12px;">' + escapeHtml(log.timestamp) + '</td>' +
            '<td><strong>' + escapeHtml(log.actor) + '</strong></td>' +
            '<td><span class="status-pill info">' + escapeHtml(log.role) + '</span></td>' +
            '<td class="mono" style="font-weight:700; color:var(--brand-accent);">' + escapeHtml(log.action) + '</td>' +
            '<td style="font-size:12px;">' + escapeHtml(log.summary) + '</td>' +
            '<td>' +
              '<button type="button" class="util-btn" onclick="window.inspectAuditLogDiff(\'' + escapeHtml(log.id) + '\')">' +
                '<span>🔍 Xem Before/After JSON</span>' +
              '</button>' +
            '</td>' +
          '</tr>'
        );
      }).join('');
    }

    // 4D. Synchronize Tax & OPEX Config inputs from DB (Fixes CRIT-08 hardcoded HTML mismatch!)
    if (st.taxConfig) {
      const vatSel = $('cfgVatRate');
      if (vatSel && document.activeElement !== vatSel) {
        vatSel.value = st.taxConfig.taxMethod === 'DIRECT_HKD' ? '4.5' : String(st.taxConfig.defaultBeverageVatPct || 8);
      }
      const modeSel = $('cfgTaxInclusive');
      if (modeSel && document.activeElement !== modeSel) {
        modeSel.value = st.taxConfig.vatPriceMode || 'INCLUSIVE';
      }
    }
    if (st.fixedOpexItems && st.fixedOpexItems.length >= 2) {
      const rentInp = $('cfgRentMonthly');
      if (rentInp && document.activeElement !== rentInp) {
        rentInp.value = String(st.fixedOpexItems[0].monthlyAmount);
      }
      const utilInp = $('cfgUtilitiesMonthly');
      if (utilInp && document.activeElement !== utilInp) {
        utilInp.value = String(st.fixedOpexItems[1].monthlyAmount);
      }
    }
  }

  window.onToggleRbac = function (permId, roleKey) {
    requireManagerPinOrExecute('PERM_SYS_CONFIG', 'Thay đổi Ma trận Phân quyền RBAC hệ thống', function () {
      const updated = window.FnBDB.toggleRbacPermission(permId, roleKey);
      if (updated) {
        showToast('Đã cập nhật Ma trận Phân quyền RBAC!', 'Quyền [' + updated.name + '] cho vai trò ' + roleKey + ' đã được thay đổi và lưu vết Audit Log.', 'info');
      }
    }, 'ADMIN');
  };

  window.inspectAuditLogDiff = function (logId) {
    const st = window.FnBDB.getState();
    const log = (st.auditLogs || []).find(function (l) { return l.id === logId; });
    if (!log) return;
    const body = $('auditDiffModalBody');
    if (body) {
      body.innerHTML =
        '<div style="display:flex; flex-direction:column; gap:12px;">' +
          '<div style="padding:10px 12px; border-radius:8px; background:var(--bg-surface-2); font-size:12px;">' +
            '<strong>' + escapeHtml(log.id) + ' • ' + escapeHtml(log.action) + '</strong> — Thực hiện bởi: <strong>' + escapeHtml(log.actor) + '</strong> lúc ' + escapeHtml(log.timestamp) +
            '<div style="margin-top:4px; color:var(--text-secondary);">' + escapeHtml(log.summary) + '</div>' +
          '</div>' +
          '<div style="display:grid; grid-template-columns:1fr 1fr; gap:12px;">' +
            '<div>' +
              '<div style="font-size:11px; font-weight:800; color:var(--status-warning); margin-bottom:4px;">TRẠNG THÁI TRƯỚC (BEFORE JSON):</div>' +
              '<pre class="mono" style="padding:12px; border-radius:8px; background:var(--bg-surface-2); border:1px solid var(--border-subtle); font-size:11px; overflow-x:auto;">' + escapeHtml(log.beforeJson) + '</pre>' +
            '</div>' +
            '<div>' +
              '<div style="font-size:11px; font-weight:800; color:var(--status-success); margin-bottom:4px;">TRẠNG THÁI SAU (AFTER JSON):</div>' +
              '<pre class="mono" style="padding:12px; border-radius:8px; background:var(--bg-surface-2); border:1px solid var(--border-subtle); font-size:11px; overflow-x:auto;">' + escapeHtml(log.afterJson) + '</pre>' +
            '</div>' +
          '</div>' +
        '</div>';
    }
    window.openModal('auditDiffModal');
  };

  window.saveTaxAndOpexConfig = function () {
    requireManagerPinOrExecute('PERM_SYS_CONFIG', 'Lưu cấu hình Thuế GTGT & Chi phí cố định OPEX', function () {
      const st = window.FnBDB.getState();
      const vatVal = $('cfgVatRate') ? Number($('cfgVatRate').value) : 8;
      const modeVal = $('cfgTaxInclusive') ? $('cfgTaxInclusive').value : 'INCLUSIVE';

      const rentParsed = parsePositiveNumberStrict($('cfgRentMonthly') ? $('cfgRentMonthly').value : '', true);
      const utilParsed = parsePositiveNumberStrict($('cfgUtilitiesMonthly') ? $('cfgUtilitiesMonthly').value : '', true);

      if (rentParsed === null || utilParsed === null) {
        showToast('Giá trị Chi phí cố định không hợp lệ!', 'Không được để trống, nhập chữ hoặc số âm. Hệ thống đã khôi phục dữ liệu đúng từ CSDL.', 'danger');
        renderAdminView();
        return;
      }

      if (st.fixedOpexItems && st.fixedOpexItems.length >= 2) {
        st.fixedOpexItems[0].monthlyAmount = Math.round(rentParsed);
        st.fixedOpexItems[1].monthlyAmount = Math.round(utilParsed);
      }

      window.FnBDB.updateTaxConfig({
        taxMethod: vatVal === 4.5 ? 'DIRECT_HKD' : 'DEDUCTION',
        defaultBeverageVatPct: vatVal === 4.5 ? 8 : vatVal,
        vatPriceMode: modeVal
      });

      showToast(
        'Đã lưu Cấu hình Thuế & Chi phí cố định!',
        'Báo cáo Tài chính P&L và công thức tính thuế trên màn hình POS đã được cập nhật tức thì (Mặt bằng: ' + formatVND(rentParsed) + ', Điện nước: ' + formatVND(utilParsed) + ').',
        'success'
      );
    }, 'ADMIN');
  };

  window.resetAllPrototypeData = async function () {
    if (!window.confirm('Xóa đơn, báo giá và thay đổi đã lưu trên trình duyệt này để nạp lại dữ liệu mẫu?')) return;
    window.FnBDB.resetDemoData();
    try { await window.FnBSQL.flush(); } catch { return; }
    showToast('Đã khôi phục Dữ liệu gốc Demo!', 'Toàn bộ Menu, Tồn kho, Giá thị trường và Báo cáo P&L đã trở về trạng thái chuẩn đã vá lỗi.', 'info');
  };

  window.savePrototypeFeedback = function () {
    const txtEl = $('prototypeFeedbackText');
    const txt = txtEl ? txtEl.value.trim() : '';
    if (!txt) {
      showToast('Vui lòng nhập nội dung góp ý', 'Hãy ghi nhận xét của bạn trước khi bấm Lưu.', 'warning');
      return;
    }
    window.FnBDB.addAuditLog('Người dùng thử nghiệm (User Reviewer)', 'ADMIN', 'SUBMIT_PROTOTYPE_FEEDBACK', 'WEB_PROTOTYPE_V1', 'Góp ý bản thử nghiệm: ' + txt, {}, { feedback: txt });
    if (txtEl) txtEl.value = '';
    window.closeModal('feedbackModal');
    showToast('Cảm ơn góp ý của bạn!', 'Góp ý đã được lưu lại để hoàn thiện bản .NET 9 trên Visual Studio.', 'success');
  };

  // ============================================================================
  // 10. CUSTOM CONTEXT MENU (SUPPORTS BOTH MOUSE RIGHT-CLICK & TOUCH ⋮ BUTTON)
  // ============================================================================
  function showCustomContextMenu(x, y, title, items) {
    const menu = $('customContextMenu');
    const titleEl = $('ctxMenuTitle');
    const container = $('ctxMenuItemsContainer');
    if (!menu || !container) return;

    if (titleEl) titleEl.textContent = title || 'THAO TÁC NHANH';
    container.innerHTML = '';

    items.forEach(function (it) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ctx-menu-item' + (it.danger ? ' danger' : '');
      btn.innerHTML = '<span>' + escapeHtml(it.label) + '</span>' + (it.hotkey ? '<span class="kbd-badge">' + escapeHtml(it.hotkey) + '</span>' : '');
      btn.onclick = function (e) {
        e.stopPropagation();
        hideCustomContextMenu();
        if (typeof it.action === 'function') it.action();
      };
      container.appendChild(btn);
    });

    const maxX = window.innerWidth - 260;
    const maxY = window.innerHeight - 240;
    menu.style.left = Math.max(8, Math.min(x, maxX)) + 'px';
    menu.style.top = Math.max(8, Math.min(y, maxY)) + 'px';
    menu.classList.add('open');
  }

  function hideCustomContextMenu() {
    const menu = $('customContextMenu');
    if (menu) menu.classList.remove('open');
  }

  window.openTouchContextMenuForButton = function (ev, kind, id) {
    ev.stopPropagation();
    const rect = ev.currentTarget.getBoundingClientRect();
    const fakeEvent = {
      preventDefault: function () {},
      stopPropagation: function () {},
      clientX: rect.left,
      clientY: rect.bottom + 4
    };
    if (kind === 'PRODUCT') window.onProductCardContextMenu(fakeEvent, id);
    else if (kind === 'CART') window.onCartItemContextMenu(fakeEvent, id);
    else if (kind === 'TABLE') window.onTableCardContextMenu(fakeEvent, id);
  };

  window.onProductCardContextMenu = function (ev, itemId) {
    ev.preventDefault();
    ev.stopPropagation();
    const st = window.FnBDB.getState();
    const item = st.menuItems.find(function (m) { return m.id === itemId; });
    if (!item) return;

    showCustomContextMenu(ev.clientX, ev.clientY, item.name, [
      { label: '➕ Thêm nhanh Size M (' + formatVND(item.prices.M) + ')', hotkey: 'Enter', action: function () { window.quickAddProduct(item.id, 'M'); } },
      { label: '➕ Thêm Size L (' + formatVND(item.prices.L) + ')', action: function () { window.quickAddProduct(item.id, 'L'); } },
      {
        label: '🧪 Xem Định lượng BOM & Giá vốn món này',
        action: function () {
          window.switchRole('manager');
          window.switchManagerTab('market-bom');
          const sel = $('bomProductSelect');
          if (sel) {
            sel.value = item.id;
            window.renderBomRecipeBreakdown();
          }
        }
      },
      {
        label: item.isOutOfStock ? '🟢 Mở bán trở lại món này' : '⛔ Báo hết hàng tạm thời (86 Item)',
        danger: !item.isOutOfStock,
        action: function () {
          requireManagerPinOrExecute('PERM_KDS_BUMP', 'Báo hết hàng / Mở bán trở lại món ' + item.name, function () {
            const toggled = window.FnBDB.toggleMenuItemOutOfStock(item.id);
            if (toggled) {
              showToast(toggled.isOutOfStock ? 'Đã báo hết hàng (86)' : 'Đã mở bán trở lại', toggled.name, 'warning');
            }
          }, 'BARISTA');
        }
      }
    ]);
  };

  window.onCartItemContextMenu = function (ev, uid) {
    ev.preventDefault();
    ev.stopPropagation();
    const st = window.FnBDB.getState();
    const ci = st.activeCart.items.find(function (i) { return i.uid === uid; });
    if (!ci) return;

    showCustomContextMenu(ev.clientX, ev.clientY, ci.name + ' (Size ' + ci.size + ')', [
      { label: '🔼 Nâng lên Size L', action: function () { window.changeCartItemSize(uid, 'L'); } },
      { label: '🍬 Chuyển sang 50% Đường & Ít đá', action: function () { window.FnBDB.updateCartItem(uid, { sugar: '50', ice: 'LESS' }); } },
      {
        label: '🎁 Tặng món miễn phí 100% (Yêu cầu PIN 1234)',
        action: function () {
          requireManagerPinOrExecute('PERM_COMP_ORDER', 'Tặng món miễn phí 100% (Complimentary): ' + ci.name, function () {
            window.FnBDB.updateCartItem(uid, { isComplimentary: !ci.isComplimentary });
            showToast('Đã áp dụng Tặng món 0đ (Duyệt PIN Quản lý)', ci.name + ' đã chuyển sang 0đ và lưu vết Audit Log.', 'success');
          }, 'CASHIER');
        }
      },
      { label: '✂️ Tách món này sang Hóa đơn phụ', hotkey: 'F7', action: function () { window.openSplitBillModal(); } },
      { label: '🗑️ Xóa / Hủy món khỏi giỏ', hotkey: 'Del', danger: true, action: function () { window.requestRemoveCartItem(uid); } }
    ]);
  };

  window.onTableCardContextMenu = function (ev, tableId) {
    ev.preventDefault();
    ev.stopPropagation();
    const st = window.FnBDB.getState();
    const tb = st.tables.find(function (t) { return t.id === tableId; });
    if (!tb) return;

    showCustomContextMenu(ev.clientX, ev.clientY, tb.name + ' (' + tb.zone + ')', [
      { label: '🖥️ Mở đơn / Chọn bàn này trên POS', action: function () { window.selectTableForPos(tb.id); } },
      { label: '🔗 Gộp bàn này với bàn khác...', action: function () { window.openMergeTablesModal(tb.id); } },
      { label: '🧹 Đánh dấu Đã dọn xong / Bàn trống', action: function () { window.markTableAvailable(tb.id); } }
    ]);
  };

  // ============================================================================
  // 11. GLOBAL KEYBOARD SHORTCUTS (F1 - F12, TAB, ENTER, +/-, DEL, ESC)
  // ============================================================================
  function initKeyboardAndSearchEvents() {
    document.addEventListener('click', function () {
      hideCustomContextMenu();
    });

    const searchInput = $('posSearchInput');
    if (searchInput) {
      searchInput.addEventListener('input', function (ev) {
        uiState.searchQuery = ev.target.value;
        renderPosCategoriesAndMenu();
      });

      searchInput.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter') {
          ev.preventDefault();
          const q = (uiState.searchQuery || '').trim().toLowerCase();
          const st = window.FnBDB.getState();
          const match = st.menuItems.find(function (item) {
            if (item.isOutOfStock) return false;
            if (!q) return true;
            return (
              (item.shortcut && item.shortcut.toLowerCase() === q) ||
              item.sku.toLowerCase() === q ||
              item.name.toLowerCase().includes(q) ||
              (item.shortcut && item.shortcut.toLowerCase().includes(q))
            );
          });
          if (match) {
            window.quickAddProduct(match.id, 'M');
            uiState.searchQuery = '';
            searchInput.value = '';
            renderPosCategoriesAndMenu();
          }
        }
      });
    }

    // Enter key inside Manager PIN input submits verification
    const pinInp = $('managerPinInput');
    if (pinInp) {
      pinInp.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter') {
          ev.preventDefault();
          window.verifyManagerPinAndExecute();
        }
      });
    }

    window.addEventListener('keydown', function (ev) {
      if ($('itemEditor').open || document.body.classList.contains('guest-display')) return;
      const tag = (ev.target && ev.target.tagName) ? ev.target.tagName.toUpperCase() : '';
      const isInputFocused = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

      if (ev.key === 'F1') {
        ev.preventDefault();
        window.switchRole('staff');
        window.switchStaffTab('pos');
        const inp = $('posSearchInput');
        if (inp) { inp.focus(); inp.select(); }
        showToast('Phím tắt F1', 'Đã focus ô tìm kiếm món nhanh (gõ mã tắt như psd, tsv + Enter).', 'info');
        return;
      }
      if (ev.key === 'F2') {
        ev.preventDefault();
        window.openMemberLookupModal();
        return;
      }
      if (ev.key === 'F3') {
        ev.preventDefault();
        const st = window.FnBDB.getState();
        const order = ['DINE_IN', 'TAKEAWAY', 'GRABFOOD', 'SHOPEEFOOD'];
        const curr = (st.activeCart && st.activeCart.channel) ? st.activeCart.channel : 'DINE_IN';
        const next = order[(order.indexOf(curr) + 1) % order.length];
        window.setOrderChannel(next);
        return;
      }
      if (ev.key === 'F4') {
        ev.preventDefault();
        window.switchRole('staff');
        window.switchStaffTab(uiState.activeStaffTab === 'tables' ? 'pos' : 'tables');
        return;
      }
      if (ev.key === 'F5') {
        ev.preventDefault();
        window.openMarketQuote();
        return;
      }
      if (ev.key === 'F6') {
        ev.preventDefault();
        window.openVoucherModal();
        return;
      }
      if (ev.key === 'F7') {
        ev.preventDefault();
        window.openSplitBillModal();
        return;
      }
      if (ev.key === 'F8') {
        ev.preventDefault();
        window.holdCurrentOrder();
        return;
      }
      if (ev.key === 'F9') {
        ev.preventDefault();
        window.processPayment('CASH');
        return;
      }
      if (ev.key === 'F10') {
        ev.preventDefault();
        window.processPayment('VIETQR');
        return;
      }
      if (ev.key === 'F11') {
        ev.preventDefault();
        window.triggerOpenCashDrawer();
        return;
      }
      if (ev.key === 'F12') {
        ev.preventDefault();
        window.switchRole('staff');
        window.switchStaffTab('zreport');
        return;
      }

      if (ev.key === 'Escape') {
        hideCustomContextMenu();
        document.querySelectorAll('.modal-backdrop.open').forEach(function (m) {
          m.classList.remove('open');
        });
        if (uiState.searchQuery) {
          uiState.searchQuery = '';
          if ($('posSearchInput')) $('posSearchInput').value = '';
          renderPosCategoriesAndMenu();
        }
        return;
      }

      if (!isInputFocused && uiState.activeRole === 'staff' && uiState.activeStaffTab === 'pos' && uiState.selectedCartUid) {
        if (ev.key === '+' || ev.key === '=') {
          ev.preventDefault();
          window.adjustCartItemQty(uiState.selectedCartUid, 1);
        } else if (ev.key === '-' || ev.key === '_') {
          ev.preventDefault();
          window.adjustCartItemQty(uiState.selectedCartUid, -1);
        } else if (ev.key === 'Delete' || ev.key === 'Backspace') {
          ev.preventDefault();
          window.requestRemoveCartItem(uiState.selectedCartUid);
        }
      }
    });
  }

  // ============================================================================
  // 12. MASTER RENDER LOOP & INITIALIZATION
  // ============================================================================
  function renderAll() {
    if (!window.FnBDB) return;
    renderTopBar();
    operations.applyStoreSettings();
    if (uiState.activeRole === 'staff') renderStaffView();
    if (uiState.activeRole === 'customer') renderCustomerView();
    if (uiState.activeRole === 'manager') renderManagerView();
    if (uiState.activeRole === 'admin') renderAdminView();
  }

  function startLiveTimers() {
    setInterval(function () {
      const clock = $('liveClockDisplay');
      if (clock) {
        clock.textContent = new Date().toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
      }
      if (uiState.activeRole === 'staff' && uiState.activeStaffTab === 'kds') {
        updateKdsTimers();
      }
    }, 1000);
  }

  async function initApp() {
    if (!window.FnBDB || !window.FnBSQL) {
      $('startupStatus').textContent = 'Không tải được mã cơ sở dữ liệu. Vui lòng tải lại trang.';
      console.error('FnBDB is not loaded!');
      return;
    }

    try {
      await window.FnBDB.initialize(function (error) {
        showToast('Không lưu được thay đổi', error.message, 'danger');
      });
      $('startupStatus').hidden = true;
    } catch (error) {
      $('startupStatus').textContent = 'Không mở được SQLite. Tải lại trang hoặc kiểm tra quyền lưu dữ liệu của trình duyệt.';
      console.error(error);
      return;
    }
    try {
      const params = new URLSearchParams(window.location.search);
      const roleParam = params.get('role');
      const tabParam = params.get('tab');
      if (roleParam && ['staff', 'customer', 'manager', 'admin'].includes(roleParam)) {
        uiState.activeRole = roleParam;
      }
      if (roleParam === 'customer' && params.get('view') === 'guest') {
        document.body.classList.add('guest-display');
      }
      if (roleParam === 'customer' && params.get('table')) {
        const table = params.get('table');
        if (Array.from($('qrTableSelector').options).some(option => option.value === table)) {
          uiState.qrTableName = $('qrTableSelector').value = table;
        }
      }
      if (tabParam) {
        if (uiState.activeRole === 'customer' && tabParam === 'counter') uiState.customerTab = 'counter';
        if (uiState.activeRole === 'staff' && ['pos', 'tables', 'kds', 'delivery', 'zreport'].includes(tabParam)) uiState.activeStaffTab = tabParam;
        if (uiState.activeRole === 'manager' && ['dashboard', 'catalog', 'market-bom', 'inventory', 'payroll', 'pnl'].includes(tabParam)) uiState.activeManagerTab = tabParam;
        if (uiState.activeRole === 'admin' && ['general', 'rbac', 'sync', 'audit', 'taxconfig'].includes(tabParam)) uiState.activeAdminTab = tabParam;
      }
    } catch (e) {
      // ignore
    }

    operations = window.createCafeOperations({ escapeHtml, formatVND, openDynamicModal, showToast, menuPhoto, itemModifiers });
    operations.bind();
    document.addEventListener('error', event => {
      const image = event.target;
      if (image instanceof HTMLImageElement && image.dataset.fallback) {
        const fallback = image.dataset.fallback;
        delete image.dataset.fallback;
        image.src = fallback;
      }
    }, true);
    window.FnBDB.subscribe(function () {
      renderAll();
    });

    initKeyboardAndSearchEvents();
    bindItemEditor();
    $('ledgerFilters').addEventListener('change', renderSalesLedger);
    window.addEventListener('fnb-sql-commit', function () {
      if (uiState.activeRole === 'manager') {
        renderManagerDashboard();
        renderSalesLedger();
      }
    });
    $('ledgerFilters').addEventListener('submit', event => event.preventDefault());
    window.switchCustomerTab(uiState.customerTab);
    applyRoleUiSwitch(uiState.activeRole);
    if (uiState.activeRole === 'staff') window.switchStaffTab(uiState.activeStaffTab);
    if (uiState.activeRole === 'manager') activateManagerTabInternal(uiState.activeManagerTab);
    if (uiState.activeRole === 'admin') window.switchAdminTab(uiState.activeAdminTab);
    startLiveTimers();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initApp);
  } else {
    initApp();
  }
})();
