const dayPanels = (() => {
  const key = 'problem-dashboard.open-days.v1';
  const container = document.getElementById('days');
  const button = document.getElementById('toggleDays');

  function readDays() {
    try {
      const days = JSON.parse(localStorage.getItem(key));
      if (Array.isArray(days) && days.every(Number.isInteger)) return new Set(days);
    } catch { /* Storage may be unavailable in private browsing. */ }
    return new Set([5]);
  }

  let expanded = readDays();

  function visible() {
    return [...container.querySelectorAll('.day:not(.hidden)')];
  }

  function updateButton() {
    const days = visible();
    button.disabled = !days.length;
    button.textContent = days.some(day => day.open) ? 'Collapse all' : 'Expand all';
  }

  function remember() {
    expanded = new Set([...container.querySelectorAll('.day[open]')].map(day => Number(day.dataset.day)));
    try {
      localStorage.setItem(key, JSON.stringify([...expanded]));
    } catch { /* Keep in-memory state when storage is disabled. */ }
    updateButton();
  }

  // Save before a reload can interrupt the browser's deferred toggle event.
  const observer = new MutationObserver(changes => {
    const changed = changes.some(({ target }) =>
      target.matches('.day') && target.open !== expanded.has(Number(target.dataset.day))
    );
    if (changed) remember();
  });
  observer.observe(container, { subtree: true, attributeFilter: ['open'] });

  button.onclick = () => {
    const days = visible();
    const open = !days.some(day => day.open);
    for (const day of days) day.open = open;
    remember();
  };

  function render(html) {
    const redos = new Set([...container.querySelectorAll('.redo-details[open]')]
      .map(redo => redo.closest('.day').dataset.day));
    container.innerHTML = html;
    for (const day of container.querySelectorAll('.day')) {
      day.open = expanded.has(Number(day.dataset.day));
      const redo = day.querySelector('.redo-details');
      if (redo) redo.open = redos.has(day.dataset.day);
    }
  }

  return { render, updateButton };
})();
