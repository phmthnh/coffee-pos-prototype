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
  const uiState = {
    activeRole: 'staff',          // 'staff' | 'customer' | 'manager' | 'admin'
    activeStaffTab: 'pos',        // 'pos' | 'tables' | 'kds' | 'zreport'
    activeManagerTab: 'dashboard',// 'dashboard' | 'market-bom' | 'inventory' | 'payroll' | 'pnl'
    activeAdminTab: 'rbac',       // 'rbac' | 'sync' | 'audit' | 'taxconfig'
    selectedCategory: 'ALL',      // 'ALL' | 'COFFEE' | 'TEA' | 'FREEZE' | 'PASTRY'
    qrSelectedCategory: 'ALL',    // 'ALL' | 'COFFEE' | 'TEA' | 'FREEZE' | 'PASTRY'
    searchQuery: '',
    selectedCartUid: null,
    ExpandedCartModifierUid: null,
    buzzerNumber: 12,
    pendingPinCallback: null,
    pendingPinReason: '',
    splitSelectedUids: {},
    splitMode: 'ITEMS',           // 'ITEMS' | 'EQUAL'
    splitEqualParts: 2,
    zReportCounts: {
      500000: 12,
      200000: 15,
      100000: 10,
      50000: 6,
      20000: 5,
      10000: 4,
      5000: 2,
      2000: 0,
      1000: 0
    },
    qrCart: [
      { itemId: 'MN-08', name: 'Trà Sen Vàng (Hạt Sen & Kem Macchiato)', size: 'L', price: 65000, qty: 1, sugar: '70', ice: 'LESS', toppings: [], note: '' },
      { itemId: 'MN-01', name: 'Phin Sữa Đá Highlands', size: 'M', price: 39000, qty: 1, sugar: '100', ice: 'NORMAL', toppings: [], note: '' }
    ],
    qrTableName: 'Bàn 09',
    qrMember: null,
    qrCustomizingItem: null
  };

  const CATEGORY_MAP = {
    ALL: null,
    COFFEE: 'coffee',
    TEA: 'tea',
    FREEZE: 'freeze',
    PASTRY: 'bakery'
  };

  const CATEGORY_ICONS = {
    coffee: '☕',
    tea: '🍵',
    freeze: '🧊',
    bakery: '🥐'
  };

  // ============================================================================
  // 2. HELPER UTILITIES & TOAST NOTIFICATIONS
  // ============================================================================
  function $(id) {
    return document.getElementById(id);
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
      btn.classList.toggle('active', btn.getAttribute('data-role') === role);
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
    ['pos', 'tables', 'kds', 'zreport'].forEach(function (t) {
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
    document.querySelectorAll('[data-mgr-tab]').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-mgr-tab') === tab);
    });
    ['dashboard', 'market-bom', 'inventory', 'payroll', 'pnl'].forEach(function (t) {
      const panel = $('mgr-panel-' + t);
      if (panel) panel.classList.toggle('active', t === tab);
    });
    renderManagerView();
  }

  window.switchAdminTab = function (tab) {
    uiState.activeAdminTab = tab;
    document.querySelectorAll('[data-admin-tab]').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-admin-tab') === tab);
    });
    ['rbac', 'sync', 'audit', 'taxconfig'].forEach(function (t) {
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
      label.textContent = next === 'dark' ? '☀️ Sáng/Tối' : '🌙 Giao Diện Tối';
    }
    showToast('Đã chuyển giao diện', 'Chế độ hiển thị: ' + (next === 'dark' ? 'Dark Espresso (Chống chói quầy Bar)' : 'Light Daylight (Sáng rõ văn phòng)'), 'info');
  };

  window.openDualWindow = function () {
    const url = window.location.pathname + '?role=customer';
    window.open(url, '_blank', 'width=1180,height=800');
    showToast(
      'Đã mở Cửa sổ phụ Khách hàng (CFD)',
      'Mọi thao tác thêm món, đổi Size, áp Voucher ở màn hình POS này sẽ đồng bộ tức thì sang cửa sổ phụ qua BroadcastChannel!',
      'success'
    );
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
    const inv = window.FnBDB.getInventoryAndMarketAnalysis();

    const kdsCountEl = $('navKdsCount');
    if (kdsCountEl) kdsCountEl.textContent = String((st.kdsTickets || []).length);

    const kdsTabBadge = $('kdsPendingTabBadge');
    if (kdsTabBadge) kdsTabBadge.textContent = (st.kdsTickets || []).length + ' đơn chờ';

    const priceAlertEl = $('navPriceAlertCount');
    if (priceAlertEl) priceAlertEl.textContent = String(inv.summary.priceCreepCount);

    const mgrCreepBadge = $('mgrPriceCreepBadge');
    if (mgrCreepBadge) mgrCreepBadge.textContent = inv.summary.priceCreepCount + ' Cảnh báo giá';

    const shiftBadge = $('activeShiftBadge');
    if (shiftBadge && st.shiftInfo) {
      shiftBadge.textContent = st.shiftInfo.shiftCode + ': ' + st.shiftInfo.cashierName;
    }

    const parkedCount = $('parkedCountText');
    if (parkedCount) parkedCount.textContent = String((st.heldOrders || []).length);

    const occupiedCount = (st.tables || []).filter(function (t) { return t.status === 'OCCUPIED'; }).length;
    const occBadge = $('occupiedTableCountBadge');
    if (occBadge) occBadge.textContent = occupiedCount + '/' + (st.tables || []).length + ' Bàn';
  }

  // ============================================================================
  // 6. ROLE 1: STAFF POS, FLOOR PLAN, KDS & Z-REPORT
  // ============================================================================
  function renderStaffView() {
    renderPosCategoriesAndMenu();
    renderPosActiveCart();
    renderFloorPlanTables();
    renderKdsWorkspace();
    renderZReportPanel();
  }

  window.filterCategory = function (catCode) {
    uiState.selectedCategory = catCode || 'ALL';
    document.querySelectorAll('#posCategoriesList .cat-touch-btn').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-category') === uiState.selectedCategory);
    });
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
    const enrichedMenu = window.FnBDB.getMenuWithDynamicCosting('M', activeChannel);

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
      btn.classList.toggle('active', cat === uiState.selectedCategory);
    });

    document.querySelectorAll('#posChannelGroup .channel-pill-btn').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-channel') === activeChannel);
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
      const icon = CATEGORY_ICONS[item.iconType] || '☕';
      const pS = item.prices.S || item.prices.M;
      const pM = item.prices.M;
      const pL = item.prices.L || item.prices.M;
      const isBakery = item.iconType === 'bakery';
      const soldOutClass = item.isOutOfStock ? ' sold-out' : '';
      const marginColor = item.marketGrossMarginPct < 68 ? 'color:var(--status-warning);' : 'color:var(--status-success);';

      return (
        '<article class="product-touch-card' + soldOutClass + '" ' +
          'data-product-id="' + escapeHtml(item.id) + '" ' +
          'data-sku="' + escapeHtml(item.shortcut || item.sku) + '" ' +
          'oncontextmenu="window.onProductCardContextMenu(event, \'' + escapeHtml(item.id) + '\')" ' +
          'style="' + (item.isOutOfStock ? 'opacity:0.55; filter:grayscale(0.6);' : '') + '">' +
          '<div class="product-card-top" onclick="window.quickAddProduct(\'' + escapeHtml(item.id) + '\', \'M\')">' +
            '<div class="product-avatar">' + icon + '</div>' +
            '<div class="product-meta-badges" style="display:flex; align-items:center; gap:4px; flex-wrap:wrap; justify-content:flex-end;">' +
              '<span class="sku-shortcut-tag">SKU: ' + escapeHtml(item.shortcut || item.sku) + '</span>' +
              '<span class="margin-mini-tag" style="' + marginColor + '">COGS: ' + formatVND(item.marketCost) + ' (' + item.marketGrossMarginPct + '%)</span>' +
              '<button type="button" class="qty-touch-btn" style="width:28px; height:28px; font-size:14px;" title="Tùy chọn món (Cảm ứng / Chuột phải)" onclick="event.stopPropagation(); window.openTouchContextMenuForButton(event, \'PRODUCT\', \'' + escapeHtml(item.id) + '\')">⋮</button>' +
            '</div>' +
          '</div>' +
          '<div class="product-card-body" onclick="window.quickAddProduct(\'' + escapeHtml(item.id) + '\', \'M\')">' +
            '<h3 class="product-title">' + escapeHtml(item.name) + (item.isOutOfStock ? ' [HẾT HÀNG 86]' : '') + '</h3>' +
            '<div class="product-price-range">' +
              (isBakery
                ? (formatVND(pM) + ' / phần • Đã bán: ' + item.soldCountToday)
                : (Math.round(pS / 1000) + 'k • ' + Math.round(pM / 1000) + 'k • ' + Math.round(pL / 1000) + 'k • Đã bán: ' + item.soldCountToday)) +
            '</div>' +
          '</div>' +
          '<div class="size-quick-matrix">' +
            (isBakery
              ? '<button type="button" class="size-tap-btn default-size" style="grid-column:1/-1;" onclick="window.quickAddProduct(\'' + escapeHtml(item.id) + '\', \'M\')">' +
                  '<span class="size-label">CHẠM THÊM MÓN ★</span><span class="size-price">' + formatVND(pM) + '</span>' +
                '</button>'
              : '<button type="button" class="size-tap-btn" onclick="window.quickAddProduct(\'' + escapeHtml(item.id) + '\', \'S\')">' +
                  '<span class="size-label">S</span><span class="size-price">' + Math.round(pS / 1000) + 'k</span>' +
                '</button>' +
                '<button type="button" class="size-tap-btn default-size" onclick="window.quickAddProduct(\'' + escapeHtml(item.id) + '\', \'M\')">' +
                  '<span class="size-label">M ★</span><span class="size-price">' + Math.round(pM / 1000) + 'k</span>' +
                '</button>' +
                '<button type="button" class="size-tap-btn" onclick="window.quickAddProduct(\'' + escapeHtml(item.id) + '\', \'L\')">' +
                  '<span class="size-label">L</span><span class="size-price">' + Math.round(pL / 1000) + 'k</span>' +
                '</button>'
            ) +
          '</div>' +
        '</article>'
      );
    }).join('');
  }

  window.quickAddProduct = function (itemId, sizeCode) {
    requireManagerPinOrExecute('PERM_POS_SELL', 'Thêm món và tạo đơn hàng POS', function () {
      const st = window.FnBDB.getState();
      const item = st.menuItems.find(function (m) { return m.id === itemId; });
      if (!item) return;
      if (item.isOutOfStock) {
        showToast('Món đang tạm hết hàng (86)!', 'Bấm nút ⋮ hoặc Click chuột phải vào thẻ món để mở bán trở lại.', 'warning');
        return;
      }
      const summary = window.FnBDB.addToCart(itemId, { size: sizeCode || 'M', sugar: '100', ice: 'NORMAL', toppings: [], qty: 1 });
      if (summary && summary.cart.items.length) {
        const lastItem = summary.cart.items[summary.cart.items.length - 1];
        uiState.selectedCartUid = lastItem.uid;
      }
    }, 'CASHIER');
  };

  function renderPosActiveCart() {
    const st = window.FnBDB.getState();
    const summary = window.FnBDB.getActiveCartSummary();
    const cart = summary.cart;

    if (cart.items.length && (!uiState.selectedCartUid || !cart.items.some(function (i) { return i.uid === uiState.selectedCartUid; }))) {
      uiState.selectedCartUid = cart.items[cart.items.length - 1].uid;
    }

    const orderCodeEl = $('currentOrderCode');
    if (orderCodeEl) orderCodeEl.textContent = cart.orderNumber || '#093';

    const channelMap = {
      DINE_IN: 'Tại Quán',
      TAKEAWAY: 'Mang Đi',
      GRABFOOD: 'GrabFood 22%',
      SHOPEEFOOD: 'ShopeeFood 20%'
    };
    const chBadge = $('currentChannelBadge');
    if (chBadge) chBadge.textContent = channelMap[cart.channel] || cart.channel;

    const tblText = $('selectedTableText');
    if (tblText) tblText.textContent = cart.tableName || 'Bàn 01';

    const buzzerEl = $('selectedBuzzerText');
    const activeBuzzer = cart.buzzerNumber || uiState.buzzerNumber;
    if (buzzerEl) buzzerEl.textContent = String(activeBuzzer).padStart(2, '0');

    // Member Loyalty Bar
    const memNameEl = $('activeMemberName');
    const memTierEl = $('activeMemberTier');
    if (cart.customerId) {
      const mem = st.loyaltyMembers.find(function (m) { return m.id === cart.customerId; });
      if (mem) {
        if (memNameEl) memNameEl.textContent = mem.name + ' (' + mem.phone + ')';
        if (memTierEl) {
          memTierEl.textContent = 'Hạng ' + mem.tier + ' ★ • ' + mem.points.toLocaleString('vi-VN') + ' Beans • Ưu đãi -' + mem.discountPct + '% (' + formatVND(summary.memberDiscount) + ')' +
            (cart.voucherCode ? ' + Voucher ' + cart.voucherCode : '');
        }
      }
    } else {
      if (memNameEl) memNameEl.textContent = 'Khách vãng lai (Chạm hoặc bấm F2 để gắn SĐT)';
      if (memTierEl) memTierEl.textContent = cart.voucherCode ? ('Đã áp mã Voucher: ' + cart.voucherCode) : 'Chưa áp thẻ thành viên • Chạm để tra cứu SĐT';
    }

    // Cart Items List
    const listEl = $('posCartItemsList');
    if (listEl) {
      if (!cart.items.length) {
        listEl.innerHTML =
          '<div style="padding:36px 16px; text-align:center; color:var(--text-muted);">' +
            '<div style="font-size:32px; margin-bottom:8px;">☕</div>' +
            '<div style="font-weight:700; color:var(--text-secondary);">Giỏ hàng đang trống</div>' +
            '<div style="font-size:12px; margin-top:4px;">Chạm vào nút <strong>[S] [M] [L]</strong> trên thẻ món hoặc bấm <strong>F1</strong> gõ mã tắt (VD: <code>psd</code>, <code>tsv</code>) + Enter!</div>' +
          '</div>';
      } else {
        listEl.innerHTML = cart.items.map(function (ci, idx) {
          const isSelected = ci.uid === uiState.selectedCartUid;
          const isExpanded = ci.uid === uiState.ExpandedCartModifierUid || isSelected;
          const menuItem = st.menuItems.find(function (m) { return m.id === ci.itemId; });
          const isBakery = menuItem && menuItem.iconType === 'bakery';

          const iceLabelMap = { NORMAL: 'Đá chuẩn', LESS: 'Ít đá', SEPARATE: 'Đá riêng', NONE: 'Không đá' };
          const topText = (ci.toppings || []).map(function (t) { return '+' + t.name; }).join(', ');
          const modSummary = isBakery
            ? (ci.note || 'Nướng nóng chuẩn quầy')
            : (ci.sugar + '% Đường • ' + (iceLabelMap[ci.ice] || ci.ice) + (topText ? ' • ' + topText : '') + (ci.note ? ' • "' + ci.note + '"' : ''));

          let modifierDrawerHtml = '';
          if (isExpanded) {
            if (!isBakery) {
              const sizeBtns = ['S', 'M', 'L'].map(function (sz) {
                const active = ci.size === sz ? 'background:var(--brand-primary); color:#fff; border-color:var(--brand-primary);' : '';
                return '<button type="button" class="util-btn" style="padding:4px 10px; min-height:30px; font-size:11px; ' + active + '" onclick="event.stopPropagation(); window.changeCartItemSize(\'' + ci.uid + '\', \'' + sz + '\')">Size ' + sz + '</button>';
              }).join('');

              const sugarBtns = ['0', '30', '50', '70', '100'].map(function (sg) {
                const active = String(ci.sugar) === sg ? 'background:var(--brand-accent); color:#111; font-weight:800;' : '';
                return '<button type="button" class="util-btn" style="padding:4px 8px; min-height:28px; font-size:11px; ' + active + '" onclick="event.stopPropagation(); window.changeCartItemSugar(\'' + ci.uid + '\', \'' + sg + '\')">' + sg + '%</button>';
              }).join('');

              const iceBtns = [
                { code: 'NONE', label: '0% Đá' },
                { code: 'LESS', label: 'Ít đá' },
                { code: 'SEPARATE', label: 'Đá riêng' },
                { code: 'NORMAL', label: 'Đá chuẩn' }
              ].map(function (ic) {
                const active = ci.ice === ic.code ? 'background:var(--status-info); color:#fff;' : '';
                return '<button type="button" class="util-btn" style="padding:4px 8px; min-height:28px; font-size:11px; ' + active + '" onclick="event.stopPropagation(); window.changeCartItemIce(\'' + ci.uid + '\', \'' + ic.code + '\')">' + ic.label + '</button>';
              }).join('');

              // Display ALL 7/7 toppings (Fixed MED-01 / BUG-08)
              const toppingBtns = st.modifiers.toppings.map(function (tp) {
                const hasTop = (ci.toppings || []).some(function (t) { return t.id === tp.id; });
                const active = hasTop ? 'background:var(--status-success); color:#fff; border-color:var(--status-success);' : '';
                return '<button type="button" class="util-btn" style="padding:3px 8px; min-height:26px; font-size:10px; ' + active + '" onclick="event.stopPropagation(); window.toggleCartItemTopping(\'' + ci.uid + '\', \'' + tp.id + '\')">' + (hasTop ? '✓ ' : '+ ') + escapeHtml(tp.name) + ' (+' + Math.round(tp.price / 1000) + 'k)</button>';
              }).join('');

              modifierDrawerHtml =
                '<div style="margin-top:8px; padding-top:8px; border-top:1px dashed var(--border-subtle); display:flex; flex-direction:column; gap:6px;">' +
                  '<div style="display:flex; align-items:center; gap:5px; flex-wrap:wrap;"><span style="font-size:10px; color:var(--text-muted); width:46px;">Size:</span>' + sizeBtns + '</div>' +
                  '<div style="display:flex; align-items:center; gap:5px; flex-wrap:wrap;"><span style="font-size:10px; color:var(--text-muted); width:46px;">Đường:</span>' + sugarBtns + '</div>' +
                  '<div style="display:flex; align-items:center; gap:5px; flex-wrap:wrap;"><span style="font-size:10px; color:var(--text-muted); width:46px;">Đá:</span>' + iceBtns + '</div>' +
                  '<div style="display:flex; align-items:center; gap:5px; flex-wrap:wrap;"><span style="font-size:10px; color:var(--text-muted); width:46px;">Topping:</span>' + toppingBtns + '</div>' +
                  '<div style="display:flex; align-items:center; gap:6px;" onclick="event.stopPropagation();">' +
                    '<span style="font-size:10px; color:var(--text-muted); width:46px;">Ghi chú:</span>' +
                    '<input type="text" class="search-input" style="height:28px; padding:0 8px; font-size:11px; flex:1;" placeholder="VD: Ít sữa, để kem riêng, không ống hút..." value="' + escapeHtml(ci.note || '') + '" onchange="window.changeCartItemNote(\'' + ci.uid + '\', this.value)" />' +
                  '</div>' +
                '</div>';
            } else {
              modifierDrawerHtml =
                '<div style="margin-top:8px; padding-top:8px; border-top:1px dashed var(--border-subtle); display:flex; align-items:center; gap:6px;" onclick="event.stopPropagation();">' +
                  '<span style="font-size:10px; color:var(--text-muted); width:46px;">Ghi chú:</span>' +
                  '<input type="text" class="search-input" style="height:28px; padding:0 8px; font-size:11px; flex:1;" placeholder="VD: Nướng giòn nóng, cắt đôi..." value="' + escapeHtml(ci.note || '') + '" onchange="window.changeCartItemNote(\'' + ci.uid + '\', this.value)" />' +
                '</div>';
            }
          }

          return (
            '<div class="cart-item-card' + (isSelected ? ' selected' : '') + '" ' +
              'onclick="window.selectCartItem(\'' + ci.uid + '\')" ' +
              'oncontextmenu="window.onCartItemContextMenu(event, \'' + ci.uid + '\')">' +
              '<div class="cart-item-main">' +
                '<div class="cart-item-title-group">' +
                  '<div class="cart-item-name">' +
                    '<span>' + (idx + 1) + '. ' + escapeHtml(ci.name) + '</span>' +
                    '<span class="cart-size-pill">Size ' + escapeHtml(ci.size) + '</span>' +
                    (ci.isComplimentary ? '<span class="status-pill warning">TẶNG 0đ</span>' : '') +
                  '</div>' +
                  '<div class="cart-item-mods">' + escapeHtml(modSummary) + ' • <span class="mono" style="color:var(--text-muted);">Giá vốn BOM: ' + formatVND(ci.lineMarketCogs) + '</span></div>' +
                '</div>' +
                '<div class="cart-qty-controls" onclick="event.stopPropagation();">' +
                  '<button type="button" class="qty-touch-btn" onclick="window.adjustCartItemQty(\'' + ci.uid + '\', -1)" title="Giảm số lượng (-)">−</button>' +
                  '<span class="qty-num">' + ci.qty + '</span>' +
                  '<button type="button" class="qty-touch-btn" onclick="window.adjustCartItemQty(\'' + ci.uid + '\', 1)" title="Tăng số lượng (+)">+</button>' +
                '</div>' +
                '<div style="display:flex; align-items:center; gap:4px;">' +
                  '<div class="cart-item-price">' + formatVND(ci.lineTotal) + '</div>' +
                  '<button type="button" class="qty-touch-btn" style="width:28px; height:28px; font-size:14px;" onclick="event.stopPropagation(); window.openTouchContextMenuForButton(event, \'CART\', \'' + ci.uid + '\')" title="Thao tác món (Tặng 0đ / Tách món)">⋮</button>' +
                  '<button type="button" class="qty-touch-btn" style="color:var(--status-danger); width:28px; height:28px;" onclick="event.stopPropagation(); window.requestRemoveCartItem(\'' + ci.uid + '\')" title="Xóa món (Del)">✕</button>' +
                '</div>' +
              '</div>' +
              modifierDrawerHtml +
            '</div>'
          );
        }).join('');
      }
    }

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
      denomRow.innerHTML = suggestions.map(function (s) {
        return '<button type="button" class="cash-denom-btn" onclick="window.quickCashCheckout(' + s.val + ')">' + escapeHtml(s.label) + '</button>';
      }).join('');
    }

    // Totals Box
    if ($('cartTotalQty')) $('cartTotalQty').textContent = String(summary.totalQty);
    if ($('cartLiveBomCost')) $('cartLiveBomCost').textContent = formatVND(summary.totalMarketCogs);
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
    uiState.ExpandedCartModifierUid = uid;
    renderPosActiveCart();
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

  window.changeCartItemSugar = function (uid, sugarCode) {
    window.FnBDB.updateCartItem(uid, { sugar: sugarCode });
  };

  window.changeCartItemIce = function (uid, iceCode) {
    window.FnBDB.updateCartItem(uid, { ice: iceCode });
  };

  window.changeCartItemNote = function (uid, noteText) {
    window.FnBDB.updateCartItem(uid, { note: String(noteText || '').trim() });
  };

  window.toggleCartItemTopping = function (uid, toppingId) {
    const st = window.FnBDB.getState();
    const item = st.activeCart.items.find(function (i) { return i.uid === uid; });
    const topDef = st.modifiers.toppings.find(function (t) { return t.id === toppingId; });
    if (!item || !topDef) return;

    const current = (item.toppings || []).slice();
    const idx = current.findIndex(function (t) { return t.id === toppingId; });
    if (idx >= 0) {
      current.splice(idx, 1);
    } else {
      current.push({ id: topDef.id, name: topDef.name, price: topDef.price });
    }
    window.FnBDB.updateCartItem(uid, { toppings: current });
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

  // Member Loyalty Lookup (F2)
  window.openMemberLookupModal = function () {
    const st = window.FnBDB.getState();
    const currentId = st.activeCart.customerId;
    const members = st.loyaltyMembers || [];
    if (!members.length) return;

    const currIdx = members.findIndex(function (m) { return m.id === currentId; });
    const nextMem = members[(currIdx + 1) % members.length];

    window.FnBDB.setCartMeta({
      customerId: nextMem.id,
      customerName: nextMem.name,
      customerPhone: nextMem.phone,
      customerTier: nextMem.tier
    });
    showToast(
      'Đã gắn Khách hàng Thành viên (F2)',
      nextMem.name + ' (' + nextMem.phone + ') — Hạng ' + nextMem.tier + ' (-' + nextMem.discountPct + '% ưu đãi tự động)',
      'success'
    );
  };

  // Voucher Application (F6)
  window.openVoucherModal = function () {
    const st = window.FnBDB.getState();
    const vouchers = st.vouchers || [];
    if (!vouchers.length) return;

    const currCode = st.activeCart.voucherCode || '';
    const currIdx = vouchers.findIndex(function (v) { return v.code === currCode; });
    const nextV = currIdx + 1 < vouchers.length ? vouchers[currIdx + 1] : null;

    if (nextV) {
      window.FnBDB.setCartMeta({ voucherCode: nextV.code });
      showToast('Đã áp dụng Mã Voucher (F6)', 'Mã [' + nextV.code + ']: ' + nextV.title, 'success');
    } else {
      window.FnBDB.setCartMeta({ voucherCode: '' });
      showToast('Đã gỡ Mã Voucher', 'Đơn hàng trở về mức chiết khấu thành viên mặc định.', 'info');
    }
  };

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
      const perPerson = Math.round(summary.grandTotalPayable / n);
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
            '<span style="font-weight:700;">MỖI NGƯỜI THANH TOÁN (1/' + n + ' Bill):</span>' +
            '<span class="mono" style="font-weight:800; font-size:20px; color:var(--brand-accent);">' + formatVND(perPerson) + '</span>' +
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

  window.confirmSplitBillAction = function () {
    const st = window.FnBDB.getState();

    if (uiState.splitMode === 'EQUAL') {
      const n = uiState.splitEqualParts || 2;
      window.closeModal('splitBillModal');
      const summary = window.FnBDB.getActiveCartSummary();
      const perPerson = Math.round(summary.grandTotalPayable / n);
      window.processPayment('CASH', summary.grandTotalPayable, 0);
      showToast('Đã thanh toán Chia đều ' + n + ' người!', 'Mỗi khách thanh toán ' + formatVND(perPerson) + ' (Tổng ' + formatVND(summary.grandTotalPayable) + ').', 'success');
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
      voucherCode: '',
      items: splitItems
    }, {
      paymentMethod: 'CASH',
      source: 'Thu ngân (Tách Bill F7)',
      skipTableUpdate: true,
      auditAction: 'SPLIT_BILL_CHECKOUT'
    });

    if (!completedSub) return;

    // Remove only the split items from original cart
    st.activeCart.items = st.activeCart.items.filter(function (ci) { return !selectedUids.includes(ci.uid); });
    window.FnBDB.setCartMeta({});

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
      const change = Math.max(0, paid - summary.grandTotalPayable);
      window.processPayment('CASH', paid, change);
    }, 'CASHIER');
  };

  window.processPayment = function (method, cashGiven, changeAmount) {
    requireManagerPinOrExecute('PERM_POS_SELL', 'Thanh toán đơn hàng POS (' + (method || 'CASH') + ')', function () {
      const summary = window.FnBDB.getActiveCartSummary();
      if (!summary.cart.items.length) {
        showToast('Giỏ hàng đang trống!', 'Hãy chạm chọn món trên thực đơn trước khi bấm Thanh toán (F9/F10).', 'warning');
        return;
      }

      const completed = window.FnBDB.checkoutActiveCart({
        paymentMethod: method || 'CASH',
        source: 'POS Thu Ngân',
        buzzerNumber: uiState.buzzerNumber
      });
      if (!completed) return;

      const given = cashGiven || completed.total;
      const change = changeAmount !== undefined ? changeAmount : Math.max(0, given - completed.total);

      showReceiptPreviewModal(completed, given, change);
      showToast(
        'Thanh toán thành công đơn ' + completed.orderNumber + '!',
        'Đã đẩy lệnh pha chế sang KDS Quầy Bar, tự động trừ kho nguyên liệu BOM và cập nhật Báo cáo P&L (' + formatVND(completed.total) + ').',
        'success'
      );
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
          '<span class="mono" style="font-weight:700;">' + formatVND(ci.lineTotal || (ci.unitPrice * ci.qty)) + '</span>' +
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
            '<div style="font-weight:800; font-size:15px;">HIGHLANDS / TCH FLAGSHIP</div>' +
            '<div style="font-size:11px;">CN01 Nguyễn Huệ, Quận 1, TP.HCM</div>' +
            '<div style="font-weight:800; font-size:13px; margin-top:4px;">PHIẾU THANH TOÁN ' + escapeHtml(order.orderNumber) + ' (' + escapeHtml(order.tableName) + (order.buzzerNumber ? ' • Rung #' + order.buzzerNumber : '') + ')</div>' +
            '<div style="font-size:11px;">' + escapeHtml(order.timestamp) + ' • Phương thức: ' + escapeHtml(order.paymentMethod) + '</div>' +
          '</div>' +
          itemsRows +
          '<div style="margin-top:8px; font-size:12px; display:flex; flex-direction:column; gap:3px;">' +
            '<div style="display:flex; justify-content:space-between;"><span>Tạm tính:</span><span>' + formatVND(order.subtotal) + '</span></div>' +
            '<div style="display:flex; justify-content:space-between;"><span>Chiết khấu / Voucher:</span><span>-' + formatVND(order.discount) + '</span></div>' +
            '<div style="display:flex; justify-content:space-between;"><span>Thuế GTGT (VAT đã bóc tách):</span><span>' + formatVND(order.vatOutput) + '</span></div>' +
            '<div style="display:flex; justify-content:space-between; font-weight:800; font-size:15px; border-top:1px solid #222; padding-top:4px;"><span>TỔNG THANH TOÁN:</span><span>' + formatVND(order.total) + '</span></div>' +
            '<div style="display:flex; justify-content:space-between; font-size:11px;"><span>Khách đưa: ' + formatVND(cashGiven || order.total) + '</span><span>Tiền thừa: ' + formatVND(changeAmount || 0) + '</span></div>' +
            '<div style="font-size:10px; color:#555; margin-top:4px;">[Hạch toán ERP] Giá vốn BOM đã trừ kho: ' + formatVND(order.marketCogs) + '</div>' +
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

    grid.innerHTML = (st.tables || []).map(function (tb) {
      const meta = statusLabelMap[tb.status] || statusLabelMap.AVAILABLE;
      const isCurrent = st.activeCart && st.activeCart.tableId === tb.id;
      const itemsCount = (tb.activeItems || []).reduce(function (s, x) { return s + (x.qty || 1); }, 0);

      return (
        '<div class="table-touch-card ' + meta.cls + (isCurrent ? ' selected' : '') + '" ' +
          'onclick="window.selectTableForPos(\'' + escapeHtml(tb.id) + '\')" ' +
          'oncontextmenu="window.onTableCardContextMenu(event, \'' + escapeHtml(tb.id) + '\')">' +
          '<div style="display:flex; justify-content:space-between; align-items:center;">' +
            '<span style="font-weight:800; font-size:15px;">🪑 ' + escapeHtml(tb.name) + '</span>' +
            '<span class="status-pill ' + meta.pill + '">' + meta.text + '</span>' +
          '</div>' +
          '<div style="font-size:12px; color:var(--text-secondary); margin:6px 0;">' +
            '<span>Khu vực: <strong>' + escapeHtml(tb.zone) + '</strong> (' + tb.seats + ' ghế)</span>' +
          '</div>' +
          (tb.status === 'OCCUPIED'
            ? '<div style="padding:8px; border-radius:6px; background:var(--bg-surface-2); font-size:12px; margin-bottom:8px;">' +
                '<div>Đơn: <strong class="mono">' + escapeHtml(tb.activeOrderId || '#090') + '</strong> • ' + itemsCount + ' món • Từ ' + escapeHtml(tb.occupiedSince || '16:15') + '</div>' +
                '<div style="font-weight:800; color:var(--brand-accent); margin-top:2px;">Tạm tính: ' + formatVND(tb.currentTotal) + '</div>' +
              '</div>'
            : '<div style="padding:8px; border-radius:6px; background:var(--bg-surface-2); font-size:12px; color:var(--text-muted); margin-bottom:8px;">Sẵn sàng đón khách mới</div>'
          ) +
          '<div style="display:flex; gap:6px; margin-top:auto;" onclick="event.stopPropagation();">' +
            '<button type="button" class="btn-touch btn-primary" style="flex:1; min-height:36px; font-size:12px;" onclick="window.selectTableForPos(\'' + escapeHtml(tb.id) + '\')">' + (tb.status === 'OCCUPIED' ? 'Mở Đơn Bàn' : 'Chọn Bàn') + '</button>' +
            (tb.status !== 'AVAILABLE'
              ? '<button type="button" class="btn-touch btn-outline" style="min-height:36px; font-size:12px;" onclick="window.markTableAvailable(\'' + escapeHtml(tb.id) + '\')">Trả Bàn</button>'
              : ''
            ) +
          '</div>' +
        '</div>'
      );
    }).join('');
  }

  window.selectTableForPos = function (tableId) {
    const st = window.FnBDB.getState();
    const tb = st.tables.find(function (t) { return t.id === tableId; });
    if (!tb) return;

    // If switching to an OCCUPIED table with activeItems, park current cart if needed and load table's activeItems!
    if (tb.status === 'OCCUPIED' && tb.activeItems && tb.activeItems.length > 0 && st.activeCart.tableId !== tb.id) {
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
        const elapsedSec = Math.max(5, Math.floor((now - (tk.createdAt || (now - 60000))) / 1000));
        const mm = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
        const ss = String(elapsedSec % 60).padStart(2, '0');

        let slaClass = 'sla-normal';
        let slaPill = '<span class="status-pill success">⏱️ ' + mm + ':' + ss + ' (Chuẩn SLA)</span>';
        if (elapsedSec > 300) {
          slaClass = 'sla-urgent';
          slaPill = '<span class="status-pill danger">🚨 ' + mm + ':' + ss + ' (TRỄ SLA!)</span>';
        } else if (elapsedSec > 180) {
          slaClass = 'sla-warning';
          slaPill = '<span class="status-pill warning">⚠️ ' + mm + ':' + ss + ' (Ưu tiên)</span>';
        }

        const itemsHtml = (tk.items || []).map(function (it, idx) {
          const tops = (it.toppings || []).join(', ');
          return (
            '<div style="padding:8px 0; border-bottom:1px dashed var(--border-subtle); display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">' +
              '<div>' +
                '<div style="font-weight:800; font-size:14px;">' + it.qty + 'x ' + escapeHtml(it.name) + ' <span class="cart-size-pill">Size ' + escapeHtml(it.size) + '</span></div>' +
                '<div style="font-size:12px; color:var(--text-secondary); margin-top:2px;">• ' + escapeHtml(it.sugar) + '% Đường | ' + escapeHtml(it.ice) + (tops ? ' | <strong>+' + escapeHtml(tops) + '</strong>' : '') + '</div>' +
                (it.note ? '<div style="font-size:11px; color:var(--brand-accent); font-style:italic;">📝 Ghi chú: ' + escapeHtml(it.note) + '</div>' : '') +
              '</div>' +
              '<button type="button" class="util-btn" style="padding:4px 8px; font-size:11px;" onclick="window.previewKdsCupSticker(\'' + escapeHtml(tk.id) + '\', ' + idx + ')">🏷️ In Tem</button>' +
            '</div>'
          );
        }).join('');

        return (
          '<article class="kds-ticket-card ' + slaClass + '">' +
            '<div class="kds-ticket-header">' +
              '<div>' +
                '<div style="font-weight:800; font-size:15px;">' + escapeHtml(tk.orderNumber) + ' • ' + escapeHtml(tk.tableName) + (tk.buzzerNumber ? ' • 🔔#' + tk.buzzerNumber : '') + '</div>' +
                '<div style="font-size:11px; color:var(--text-secondary);">Kênh: ' + escapeHtml(tk.channel) + ' • Tạo bởi: ' + escapeHtml(tk.cashierName) + '</div>' +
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

  window.simulateIncomingGrabOrder = function () {
    // Route through checkoutCustomOrder so it persists in localStorage, depletes BOM, updates GrabFood fee & P&L!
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
      source: 'GrabFood Webhook API',
      skipTableUpdate: true
    });
    if (completed) {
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
  function renderCustomerView() {
    const st = window.FnBDB.getState();
    const summary = window.FnBDB.getActiveCartSummary();
    const cart = summary.cart;

    // 1. CFD Mirror
    if ($('cfdOrderMetaBadge')) {
      $('cfdOrderMetaBadge').textContent = (cart.orderNumber || '#093') + ' • ' + (cart.tableName || 'Tại quầy');
    }

    const cfdList = $('cfdCartMirrorList');
    if (cfdList) {
      if (!cart.items.length) {
        cfdList.innerHTML = '<div style="padding:28px; text-align:center; color:var(--text-muted);">Xin chào Quý khách! Mời Quý khách gọi món tại quầy.</div>';
      } else {
        cfdList.innerHTML = cart.items.map(function (ci, i) {
          const tops = (ci.toppings || []).map(function (t) { return '+' + t.name; }).join(', ');
          return (
            '<div style="display:flex; justify-content:space-between; align-items:center; padding:10px 12px; border-radius:8px; background:var(--bg-surface-2); border:1px solid var(--border-subtle);">' +
              '<div>' +
                '<div style="font-weight:800; font-size:14px;">' + (i + 1) + '. ' + escapeHtml(ci.name) + ' <span class="cart-size-pill">Size ' + escapeHtml(ci.size) + '</span> x' + ci.qty + '</div>' +
                '<div style="font-size:11px; color:var(--text-secondary);">' + ci.sugar + '% Đường • ' + escapeHtml(ci.ice) + (tops ? ' • ' + escapeHtml(tops) : '') + '</div>' +
              '</div>' +
              '<span class="mono" style="font-weight:800; font-size:14px;">' + formatVND(ci.lineTotal) + '</span>' +
            '</div>'
          );
        }).join('');
      }
    }

    if ($('cfdGrandTotalDisplay')) $('cfdGrandTotalDisplay').textContent = formatVND(summary.grandTotalPayable);
    if ($('cfdMemberName')) {
      $('cfdMemberName').textContent = cart.customerId
        ? ('👑 ' + cart.customerName + ' (Hạng ' + cart.customerTier + ')')
        : 'Khách hàng (Đọc SĐT để tích điểm)';
    }
    if ($('cfdMemberPoints')) {
      $('cfdMemberPoints').textContent = summary.totalDiscount > 0
        ? ('Đã giảm giá ưu đãi: -' + formatVND(summary.totalDiscount))
        : 'Tích 1 Bean cho mỗi 10.000đ chi tiêu';
    }
    if ($('cfdQrAmountText')) $('cfdQrAmountText').textContent = formatVND(summary.grandTotalPayable);
    if ($('cfdQrMemoText')) {
      $('cfdQrMemoText').textContent = (cart.orderNumber || 'HD093').replace('#', 'HD') + ' ' + (cart.tableName || 'QUAY');
    }

    // 2. Mobile QR Table Self-Ordering Simulator (ALL 22 ITEMS + Category Tabs + Customize + VIP Lookup)
    const qrLoyaltyStatus = $('qrLoyaltyStatusText');
    if (qrLoyaltyStatus) {
      qrLoyaltyStatus.innerHTML = uiState.qrMember
        ? ('<span style="color:var(--status-success); font-weight:700;">👑 ' + escapeHtml(uiState.qrMember.name) + ' (Hạng ' + escapeHtml(uiState.qrMember.tier) + ' • Giảm ' + uiState.qrMember.discountPct + '% • ' + uiState.qrMember.points + ' Beans)</span>')
        : 'Nhập SĐT thành viên (VD: 0901234567) để nhận ưu đãi hạng thẻ & tích Beans.';
    }

    const qrMenuContainer = $('qrMobileMenuContainer');
    if (qrMenuContainer) {
      const catFilterTabs =
        '<div style="display:flex; gap:4px; flex-wrap:wrap; padding-bottom:6px; border-bottom:1px solid var(--border-subtle);">' +
          [
            { code: 'ALL', label: 'Tất cả (' + st.menuItems.length + ')' },
            { code: 'COFFEE', label: '☕ Cà phê' },
            { code: 'TEA', label: '🍵 Trà' },
            { code: 'FREEZE', label: '🧊 Freeze' },
            { code: 'PASTRY', label: '🥐 Bánh' }
          ].map(function (c) {
            const active = uiState.qrSelectedCategory === c.code;
            return '<button type="button" class="util-btn ' + (active ? 'highlight' : '') + '" style="padding:4px 8px; font-size:11px; min-height:28px;" onclick="window.setQrCategoryFilter(\'' + c.code + '\')">' + c.label + '</button>';
          }).join('') +
        '</div>';

      const targetIcon = CATEGORY_MAP[uiState.qrSelectedCategory];
      const visibleItems = st.menuItems.filter(function (m) {
        if (m.isOutOfStock) return false;
        return !targetIcon || m.iconType === targetIcon;
      });

      const itemsHtml = visibleItems.map(function (item) {
        const icon = CATEGORY_ICONS[item.iconType] || '☕';
        const isBakery = item.iconType === 'bakery';
        return (
          '<div style="display:flex; justify-content:space-between; align-items:center; padding:10px 12px; border-radius:10px; background:var(--bg-surface-2); border:1px solid var(--border-subtle); gap:8px;">' +
            '<div style="display:flex; align-items:center; gap:10px; flex:1;">' +
              '<span style="font-size:20px;">' + icon + '</span>' +
              '<div>' +
                '<div style="font-weight:800; font-size:12px;">' + escapeHtml(item.name) + '</div>' +
                '<div style="font-size:11px; color:var(--text-secondary);">' +
                  (isBakery ? ('<strong>' + formatVND(item.prices.M) + '</strong>') : ('S: ' + Math.round(item.prices.S / 1000) + 'k • M: ' + Math.round(item.prices.M / 1000) + 'k • L: ' + Math.round(item.prices.L / 1000) + 'k')) +
                '</div>' +
              '</div>' +
            '</div>' +
            '<div style="display:flex; gap:4px; flex-wrap:wrap; justify-content:flex-end;">' +
              (isBakery
                ? '<button type="button" class="util-btn highlight" style="padding:4px 8px; font-size:11px;" onclick="window.addQrMobileItem(\'' + escapeHtml(item.id) + '\', \'M\')">+ Chọn</button>'
                : '<button type="button" class="util-btn" style="padding:4px 7px; font-size:11px;" onclick="window.addQrMobileItem(\'' + escapeHtml(item.id) + '\', \'S\')">+S</button>' +
                  '<button type="button" class="util-btn" style="padding:4px 7px; font-size:11px;" onclick="window.addQrMobileItem(\'' + escapeHtml(item.id) + '\', \'M\')">+M</button>' +
                  '<button type="button" class="util-btn highlight" style="padding:4px 7px; font-size:11px;" onclick="window.addQrMobileItem(\'' + escapeHtml(item.id) + '\', \'L\')">+L</button>' +
                  '<button type="button" class="util-btn" style="padding:4px 7px; font-size:11px;" title="Chọn % Đường, % Đá & Topping" onclick="window.openQrCustomizeModal(\'' + escapeHtml(item.id) + '\')">⚙️ Tùy chọn</button>'
              ) +
            '</div>' +
          '</div>'
        );
      }).join('');

      qrMenuContainer.innerHTML = catFilterTabs + itemsHtml;
    }

    const qrSummary = window.FnBDB.computeCartSummary({
      channel: 'DINE_IN',
      customerId: uiState.qrMember ? uiState.qrMember.id : null,
      items: uiState.qrCart
    });
    if ($('qrCartCount')) $('qrCartCount').textContent = String(qrSummary.totalQty);
    if ($('qrCartTotalAmount')) $('qrCartTotalAmount').textContent = formatVND(qrSummary.grandTotalPayable);
  }

  window.setQrCategoryFilter = function (cat) {
    uiState.qrSelectedCategory = cat || 'ALL';
    renderCustomerView();
  };

  window.triggerCfdUpsellSizeL = function () {
    const st = window.FnBDB.getState();
    const target = (st.activeCart.items || []).find(function (ci) {
      const m = st.menuItems.find(function (x) { return x.id === ci.itemId; });
      return (!m || m.iconType !== 'bakery') && (ci.size === 'M' || ci.size === 'S');
    });
    if (!target) {
      showToast('Không có đồ uống cần nâng Size L!', 'Giỏ hàng trống hoặc các đồ uống đều đã ở Size L.', 'info');
      return;
    }
    window.FnBDB.updateCartItem(target.uid, { size: 'L' });
    showToast('Khách đồng ý Upsell Size L trên CFD!', 'Đã nâng "' + target.name + '" lên Size L và đồng bộ giá + định lượng BOM tức thì.', 'success');
  };

  window.updateQrTableNumber = function (val) {
    uiState.qrTableName = val || 'Bàn 09';
    showToast('Đã chọn vị trí QR Order', 'Khách đang đặt món từ mã QR tại: ' + uiState.qrTableName, 'info');
  };

  window.lookupQrLoyaltyMember = function () {
    const phoneInput = $('qrCustomerPhoneInput');
    const phone = phoneInput ? phoneInput.value.trim() : '';
    const st = window.FnBDB.getState();
    const found = (st.loyaltyMembers || []).find(function (m) { return phone && (m.phone.includes(phone) || phone.includes(m.phone)); });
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
    const sugar = opts.sugar || '70';
    const ice = opts.ice || 'NORMAL';
    const toppings = opts.toppings || [];
    const note = opts.note || '';

    const topSig = toppings.map(function (t) { return t.id; }).sort().join(',');
    const existing = uiState.qrCart.find(function (x) {
      const xTop = (x.toppings || []).map(function (t) { return t.id; }).sort().join(',');
      return x.itemId === itemId && x.size === sz && x.sugar === sugar && x.ice === ice && xTop === topSig && (x.note || '') === note;
    });
    if (existing) {
      existing.qty += 1;
    } else {
      uiState.qrCart.push({
        itemId: item.id,
        name: item.name,
        size: sz,
        price: price,
        qty: 1,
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
    const st = window.FnBDB.getState();
    const item = st.menuItems.find(function (m) { return m.id === itemId; });
    if (!item) return;

    const topHtml = st.modifiers.toppings.map(function (tp) {
      return (
        '<label style="display:flex; align-items:center; gap:6px; padding:6px 10px; border-radius:8px; background:var(--bg-surface-2); border:1px solid var(--border-subtle); font-size:12px; cursor:pointer;">' +
          '<input type="checkbox" class="qr-custom-topping-cb" value="' + escapeHtml(tp.id) + '" />' +
          '<span>' + escapeHtml(tp.name) + ' (+' + formatVND(tp.price) + ')</span>' +
        '</label>'
      );
    }).join('');

    openDynamicModal(
      '⚙️ TÙY CHỈNH MÓN QR ORDER: ' + item.name.toUpperCase(),
      '<div style="display:flex; flex-direction:column; gap:12px;">' +
        '<div style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:10px;">' +
          '<div><label style="font-size:11px; font-weight:700;">Chọn Size:</label>' +
            '<select id="qrCustSize" class="search-input" style="padding:0 10px; margin-top:4px;">' +
              '<option value="S">Size S (' + formatVND(item.prices.S) + ')</option>' +
              '<option value="M" selected>Size M (' + formatVND(item.prices.M) + ')</option>' +
              '<option value="L">Size L (' + formatVND(item.prices.L) + ')</option>' +
            '</select></div>' +
          '<div><label style="font-size:11px; font-weight:700;">Mức Đường:</label>' +
            '<select id="qrCustSugar" class="search-input" style="padding:0 10px; margin-top:4px;">' +
              '<option value="100">100% Đường</option><option value="70" selected>70% Đường</option><option value="50">50% Đường</option><option value="30">30% Đường</option><option value="0">0% Không đường</option>' +
            '</select></div>' +
          '<div><label style="font-size:11px; font-weight:700;">Mức Đá:</label>' +
            '<select id="qrCustIce" class="search-input" style="padding:0 10px; margin-top:4px;">' +
              '<option value="NORMAL" selected>Đá bình thường</option><option value="LESS">Ít đá</option><option value="SEPARATE">Đá riêng</option><option value="NONE">Không đá</option>' +
            '</select></div>' +
        '</div>' +
        '<div><label style="font-size:11px; font-weight:700; display:block; margin-bottom:6px;">Thêm Topping:</label>' +
          '<div style="display:grid; grid-template-columns:1fr 1fr; gap:6px;">' + topHtml + '</div>' +
        '</div>' +
        '<div><label style="font-size:11px; font-weight:700;">Ghi chú cho quầy Bar:</label>' +
          '<input type="text" id="qrCustNote" class="search-input" style="padding:0 10px; margin-top:4px;" placeholder="VD: Ít sữa đặc, nhiều hạt sen..." />' +
        '</div>' +
      '</div>',
      '<button type="button" class="btn-touch btn-outline" onclick="window.closeModal(\'dynamicActionModal\')">Hủy</button>' +
      '<button type="button" class="btn-touch btn-primary" onclick="window.confirmQrCustomItem(\'' + escapeHtml(item.id) + '\')">✓ Thêm Vào Giỏ QR</button>'
    );
  };

  window.confirmQrCustomItem = function (itemId) {
    const st = window.FnBDB.getState();
    const sz = $('qrCustSize') ? $('qrCustSize').value : 'M';
    const sugar = $('qrCustSugar') ? $('qrCustSugar').value : '70';
    const ice = $('qrCustIce') ? $('qrCustIce').value : 'NORMAL';
    const note = $('qrCustNote') ? $('qrCustNote').value.trim() : '';
    const toppings = [];
    document.querySelectorAll('.qr-custom-topping-cb:checked').forEach(function (cb) {
      const tDef = st.modifiers.toppings.find(function (t) { return t.id === cb.value; });
      if (tDef) toppings.push({ id: tDef.id, name: tDef.name, price: tDef.price });
    });
    window.closeModal('dynamicActionModal');
    window.addQrMobileItem(itemId, sz, { sugar: sugar, ice: ice, toppings: toppings, note: note });
  };

  window.openQrCartReviewModal = function () {
    const qrSummary = window.FnBDB.computeCartSummary({
      channel: 'DINE_IN',
      customerId: uiState.qrMember ? uiState.qrMember.id : null,
      items: uiState.qrCart
    });
    if (!uiState.qrCart.length) {
      showToast('Giỏ hàng QR đang trống', 'Vui lòng chạm chọn món trước khi xem giỏ.', 'info');
      return;
    }

    const rows = qrSummary.cart.items.map(function (ci, i) {
      const tops = (ci.toppings || []).map(function (t) { return '+' + t.name; }).join(', ');
      return (
        '<div style="display:flex; justify-content:space-between; align-items:center; padding:10px; border-radius:8px; background:var(--bg-surface-2); border:1px solid var(--border-subtle); gap:10px;">' +
          '<div style="flex:1;">' +
            '<div style="font-weight:800; font-size:13px;">' + (i + 1) + '. ' + escapeHtml(ci.name) + ' (Size ' + escapeHtml(ci.size) + ')</div>' +
            '<div style="font-size:11px; color:var(--text-secondary);">' + ci.sugar + '% Đường • ' + escapeHtml(ci.ice) + (tops ? ' • ' + escapeHtml(tops) : '') + (ci.note ? ' • "' + escapeHtml(ci.note) + '"' : '') + '</div>' +
          '</div>' +
          '<div style="display:flex; align-items:center; gap:6px;">' +
            '<button type="button" class="qty-touch-btn" onclick="window.adjustQrCartItem(' + i + ', -1)">−</button>' +
            '<span class="qty-num">' + ci.qty + '</span>' +
            '<button type="button" class="qty-touch-btn" onclick="window.adjustQrCartItem(' + i + ', 1)">+</button>' +
            '<span class="mono" style="font-weight:800; min-width:78px; text-align:right;">' + formatVND(ci.lineTotal) + '</span>' +
            '<button type="button" class="qty-touch-btn" style="color:var(--status-danger);" onclick="window.removeQrCartItem(' + i + ')">✕</button>' +
          '</div>' +
        '</div>'
      );
    }).join('');

    openDynamicModal(
      '🛒 CHI TIẾT GIỎ HÀNG QR ORDER (' + escapeHtml(uiState.qrTableName) + ')',
      '<div style="display:flex; flex-direction:column; gap:10px;">' +
        rows +
        '<div style="padding:12px; border-radius:8px; background:var(--bg-surface-3); display:flex; flex-direction:column; gap:4px; font-size:13px;">' +
          '<div style="display:flex; justify-content:space-between;"><span>Tạm tính:</span><strong class="mono">' + formatVND(qrSummary.subtotal) + '</strong></div>' +
          '<div style="display:flex; justify-content:space-between;"><span>Ưu đãi thành viên VIP:</span><strong class="mono" style="color:var(--status-success);">-' + formatVND(qrSummary.totalDiscount) + '</strong></div>' +
          '<div style="display:flex; justify-content:space-between; font-size:16px; font-weight:800; border-top:1px solid var(--border-subtle); padding-top:6px;"><span>TỔNG THANH TOÁN:</span><span class="mono" style="color:var(--brand-accent);">' + formatVND(qrSummary.grandTotalPayable) + '</span></div>' +
        '</div>' +
      '</div>',
      '<button type="button" class="btn-touch btn-outline" onclick="window.closeModal(\'dynamicActionModal\')">Đóng</button>' +
      '<button type="button" class="btn-touch btn-primary" onclick="window.closeModal(\'dynamicActionModal\'); window.submitCustomerQrOrder()">🚀 Gửi Đơn &amp; Thanh Toán Ngay</button>'
    );
  };

  window.adjustQrCartItem = function (idx, delta) {
    if (!uiState.qrCart[idx]) return;
    uiState.qrCart[idx].qty += delta;
    if (uiState.qrCart[idx].qty <= 0) uiState.qrCart.splice(idx, 1);
    renderCustomerView();
    if (uiState.qrCart.length) window.openQrCartReviewModal();
    else window.closeModal('dynamicActionModal');
  };

  window.removeQrCartItem = function (idx) {
    uiState.qrCart.splice(idx, 1);
    renderCustomerView();
    if (uiState.qrCart.length) window.openQrCartReviewModal();
    else window.closeModal('dynamicActionModal');
  };

  window.submitCustomerQrOrder = function () {
    if (!uiState.qrCart.length) {
      showToast('Giỏ hàng QR đang trống', 'Vui lòng chọn món trên điện thoại trước khi gửi đơn.', 'warning');
      return;
    }

    // Auto-check member if phone input matches and not yet looked up
    if (!uiState.qrMember && $('qrCustomerPhoneInput')) {
      const p = $('qrCustomerPhoneInput').value.trim();
      const st = window.FnBDB.getState();
      const autoFound = (st.loyaltyMembers || []).find(function (m) { return p && m.phone === p; });
      if (autoFound) uiState.qrMember = autoFound;
    }

    // CRITICAL FIX (CRIT-07): Use independent checkoutCustomOrder(), NEVER call clearCart() or mutate cashier's activeCart!
    const completed = window.FnBDB.checkoutCustomOrder({
      channel: 'DINE_IN',
      tableName: 'QR Order • ' + uiState.qrTableName,
      customerId: uiState.qrMember ? uiState.qrMember.id : null,
      customerName: uiState.qrMember ? uiState.qrMember.name : 'Khách QR tại bàn',
      customerPhone: uiState.qrMember ? uiState.qrMember.phone : '',
      items: JSON.parse(JSON.stringify(uiState.qrCart))
    }, {
      paymentMethod: 'VIETQR',
      source: 'Khách Quét QR (' + uiState.qrTableName + ')',
      skipTableUpdate: true
    });

    if (!completed) return;
    uiState.qrCart = [];
    if ($('cfdLiveOrderStatus')) {
      $('cfdLiveOrderStatus').textContent = 'Đơn QR ' + completed.orderNumber + ' (' + formatVND(completed.total) + ') đã chuyển xuống Quầy Bar!';
    }
    renderAll();
    showToast(
      'Đã gửi đơn QR Order ' + completed.orderNumber + ' xuống Quầy Bar (KDS)!',
      'Thanh toán VietQR ' + formatVND(completed.total) + ' thành công, trừ kho BOM & hoàn toàn không ảnh hưởng đến giỏ hàng POS thu ngân tại quầy!',
      'success'
    );
  };

  window.submitVatInvoiceRequest = function () {
    const st = window.FnBDB.getState();
    const taxCode = $('vatTaxCodeInput') ? $('vatTaxCodeInput').value.trim() : '';
    const company = $('vatCompanyNameInput') ? $('vatCompanyNameInput').value.trim() : '';
    if (!taxCode || !company) {
      showToast('Thiếu thông tin xuất hóa đơn VAT', 'Vui lòng nhập đầy đủ Mã số thuế và Tên công ty.', 'warning');
      return;
    }
    const latestOrder = (st.completedOrders && st.completedOrders[0]) ? st.completedOrders[0] : null;
    const inv = window.FnBDB.issueVatInvoice({
      taxCode: taxCode,
      buyerCompany: company,
      orderId: latestOrder ? latestOrder.id : 'ORD-2411-088',
      totalPayment: latestOrder ? latestOrder.total : 143100
    });
    window.closeModal('vatInvoiceModal');
    showToast(
      'Đã phát hành Hóa đơn Điện tử GTGT!',
      'Số HĐ: ' + inv.invoiceNo + ' (' + formatVND(inv.totalPayment) + ' — ' + inv.status + ') đã lưu vào Audit Logs.',
      'success'
    );
    renderAll();
  };

  // ============================================================================
  // 8. ROLE 3: STORE MANAGER (DASHBOARD, MARKET PRICE & BOM, INVENTORY AvT, PAYROLL, 11-LINE P&L)
  // ============================================================================
  function renderManagerView() {
    renderManagerDashboard();
    renderMarketPriceAndBomPanel();
    renderInventoryAvtPanel();
    renderPayrollPanel();
    renderPnlStatement();
  }

  function renderManagerDashboard() {
    const pnl = window.FnBDB.calculatePnLReport({ costMode: 'MARKET' });
    const m = pnl.metrics;
    const p = pnl.percentages;

    if ($('kpiNetRevenue')) $('kpiNetRevenue').textContent = formatVND(m.netRevenue);
    if ($('kpiCogsPercent')) $('kpiCogsPercent').textContent = p.totalCogsPct + '%';
    if ($('kpiTheoreticalCogs')) $('kpiTheoreticalCogs').textContent = p.theoreticalBomCogsPct + '%';
    if ($('kpiVarianceCogs')) $('kpiVarianceCogs').textContent = p.wasteAndVariancePct + '%';
    if ($('kpiPrimeCostPercent')) $('kpiPrimeCostPercent').textContent = p.primeCostPct + '%';
    if ($('kpiNetProfit')) $('kpiNetProfit').textContent = formatVND(m.netProfit);
    if ($('kpiNetMarginPercent')) $('kpiNetMarginPercent').textContent = p.netProfitPct + '%';

    // Channel Mix Table (Dynamic reflection of sessionOrders by channel!)
    const chBody = $('mgrChannelMixBody');
    if (chBody) {
      const st = window.FnBDB.getState();
      const sessionOrders = (st.completedOrders || []).filter(function (o) { return o.isSessionOrder === true; });
      const baseNet = st.financialBaseline.historicalGrossRevenue - st.financialBaseline.historicalDiscountVoucher;

      const sumByCh = { DINE_IN: 0, TAKEAWAY: 0, GRABFOOD: 0, SHOPEEFOOD: 0 };
      const cntByCh = { DINE_IN: 0, TAKEAWAY: 0, GRABFOOD: 0, SHOPEEFOOD: 0 };
      sessionOrders.forEach(function (o) {
        const k = sumByCh[o.channel] !== undefined ? o.channel : 'DINE_IN';
        sumByCh[k] += (o.netBeforeTax || o.total || 0);
        cntByCh[k] += 1;
      });

      const dineGross = Math.round(baseNet * 0.44) + sumByCh.DINE_IN;
      const takeGross = Math.round(baseNet * 0.24) + sumByCh.TAKEAWAY;
      const grabGross = Math.round(baseNet * 0.20) + sumByCh.GRABFOOD;
      const shopeeGross = Math.round(baseNet * 0.12) + sumByCh.SHOPEEFOOD;

      const channels = [
        { name: '🍽️ Tại quán (Dine-in & QR Table)', orders: 3120 + cntByCh.DINE_IN, gross: dineGross, fee: Math.round(dineGross * 0.004) },
        { name: '🛍️ Mang đi (Takeaway tại quầy)', orders: 1690 + cntByCh.TAKEAWAY, gross: takeGross, fee: Math.round(takeGross * 0.004) },
        { name: '🛵 GrabFood (Chiết khấu sàn 22%)', orders: 1380 + cntByCh.GRABFOOD, gross: grabGross, fee: m.sellingExpenses.grabCommission },
        { name: '🧡 ShopeeFood (Chiết khấu sàn 20%)', orders: 840 + cntByCh.SHOPEEFOOD, gross: shopeeGross, fee: m.sellingExpenses.shopeeCommission }
      ];
      chBody.innerHTML = channels.map(function (c) {
        return (
          '<tr>' +
            '<td style="font-weight:700;">' + c.name + '</td>' +
            '<td class="mono">' + c.orders.toLocaleString('vi-VN') + ' đơn</td>' +
            '<td class="mono">' + formatVND(c.gross) + '</td>' +
            '<td class="mono" style="color:var(--status-warning);">-' + formatVND(c.fee) + '</td>' +
            '<td class="mono" style="font-weight:800; color:var(--status-success);">' + formatVND(c.gross - c.fee) + '</td>' +
          '</tr>'
        );
      }).join('');
    }

    // Top Selling Products Margin Comparison (Accounting WAC vs Market Price)
    const topBody = $('mgrTopProductsMarginBody');
    if (topBody) {
      const enriched = window.FnBDB.getMenuWithDynamicCosting('M', 'TAKEAWAY')
        .slice()
        .sort(function (a, b) { return (b.soldCountToday || 0) - (a.soldCountToday || 0); })
        .slice(0, 7);

      topBody.innerHTML = enriched.map(function (item) {
        const diff = item.marketCost - item.accountingCost;
        return (
          '<tr>' +
            '<td><strong>' + escapeHtml(item.name) + '</strong> <span style="font-size:11px; color:var(--text-muted);">(' + item.soldCountToday + ' ly/ngày)</span></td>' +
            '<td class="mono">' + formatVND(item.activeSellPrice) + '</td>' +
            '<td class="mono">' + formatVND(item.accountingCost) + ' (' + item.accountingCogsPct + '%)</td>' +
            '<td class="mono" style="font-weight:700; color:var(--brand-accent);">' + formatVND(item.marketCost) + ' <span style="font-size:11px; color:var(--status-danger);">(+' + formatVND(diff) + ')</span></td>' +
            '<td><span class="status-pill ' + (item.marketGrossMarginPct >= 70 ? 'success' : 'warning') + '">' + item.marketGrossMarginPct + '% lãi gộp</span></td>' +
          '</tr>'
        );
      }).join('');
    }
  }

  function renderMarketPriceAndBomPanel() {
    const st = window.FnBDB.getState();
    const inv = window.FnBDB.getInventoryAndMarketAnalysis();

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
              '<div style="font-size:11px; color:var(--text-muted);">NCC: ' + escapeHtml(raw.supplierName) + ' • Cập nhật: ' + escapeHtml(raw.lastUpdated) + '</div>' +
            '</td>' +
            '<td><span class="status-pill info">1 ' + escapeHtml(raw.stockUnit) + ' = ' + raw.conversionToRecipe + ' ' + escapeHtml(raw.recipeUnit) + ' (Yield ' + raw.yieldPct + '%)</span></td>' +
            '<td style="font-size:12px;">' + escapeHtml(raw.marketSource) + '</td>' +
            '<td class="mono" style="font-weight:700;">' + formatVND(raw.movingWeightedAvgCost) + ' / ' + escapeHtml(raw.stockUnit) + '</td>' +
            '<td>' +
              '<div style="display:flex; align-items:center; gap:6px;">' +
                '<input type="number" min="1" step="500" class="market-price-input mono" style="width:125px; font-weight:800;" value="' + raw.currentMarketPrice + '" ' +
                  'onchange="window.onInlineMarketPriceChange(\'' + escapeHtml(raw.id) + '\', this.value, this)" />' +
                '<span style="font-size:11px; color:var(--text-muted);">đ/' + escapeHtml(raw.stockUnit) + '</span>' +
              '</div>' +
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

  window.onInlineMarketPriceChange = function (rawId, newPriceVal, inputEl) {
    const parsed = parsePositiveNumberStrict(newPriceVal, false);
    if (parsed === null) {
      showToast('Giá thị trường không hợp lệ!', 'Không được để trống, nhập chữ hoặc số <= 0đ. Hệ thống đã khôi phục giá cũ.', 'danger');
      renderMarketPriceAndBomPanel();
      return;
    }
    requireManagerPinOrExecute('PERM_EDIT_MARKET_PRICE', 'Cập nhật Giá thị trường nguyên vật liệu đầu vào', function () {
      const updated = window.FnBDB.updateRawMaterialMarketPrice(rawId, parsed, null, 'Quản lý cập nhật trực tiếp trên Bảng Giá Thị Trường');
      if (updated) {
        showToast(
          'Đã cập nhật Giá thị trường & Tính lại P&L!',
          updated.name + ' -> Giá thị trường mới: ' + formatVND(updated.currentMarketPrice) + '/' + updated.stockUnit + '. Toàn bộ giá vốn BOM & Báo cáo P&L đã cập nhật tức thì!',
          'success'
        );
      }
    }, 'MANAGER');
  };

  window.syncLiveCommodityMarketPrices = function () {
    requireManagerPinOrExecute('PERM_EDIT_MARKET_PRICE', 'Đồng bộ Giá thị trường nông sản & B2B toàn hệ thống', function () {
      const changed = window.FnBDB.syncLiveCommodityMarketPrices();
      showToast(
        'Đã đồng bộ Giá Thị Trường Mới Nhất Hôm Nay!',
        'Đã lấy giá từ Sàn Nông sản Tây Nguyên & B2B Kamereo cho ' + changed.length + ' nguyên vật liệu. Báo cáo P&L & Biên lợi nhuận từng món đã được tính lại!',
        'warning'
      );
    }, 'MANAGER');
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
              '<input type="number" min="0.1" step="1" id="poQtyInput" class="search-input mono" style="padding:0 10px; margin-top:4px;" value="40" /></div>' +
            '<div><label style="font-size:12px; font-weight:700;">Đơn giá nhập trên Hóa đơn PO (VNĐ):</label>' +
              '<input type="number" min="1" step="500" id="poUnitPriceInput" class="search-input mono" style="padding:0 10px; margin-top:4px;" value="' + st.rawMaterials[0].currentMarketPrice + '" /></div>' +
          '</div>' +
          '<label style="display:flex; align-items:center; gap:8px; font-size:12px; cursor:pointer;">' +
            '<input type="checkbox" id="poUpdateMarketCb" checked />' +
            '<span>Đồng bộ đơn giá hóa đơn PO này sang Giá Thị Trường tham chiếu mới nhất</span>' +
          '</label>' +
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
      $('poUnitPriceInput').value = raw.currentMarketPrice;
    }
  };

  window.confirmCreatePoReceipt = function () {
    const rawId = $('poRawSelect') ? $('poRawSelect').value : '';
    const qty = parsePositiveNumberStrict($('poQtyInput') ? $('poQtyInput').value : '', false);
    const price = parsePositiveNumberStrict($('poUnitPriceInput') ? $('poUnitPriceInput').value : '', false);
    const syncMkt = $('poUpdateMarketCb') ? $('poUpdateMarketCb').checked : true;

    if (qty === null || price === null) {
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
      updateMarketBenchmark: syncMkt
    });
    window.closeModal('dynamicActionModal');
    if (updated) {
      showToast(
        'Đã nhập kho PO mới & Tính lại Bình quân gia quyền (WAC)!',
        'Nhập +' + qty + ' ' + updated.stockUnit + ' ' + updated.name + ' @ ' + formatVND(price) + ' -> Giá vốn WAC mới: ' + formatVND(updated.movingWeightedAvgCost) + ' (cũ: ' + formatVND(oldWac) + ').',
        'success'
      );
    }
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

    // 4B. Multi-Branch Cloud-Edge Sync
    const syncBody = $('branchSyncTableBody');
    if (syncBody) {
      syncBody.innerHTML = (st.branches || []).map(function (b) {
        const isOnline = b.status === 'ONLINE';
        return (
          '<tr>' +
            '<td class="mono" style="font-weight:700;">' + escapeHtml(b.code) + '</td>' +
            '<td><strong>' + escapeHtml(b.name) + '</strong><div style="font-size:11px; color:var(--text-muted);">Engine: ' + escapeHtml(b.localDbType) + ' • Doanh thu ngày: ' + formatVND(b.dailyRevenue) + '</div></td>' +
            '<td><span class="status-pill ' + (isOnline ? 'success' : 'warning') + '">' + (isOnline ? '🟢 ONLINE' : '🟡 OFFLINE (Đang lưu SQLite)') + '</span></td>' +
            '<td class="mono">' + (isOnline ? (b.latencyMs + ' ms') : '--') + '</td>' +
            '<td class="mono">' + (b.pendingOutbox > 0 ? ('<strong style="color:var(--status-warning);">' + b.pendingOutbox + ' gói tin chờ đẩy</strong>') : '0 (Đã đồng bộ 100%)') + '</td>' +
            '<td style="font-size:12px;">' + escapeHtml(b.lastSync) + '</td>' +
            '<td><button type="button" class="util-btn" onclick="window.forceCloudSyncAllBranches()">🔄 Sync Ngay</button></td>' +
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

  window.forceCloudSyncAllBranches = function () {
    requireManagerPinOrExecute('PERM_SYS_CONFIG', 'Đồng bộ Cloud-Edge toàn chuỗi', function () {
      window.FnBDB.syncAllBranchesCloudEdge();
      showToast('Đã đồng bộ Cloud-Edge toàn chuỗi!', 'Toàn bộ hàng đợi Outbox SQLite tại các chi nhánh đã đẩy lên Cloud SQL Server thành công (0 gói tin tồn đọng).', 'success');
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

  window.resetAllPrototypeData = function () {
    window.FnBDB.resetDemoData();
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
            showToast('Đã thêm nhanh bằng phím Enter!', '+1 ' + match.name + ' (Size M)', 'success');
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
        window.syncLiveCommodityMarketPrices();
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
    renderStaffView();
    renderCustomerView();
    renderManagerView();
    renderAdminView();
  }

  function startLiveTimers() {
    setInterval(function () {
      const clock = $('liveClockDisplay');
      if (clock) {
        clock.textContent = new Date().toLocaleString('vi-VN');
      }
      if (uiState.activeRole === 'staff' && uiState.activeStaffTab === 'kds') {
        renderKdsWorkspace();
      }
    }, 1000);
  }

  function initApp() {
    if (!window.FnBDB) {
      console.error('FnBDB is not loaded!');
      return;
    }

    try {
      const params = new URLSearchParams(window.location.search);
      const roleParam = params.get('role');
      const tabParam = params.get('tab');
      if (roleParam && ['staff', 'customer', 'manager', 'admin'].includes(roleParam)) {
        uiState.activeRole = roleParam;
      }
      if (tabParam) {
        if (uiState.activeRole === 'staff' && ['pos', 'tables', 'kds', 'zreport'].includes(tabParam)) uiState.activeStaffTab = tabParam;
        if (uiState.activeRole === 'manager' && ['dashboard', 'market-bom', 'inventory', 'payroll', 'pnl'].includes(tabParam)) uiState.activeManagerTab = tabParam;
        if (uiState.activeRole === 'admin' && ['rbac', 'sync', 'audit', 'taxconfig'].includes(tabParam)) uiState.activeAdminTab = tabParam;
      }
    } catch (e) {
      // ignore
    }

    window.FnBDB.subscribe(function () {
      renderAll();
    });

    initKeyboardAndSearchEvents();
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
