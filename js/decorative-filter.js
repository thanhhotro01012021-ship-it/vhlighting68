document.addEventListener('DOMContentLoaded', () => {
  const filters = document.querySelector('.decorative-filters');
  if (!filters) return;
  filters.addEventListener('click', event => {
    const button = event.target.closest('button[data-filter]');
    if (!button || !filters.contains(button)) return;
    filters.querySelectorAll('button').forEach(item => item.setAttribute('aria-pressed', String(item === button)));
    document.querySelectorAll('.decorative-group').forEach(group => {
      group.hidden = button.dataset.filter !== 'all' && group.dataset.group !== button.dataset.filter;
    });
  });
});
