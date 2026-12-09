(() => {
  'use strict';
  const arrowIcon = "<svg class=\"vh-inline-icon\" aria-hidden=\"true\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"#b18b56\" stroke-width=\"1.4\" stroke-linecap=\"round\" stroke-linejoin=\"round\" style=\"display:inline-block;width:1em;height:1em;vertical-align:-.125em;flex:none\"><path d=\"M5 19 19 5M7 5h12v12\"/></svg>";
  const cards = [...document.querySelectorAll('.catalogue-card')];
  const search = document.querySelector('#catalogue-search');
  const group = document.querySelector('#catalogue-group');
  const count = document.querySelector('#results-count');
  const empty = document.querySelector('#empty-results');
  const form = document.querySelector('#quote-form');
  const quoteGroup = document.querySelector('#quote-group');
  const quoteCode = document.querySelector('#quote-code');
  const status = document.querySelector('#quote-status');
  const normalize = value => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
  function filterCards() {
    const terms = normalize(search.value.trim()).split(/\s+/).filter(Boolean);
    let shown = 0;
    cards.forEach(card => {
      const content = normalize(`${card.querySelector('h3').textContent} ${card.dataset.keywords}`);
      card.hidden = !((group.value === 'all' || group.value === card.dataset.group) && terms.every(term => content.includes(term)));
      if (!card.hidden) shown++;
    });
    count.textContent = `${shown} / ${cards.length} nhóm sản phẩm`;
    empty.hidden = shown !== 0;
  }
  document.querySelector('.filters').hidden = false;
  form.hidden = false;
  const request = new URLSearchParams(location.search);
  const requestedGroup = request.get('group');
  if ([...quoteGroup.options].some(option => option.value === requestedGroup)) {
    quoteGroup.value = requestedGroup;
  }
  quoteCode.value = (request.get('code') || '').slice(0, quoteCode.maxLength);
  for (const cover of document.querySelectorAll('[data-preferred-cover]')) {
    const preferred = new Image();
    preferred.onload = () => {
      cover.src = preferred.src;
      cover.width = preferred.naturalWidth;
      cover.height = preferred.naturalHeight;
      cover.classList.remove('catalogue-cover-profile');
    };
    preferred.src = cover.dataset.preferredCover;
  }
  search.addEventListener('input', filterCards);
  group.addEventListener('change', filterCards);
  document.querySelector('#reset-filters').addEventListener('click', () => {
    search.value = '';
    group.value = 'all';
    filterCards();
    search.focus();
  });
  document.querySelectorAll('[data-select]').forEach(link => link.addEventListener('click', () => {
    quoteGroup.value = link.dataset.select;
    quoteGroup.focus({ preventScroll: true });
  }));
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const quantity = document.querySelector('#quote-quantity').value;
    const space = document.querySelector('#quote-space').value.trim();
    const details = document.querySelector('#quote-details').value.trim();
    const code = quoteCode.value.trim();
    const lines = ['Tôi muốn hỏi giá từ VH LIGHTING.', `Nhóm sản phẩm: ${quoteGroup.selectedOptions[0].textContent}`];
    if (code) lines.push(`Mã sản phẩm: ${code}`);
    if (quantity) lines.push(`Số lượng dự kiến: ${quantity}`);
    if (space) lines.push(`Không gian: ${space}`);
    if (details) lines.push(`Nhu cầu: ${details}`);
    const message = lines.join('\n');
    const url = `https://zalo.me/0877933362?text=${encodeURIComponent(message)}`;
    document.querySelector('#quote-message').value = message;
    document.querySelector('#open-zalo').href = url;
    document.querySelector('#quote-fallback').hidden = false;
    status.textContent = 'Đã soạn nội dung. Bạn kiểm tra và gửi trong Zalo. Nếu Zalo không mở hoặc không điền sẵn, hãy sao chép nội dung bên dưới.';
    window.open(url, '_blank', 'noopener,noreferrer');
  });
  document.querySelector('#copy-quote').addEventListener('click', async () => {
    const message = document.querySelector('#quote-message');
    try {
      await navigator.clipboard.writeText(message.value);
      status.textContent = 'Đã sao chép nội dung. Bạn có thể dán vào Zalo để gửi.';
    } catch {
      message.focus();
      message.select();
      status.textContent = 'Hãy sao chép phần nội dung đang được chọn và dán vào Zalo.';
    }
  });
})();
