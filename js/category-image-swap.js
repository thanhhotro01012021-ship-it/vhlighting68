(() => {
  const cards = document.querySelectorAll('.product-card:has(.application-image)');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const hover = matchMedia('(hover: hover)');
  const timers = new Map();
  function stop(card) {
    clearInterval(timers.get(card));
    timers.delete(card);
    card.classList.remove('show-application');
  }
  const observer = new IntersectionObserver(entries => entries.forEach(({target, isIntersecting}) => {
    if (!isIntersecting || motion.matches || hover.matches) stop(target);
    else if (!timers.has(target)) timers.set(target, setInterval(() => target.classList.toggle('show-application'), 3000));
  }));
  function refresh() {
    cards.forEach(card => { stop(card); observer.unobserve(card); if (!motion.matches && !hover.matches) observer.observe(card); });
  }
  motion.addEventListener('change', refresh);
  hover.addEventListener('change', refresh);
  refresh();
})();
