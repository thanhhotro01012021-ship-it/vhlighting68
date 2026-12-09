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
  const subject = 'Yêu cầu báo giá VH LIGHTING';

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
    const message = lines.join('\r\n');
    preview.querySelector('textarea').value = message;
    preview.hidden = false;
    status.textContent = 'Kiểm tra và gửi yêu cầu trong ứng dụng email. Nếu ứng dụng chưa mở, hãy sao chép nội dung bên dưới.';
    window.location.href = `mailto:vatvuhoanglighting@gmail.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(message)}`;
  });

  form.querySelector('fieldset').disabled = false;
  form.classList.add('is-enabled');
})();
