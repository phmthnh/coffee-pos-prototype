(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  window.opener = null;
  try {
    sessionStorage.removeItem('cafe-staff-session-v5');
    sessionStorage.removeItem('cafe-counter-screen');
  } catch { /* Browsers may disable storage on the display device. */ }
  const { escapeHtml, formatVND, menuPhoto, createOrderRenderer } = window.CafeCounterView;
  const local = ['localhost', '127.0.0.1'].includes(location.hostname);
  const endpoint = local ? 'http://127.0.0.1:8791' : 'https://coffee-pos-shared-sql.vercel.app';
  const code = new URLSearchParams(location.search).get('screen') || '';
  const screen = /^[A-Za-z0-9_-]{20,80}$/.test(code) ? code : '';
  const labels = { coffee:'Cà phê', tea:'Trà', freeze:'Đá xay', bakery:'Bánh' };
  const ice = { NORMAL:'Đá thường', LESS:'Ít đá', NONE:'Không đá', SEPARATE:'Đá riêng' };
  const descriptions = {
    'MN-01':'Hương cà phê phin đậm hòa với vị ngọt dịu của sữa đặc. Khuấy đều trước khi uống để hai lớp hòa quyện.',
    'MN-02':'Cà phê phin dùng với đá, giữ vị cà phê rõ và hậu vị đậm.',
    'MN-03':'Vị sữa nổi bật với một lớp cà phê thơm, thích hợp khi bạn muốn vị cà phê nhẹ hơn.',
    'MN-04':'Cà phê phin với hương hạnh nhân, cân bằng giữa vị rang và vị béo.',
    'MN-05':'Cà phê phin kết hợp kem sữa cho vị cà phê đậm và lớp kem mịn.',
    'MN-06':'Cà phê và sô-cô-la kết hợp cùng thạch cà phê, thêm kết cấu cho mỗi ngụm.',
    'MN-07':'Cà phê với sữa và vị caramel. Các lớp sữa và cà phê hòa lại khi khuấy.',
    'MN-08':'Trà sen với hạt sen và kem macchiato, vị trà thanh đi cùng lớp kem béo.',
    'MN-09':'Trà sen với củ năng giòn, vị trà nhẹ và kết cấu sần sật.',
    'MN-10':'Trà đào kết hợp cam và hương sả, vị chua ngọt tươi mát.',
    'MN-11':'Trà vị đào dùng với miếng đào và thạch đào.',
    'MN-12':'Trà vị vải với hương hoa hồng và thạch, thơm nhẹ và dễ uống.',
    'MN-13':'Vị trà xanh kết hợp nền sữa. Hỏi thu ngân về lựa chọn đậu đỏ hoặc matcha latte.',
    'MN-14':'Trà sữa ô long có hương rang và trân châu trắng.',
    'MN-15':'Trà xanh đá xay với thạch trà xanh và kem whipping.',
    'MN-16':'Cà phê phin đá xay vị caramel, kết hợp thạch cà phê.',
    'MN-17':'Đá xay bánh Oreo với vị kem và vụn bánh.',
    'MN-18':'Sô-cô-la đá xay có vị cacao đậm, dùng lạnh.',
    'MN-19':'Bánh mì que với nhân pa-tê, nhỏ gọn để dùng kèm đồ uống.',
    'MN-20':'Bánh mì với lựa chọn thịt nướng hoặc gà xé phô mai. Hỏi thu ngân về nhân đang có.',
    'MN-21':'Croissant bơ tỏi và phô mai tan chảy, dùng ấm.',
    'MN-22':'Bánh tráng miệng với lựa chọn phô mai chanh dây hoặc mousse cacao. Hỏi thu ngân về vị đang có.'
  };
  const fallbackDescription = {
    coffee:'Khám phá vị cà phê tại quầy. Thu ngân có thể tư vấn cỡ ly và cách pha phù hợp.',
    tea:'Một lựa chọn từ danh mục trà. Thu ngân có thể tư vấn vị trà, lượng đường, đá và topping.',
    freeze:'Món đá xay dùng lạnh. Hỏi thu ngân về cỡ ly và topping đi kèm.',
    bakery:'Một lựa chọn để dùng kèm đồ uống. Hỏi thu ngân về hương vị và thông tin nguyên liệu.'
  };
  let menu = [];
  let category = '';
  let catalogMarker = '';
  let selected;
  let trigger;
  let requestId;
  let sending = false;
  let requests = [];
  let paired = false;
  let displayVersion = 0;
  let phase;
  let connection = screen ? 'connecting' : 'unpaired';
  const dialog = $('customerProduct');
  const button = $('customerTryProduct');
  const formatPrice = item => (item.iconType === 'bakery' ? '' : 'Từ ') + formatVND(Math.min(...Object.values(item.prices)));
  const renderOrder = createOrderRenderer(item => [
    ...(item.iconType === 'bakery' || menu.find(entry => entry.id === item.itemId)?.iconType === 'bakery' ? []
      : [item.size, item.sugar != null ? item.sugar + '% đường' : '', ice[item.ice] || '']),
    ...(item.toppings || [])
  ].filter(Boolean).join(' · '));

  async function api(route, body) {
    const response = await fetch(endpoint + '/api/shared?' + new URLSearchParams({ route }), {
      cache:'no-store', credentials:'omit', signal:AbortSignal.timeout(6500),
      ...(body && { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify(body) })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Quầy chưa nhận được yêu cầu.');
    return data;
  }

  function renderMenu() {
    $('customerCategories').querySelectorAll('button').forEach(tab =>
      tab.setAttribute('aria-pressed', String(tab.dataset.category === category)));
    const products = menu.filter(item => !category || item.iconType === category);
    $('customerMenuGrid').innerHTML = products.map(item => `
      <button type="button" class="customer-menu-item" data-item="${escapeHtml(item.id)}">
        <span class="customer-item-media">${menuPhoto(item, 'menu-photo')}</span>
        <span class="customer-product-name"><strong>${escapeHtml(item.name)}</strong><small>${formatPrice(item)}</small></span>
      </button>`).join('') || '<p>Danh mục này hiện chưa có món.</p>';
  }

  function renderPending() {
    const info = $('customerPendingStatus');
    info.hidden = !requests.length;
    info.textContent = requests.length ? `Đã gửi ${requests.length} món muốn thử. Thu ngân sẽ xác nhận với bạn.` : '';
    if (dialog.open) updateTryButton();
  }

  function updateTryButton() {
    const pending = requests.some(row => row.itemId === selected?.id);
    button.disabled = sending || !paired || pending || phase === 'PENDING';
    button.textContent = sending ? 'Đang gửi…' : pending ? 'Đã gửi đến thu ngân' : 'Muốn thử món này';
    const status = $('customerTryStatus');
    if (!paired) {
      status.dataset.connection = '1';
      status.textContent = connection === 'connecting' ? 'Đang kết nối với quầy…'
        : 'Hãy báo thu ngân hoặc mở liên kết màn hình khách do quầy cung cấp.';
    } else {
      if (status.dataset.connection) {
        delete status.dataset.connection;
        status.textContent = '';
      }
      if (phase === 'PENDING') {
        status.dataset.connection = '1';
        status.textContent = 'Đơn đang chờ thanh toán. Hãy báo thu ngân nếu bạn muốn thêm món.';
      } else if (pending) status.textContent = 'Thu ngân sẽ hỏi cỡ ly và tùy chọn trước khi thêm món vào đơn.';
    }
  }

  $('customerCategories').onclick = event => {
    const tab = event.target.closest('[data-category]');
    if (!tab) return;
    category = tab.dataset.category;
    renderMenu();
  };
  $('customerMenuGrid').onclick = event => {
    const card = event.target.closest('[data-item]');
    if (!card || sending) return;
    selected = menu.find(item => item.id === card.dataset.item);
    if (!selected) return;
    trigger = card;
    requestId = crypto.randomUUID();
    $('customerProductPhoto').innerHTML = menuPhoto(selected, 'customer-feature-photo', { full:true });
    $('customerProductCategory').textContent = labels[selected.iconType] || '';
    $('customerProductTitle').textContent = selected.name;
    $('customerProductPrice').textContent = formatPrice(selected);
    $('customerProductDescription').textContent = selected.description || descriptions[selected.id] || fallbackDescription[selected.iconType] || '';
    $('customerTryStatus').textContent = '';
    updateTryButton();
    dialog.showModal();
  };
  dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => { if (trigger?.isConnected) trigger.focus(); });
  button.onclick = async () => {
    if (!selected || button.disabled) return;
    sending = true;
    const selectedId = selected.id;
    $('customerTryStatus').textContent = '';
    updateTryButton();
    try {
      const reply = await api('/display/' + screen + '/requests', { id:requestId, itemId:selectedId });
      displayVersion++;
      requests = reply.requests;
      $('customerTryStatus').textContent = 'Đã gửi. Thu ngân sẽ xác nhận món với bạn.';
    } catch (error) {
      $('customerTryStatus').textContent = error.message || 'Mất kết nối. Thử lại hoặc báo thu ngân.';
    } finally {
      sending = false;
      renderPending();
    }
  };

  document.addEventListener('error', event => {
    const image = event.target;
    if (image instanceof HTMLImageElement && image.dataset.fallback) {
      const fallback = image.dataset.fallback;
      delete image.dataset.fallback;
      image.src = fallback;
    }
  }, true);

  async function loadCatalog() {
    try {
      const data = await api('/catalog');
      const marker = JSON.stringify(data);
      if (marker === catalogMarker) return;
      catalogMarker = marker;
      menu = data.menu;
      $('customerBrand').textContent = data.brand.storeName || 'Quầy Cà Phê';
      $('customerBranch').textContent = data.brand.branchName || 'Tại quầy';
      $('customerTagline').textContent = data.brand.tagline || 'Cà phê, trà và bánh tại quầy.';
      $('customerOfferSection').hidden = !data.offers.length;
      $('customerOffers').innerHTML = '<div class="customer-offer-grid">' + data.offers.map(offer => `
        <article class="customer-offer"><strong>${escapeHtml(offer.title)}</strong>
        <span>Giảm ${offer.type === 'PERCENT' ? Number(offer.value) + '%' : formatVND(offer.value)} · Mã ${escapeHtml(offer.code)}</span>
        <small>${offer.minOrder ? 'Đơn từ ' + formatVND(offer.minOrder) : 'Theo điều kiện chương trình'}${offer.endsOn ? ' · Đến ' + escapeHtml(offer.endsOn) : ''}</small>
        ${offer.code === 'TCH15' ? '<small>Áp dụng cho đơn có trà hoặc đá xay</small>' : offer.code === 'COMBOSANG' ? '<small>Áp dụng cho đơn có cà phê và bánh</small>' : ''}</article>`).join('') + '</div>';
      renderMenu();
    } catch {
      if (!catalogMarker) $('customerMenuGrid').textContent = 'Chưa tải được thực đơn. Đang thử lại…';
    } finally {
      setTimeout(loadCatalog, catalogMarker ? 10000 : 2000);
    }
  }

  async function refreshDisplay() {
    const version = displayVersion;
    try {
      const reply = await api('/display/' + screen);
      if (version !== displayVersion) return;
      paired = reply.paired;
      connection = paired ? 'online' : 'unpaired';
      const waitingForSelection = dialog.open && requests.some(row => row.itemId === selected?.id);
      const openingPayment = phase !== 'PENDING' && reply.display?.phase === 'PENDING';
      requests = reply.requests || [];
      phase = reply.display?.phase;
      renderOrder(paired ? reply.display : null, paired
        ? 'Đơn sẽ hiển thị khi thu ngân chọn món.' : 'Màn hình chưa ghép. Hãy mở lại liên kết do quầy cung cấp.');
      const addedSelection = waitingForSelection && !requests.some(row => row.itemId === selected?.id) &&
        reply.display?.items.some(item => item.itemId === selected?.id);
      if (dialog.open && (openingPayment || addedSelection)) dialog.close();
      if (openingPayment && matchMedia('(max-width: 680px)').matches) {
        $('customerBasket').scrollIntoView({ block:'start', behavior:'smooth' });
      }
    } catch {
      if (version !== displayVersion) return;
      paired = false;
      connection = 'offline';
      requests = [];
      phase = null;
      renderOrder(null, 'Mất kết nối với quầy. Đang thử lại…');
    } finally {
      if (version === displayVersion) renderPending();
      setTimeout(refreshDisplay, 1000);
    }
  }

  renderOrder(null, screen ? 'Đang kết nối với quầy…' : 'Xem thực đơn và báo thu ngân món bạn muốn thử.');
  loadCatalog();
  if (screen) refreshDisplay();
})();
