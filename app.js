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
  let dynamicModalTrigger;
  const cashDenominations = [500000, 200000, 100000, 50000, 20000, 10000, 5000, 2000, 1000];
  const modalControls = 'button:not(:disabled), input:not(:disabled):not([type="hidden"]), select:not(:disabled), textarea:not(:disabled), a[href]';
  const uiState = {
    activeRole: 'staff',          // 'staff' | 'customer' | 'manager' | 'admin'
    activeStaffTab: 'pos',        // 'pos' | 'tables' | 'kds' | 'zreport'
    activeManagerTab: 'dashboard',// 'dashboard' | 'market-bom' | 'inventory' | 'payroll' | 'pnl'
    activeAdminTab: 'rbac',       // 'rbac' | 'sync' | 'audit' | 'taxconfig'
    selectedCategory: 'ALL',      // 'ALL' | 'COFFEE' | 'TEA' | 'FREEZE' | 'PASTRY'
    qrSelectedCategory: 'ALL',    // 'ALL' | 'COFFEE' | 'TEA' | 'FREEZE' | 'PASTRY'
    searchQuery: '',
    historyPage: 0,
    ledgerPage: 0,
    auditPage: 0,
    selectedCartUid: null,
    editor: null,
    pendingPinCallback: null,
    pendingPinReason: '',
    splitSelectedUids: {},
    splitMode: 'ITEMS',           // 'ITEMS' | 'EQUAL'
    splitEqualParts: 2,
    zReportCounts: {},
    zReportOtherCash: 0,
    drawerRequestPending: false,
    taxConfigDirty: false,
    qrCart: [],
    qrTableName: 'Tại quầy',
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
    general: 'Cài đặt chung', accounts: 'Tài khoản nhân viên', rbac: 'Phân quyền thử nghiệm', sync: 'Cơ sở dữ liệu', audit: 'Nhật ký hệ thống', taxconfig: 'Cấu hình mô phỏng'
  };

  // ============================================================================
  // 2. HELPER UTILITIES & TOAST NOTIFICATIONS
  // ============================================================================
  function $(id) {
    return document.getElementById(id);
  }

  function searchText(value) {
    return String(value || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/đ/g, 'd').trim();
  }

  function matchesMenuSearch(item, query) {
    const searchable = searchText([item.name, item.sku, item.shortcut, item.category].filter(Boolean).join(' '));
    return query.split(/\s+/).every(word => searchable.includes(word));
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
    const modal = $('dynamicActionModal');
    if (!modal.classList.contains('open')) dynamicModalTrigger = document.activeElement;
    const t = $('dynamicModalTitle');
    const b = $('dynamicModalBody');
    const f = $('dynamicModalFooter');
    if (t) t.textContent = title || 'THAO TÁC';
    if (b) b.innerHTML = bodyHtml || '';
    if (f) f.innerHTML = footerHtml || '';
    window.openModal('dynamicActionModal');
    const first = modal.querySelector('[data-modal-focus]') || b.querySelector(modalControls) || modal.querySelector('.modal-header button');
    first.focus({ preventScroll: true });
  }

  // ============================================================================
  // 3. ROLE & SUB-TAB NAVIGATION (WITH RBAC ENFORCEMENT)
  // ============================================================================
  function applyRoleUiSwitch(role) {
    if (!window.CafeCloud.viewAllowed(role)) return;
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
    if (!window.CafeCloud.viewAllowed(role)) return;
    if (window.CafeCloud.isActive()) return applyRoleUiSwitch(role);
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
    if (!window.CafeCloud.tabAllowed(tab)) return;
    uiState.activeStaffTab = tab;
    document.querySelectorAll('[data-staff-tab]').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-staff-tab') === tab);
    });
    ['pos', 'pickup', 'kds', 'delivery', 'history', 'zreport'].forEach(function (t) {
      const panel = $('staff-panel-' + t);
      if (panel) panel.classList.toggle('active', t === tab);
    });
    renderStaffView();
  };

  window.switchManagerTab = function (tab) {
    if (!window.CafeCloud.viewAllowed('manager')) return;
    if (window.CafeCloud.isActive()) return activateManagerTabInternal(tab);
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
    if (!window.CafeCloud.viewAllowed('admin')) return;
    if (window.CafeCloud.isActive() && tab === 'rbac') tab = 'accounts';
    uiState.activeAdminTab = tab;
    $('adminPageHeading').textContent = ADMIN_HEADINGS[tab];
    document.querySelectorAll('[data-admin-tab]').forEach(function (btn) {
      const active = btn.dataset.adminTab === tab;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', active);
    });
    ['general', 'accounts', 'rbac', 'sync', 'audit', 'taxconfig'].forEach(function (t) {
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
    if (!el?.classList.contains('open')) return;
    el.classList.remove('open');
    if (modalId === 'dynamicActionModal') {
      if (dynamicModalTrigger?.isConnected) dynamicModalTrigger.focus({ preventScroll: true });
      dynamicModalTrigger = null;
    }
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

  window.openDualWindow = async function () {
    const screen = window.open('', 'quay-ca-phe-customer');
    if (!screen) return showToast('Trình duyệt đã chặn cửa sổ', 'Cho phép mở cửa sổ để hiển thị màn hình quầy.', 'warning');
    try {
      window.CafeCloud.isolateGuestWindow(screen);
      screen.location.href = await operations.counterUrl();
    } catch (error) {
      if (screen.location.href === 'about:blank') screen.close();
      showToast('Chưa mở được màn hình quầy', error.message, 'warning');
    }
  };

  window.openGeneralSettings = function () {
    requireManagerPinOrExecute('PERM_SYS_CONFIG', 'Mở cài đặt chung', function () {
      applyRoleUiSwitch('admin');
      window.switchAdminTab('general');
    }, 'ADMIN');
  };

  function requireManagerPinOrExecute(permId, reasonText, actionCallback, roleKeyOverride) {
    if (window.CafeCloud.isActive()) {
      const role = window.CafeCloud.actor().role;
      const required = roleKeyOverride || 'CASHIER';
      if (role === 'ADMIN' || role === required || role === 'MANAGER' && required !== 'ADMIN') {
        actionCallback({ approvedByPin: false });
      } else {
        showToast('Thao tác cần vai trò phù hợp', 'Đăng nhập bằng tài khoản được cấp quyền.', 'warning');
      }
      return;
    }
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

  }

  function renderStaffView() {
    if (window.CafeCloud.actor()?.role === 'BARISTA') {
      operations.renderPickup();
      renderKdsWorkspace();
      return;
    }
    renderPosCategoriesAndMenu();
    renderPosActiveCart();
    operations.renderPickup();
    renderKdsWorkspace();
    renderZReportPanel();
    operations.renderDelivery();
    renderOrderHistory();
  }

  const historyStatuses = {
    PREPARING: 'Đang pha', READY: 'Chờ nhận', COLLECTED: 'Đã giao', PAID: 'Đã thanh toán',
    REFUND_PENDING: 'Đã hủy · Chờ hoàn tiền', REFUNDED: 'Đã hoàn tiền'
  };
  const historyPageSize = 20;

  function renderOrderHistory() {
    if (uiState.activeRole !== 'staff' || uiState.activeStaffTab !== 'history' || !window.CafeCloud.tabAllowed('history')) return;
    const query = searchText($('historySearch').value);
    const date = $('historyDate').value;
    const filter = $('historyStatus').value;
    const orders = window.FnBDB.getState().completedOrders.filter(order => order.isSessionOrder);
    const channels = window.FnBDB.getState().modifiers.channels;
    const filtered = orders.flatMap(order => {
      const status = order.refund?.status === 'PENDING' ? 'REFUND_PENDING' : order.refund?.status === 'REFUNDED' ? 'REFUNDED'
        : Object.hasOwn(historyStatuses, order.pickupStatus) ? order.pickupStatus : 'PAID';
      const searchable = searchText([order.orderNumber, order.buzzerNumber ? 'chip ' + order.buzzerNumber : '', order.paymentReference,
        ...(order.items || []).map(item => item.name)].join(' '));
      if ((filter && filter !== status) || (date && !order.timestamp.startsWith(date)) || !query.split(/\s+/).every(word => searchable.includes(word))) return [];
      return [{ order, status }];
    });
    const pages = Math.max(1, Math.ceil(filtered.length / historyPageSize));
    uiState.historyPage = Math.min(uiState.historyPage, pages - 1);
    const start = uiState.historyPage * historyPageSize;
    $('historyCount').textContent = filtered.length + ' đơn';
    $('historyPager').hidden = pages <= 1;
    $('historyPage').textContent = (uiState.historyPage + 1) + '/' + pages;
    $('historyPrevious').disabled = uiState.historyPage === 0;
    $('historyNext').disabled = uiState.historyPage + 1 === pages;
    $('historyOrders').innerHTML = filtered.slice(start, start + historyPageSize).map(({ order, status }) => {
      const channel = channels.find(entry => entry.code === order.channel)?.label.split(' (')[0];
      const payment = { CASH: 'Tiền mặt', VIETQR: 'VietQR', CARD: 'Thẻ', EWALLET: 'Ví điện tử' }[order.paymentMethod] || order.paymentMethod;
      return `<tr><td><strong>${escapeHtml(order.orderNumber)}</strong>${order.buzzerNumber ? ` <small>Chip #${Number(order.buzzerNumber)}</small>` : ''}</td>
        <td>${escapeHtml(order.timestamp)}</td><td>${escapeHtml(channel || order.channel)}</td><td>${escapeHtml(payment)}</td>
        <td><span class="history-status" data-status="${status}">${historyStatuses[status]}</span></td>
        <td class="mono">${formatVND(order.total)}</td><td><button type="button" class="util-btn"
          data-receipt="${escapeHtml(order.id)}" aria-label="Xem phiếu ${escapeHtml(order.orderNumber)}">Xem phiếu</button></td></tr>`;
    }).join('') || '<tr><td colspan="7">' + (orders.length ? 'Không tìm thấy đơn phù hợp.' : 'Đơn đã xác nhận sẽ xuất hiện tại đây.') + '</td></tr>';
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

  window.selectPickupChip = value => window.FnBDB.setCartMeta({ buzzerNumber: Number(value) || null });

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
    const q = searchText(uiState.searchQuery);
    const filtered = enrichedMenu.filter(item => q ? matchesMenuSearch(item, q) : !targetIconType || item.iconType === targetIconType);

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

    $('posOpenShiftLink').hidden = st.shiftInfo.status !== 'CLOSED';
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

    const currentSplit = () => {
      const cart = window.FnBDB.getState().activeCart;
      return window.FnBDB.computeCartSummary({ ...cart, voucherCode: '', manualDiscount: 0,
        items: cart.items.filter(item => selectedUids.includes(item.uid)) });
    };
    const splitSummary = currentSplit();
    window.closeModal('splitBillModal');
    operations.showPayment(splitSummary, 'CASH', async (buzzerNumber, paymentReference) => {
      try {
        let completed;
        if (window.CafeCloud.isActive()) {
          completed = await window.CafeCloud.splitCheckout(selectedUids, splitSummary.grandTotalPayable, buzzerNumber, paymentReference);
        } else {
          completed = window.FnBDB.checkoutCustomOrder(splitSummary.cart, { paymentMethod: 'CASH', source: 'Thu ngân', buzzerNumber, paymentReference });
          if (completed) window.FnBDB.setCartMeta({ items: st.activeCart.items.filter(item => !selectedUids.includes(item.uid)), buzzerNumber: null });
        }
        if (!await confirmStoredOrder(completed)) return null;
        showReceiptPreviewModal(completed, completed.total, 0);
        return completed;
      } catch (error) {
        showToast('Chưa thể tách đơn', error.message, 'warning');
        return null;
      }
    }, currentSplit);
  };

  // ============================================================================
  // HOLD / PARK ORDER (F8) - FIXED CRIT-05: NON-DESTRUCTIVE + SELECTABLE MODAL
  // ============================================================================
  window.holdCurrentOrder = function () {
    if (!window.FnBDB.getState().activeCart.items.length) return window.openParkedOrdersModal();
    window.FnBDB.holdCart();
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
    const order = window.FnBDB.getState().heldOrders[idx];
    if (!order) return;
    window.FnBDB.restoreHeldCart(order.orderId);
    window.closeModal('dynamicActionModal');
  };

  window.deleteHeldOrderByIndex = function (idx) {
    const order = window.FnBDB.getState().heldOrders[idx];
    if (!order) return;
    requireManagerPinOrExecute('PERM_VOID_ITEM', 'Xóa đơn lưu tạm', function () {
      window.FnBDB.deleteHeldCart(order.orderId);
      window.closeModal('dynamicActionModal');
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
      return true;
    } catch {
      return false;
    }
  }

  async function completePayment(method, cashGiven, changeAmount, buzzerNumber, paymentReference) {
    let completed = window.FnBDB.checkoutActiveCart({
      paymentMethod: method, source: 'POS Thu Ngân', buzzerNumber, paymentReference
    });
    if (!await confirmStoredOrder(completed)) return null;
    if (window.CafeCloud?.isActive()) {
      completed = window.FnBDB.getState().completedOrders.find(order => order.id === completed.id);
      if (!completed) return null;
    }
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
      const shift = window.FnBDB.getState().shiftInfo;
      const day = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
      if (shift.status === 'CLOSED' || (shift.day && day !== shift.day)) {
        window.switchStaffTab('zreport');
        showToast('Kiểm tra ca bán', shift.status === 'CLOSED' ? 'Mở ca hôm nay trước khi thu tiền.' : 'Chốt ca trước rồi mở ca hôm nay.', 'warning');
        return;
      }
      operations.showPayment(summary, method, (chip, reference) => completePayment(method, cashGiven, changeAmount, chip, reference));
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
        '<div class="receipt-document" style="background:#FFF; color:#111; padding:16px; border-radius:10px; font-family:var(--font-mono); box-shadow:var(--shadow-md);">' +
          '<div style="text-align:center; border-bottom:2px dashed #222; padding-bottom:8px; margin-bottom:8px;">' +
            '<div style="font-weight:800; font-size:15px;">' + escapeHtml(operations.settings().storeName) + '</div>' +
            '<div style="font-size:11px;">' + escapeHtml(operations.settings().branchName) + '</div>' +
            '<div style="font-weight:800; font-size:13px; margin-top:4px;">PHIẾU THANH TOÁN ' + escapeHtml(order.orderNumber) + ' (' + escapeHtml(order.tableName) + (order.buzzerNumber ? ' • Rung #' + order.buzzerNumber : '') + ')</div>' +
            '<div style="font-size:11px;">' + escapeHtml(order.timestamp) + ' • Phương thức: ' + escapeHtml(order.paymentMethod) + '</div>' +
          '</div>' +
          itemsRows +
          '<div style="margin-top:8px; font-size:12px; display:flex; flex-direction:column; gap:3px;">' +
            '<div style="display:flex; justify-content:space-between;"><span>Tạm tính:</span><span>' + formatVND(order.subtotal) + '</span></div>' +
            '<div style="display:flex; justify-content:space-between;"><span>Chiết khấu / Voucher:</span><span>-' + formatVND(order.discount) + '</span></div>' +
            '<div style="display:flex; justify-content:space-between;"><span>Thuế GTGT (VAT đã bóc tách):</span><span>' + formatVND(order.vatOutput) + '</span></div>' +
            '<div style="display:flex; justify-content:space-between; font-weight:800; font-size:15px; border-top:1px solid #222; padding-top:4px;"><span>TỔNG THANH TOÁN:</span><span>' + formatVND(order.total) + '</span></div>' +
            (order.paymentMethod === 'CASH' && Number.isFinite(cashGiven)
              ? '<div style="display:flex; justify-content:space-between; font-size:11px;"><span>Khách đưa: ' + formatVND(cashGiven) + '</span><span>Tiền thừa: ' + formatVND(changeAmount || 0) + '</span></div>' : '') +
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

  function clearPrintDocument() {
    document.body.classList.remove('printing-pos-document');
    $('posPrintDocument').replaceChildren();
  }

  function printDocument(...pages) {
    $('posPrintDocument').replaceChildren(...pages);
    document.body.classList.add('printing-pos-document');
    try {
      window.print();
    } catch (error) {
      clearPrintDocument();
      showToast('Chưa mở được hộp thoại in', error.message, 'warning');
    }
  }

  window.printReceipt = function () {
    const receipt = $('receiptModalBody').querySelector('.receipt-document');
    if (receipt) printDocument(receipt.cloneNode(true));
  };

  window.triggerOpenCashDrawer = function () {
    if (uiState.drawerRequestPending) return;
    requireManagerPinOrExecute(
      'PERM_OPEN_DRAWER',
      'Ghi yêu cầu mở két tiền mặt ngoài giao dịch (F11)',
      async function ({ approvedByPin }) {
        uiState.drawerRequestPending = true;
        try {
          window.FnBDB.recordCashDrawerRequest(approvedByPin);
          await window.FnBSQL.flush();
          showToast('Đã ghi yêu cầu mở két', 'Người có quyền mở két bằng chìa khóa tại quầy.', 'info');
        } catch (error) {
          showToast('Chưa ghi được yêu cầu mở két', error.message, 'warning');
        } finally {
          uiState.drawerRequestPending = false;
        }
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
    showReceiptPreviewModal(last);
  };

  // ============================================================================
  // FLOOR PLAN & MERGE TABLES (F4) - FIXED CRIT-06: REAL TABLE ITEMS + SELECTABLE MERGE MODAL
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
    const tickets = [...(st.kdsTickets || [])].sort((a, b) => Number(Boolean(b.priority)) - Number(Boolean(a.priority)) || a.createdAt - b.createdAt);
    const container = $('kdsTicketsContainer');
    const batchList = $('kdsBatchSummaryList');
    if (!container) return;

    if (!tickets.length) {
      container.innerHTML =
        '<div style="grid-column:1/-1; padding:48px; text-align:center; color:var(--text-secondary);">' +
          '<div style="font-size:38px; margin-bottom:10px;">🍹</div>' +
          '<div style="font-weight:800; font-size:16px;">Chưa có đơn cần pha.</div>' +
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
          '<article class="kds-ticket-card ' + timing.level + '" data-priority="' + Boolean(tk.priority) + '" data-created-at="' + createdAt + '">' +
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
                '<span>Đã pha xong</span>' +
              '</button>' +
              (tk.buzzerNumber ? '<button type="button" class="util-btn" aria-pressed="' + Boolean(tk.priority) +
                '" onclick="window.updateOrderPriority(\'' + escapeHtml(tk.orderId) + '\', ' + !tk.priority + ')">' + (tk.priority ? 'Bỏ ưu tiên' : 'Ưu tiên') + '</button>' : '') +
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

  function cupStickerContent(sticker, cupLabel) {
    return '<header><strong>' + escapeHtml(sticker.orderNumber) + '</strong><span>' + escapeHtml(cupLabel) + '</span></header>' +
      '<strong class="cup-sticker-item">' + escapeHtml(sticker.itemName) + ' · ' + escapeHtml(sticker.size) + '</strong>' +
      '<div>' + escapeHtml(sticker.sugar) + '% đường · ' + escapeHtml(sticker.ice) + '</div>' +
      (sticker.toppingsText ? '<div>+ ' + escapeHtml(sticker.toppingsText) + '</div>' : '') +
      (sticker.note ? '<div>' + escapeHtml(sticker.note) + '</div>' : '');
  }

  window.previewKdsCupSticker = function (ticketId, itemIdx) {
    const st = window.FnBDB.getState();
    const tk = (st.kdsTickets || []).find(function (k) { return k.id === ticketId; });
    if (!tk || !tk.items[itemIdx]) return;

    const stickers = window.FnBDB.buildCupStickersForOrder(tk);
    const offset = tk.items.slice(0, itemIdx).reduce((sum, item) => sum + (Number(item.qty) || 1), 0);
    const itemQty = Number(tk.items[itemIdx].qty) || 1;
    const itemStickers = stickers.slice(offset, offset + itemQty);
    const first = itemStickers[0];
    if (!first) return;
    const range = itemQty > 1 ? first.cupNumber + '–' + (offset + itemQty) : first.cupNumber;
    $('kdsLiveCupStickerPreview').innerHTML = cupStickerContent(first, 'Ly ' + range + '/' + first.totalCups);
    printDocument(...itemStickers.map(sticker => {
      const label = document.createElement('section');
      label.className = 'cup-sticker-document';
      label.innerHTML = cupStickerContent(sticker, 'Ly ' + sticker.cupNumber + '/' + sticker.totalCups);
      return label;
    }));
  };

  window.bumpSingleKdsTicket = function (kdsId) {
    requireManagerPinOrExecute('PERM_KDS_BUMP', 'Hoàn tất đơn pha chế trên KDS', async function () {
      const bumped = window.FnBDB.bumpKdsTicket(kdsId);
      if (!bumped) return;
      try {
        await window.FnBSQL.flush();
        showToast('Đã pha xong ' + bumped.orderNumber, 'Có thể xác nhận bàn giao trong mục Nhận đồ.', 'success');
      } catch (error) { showToast('Chưa cập nhật đơn', error.message, 'warning'); }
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
    if (window.CafeCloud.isActive()) return showToast('Đơn thử chỉ có trong dữ liệu mẫu', '', 'info');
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
  function countedCash() {
    return cashDenominations.reduce((sum, denomination) => sum + denomination * (uiState.zReportCounts[denomination] || 0),
      uiState.zReportOtherCash);
  }

  function renderZReportPanel() {
    const st = window.FnBDB.getState();
    const shift = st.shiftInfo || {};
    const denomBody = $('zReportDenomBody');
    const summaryPanel = $('zReportSummaryPanel');
    if (!denomBody || !summaryPanel) return;
    $('openShiftButton').hidden = shift.status !== 'CLOSED';
    $('closeShiftButton').hidden = shift.status === 'CLOSED';
    $('zReportDenomTable').closest('.erp-card').hidden = shift.status === 'CLOSED';
    if (shift.status === 'CLOSED') {
      summaryPanel.innerHTML = '<p>Nhập quỹ tiền mặt để mở ca bán mới.</p>';
      return;
    }

    denomBody.innerHTML = cashDenominations.map(function (d) {
      const count = Number(uiState.zReportCounts[d] || 0);
      const lineVal = d * count;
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

    const otherCash = $('zReportOtherCash');
    if (document.activeElement !== otherCash) otherCash.value = uiState.zReportOtherCash;
    const actualCountedTotal = countedCash();
    const expectedCash = shift.cashInDrawerExpected ?? 0;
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
        '<div>Hoàn tiền trong ca <strong>' + formatVND(shift.refundsOrVoidsAmount || 0) + '</strong></div>' +
        (closedCount > 0 ? '<div style="font-size:12px; color:var(--text-secondary);">Số ca đã chốt: <strong>' + closedCount + ' ca</strong> (Ca gần nhất: ' + escapeHtml(st.closedShiftsArchive[0].shiftCode) + ' • Lệch: ' + formatVND(st.closedShiftsArchive[0].variance) + ')</div>' : '') +
      '</div>';
  }

  window.updateZDenomCount = function (denom, delta) {
    const curr = Number(uiState.zReportCounts[denom] || 0);
    uiState.zReportCounts[denom] = Math.max(0, curr + delta);
    renderZReportPanel();
  };

  window.setZDenomCount = function (denom, val) {
    const parsed = parsePositiveNumberStrict(val, true);
    if (!Number.isSafeInteger(parsed)) {
      showToast('Số lượng tờ tiền không hợp lệ', 'Vui lòng nhập số nguyên >= 0.', 'warning');
      renderZReportPanel();
      return;
    }
    uiState.zReportCounts[denom] = parsed;
    renderZReportPanel();
  };

  window.autoFillExactCashCount = function () {
    let remaining = window.FnBDB.getState().shiftInfo?.cashInDrawerExpected ?? 0;
    if (!Number.isSafeInteger(remaining) || remaining < 0) {
      showToast('Không thể điền theo quỹ lý thuyết', 'Nhập số tiền thực đếm để đối soát.', 'warning');
      return;
    }
    cashDenominations.forEach(function (denomination) {
      uiState.zReportCounts[denomination] = Math.floor(remaining / denomination);
      remaining %= denomination;
    });
    uiState.zReportOtherCash = remaining;
    renderZReportPanel();
    showToast('Đã điền theo quỹ lý thuyết', 'Kiểm tra lại theo số tiền thực đếm trước khi chốt ca.', 'info');
  };

  window.submitShiftClosingZReport = async function () {
    const otherCash = $('zReportOtherCash');
    if (!otherCash.reportValidity()) return;
    uiState.zReportOtherCash = otherCash.valueAsNumber;
    const actualCountedTotal = countedCash();
    try {
      if (!Number.isSafeInteger(actualCountedTotal) || actualCountedTotal > 1000000000) throw new Error('Tổng tiền thực đếm vượt giới hạn hợp lệ.');
      const closedRecord = window.FnBDB.closeShiftZReport(actualCountedTotal);
      if (!closedRecord) throw new Error('Hoàn tất hoặc hủy các đơn đang pha và đang chờ giao trước khi chốt.');
      await window.FnBSQL.flush();
      uiState.zReportCounts = {};
      uiState.zReportOtherCash = 0;
      showToast('Đã chốt ' + closedRecord.shiftCode, 'Tiền mặt thực đếm ' + formatVND(actualCountedTotal), 'success');
      renderAll();
    } catch (error) { showToast('Chưa chốt ca', error.message, 'warning'); }
  };

  window.openShiftDialog = function () {
    openDynamicModal('Mở ca bán', '<form id="openShiftForm" class="ops-form"><label>Quỹ tiền mặt đầu ca (đ)<input name="opening" type="number" required min="0" max="100000000" step="1" /></label><output aria-live="polite"></output></form>',
      '<button type="submit" form="openShiftForm" class="btn-touch btn-primary">Mở ca hôm nay</button>');
    $('openShiftForm').onsubmit = async event => {
      event.preventDefault();
      const form = event.currentTarget;
      try {
        if (!window.FnBDB.openShift(form.elements.opening.valueAsNumber)) throw new Error('Kiểm tra lại quỹ và trạng thái ca.');
        await window.FnBSQL.flush();
        uiState.zReportCounts = {};
        uiState.zReportOtherCash = 0;
        window.closeModal('dynamicActionModal');
        window.switchStaffTab('pos');
      } catch (error) { form.querySelector('output').textContent = error.message; }
    };
  };

  // ============================================================================
  // 7. ROLE 2: CUSTOMER VIEW (CFD DUAL SCREEN & FULL 22-ITEM QR ORDER) - FIXED CRIT-07 & HIGH-08
  // ============================================================================
  function qrSummary() {
    return window.FnBDB.computeCartSummary({
      channel: 'DINE_IN', customerId: uiState.qrMember?.id, items: uiState.qrCart
    });
  }

  function renderCustomerView() {
    const st = window.FnBDB.getState();
    $('qrLoyaltyStatusText').textContent = uiState.qrMember
      ? uiState.qrMember.name + ' · Ưu đãi ' + uiState.qrMember.discountPct + '%' : '';
    const icon = CATEGORY_MAP[uiState.qrSelectedCategory];
    const live = window.CafeCloud.guestLive();
    const canOrder = operations.customerCanOrder();
    const catalog = live ? window.CafeCloud.publicCatalog() : null;
    $('qrOrderActions').hidden = !canOrder;
    $('customerMenuPage').classList.toggle('catalog-only', !canOrder);
    const offers = live ? catalog?.offers || [] : window.FnBDB.publishedOffers();
    $('customerOfferSection').hidden = !offers.length;
    $('customerOffers').innerHTML = offers.length ? '<div class="customer-offer-grid">' + offers.map(offer => `
      <article class="customer-offer"><strong>${escapeHtml(offer.title)}</strong>
      <span>Giảm ${offer.type === 'PERCENT' ? Number(offer.value) + '%' : formatVND(offer.value)} · Mã ${escapeHtml(offer.code)}</span>
      <small>${offer.minOrder ? 'Đơn từ ' + formatVND(offer.minOrder) : 'Theo điều kiện chương trình'}${offer.endsOn ? ' · Đến ' + escapeHtml(offer.endsOn) : ''}</small>
      ${offer.code === 'TCH15' ? '<small>Áp dụng cho đơn có trà hoặc đá xay</small>' : offer.code === 'COMBOSANG' ? '<small>Áp dụng cho đơn có cà phê và bánh</small>' : ''}</article>`).join('') + '</div>' : '';
    const menu = (live ? catalog?.menu || [] : st.menuItems).filter(item =>
      !item.archived && !item.isOutOfStock && (!icon || icon === item.iconType));
    const noItems = live && !catalog ? 'Đang tải thực đơn cửa hàng…' : 'Danh mục này hiện chưa có món.';
    $('qrMobileMenuContainer').innerHTML = `
      <nav class="customer-categories" aria-label="Danh mục thực đơn">
      ${Object.entries(CATEGORY_LABELS).map(([key, label]) => `<button type="button"
        aria-pressed="${uiState.qrSelectedCategory === key}" onclick="window.setQrCategoryFilter('${key}')">${label}</button>`).join('')}
      </nav>${customerMenuGrid(menu, !canOrder, noItems)}`;
    if (canOrder) {
      const summary = qrSummary();
      $('qrCartCount').textContent = summary.totalQty;
      $('qrReviewButton').disabled = summary.totalQty === 0;
      operations.renderSelfOrder(summary);
    } else {
      operations.renderCounter();
    }
  }

  function customerMenuGrid(menu, readOnly, emptyMessage) {
    const cards = menu.map(item => {
      const content = `<span class="customer-item-media">${menuPhoto(item, 'menu-photo')}</span>
        <span class="customer-product-name"><strong>${escapeHtml(item.name)}</strong><small>${item.iconType === 'bakery' ? '' : 'Từ '}${formatVND(Math.min(...Object.values(item.prices)))}</small></span>`;
      return readOnly ? `<article class="customer-menu-item">${content}</article>` :
        `<button type="button" class="customer-menu-item" onclick="window.openQrCustomizeModal('${escapeHtml(item.id)}')">
          ${content}<span class="customer-item-add" aria-hidden="true">+</span></button>`;
    }).join('');
    return `<div class="customer-menu-grid">${cards || '<p>' + escapeHtml(emptyMessage) + '</p>'}</div>`;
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
    $('qrCreateMember').hidden = Boolean(found) || !/^0[0-9]{9,10}$/.test(phone);
    if (found) {
      uiState.qrMember = found;
      renderCustomerView();
      showToast('Tra cứu Thành viên thành công!', 'Xin chào ' + found.name + ' (Hạng ' + found.tier + ' -' + found.discountPct + '% • ' + found.points + ' Beans).', 'success');
    } else {
      uiState.qrMember = null;
      renderCustomerView();
      showToast('Chưa tìm thấy hồ sơ', 'Bạn có thể tạo hồ sơ thành viên.', 'warning');
    }
  };

  window.createQrDemoMember = function () {
    const phone = $('qrCustomerPhoneInput').value.trim();
    openDynamicModal('Tạo hồ sơ thành viên', '<form id="qrMemberForm" class="ops-form"><label>Tên của bạn<input name="name" required minlength="2" maxlength="100" /></label><output aria-live="polite"></output></form>',
      '<button type="submit" form="qrMemberForm" class="btn-touch btn-primary">Tạo hồ sơ</button>');
    $('qrMemberForm').onsubmit = event => {
      event.preventDefault();
      try {
        uiState.qrMember = window.FnBDB.upsertDemoMember({ name: event.currentTarget.elements.name.value, phone, tier: 'MEMBER' });
        $('qrCreateMember').hidden = true;
        window.closeModal('dynamicActionModal');
        renderCustomerView();
      } catch (error) { event.currentTarget.querySelector('output').textContent = error.message; }
    };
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
    switch (uiState.activeManagerTab) {
      case 'dashboard': renderManagerDashboard(); break;
      case 'catalog': operations.renderCatalog(); break;
      case 'market-bom': renderMarketPriceAndBomPanel(); break;
      case 'inventory': renderInventoryAvtPanel(); break;
      case 'payroll': renderPayrollPanel(); break;
      case 'pnl':
        renderSalesLedger();
        if ($('pnlScenario').open) window.renderPnlStatement();
        break;
    }
  }

  function renderManagerDashboard() {
    const { totals, orders, channels: channelStats } = window.FnBSQL.dashboard();
    $('dashboardSales').innerHTML = [
      ['Thực thu sau hoàn', formatVND(totals.net_collected)],
      ['Đơn đã ghi nhận', totals.orders],
      ['Món đã bán', totals.items],
      ['Giá vốn WAC', formatVND(totals.net_accounting_cogs)]
    ].map(([label, value]) => `<div><span>${label}</span><strong>${value}</strong></div>`).join('');
    const channels = window.FnBDB.getState().modifiers.channels.map(channel => {
      const sales = channelStats.find(row => row.channel === channel.code);
      return {
        name: channel.label.split(' (')[0],
        count: sales?.count || 0,
        total: sales?.total || 0,
        fees: sales?.fees || 0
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

  function filterIngredients(items, key) {
    const category = $(key + 'Category');
    const search = $(key + 'Search');
    if (!category || !search) return items;
    const selected = category.value;
    const groups = Array.from(new Set(items.map(item => item.category))).sort((a,b) => a.localeCompare(b,'vi'));
    category.innerHTML = '<option value="">Tất cả nhóm</option>' + groups.map(group =>
      '<option value="' + escapeHtml(group) + '">' + escapeHtml(group) + '</option>').join('');
    category.value = groups.includes(selected) ? selected : '';
    const query = search.value.trim().toLocaleLowerCase('vi');
    return items.filter(item => (!category.value || item.category === category.value) &&
      (item.name + ' ' + item.sku).toLocaleLowerCase('vi').includes(query));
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
      mktBody.innerHTML = filterIngredients(inv.items, 'marketFilter').map(function (raw) {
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
        '<button id="confirmPoReceipt" type="button" class="btn-touch btn-primary" onclick="window.confirmCreatePoReceipt()">Nhập kho và tính lại WAC</button>'
      );
      $('poRawSelect').dataset.receiptId = crypto.randomUUID();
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
    const button = $('confirmPoReceipt');
    if (!button || button.disabled) return;
    const { value:rawId, dataset:{ receiptId } } = $('poRawSelect');
    const qty = parsePositiveNumberStrict($('poQtyInput') ? $('poQtyInput').value : '', false);
    const price = parsePositiveNumberStrict($('poUnitPriceInput') ? $('poUnitPriceInput').value : '', false);

    if (qty === null || !Number.isSafeInteger(price) || price <= 0) {
      showToast('Số lượng hoặc đơn giá PO không hợp lệ!', 'Vui lòng nhập số dương > 0.', 'danger');
      return;
    }
    const st = window.FnBDB.getState();
    const beforeRaw = st.rawMaterials.find(function (r) { return r.id === rawId; });
    const oldWac = beforeRaw ? beforeRaw.movingWeightedAvgCost : 0;

    button.disabled = true;
    try {
      const updated = window.FnBDB.createPurchaseOrderReceipt({
        rawId, qty, unitPrice: price, reference: $('poReference').value.trim(), receiptId
      });
      if (!updated) {
        showToast('Phiếu nhập chưa hợp lệ', 'Kiểm tra số lượng, giá nhập và mã phiếu.', 'warning');
        return;
      }
      await window.FnBSQL.flush();
      if (button.isConnected) window.closeModal('dynamicActionModal');
      const saved = window.FnBDB.getState().rawMaterials.find(raw => raw.id === rawId);
      showToast('Đã lưu phiếu nhập kho',
        saved.name + ' · ' + qty + ' ' + saved.stockUnit + ' · WAC ' + formatVND(saved.movingWeightedAvgCost) +
        ' (trước đó ' + formatVND(oldWac) + ')', 'success');
    } catch { /* The persistence layer reports failures. */ }
    finally { button.disabled = false; }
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

  window.editCatalogRecipe = function () {
    const { menuItems, rawMaterials } = window.FnBDB.getState();
    const product = menuItems.find(item => item.id === $('bomProductSelect').value);
    if (!product) return;
    const original = structuredClone(product.bomBaseM);
    const options = rawMaterials.map(raw =>
      '<option value="' + escapeHtml(raw.id) + '">' + escapeHtml(raw.name + ' · ' + raw.recipeUnit) + '</option>').join('');
    openDynamicModal('Công thức cỡ M · ' + product.name, `<form id="bomRecipeForm" class="ops-form modal-ops-form">
      <p class="form-note">Định lượng tính theo đơn vị ghi cạnh nguyên liệu. Bao bì và topping được tính theo kênh bán.</p>
      <div class="form-note" id="bomRecipeRows"></div>
      <button id="bomAddLine" type="button" class="util-btn">Thêm nguyên liệu</button><output aria-live="polite"></output>
      </form>`, '<button id="bomSaveRecipe" type="submit" form="bomRecipeForm" class="btn-touch btn-primary">Lưu công thức</button>');
    function addRow(line) {
      const group = document.createElement('fieldset');
      group.className = 'erp-card-actions bom-recipe-line';
      group.innerHTML = `<label>Nguyên liệu<select name="rawId">${options}</select></label>
        <label>Định lượng<input name="qty" type="number" required min="0.01" max="100000" step="0.01"></label>
        <label><input name="sugar" type="checkbox"> Theo mức đường của đơn</label>
        <button type="button" class="util-btn">Bỏ dòng</button>`;
      if (line) {
        group.querySelector('select').value = line.rawId;
        group.querySelector('[name=qty]').value = line.qty;
        group.querySelector('[name=sugar]').checked = Boolean(line.isSugarAdjustable);
      }
      group.querySelector('button').onclick = () => group.remove();
      $('bomRecipeRows').append(group);
    }
    original.forEach(addRow);
    $('bomAddLine').onclick = () => addRow();
    $('bomRecipeForm').onsubmit = async event => {
      event.preventDefault();
      const form = event.currentTarget;
      const button = $('bomSaveRecipe');
      if (button.disabled) return;
      button.disabled = true;
      try {
        const entries = Array.from(form.querySelectorAll('fieldset'), row => ({
          rawId:row.querySelector('select').value, qty:row.querySelector('[name=qty]').valueAsNumber,
          isSugarAdjustable:row.querySelector('[name=sugar]').checked
        }));
        if (!window.FnBDB.updateCatalogRecipe(product.id, original, entries)) {
          throw new Error('Kiểm tra định lượng, nguyên liệu trùng hoặc công thức vừa đổi trên máy khác.');
        }
        await window.FnBSQL.flush();
        if (button.isConnected) window.closeModal('dynamicActionModal');
        showToast('Đã lưu định lượng', product.name, 'success');
      } catch (error) { form.querySelector('output').textContent = error.message; }
      finally { button.disabled = false; }
    };
  };

  function renderInventoryAvtPanel() {
    const inv = window.FnBDB.getInventoryAndMarketAnalysis();
    const body = $('inventoryAvtTableBody');
    if (!body || body.contains(document.activeElement) && document.activeElement.matches('[data-stock-count]')) return;

    body.innerHTML = filterIngredients(inv.items, 'stockFilter').map(function (r) {
      const statusPill = r.isLowStock
        ? '<span class="status-pill danger">🚨 Chạm ngưỡng tối thiểu</span>'
        : (r.isHighVarianceAlert
          ? '<span class="status-pill warning">⚠️ Hao hụt > 2%</span>'
          : '<span class="status-pill success">🟢 Tồn kho an toàn</span>');

      return (
        '<tr>' +
          '<td class="mono" style="font-weight:700;">' + escapeHtml(r.sku) + '</td>' +
          '<td><strong>' + escapeHtml(r.name) + '</strong><br><small>' + escapeHtml(r.category) + '</small><br>' +
            '<button class="util-btn" type="button" onclick="window.editIngredient(\'' + escapeHtml(r.id) + '\')">Cấu hình</button></td>' +
          '<td class="mono">' + r.openingStock + ' ' + escapeHtml(r.stockUnit) + '</td>' +
          '<td class="mono">+' + r.purchasedStock + ' ' + escapeHtml(r.stockUnit) + '</td>' +
          '<td class="mono" style="color:var(--status-info); font-weight:700;">-' + r.theoreticalUsed + ' ' + escapeHtml(r.stockUnit) + '</td>' +
          '<td class="mono">' + r.theoreticalEnding + ' ' + escapeHtml(r.stockUnit) + '</td>' +
          '<td>' +
            '<input type="number" min="0" step="0.000001" data-stock-count class="market-price-input mono" style="width:95px;" value="' + r.actualPhysicalCount + '" ' +
              'aria-label="Tồn đếm ' + escapeHtml(r.name) + '" onchange="window.onPhysicalStocktakeChange(\'' + escapeHtml(r.id) + '\', this)" /> ' +
            '<span style="font-size:11px;">' + escapeHtml(r.stockUnit) + '</span>' +
          '</td>' +
          '<td class="mono" style="color:' + (r.unexplainedVarianceQty < 0 ? 'var(--status-danger)' : 'var(--status-success)') + '; font-weight:700;">' +
            r.unexplainedVarianceQty + ' ' + escapeHtml(r.stockUnit) + ' (' + formatVND(r.shrinkageCostAcc) + ')' +
          '</td>' +
          '<td>' + statusPill + (r.unexplainedVarianceQty
            ? '<br><button type="button" class="util-btn" onclick="window.openStocktakeReconciliation(\'' + escapeHtml(r.id) + '\')">Cân đối sổ</button>' : '') + '</td>' +
        '</tr>'
      );
    }).join('');
  }

  window.editIngredient = function (id) {
    const materials = window.FnBDB.getState().rawMaterials;
    const raw = materials.find(item => item.id === id);
    if (!raw) return;
    const groups = [...new Set(materials.map(item => item.category))];
    openDynamicModal('Cấu hình nguyên liệu · ' + raw.name,
      `<form id="ingredientProfile" class="ops-form modal-ops-form">
        <label>Nhóm nguyên liệu<select name="category">${groups.map(group => `<option${group === raw.category ? ' selected' : ''}>${escapeHtml(group)}</option>`).join('')}</select></label>
        <label>Ngưỡng tồn (${escapeHtml(raw.stockUnit)})<input type="number" min="0" max="100000" step="0.000001" required name="minThreshold" value="${raw.minThreshold}"></label>
        <label class="form-note">Nhà cung cấp<input name="supplierName" maxlength="120" value="${escapeHtml(raw.supplierName)}"></label>
        <p class="form-note">Đơn vị ${escapeHtml(raw.stockUnit)} được dùng trong định lượng và sổ kho.</p><output aria-live="polite"></output>
      </form>`,
      '<button type="submit" form="ingredientProfile" class="btn-touch btn-primary">Lưu cấu hình</button>');
    $('ingredientProfile').onsubmit = async event => {
      event.preventDefault();
      const form = event.currentTarget;
      const data = Object.fromEntries(new FormData(form));
      try {
        window.FnBDB.updateIngredientProfile(id, {...data, minThreshold: Number(data.minThreshold)});
        await window.FnBSQL.flush();
        window.closeModal('dynamicActionModal');
      } catch (failure) { form.querySelector('output').textContent = failure.message; }
    };
  };

  window.openStocktakeReconciliation = function (id) {
    const raw = window.FnBDB.getInventoryAndMarketAnalysis().items.find(row => row.id === id);
    if (!raw?.unexplainedVarianceQty) return;
    openDynamicModal('Cân đối sổ kho · ' + raw.name, `<form id="stockReconciliation" class="ops-form modal-ops-form">
      <p class="form-note">Tồn sổ ${raw.theoreticalEnding} ${escapeHtml(raw.stockUnit)} · Tồn đếm ${raw.actualPhysicalCount} ${escapeHtml(raw.stockUnit)}.
      Xác nhận để ghi chênh lệch vào sổ kho.</p>
      <label class="form-note">Lý do điều chỉnh<input name="reason" required minlength="3" maxlength="160"></label><output aria-live="polite"></output>
      </form>`, '<button id="stockReconciliationSubmit" type="submit" form="stockReconciliation" class="btn-touch btn-primary">Ghi điều chỉnh</button>');
    $('stockReconciliation').onsubmit = async event => {
      event.preventDefault();
      const form = event.currentTarget;
      const button = $('stockReconciliationSubmit');
      if (button.disabled) return;
      button.disabled = true;
      try {
        if (!window.FnBDB.reconcileStocktake(id, { book:Math.round(raw.theoreticalEnding * 1e6),
          counted:Math.round(raw.actualPhysicalCount * 1e6) }, form.elements.reason.value)) {
          throw new Error('Số tồn đã đổi hoặc thiếu lý do. Mở lại phiếu và kiểm tra số tồn.');
        }
        await window.FnBSQL.flush();
        if (button.isConnected) window.closeModal('dynamicActionModal');
        showToast('Đã cân đối sổ kho', raw.name, 'success');
      } catch (error) { form.querySelector('output').textContent = error.message; }
      finally { button.disabled = false; }
    };
  };

  window.onPhysicalStocktakeChange = async function (rawId, input) {
    const parsed = parsePositiveNumberStrict(input.value, true);
    if (parsed === null) {
      showToast('Số lượng kiểm kê không hợp lệ!', 'Không được xóa trắng, nhập chữ hoặc số âm. Đã khôi phục số tồn thực tế cũ.', 'danger');
      input.value = input.defaultValue;
      return;
    }
    const updated = window.FnBDB.recordInventoryWasteOrStocktake({
      rawId: rawId,
      actualPhysicalCount: parsed,
      expectedCount: Number(input.defaultValue),
      reason: 'Kiểm kê thực tế trên bảng Quản lý Kho'
    });
    const current = () => window.FnBDB.getState().rawMaterials.find(raw => raw.id === rawId).actualPhysicalCount;
    if (!updated) {
      input.defaultValue = input.value = current();
      showToast('Tồn thực tế vừa thay đổi', 'Kiểm tra số tồn mới trước khi nhập lại.', 'warning');
      return;
    }
    try {
      await window.FnBSQL.flush();
      input.defaultValue = input.value = current();
      showToast('Đã cập nhật tồn thực tế', updated.name, 'success');
    } catch { input.defaultValue = input.value = current(); }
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
        '<output id="wasteStatus" aria-live="polite"></output>' +
      '</div>',
      '<button type="button" class="btn-touch btn-outline" onclick="window.closeModal(\'dynamicActionModal\')">Hủy</button>' +
        '<button id="confirmWaste" type="button" class="btn-touch btn-primary" onclick="window.confirmWasteSpoilage()">Ghi nhận xuất hủy</button>'
    );
  };

  window.confirmWasteSpoilage = async function () {
    const button = $('confirmWaste');
    if (!button || button.disabled) return;
    $('wasteStatus').textContent = '';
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
    button.disabled = true;
    try {
      await window.FnBSQL.flush();
      if (button.isConnected) window.closeModal('dynamicActionModal');
      showToast('Đã ghi nhận xuất hủy', 'Đã trừ ' + qty + ' ' + updated.stockUnit + ' ' + updated.name, 'success');
    } catch (error) { if (button.isConnected) $('wasteStatus').textContent = error.message; }
    finally { button.disabled = false; }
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
        '<button id="confirmKpiBonus" type="button" class="btn-touch btn-success" onclick="window.confirmKpiBonus()">Cộng thưởng</button>'
    );
  };

  window.confirmKpiBonus = async function () {
    const button = $('confirmKpiBonus');
    if (!button || button.disabled) return;
    const empId = $('kpiStaffSelect') ? $('kpiStaffSelect').value : '';
    const amount = parsePositiveNumberStrict($('kpiBonusAmountInput') ? $('kpiBonusAmountInput').value : '', false);
    if (!Number.isSafeInteger(amount) || amount <= 0) {
      showToast('Số tiền thưởng không hợp lệ!', 'Vui lòng nhập số dương > 0.', 'danger');
      return;
    }
    const st = window.FnBDB.getState();
    const target = st.staffPayroll.find(function (e) { return e.id === empId; });
    if (!target) return;
    button.disabled = true;
    try {
      if (!window.FnBDB.incrementStaffBonus(target.id, amount)) {
        showToast('Số tiền thưởng không hợp lệ', 'Kiểm tra số tiền và nhân viên.', 'warning');
        return;
      }
      await window.FnBSQL.flush();
      if (button.isConnected) window.closeModal('dynamicActionModal');
      showToast('Đã cộng thưởng KPI', formatVND(amount) + ' · ' + target.name, 'success');
    } catch { /* Keep the form open when the server rejects the change. */ }
    finally { button.disabled = false; }
  };

  const ledgerPageSize = 50;
  const auditPageSize = 25;

  function filteredLedger(limit, offset = 0) {
    const from = $('ledgerFrom').value;
    const to = $('ledgerTo').value;
    if (from && to && from > to) return null;
    return window.FnBSQL.report(from, to, $('ledgerChannel').value, limit, offset);
  }

  function renderSalesLedger() {
    let report = filteredLedger(ledgerPageSize, uiState.ledgerPage * ledgerPageSize);
    const body = $('ledgerBody');
    if (!report) {
      $('ledgerSummary').textContent = 'Ngày kết thúc phải bằng hoặc sau ngày bắt đầu.';
      body.innerHTML = '';
      $('ledgerFeeStatus').textContent = '';
      $('ledgerPagination').hidden = true;
      return;
    }
    const pages = Math.max(1, Math.ceil((report.totals.orders + report.totals.refund_count) / ledgerPageSize));
    if (uiState.ledgerPage >= pages) {
      uiState.ledgerPage = pages - 1;
      report = filteredLedger(ledgerPageSize, uiState.ledgerPage * ledgerPageSize);
    }
    $('ledgerPagination').hidden = pages <= 1;
    $('ledgerPageStatus').textContent = (uiState.ledgerPage + 1) + ' / ' + pages;
    $('ledgerPrevious').disabled = uiState.ledgerPage === 0;
    $('ledgerNext').disabled = uiState.ledgerPage + 1 >= pages;
    const totals = report.totals;
    const margin = totals.after_refunds_before_tax - totals.net_accounting_cogs - totals.channel_fee - totals.payment_fee;
    $('ledgerSummary').innerHTML = [
      ['Đơn đã ghi nhận', totals.orders],
      ['Tổng đã thu', formatVND(totals.total)],
      ['Đã hoàn trong kỳ', formatVND(totals.refunded)],
      ['Thực thu sau hoàn', formatVND(totals.net_collected)],
      ['Doanh thu chưa VAT sau hoàn', formatVND(totals.after_refunds_before_tax)],
      ['Giá vốn WAC sau hoàn kho', formatVND(totals.net_accounting_cogs)],
      ['Phí kênh và thanh toán đã ghi', formatVND(totals.channel_fee + totals.payment_fee)],
      ['Còn lại sau giá vốn và phí đã ghi', formatVND(margin)]
    ].map(([label, value]) => `<div><span>${label}</span><strong>${value}</strong></div>`).join('');
    if (totals.orders_with_unknown_fees) {
      $('ledgerFeeStatus').textContent = totals.orders_with_unknown_fees + ' đơn chuyển từ bản cũ chưa có dữ liệu phí.';
    } else {
      $('ledgerFeeStatus').textContent = '';
    }
    body.innerHTML = report.events.map(order => `
      <tr><td>${escapeHtml(order.order_number)}${order.kind === 'REFUND' ? ' · Hoàn tiền' : ''}</td><td>${escapeHtml(order.event_at)}</td>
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
    const headers = ['Đơn', 'Thời gian', 'Loại giao dịch', 'Kênh', 'Vị trí', 'Thanh toán', 'Tạm tính', 'Giảm giá',
      'Doanh thu trước VAT', 'VAT', 'Thực thu', 'Giá vốn WAC', 'Giá vốn tham chiếu', 'Phí kênh', 'Phí thanh toán', 'Thời gian hoàn', 'Số tiền hoàn'];
    const rows = report.events.map(o => [o.order_number, o.event_at, o.kind === 'REFUND' ? 'Hoàn tiền' : 'Bán', o.channel, o.service_location,
      o.payment_method, o.subtotal, o.discount, o.net_before_tax, o.vat_amount,
      o.total, o.accounting_cogs, o.market_cogs, o.channel_fee, o.payment_fee, o.refunded_at, o.refund_amount]);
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
    if (uiState.activeAdminTab === 'accounts') window.CafeCloud.renderAccounts();
    const st = window.FnBDB.getState();

    // 4A. RBAC Matrix
    const rbacBody = $('rbacMatrixTableBody');
    if (uiState.activeAdminTab === 'rbac' && rbacBody) {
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

    if (uiState.activeAdminTab === 'audit') renderAuditLogs();
    if (uiState.activeAdminTab !== 'taxconfig' || uiState.taxConfigDirty) return;
    if (st.taxConfig) {
      const vatSel = $('cfgVatRate');
      if (vatSel && document.activeElement !== vatSel) {
        vatSel.value = st.taxConfig.taxMethod === 'DIRECT_HKD' ? '4.5' : String(st.taxConfig.defaultBeverageVatPct ?? 8);
      }
      const modeSel = $('cfgTaxInclusive');
      if (modeSel && document.activeElement !== modeSel) {
        modeSel.value = st.taxConfig.vatPriceMode || 'INCLUSIVE';
      }
    }
    for (const [inputId, expenseId] of [['cfgRentMonthly', 'OPEX-01'], ['cfgUtilitiesMonthly', 'OPEX-02']]) {
      const input = $(inputId);
      const expense = st.fixedOpexItems?.find(item => item.id === expenseId);
      if (input && expense && document.activeElement !== input) input.value = expense.monthlyAmount;
    }
  }

  function renderAuditLogs() {
    const query = searchText($('auditSearch').value);
    const day = $('auditDate').value;
    const logs = (window.FnBDB.getState().auditLogs || []).filter(log =>
      (!day || log.timestamp.startsWith(day)) && searchText([log.actor, log.action, log.entity, log.summary].join(' ')).includes(query));
    const pages = Math.max(1, Math.ceil(logs.length / auditPageSize));
    uiState.auditPage = Math.min(uiState.auditPage, pages - 1);
    $('auditPageStatus').textContent = (uiState.auditPage + 1) + ' / ' + pages + ' · ' + logs.length + ' sự kiện';
    $('auditPrevious').disabled = uiState.auditPage === 0;
    $('auditNext').disabled = uiState.auditPage + 1 >= pages;
    const offset = uiState.auditPage * auditPageSize;
    $('auditLogsTableBody').innerHTML = logs.slice(offset, offset + auditPageSize).map(function (log) {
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
    }).join('') || '<tr><td colspan="6">Chưa có sự kiện phù hợp.</td></tr>';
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
    requireManagerPinOrExecute('PERM_SYS_CONFIG', 'Lưu cấu hình Thuế GTGT & Chi phí cố định OPEX', async function () {
      const form = $('taxAndOpexForm');
      const controls = $('taxAndOpexFields');
      if (controls.disabled || !form.reportValidity()) return;
      const vatRate = Number($('cfgVatRate').value);
      const rent = $('cfgRentMonthly').valueAsNumber;
      const utilities = $('cfgUtilitiesMonthly').valueAsNumber;
      const config = {
        taxMethod: vatRate === 4.5 ? 'DIRECT_HKD' : 'DEDUCTION',
        defaultBeverageVatPct: vatRate === 4.5 ? 8 : vatRate,
        vatPriceMode: $('cfgTaxInclusive').value
      };
      controls.disabled = true;
      try {
        if (!window.FnBDB.updateTaxConfig(config, { rent, utilities })) throw new Error('Kiểm tra lại số tiền thuê mặt bằng và điện nước.');
        await window.FnBSQL.flush();
        uiState.taxConfigDirty = false;
        showToast('Đã lưu cấu hình thuế và chi phí cố định', 'Mặt bằng ' + formatVND(rent) + ' · Điện nước ' + formatVND(utilities), 'success');
      } catch (error) {
        showToast('Chưa lưu được cấu hình', error.message, 'warning');
      } finally {
        controls.disabled = false;
      }
    }, 'ADMIN');
  };

  window.resetAllPrototypeData = async function () {
    if (!window.confirm('Xóa đơn, báo giá và thay đổi đã lưu trên trình duyệt này để nạp lại dữ liệu mẫu?')) return;
    if (window.CafeCloud.isActive()) return;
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

  function initKeyboardAndSearchEvents() {
    document.addEventListener('click', function () {
      hideCustomContextMenu();
    });

    const searchInput = $('posSearchInput');
    if (searchInput) {
      for (const eventName of ['input', 'search', 'compositionend']) {
        searchInput.addEventListener(eventName, event => {
          uiState.searchQuery = event.target.value;
          renderPosCategoriesAndMenu();
        });
      }
      searchInput.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter' && !ev.isComposing) {
          ev.preventDefault();
          const q = searchText(searchInput.value);
          if (!q) return;
          const items = window.FnBDB.getState().menuItems.filter(item => !item.archived && !item.isOutOfStock);
          const match = items.find(item => searchText(item.sku) === q || searchText(item.shortcut) === q) ||
            items.find(item => matchesMenuSearch(item, q));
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
        window.switchStaffTab(uiState.activeStaffTab === 'pickup' ? 'pos' : 'pickup');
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
        document.querySelectorAll('.modal-backdrop.open').forEach(modal => window.closeModal(modal.id));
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
      if (tabParam) {
        if (uiState.activeRole === 'staff' && ['pos', 'pickup', 'kds', 'delivery', 'history', 'zreport'].includes(tabParam)) uiState.activeStaffTab = tabParam;
        if (uiState.activeRole === 'manager' && ['dashboard', 'catalog', 'market-bom', 'inventory', 'payroll', 'pnl'].includes(tabParam)) uiState.activeManagerTab = tabParam;
        if (uiState.activeRole === 'admin' && ['general', 'accounts', 'rbac', 'sync', 'audit', 'taxconfig'].includes(tabParam)) uiState.activeAdminTab = tabParam;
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
    ['marketFilterCategory','marketFilterSearch'].forEach(id => $(id).addEventListener('input', renderMarketPriceAndBomPanel));
    ['stockFilterCategory','stockFilterSearch'].forEach(id => $(id).addEventListener('input', renderInventoryAvtPanel));
    ['historySearch', 'historyDate', 'historyStatus'].forEach(id => $(id).addEventListener('input', function () {
      uiState.historyPage = 0;
      renderOrderHistory();
    }));
    [['historyPrevious', -1], ['historyNext', 1]].forEach(([id, step]) => $(id).addEventListener('click', function () {
      uiState.historyPage = Math.max(0, uiState.historyPage + step);
      renderOrderHistory();
    }));
    $('historyOrders').addEventListener('click', function (event) {
      const id = event.target.closest('[data-receipt]')?.dataset.receipt;
      if (!id || !window.CafeCloud.tabAllowed('history')) return;
      const order = window.FnBDB.getState().completedOrders.find(entry => entry.id === id && entry.isSessionOrder);
      if (order) showReceiptPreviewModal(order);
    });
    $('ledgerFilters').addEventListener('change', () => { uiState.ledgerPage = 0; renderSalesLedger(); });
    $('auditFilters').addEventListener('input', () => { uiState.auditPage = 0; renderAuditLogs(); });
    for (const [section, render] of [['ledger', renderSalesLedger], ['audit', renderAuditLogs]]) {
      $(section + 'Previous').onclick = () => { uiState[section + 'Page']--; render(); };
      $(section + 'Next').onclick = () => { uiState[section + 'Page']++; render(); };
    }
    $('pnlScenario').addEventListener('toggle', event => {
      if (event.currentTarget.open) window.renderPnlStatement();
    });
    $('inventoryAvtTableBody').addEventListener('focusout', event => {
      if (event.target.matches('[data-stock-count]')) requestAnimationFrame(() => {
        if (uiState.activeRole === 'manager' && uiState.activeManagerTab === 'inventory') renderInventoryAvtPanel();
      });
    });
    window.addEventListener('fnb-sql-commit', function () {
      if (uiState.activeRole !== 'manager') return;
      if (uiState.activeManagerTab === 'dashboard') renderManagerDashboard();
      if (uiState.activeManagerTab === 'pnl') renderSalesLedger();
    });
    $('ledgerFilters').addEventListener('submit', event => event.preventDefault());
    $('dynamicActionModal').addEventListener('keydown', event => {
      const modal = event.currentTarget;
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        if (!modal.querySelector('#confirmQrPayment:disabled')) window.closeModal(modal.id);
      } else if (event.key === 'Tab') {
        const controls = [...modal.querySelectorAll(modalControls)].filter(control => control.getClientRects().length);
        const edge = event.shiftKey ? controls.at(0) : controls.at(-1);
        if (document.activeElement !== edge) return;
        event.preventDefault();
        (event.shiftKey ? controls.at(-1) : controls.at(0))?.focus();
      }
    });
    $('zReportOtherCash').addEventListener('change', event => {
      if (!event.currentTarget.reportValidity()) return;
      uiState.zReportOtherCash = event.currentTarget.valueAsNumber;
      renderZReportPanel();
    });
    const taxForm = $('taxAndOpexForm');
    taxForm.addEventListener('input', () => { uiState.taxConfigDirty = true; });
    taxForm.addEventListener('submit', event => {
      event.preventDefault();
      window.saveTaxAndOpexConfig();
    });
    window.addEventListener('afterprint', clearPrintDocument);
    applyRoleUiSwitch(uiState.activeRole);
    if (uiState.activeRole === 'staff') window.switchStaffTab(uiState.activeStaffTab);
    if (uiState.activeRole === 'manager') activateManagerTabInternal(uiState.activeManagerTab);
    if (uiState.activeRole === 'admin') window.switchAdminTab(uiState.activeAdminTab);
    window.CafeCloud.bind({
      enter(role) {
        const view = role === 'ADMIN' ? 'admin' : role === 'MANAGER' ? 'manager' : 'staff';
        if (role === 'BARISTA') uiState.activeStaffTab = 'kds';
        if (role === 'ADMIN') uiState.activeAdminTab = 'accounts';
        applyRoleUiSwitch(view);
        if (view === 'staff') window.switchStaffTab(uiState.activeStaffTab);
        if (view === 'manager') activateManagerTabInternal(uiState.activeManagerTab);
        if (view === 'admin') window.switchAdminTab(uiState.activeAdminTab);
      },
      toast: showToast, modal: openDynamicModal, escape: escapeHtml, publicUpdate: renderAll
    });
    startLiveTimers();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initApp);
  } else {
    initApp();
  }
})();
