(() => {
  'use strict';

  const dialog = document.querySelector('#quote-dialog');
  const message = document.querySelector('#quote-message');
  const status = document.querySelector('#copy-status');
  const zalo = document.querySelector('#quote-zalo');
  const zaloUrl = zalo.href;
  const voltage = new URLSearchParams(location.search).get('voltage');

  for (const form of document.querySelectorAll('.supply-form')) {
    if (voltage === '12' || voltage === '24') form.elements.voltage.value = voltage;

    form.addEventListener('submit', event => {
      event.preventDefault();
      const type = document.getElementById(form.getAttribute('aria-labelledby')).textContent;
      const { power, voltage } = form.elements;
      message.value = [
        'Xin chào VH LIGHTING, tôi muốn hỏi mã và báo giá:',
        type,
        `Công suất tham khảo: ${power.value} W`,
        `Điện áp đầu ra: DC ${voltage.value}V`
      ].join('\n');
      zalo.href = zaloUrl + '?text=' + encodeURIComponent(message.value);
      status.textContent = '';
      dialog.showModal();
    });

    form.hidden = false;
  }

  document.querySelector('#copy-quote').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(message.value);
      status.textContent = 'Đã sao chép. Bạn có thể dán nội dung vào Zalo.';
    } catch {
      message.focus();
      message.select();
      status.textContent = 'Hãy sao chép phần nội dung đang được chọn và dán vào Zalo.';
    }
  });
})();
