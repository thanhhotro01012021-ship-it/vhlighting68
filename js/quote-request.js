(() => {
  const form = document.querySelector('.quote-form');
  if (!form) return;

  const name = form.elements.namedItem('name');
  const phone = form.elements.namedItem('phone');
  const need = form.elements.namedItem('need');
  const note = form.elements.namedItem('note');
  const status = form.querySelector('#quote-status');
  const help = status.textContent;
  const preview = form.querySelector('#quote-preview');

  document.querySelectorAll('[data-need]').forEach(link => {
    link.addEventListener('click', event => {
      need.value = link.dataset.need;
      event.preventDefault();
      name.focus();
    });
  });

  for (const field of [name, phone]) {
    field.addEventListener('input', () => {
      field.setCustomValidity('');
      field.removeAttribute('aria-invalid');
      status.textContent = help;
    });
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    const customer = name.value.trim();
    const number = phone.value.trim();
    const digits = number.replace(/\D/g, '').length;
    name.setCustomValidity(customer ? '' : 'Vui lòng nhập tên của bạn.');
    phone.setCustomValidity(!number ? 'Vui lòng nhập số điện thoại.'
      : !/^\+?[0-9 .()-]+$/.test(number) || digits < 8 || digits > 15
        ? 'Vui lòng nhập số điện thoại hợp lệ (8 đến 15 chữ số).' : '');
    const invalid = [name, phone].filter(field => !field.validity.valid);
    for (const field of invalid) field.setAttribute('aria-invalid', 'true');
    if (invalid.length) {
      status.textContent = invalid.map(field => field.validationMessage).join(' ');
      form.reportValidity();
      return;
    }

    const lines = ['Xin chào VH LIGHTING, tôi muốn xin báo giá.', '',
      `Tên: ${customer}`, `Số điện thoại: ${number}`, `Nhu cầu: ${need.value}`];
    if (note.value.trim()) lines.push(`Ghi chú: ${note.value.trim()}`);
    const message = lines.join('\n');
    preview.querySelector('textarea').value = message;
    preview.hidden = false;
    status.textContent = 'Hãy sao chép nội dung bên dưới, dán vào Zalo và bấm gửi.';
    // Copy before opening Zalo: the tab loses focus afterwards and the browser may refuse.
    navigator.clipboard?.writeText(message).then(() => {
      status.textContent = 'Đã sao chép nội dung. Dán vào Zalo và bấm gửi để VH LIGHTING báo giá.';
    }, () => {});
    window.open('https://zalo.me/0877933362?text=' + encodeURIComponent(message), '_blank', 'noopener,noreferrer');
  });

  form.querySelector('fieldset').disabled = false;
  form.classList.add('is-enabled');
})();
