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
  let trigger;
  let phase;
  let mayPromote = !screen;
  let lastActivity = Date.now();
  let idleTimer;
  let slideTimer;
  let slides = [];
  let slideNumber = 0;
  const idleDelay = 45_000;
  const featuredClipItems = ['MN-01', 'MN-10', 'MN-15'];
  const dialog = $('customerProduct');
  const promotion = $('customerPromotion');
  const video = $('customerPromotionVideo');
  const formatPrice = item => (item.iconType === 'bakery' ? '' : 'Từ ') + formatVND(Math.min(...Object.values(item.prices)));
  const renderOrder = createOrderRenderer(item => [
    ...(item.iconType === 'bakery' || menu.find(entry => entry.id === item.itemId)?.iconType === 'bakery' ? []
      : [item.size, item.sugar != null ? item.sugar + '% đường' : '', ice[item.ice] || '']),
    ...(item.toppings || [])
  ].filter(Boolean).join(' · '));

  async function api(route) {
    const response = await fetch(endpoint + '/api/shared?' + new URLSearchParams({ route }), {
      cache:'no-store', credentials:'omit', signal:AbortSignal.timeout(6500)
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Chưa kết nối được với quầy.');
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

  function productDescription(item) {
    return item.description || descriptions[item.id] || fallbackDescription[item.iconType] || '';
  }

  function promotionSlides() {
    const items = Object.keys(labels).map(kind => menu.find(item => item.iconType === kind)).filter(Boolean);
    if (!items.length) return [];
    const allowVideo = !matchMedia('(prefers-reduced-motion: reduce)').matches &&
      featuredClipItems.every(id => menu.some(item => item.id === id && !item.photoUrl));
    const photos = items.map(item => ({ item, title:item.name, description:productDescription(item) }));
    if (allowVideo) {
      photos.unshift({ video:true, item:items[0], title:'Hương vị tại quầy', description:'Cà phê, trà và đá xay.' });
    }
    return photos;
  }

  function showPromotionSlide(index) {
    clearTimeout(slideTimer);
    slideNumber = index % slides.length;
    const slide = slides[slideNumber];
    $('customerPromotionTitle').textContent = slide.title;
    $('customerPromotionDescription').textContent = slide.description;
    const photo = $('customerPromotionPhoto');
    photo.innerHTML = menuPhoto(slide.item, 'customer-promotion-photo', { full:true });
    video.pause();
    video.hidden = true;
    photo.hidden = false;
    slideTimer = setTimeout(advancePromotion, slide.video ? 11_000 : 6500);
    if (!slide.video) return;
    if (!video.hasAttribute('src')) video.src = 'assets/promotions/cafe-menu.mp4?v=1';
    video.hidden = false;
    if (video.readyState) video.currentTime = 0;
    video.play().catch(() => {}); // The product photo stays visible if playback is unavailable.
  }

  function advancePromotion() {
    if (promotion.open) showPromotionSlide(slideNumber + 1);
  }

  function schedulePromotion() {
    clearTimeout(idleTimer);
    if (!mayPromote || !menu.length || document.hidden || promotion.open) return;
    idleTimer = setTimeout(() => {
      if (!mayPromote || document.hidden || promotion.open) return;
      slides = promotionSlides();
      if (!slides.length) return;
      if (dialog.open) dialog.close();
      promotion.showModal();
      showPromotionSlide(0);
    }, Math.max(0, idleDelay - (Date.now() - lastActivity)));
  }

  function showCounter(display, message, connected) {
    const next = connected && !display;
    if (next !== mayPromote) {
      mayPromote = next;
      lastActivity = Date.now();
      if (!mayPromote && promotion.open) promotion.close();
      schedulePromotion();
    }
    renderOrder(display, message);
  }

  video.addEventListener('playing', () => {
    if (!promotion.open || !slides[slideNumber]?.video) return;
    $('customerPromotionPhoto').hidden = true;
  });
  video.addEventListener('ended', advancePromotion);
  video.addEventListener('error', () => {
    video.hidden = true;
    $('customerPromotionPhoto').hidden = false;
  });
  promotion.addEventListener('click', () => promotion.close());
  promotion.addEventListener('close', () => {
    clearTimeout(slideTimer);
    video.pause();
    lastActivity = Date.now();
    schedulePromotion();
  });
  function recordActivity() {
    lastActivity = Date.now();
    schedulePromotion();
  }
  for (const type of ['pointerdown', 'keydown', 'wheel']) {
    document.addEventListener(type, recordActivity, { passive:true, capture:true });
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && promotion.open) promotion.close();
    recordActivity();
  });

  $('customerCategories').onclick = event => {
    const tab = event.target.closest('[data-category]');
    if (!tab) return;
    category = tab.dataset.category;
    renderMenu();
  };
  $('customerMenuGrid').onclick = event => {
    const card = event.target.closest('[data-item]');
    if (!card) return;
    const selected = menu.find(item => item.id === card.dataset.item);
    if (!selected) return;
    trigger = card;
    $('customerProductPhoto').innerHTML = menuPhoto(selected, 'customer-feature-photo', { full:true });
    $('customerProductCategory').textContent = labels[selected.iconType] || '';
    $('customerProductTitle').textContent = selected.name;
    $('customerProductPrice').textContent = formatPrice(selected);
    $('customerProductDescription').textContent = productDescription(selected);
    dialog.showModal();
  };
  dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => { if (!promotion.open && trigger?.isConnected) trigger.focus(); });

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
      $('customerPromotionBrand').textContent = $('customerBrand').textContent;
      $('customerBranch').textContent = data.brand.branchName || 'Tại quầy';
      $('customerTagline').textContent = data.brand.tagline || 'Cà phê, trà và bánh tại quầy.';
      $('customerOfferSection').hidden = !data.offers.length;
      $('customerOffers').innerHTML = '<div class="customer-offer-grid">' + data.offers.map(offer => `
        <article class="customer-offer"><strong>${escapeHtml(offer.title)}</strong>
        <span>Giảm ${offer.type === 'PERCENT' ? Number(offer.value) + '%' : formatVND(offer.value)} · Mã ${escapeHtml(offer.code)}</span>
        <small>${offer.minOrder ? 'Đơn từ ' + formatVND(offer.minOrder) : 'Theo điều kiện chương trình'}${offer.endsOn ? ' · Đến ' + escapeHtml(offer.endsOn) : ''}</small>
        ${offer.code === 'TCH15' ? '<small>Áp dụng cho đơn có trà hoặc đá xay</small>' : offer.code === 'COMBOSANG' ? '<small>Áp dụng cho đơn có cà phê và bánh</small>' : ''}</article>`).join('') + '</div>';
      renderMenu();
      if (promotion.open) {
        slides = promotionSlides();
        if (slides.length) showPromotionSlide(0);
        else promotion.close();
      } else {
        schedulePromotion();
      }
    } catch {
      if (!catalogMarker) $('customerMenuGrid').textContent = 'Chưa tải được thực đơn. Đang thử lại…';
    } finally {
      setTimeout(loadCatalog, catalogMarker ? 10000 : 2000);
    }
  }

  async function refreshDisplay() {
    try {
      const reply = await api('/display/' + screen);
      const openingPayment = phase !== 'PENDING' && reply.display?.phase === 'PENDING';
      phase = reply.display?.phase;
      showCounter(reply.paired ? reply.display : null, reply.paired
        ? 'Đơn sẽ hiển thị khi thu ngân chọn món.' : 'Màn hình chưa ghép. Hãy mở lại liên kết do quầy cung cấp.', reply.paired);
      if (dialog.open && openingPayment) dialog.close();
      if (openingPayment && matchMedia('(max-width: 680px)').matches) {
        $('customerBasket').scrollIntoView({ block:'start', behavior:'smooth' });
      }
    } catch {
      phase = null;
      showCounter(null, 'Mất kết nối với quầy. Đang thử lại…', false);
    } finally {
      setTimeout(refreshDisplay, 1000);
    }
  }

  renderOrder(null, screen ? 'Đang kết nối với quầy…' : 'Xem thực đơn và báo thu ngân món bạn chọn.');
  loadCatalog();
  if (screen) refreshDisplay();
})();
