// GA4 Measurement ID (G-XXXXXXX). While empty, nothing is loaded or sent.
const GA_ID = '';
if (GA_ID) {
  window.dataLayer = window.dataLayer || [];
  window.gtag = function () { window.dataLayer.push(arguments); };
  window.gtag('js', new Date());
  window.gtag('config', GA_ID);
  const tag = document.createElement('script');
  tag.async = true;
  tag.src = 'https://www.googletagmanager.com/gtag/js?id=' + GA_ID;
  document.head.append(tag);
  const send = name => window.gtag('event', name, { transport_type: 'beacon' });
  document.addEventListener('click', event => {
    const href = event.target.closest('a[href]')?.href || '';
    if (href.startsWith('tel:')) send('click_phone');
    else if (href.startsWith('https://zalo.me/')) send('click_zalo');
  });
  // The quote form opens Zalo from script, so no link click is seen.
  document.querySelector('.quote-form')?.addEventListener('submit', () => send('click_zalo'));
}

const original = document.querySelector('.site-contact');
const mobile = matchMedia('(max-width: 760px)');
const links = [
  ['Hotline', 'a[href="tel:0877933362"]', 'M6 3 3 6c0 7 8 15 15 15l3-3-4-4-2 2c-3-1-6-4-7-7l2-2-4-4Z'],
  ['Zalo', 'a[href*="zalo.me/"]', 'M21 11a8 8 0 0 1-8 8H9l-5 2 1-4a8 8 0 0 1 6-14h2a8 8 0 0 1 8 8Z M9 8h6l-6 6h6'],
  ['Facebook', 'a[href*="facebook.com/"]:not([href*="/messages/"])', 'M14 22v-9h4l1-4h-5V7c0-1 .5-2 2-2h3V2h-3c-4 0-6 2-6 5v2H7v4h3v9']
];

const bar = document.createElement('nav');
bar.className = 'site-contact-mobile';
bar.setAttribute('aria-label', original.getAttribute('aria-label') || 'Liên hệ nhanh');

for (const [label, selector, path] of links) {
  const existing = original.querySelector(selector);
  if (!existing) continue;
  const link = document.createElement('a');
  for (const attribute of ['href', 'target', 'rel']) {
    if (existing.hasAttribute(attribute)) link.setAttribute(attribute, existing.getAttribute(attribute));
  }
  link.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="' + path + '"/></svg>';
  link.append(label);
  bar.append(link);
}

if (bar.childElementCount === links.length) {
  let previousY = 0;
  const scrollThreshold = 8;

  function update() {
    const y = Math.max(0, window.scrollY);
    const atEnd = y + window.innerHeight >= document.documentElement.scrollHeight - 2;
    if (y <= scrollThreshold || atEnd || bar.contains(document.activeElement)) {
      bar.classList.remove('is-hidden');
    } else if (Math.abs(y - previousY) < scrollThreshold) {
      return;
    } else {
      bar.classList.toggle('is-hidden', y > previousY);
    }
    previousY = y;
  }

  function syncViewport() {
    bar.classList.remove('is-hidden');
    previousY = Math.max(0, window.scrollY);
    if (mobile.matches) {
      original.after(bar);
      window.addEventListener('scroll', update, { passive: true });
    } else {
      window.removeEventListener('scroll', update);
      bar.remove();
    }
  }

  mobile.addEventListener('change', syncViewport);
  syncViewport();
}
