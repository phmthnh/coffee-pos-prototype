(function (window) {
  'use strict';
  const $ = id => document.getElementById(id);

  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatVND(val) {
    return Math.round(Number(val) || 0).toLocaleString('vi-VN') + 'đ';
  }

  function menuPhoto(item, cssClass, { full = false } = {}) {
    const fallback = /^MN-(0[1-9]|1[0-9]|2[0-2])$/.test(item?.id)
      ? 'assets/menu/' + item.id.toLowerCase() + '.webp?v=20261202' : '';
    const categoryPhoto = { coffee: '01', tea: '10', freeze: '15', bakery: '21' };
    const backup = fallback || ('assets/menu/mn-' + (categoryPhoto[item?.iconType] || '01') + '.webp?v=20261202');
    return '<img class="' + cssClass + '" src="' + escapeHtml(item?.photoUrl || backup) +
      '" data-fallback="' + escapeHtml(backup) + '" width="256" height="256" alt="" decoding="async" loading="' + (full ? 'eager' : 'lazy') + '" />';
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
    container.dataset.qr = String(qr);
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

  function createOrderRenderer(itemModifiers) {
    const paymentDialog = $('customerPaymentDialog');
    paymentDialog.addEventListener('cancel', event => event.preventDefault());
    return function renderCustomerOrder(display, message = '') {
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
        return `<div class="customer-order-line"><div><strong>${escapeHtml(item.name)}</strong>
          ${options ? '<small>' + escapeHtml(options) + '</small>' : ''}</div>
          <span aria-label="Số lượng ${Number(item.qty)}">${Number(item.qty)}</span><strong>${formatVND(item.lineTotal)}</strong></div>`;
      }).join('');
      const payment = $('cfdPaymentCard');
      payment.hidden = !['PENDING', 'PAID'].includes(display?.phase);
      if (payment.hidden) payment.replaceChildren();
      else drawPayment(payment, display, true);
      if (display?.phase === 'PENDING' && !paymentDialog.open) paymentDialog.showModal();
      else if (display?.phase !== 'PENDING' && paymentDialog.open) paymentDialog.close();

      const { subtotal = display?.total || 0, promotionDiscount = 0, promoCode, memberDiscount = 0,
        otherDiscount = 0, taxAmount = 0, taxIncluded, total = display?.total || 0 } = display?.pricing || {};
      const rows = [
        ['Tạm tính', subtotal, false],
        ['Khuyến mãi' + (promoCode ? ' · ' + promoCode : ''), promotionDiscount, true]
      ];
      if (memberDiscount) rows.push(['Chiết khấu thành viên', memberDiscount, true]);
      if (!memberDiscount || otherDiscount) rows.push([memberDiscount ? 'Chiết khấu khác' : 'Chiết khấu', otherDiscount, true]);
      if (taxAmount) rows.push([taxIncluded ? 'Thuế đã gồm trong giá' : 'Thuế', taxAmount, false]);
      const paid = display?.phase === 'PAID';
      if (paid) rows.push(['Đã thanh toán', total, false]);
      $('customerPriceBreakdown').innerHTML = rows.map(([label, amount, discount]) => `<div>
        <dt>${escapeHtml(label)}</dt><dd class="${discount && amount ? 'customer-savings' : ''}">${discount && amount ? '−' : ''}${formatVND(amount)}</dd></div>`).join('');
      $('customerTotalLabel').textContent = paid ? 'Còn phải trả' : 'Tổng thanh toán';
      $('customerOrderTotal').textContent = formatVND(paid ? 0 : total);
    };
  }

  window.CafeCounterView = { escapeHtml, formatVND, menuPhoto, drawPayment, createOrderRenderer };
})(window);
