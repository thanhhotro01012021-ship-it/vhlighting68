'use strict';
// Build a draft locally. The visitor confirms and sends it in Zalo.
document.querySelectorAll('[data-contact-form]').forEach((form) => {
  form.querySelector('[type="submit"]').disabled = false;
  const result = form.querySelector('.result');
  const preview = form.querySelector('[data-preview]');
  const status = form.querySelector('[data-status]');
  form.addEventListener('input', () => { result.hidden = true; status.textContent = ''; });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    for (const field of form.querySelectorAll('[required]:not([type="checkbox"])')) {
      field.setCustomValidity(field.value.trim() ? '' : 'Vui lòng nhập thông tin.');
      field.addEventListener('input', () => field.setCustomValidity(''), { once: true });
    }
    const phone = form.elements.phone;
    phone.setCustomValidity(/^(?:0\d{9}|\+84\d{9})$/.test(phone.value.replace(/[\s.()-]/g, '')) ? '' : 'Nhập số điện thoại Việt Nam gồm 10 chữ số hoặc +84 và 9 chữ số.');
    if (!form.reportValidity()) return;
    const values = new FormData(form);
    const text = [
      'Chào VH LIGHTING, tôi muốn ' + values.get('purpose') + '.',
      'Họ tên: ' + values.get('name').trim(),
      'Điện thoại: ' + values.get('phone').trim(),
      'Tỉnh/thành: ' + values.get('location').trim(),
      values.get('company')?.trim() ? 'Đơn vị: ' + values.get('company').trim() : '',
      'Nhu cầu: ' + values.get('message').trim()
    ].filter(Boolean).join('\n');
    preview.value = text;
    form.querySelector('[data-zalo-draft]').href = 'https://zalo.me/0877933362?text=' + encodeURIComponent(text);
    result.hidden = false;
    status.textContent = 'Đã tạo nội dung, chưa gửi. Sao chép nội dung rồi mở Zalo để gửi cho VH LIGHTING.';
    preview.focus();
  });
  form.querySelector('[data-copy]').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(preview.value);
      status.textContent = 'Đã sao chép. Mở Zalo, dán nội dung và xác nhận gửi.';
    } catch {
      preview.focus();
      preview.select();
      status.textContent = 'Hãy sao chép nội dung đã chọn bằng Ctrl+C hoặc thao tác Sao chép trên điện thoại, rồi dán vào Zalo.';
    }
  });
});
