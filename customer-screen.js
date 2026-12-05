(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  window.opener = null;
  try {
    sessionStorage.removeItem('cafe-staff-session-v5');
    sessionStorage.removeItem('cafe-counter-screen');
    sessionStorage.removeItem('cafe-local-screen');
  } catch { /* Browsers may disable storage on the display device. */ }
  const { escapeHtml, formatVND, menuPhoto, createOrderRenderer } = window.CafeCounterView;
  const local = ['localhost', '127.0.0.1'].includes(location.hostname);
  const endpoint = local ? 'http://127.0.0.1:8791' : 'https://coffee-pos-shared-sql.vercel.app';
  const params = new URLSearchParams(location.search);
  const code = params.get('screen') || '';
  const localCode = params.get('local') || '';
  const localScreen = /^[a-f0-9-]{36}$/i.test(localCode) && !code;
  const screen = /^[A-Za-z0-9_-]{20,80}$/.test(code) ? code : '';
  const unpairedMessage = 'Hãy mở màn hình khách từ máy thu ngân để xem đơn trực tiếp.';
  const labels = { coffee:'Cà phê', tea:'Trà', freeze:'Đá xay', bakery:'Bánh' };
  const ice = { NORMAL:'Đá thường', LESS:'Ít đá', NONE:'Không đá', SEPARATE:'Đá riêng' };
  const descriptions = {
    'MN-01': [
      'Cà phê phin đậm, thơm mùi rang, hòa cùng vị béo ngọt của sữa đặc.',
      'Thử một ngụm trước rồi khuấy đều. Khi hai lớp hòa vào nhau, vị sữa tròn hơn và hương cà phê vẫn còn ở hậu vị.'
    ],
    'MN-02': [
      'Phin đen dùng với đá cho hương rang rõ, vị đắng gọn và hậu vị cà phê đậm.',
      'Nếu thích vị phin nổi bật, bạn có thể nhờ thu ngân giảm đường. Món này hợp dùng cùng bánh mì que pa-tê.'
    ],
    'MN-03': [
      'Sữa tươi và sữa đặc tạo nền béo ngọt, trên cùng là lớp cà phê phin thơm nhẹ.',
      'Khuấy đều để vị sữa và cà phê hòa quyện. Đây là lựa chọn dễ uống nếu bạn thích hương cà phê nhưng muốn vị nhẹ hơn phin sữa.'
    ],
    'MN-04': [
      'Phindi hạnh nhân có hương rang của cà phê, vị béo êm của sữa và hương hạnh nhân thoảng nhẹ.',
      'Hương hạnh nhân rõ hơn khi khuấy đều. Một miếng croissant ấm là món ăn kèm hợp vị.'
    ],
    'MN-05': [
      'Cà phê phin gặp lớp kem sữa mịn và vị ngọt tròn của sữa đặc.',
      'Thử nhấp qua lớp kem để cảm nhận hai vị riêng, hoặc khuấy đều nếu bạn muốn vị cà phê và sữa cân bằng trong cả ly.'
    ],
    'MN-06': [
      'Hương cà phê phin hòa với vị sô-cô-la, xen giữa là thạch cà phê dai mềm.',
      'Vị cacao làm ly cà phê thêm đậm, còn từng miếng thạch tạo cảm giác nhai vui miệng. Hợp với người thích cà phê theo kiểu món tráng miệng.'
    ],
    'MN-07': [
      'Cà phê và sữa tươi dùng lạnh, với hương caramel ngọt thơm ở hậu vị.',
      'Khuấy nhẹ để các lớp hòa vào nhau. Vị sữa làm dịu cà phê, còn caramel tạo điểm nhấn thơm ngọt.'
    ],

    'MN-08': [
      'Nền trà ô long thanh, hạt sen bùi và lớp kem macchiato béo nhẹ, thoảng vị mặn.',
      'Nhấp một ngụm qua lớp kem trước khi khuấy để cảm nhận vị trà và kem rõ hơn. Hạt sen tạo điểm nhấn bùi mềm khi nhai.'
    ],
    'MN-09': [
      'Trà ô long thanh nhẹ kết hợp với kem macchiato và củ năng giòn sần sật.',
      'Củ năng làm từng ngụm có thêm độ giòn, trong khi lớp kem cho hậu vị béo nhẹ. Hợp nếu bạn thích trà sen có kết cấu rõ.'
    ],
    'MN-10': [
      'Hồng trà thơm sả kết hợp vị đào ngọt và nét chua nhẹ của cam.',
      'Hương sả thoảng nhẹ khi nhấp, vị cam đọng lại sau cùng. Miếng đào giòn làm ly trà thêm tươi mát.'
    ],
    'MN-11': [
      'Vị đào dịu trên nền trà thanh, có cả miếng đào và thạch đào.',
      'Miếng đào giòn nhẹ đi cùng thạch mềm dai. Hợp nếu bạn muốn một ly trà trái cây dịu vị.'
    ],
    'MN-12': [
      'Hồng trà kết hợp vị vải ngọt thanh, hương hoa hồng thoang thoảng và thạch vải.',
      'Hương hoa hồng thoảng qua trước, theo sau là vị vải ngọt nhẹ. Thạch vải mềm dai để nhấm nháp cùng trà.'
    ],
    'MN-13': [
      'Trà xanh có vị chát nhẹ, hòa cùng nền sữa êm và béo.',
      'Bản đậu đỏ thêm vị bùi và kết cấu mềm, còn matcha latte làm nổi bật vị trà xanh và sữa. Hỏi thu ngân về phiên bản đang có.'
    ],
    'MN-14': [
      'Ô long nướng có hương rang rõ, hòa vào nền sữa béo cùng trân châu trắng giòn nhẹ.',
      'Nếu thích hương ô long nổi bật hơn, bạn có thể nhờ thu ngân giảm đường. Trân châu trắng mang lại cảm giác sần sật khi nhai.'
    ],

    'MN-15': [
      'Matcha xay cùng đá cho vị trà xanh rõ, đi kèm thạch trà xanh và lớp kem whipping.',
      'Đá xay mịn, thạch dai nhẹ và kem béo tạo ba lớp kết cấu khác nhau. Vị trà xanh chát dịu giúp cân bằng phần kem.'
    ],
    'MN-16': [
      'Cà phê phin đá xay với hương caramel thơm ngọt và thạch cà phê.',
      'Đá xay cho cảm giác mát mịn, còn thạch cà phê làm rõ hơn hương rang khi nhai. Hợp nếu bạn thích vị cà phê đậm trong món đá xay.'
    ],
    'MN-17': [
      'Bánh Oreo xay cùng nền sữa kem cho vị bánh quy cacao và vị kem ngọt dịu.',
      'Vụn bánh nhỏ xen trong phần đá xay mịn. Đây là lựa chọn hợp khi bạn muốn gọi một thức uống có vị như món tráng miệng.'
    ],
    'MN-18': [
      'Sô-cô-la đá xay có vị cacao rõ, nền sữa béo mịn và thạch sô-cô-la.',
      'Vị cacao giữ được độ đậm khi uống lạnh, còn thạch giúp ly đá xay có thêm phần dai mềm.'
    ],

    'MN-19': [
      'Bánh mì que vỏ mỏng giòn, nhân pa-tê mềm béo theo kiểu Hải Phòng.',
      'Dùng ấm để cảm nhận phần vỏ giòn và nhân bùi rõ hơn. Bánh nhỏ gọn, hợp ăn nhẹ cùng một ly phin đen hoặc phin sữa.'
    ],
    'MN-20': [
      'Bánh mì vỏ giòn với lựa chọn thịt nướng đậm vị hoặc gà xé phô mai béo nhẹ.',
      'Chọn thịt nướng nếu bạn thích hương nướng rõ, hoặc gà xé phô mai nếu muốn vị mềm béo. Thu ngân sẽ báo loại nhân đang có.'
    ],
    'MN-21': [
      'Croissant nhiều lớp, thơm bơ tỏi và có phần phô mai tan chảy khi dùng ấm.',
      'Phần vỏ giòn xốp đi cùng nhân béo mặn. Món này hợp ăn kèm cà phê phin hoặc một ly trà trái cây thanh nhẹ.'
    ],
    'MN-22': [
      'Phô mai chanh dây có vị chua thơm, còn mousse cacao mềm mịn với hậu vị sô-cô-la.',
      'Cả hai lựa chọn đều dùng lạnh. Vị chanh dây hợp với trà trái cây, còn mousse cacao hợp với cà phê đậm. Hỏi thu ngân về vị đang có.'
    ]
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
  let mayPromote = !screen && !localScreen;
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
    const custom = typeof item.description === 'string' ? item.description.trim() : '';
    return custom ? [custom] : descriptions[item.id] || [fallbackDescription[item.iconType] || ''];
  }

  function promotionSlides() {
    const items = Object.keys(labels).map(kind => menu.find(item => item.iconType === kind)).filter(Boolean);
    if (!items.length) return [];
    const allowVideo = !matchMedia('(prefers-reduced-motion: reduce)').matches &&
      featuredClipItems.every(id => menu.some(item => item.id === id && !item.photoUrl));
    const photos = items.map(item => ({ item, title:item.name, description:productDescription(item)[0] }));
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
    $('customerLiveOrder').hidden = !connected;
    $('customerLivePrice').hidden = !connected;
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
    const [summary, detail = ''] = productDescription(selected);
    $('customerProductDescription').textContent = summary;
    $('customerProductDetail').textContent = detail;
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

  function applyCatalog(data) {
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
  }

  async function loadCatalog() {
    try {
      applyCatalog(await api('/catalog'));
    } catch {
      if (!catalogMarker) $('customerMenuGrid').textContent = 'Chưa tải được thực đơn. Đang thử lại…';
    } finally {
      setTimeout(loadCatalog, catalogMarker ? 10000 : 2000);
    }
  }

  function applyDisplay(reply) {
    const openingPayment = phase !== 'PENDING' && reply.display?.phase === 'PENDING';
    phase = reply.display?.phase;
    showCounter(reply.paired ? reply.display : null, reply.paired
      ? 'Đơn sẽ hiển thị khi thu ngân chọn món.' : 'Màn hình chưa ghép. ' + unpairedMessage, reply.paired);
    if (dialog.open && openingPayment) dialog.close();
    if (openingPayment && matchMedia('(max-width: 680px)').matches) {
      $('customerBasket').scrollIntoView({ block:'start', behavior:'smooth' });
    }
  }

  async function refreshDisplay() {
    try {
      applyDisplay(await api('/display/' + screen));
    } catch {
      phase = null;
      showCounter(null, 'Mất kết nối với quầy. Đang thử lại…', false);
    } finally {
      setTimeout(refreshDisplay, 1000);
    }
  }

  renderOrder(null, screen || localScreen ? 'Đang kết nối với quầy…' : `${code ? 'Mã ghép quầy không hợp lệ.' : 'Bạn đang xem thực đơn.'} ${unpairedMessage}`);
  if (!localScreen) loadCatalog();
  if (screen) refreshDisplay();
  if (localScreen) {
    const channel = new BroadcastChannel('cafe-screen-' + localCode);
    let lastReply = Date.now();
    channel.onmessage = ({ data }) => {
      if (!data || typeof data.paired !== 'boolean') return;
      lastReply = Date.now();
      if (data.catalog) applyCatalog(data.catalog);
      applyDisplay(data);
    };
    const requestLocalOrder = () => {
      if (Date.now() - lastReply >= 7000) {
        phase = null;
        showCounter(null, 'Chưa thấy máy bán hàng. Hãy mở lại màn hình khách từ quầy.', false);
      }
      channel.postMessage('refresh');
    };
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) requestLocalOrder();
    });
    requestLocalOrder();
    setInterval(requestLocalOrder, 2000);
  }
})();
