export function progress(data, from, to) {
  const days = {};
  for (const { learning_day: day, topic, items } of data.days) {
    if (day < from || day > to) continue;
    const task_redos = data.redo_schedule.tasks
      .filter(t => Number(t.target_day) === Number(day))
      .map(t => ({ title: t.title, source_day: 'D' + t.source_day, done: !!t.done }));
    const entry = { topic, task_redos, must_solve: [], optional: [] };
    for (const item of items) {
      const section = entry[item.section] ??= [];
      section.push({
        title: item.title, tag: data.problems[item.problem_id]?.tag ?? 'STANDARD',
        done: !!item.done, redo: !!item.redo,
      });
    }
    days['D' + day] = entry;
  }
  return { days };
}

export function setupExport(getData) {
  const launch = document.getElementById('exportProgress');
  const dialog = document.createElement('dialog');
  dialog.id = 'progressDialog';
  dialog.setAttribute('aria-labelledby', 'progressTitle');
  dialog.innerHTML = `
    <h2 id="progressTitle">Copy progress</h2>
    <p>Includes all tasks and redos due in this range, even when hidden by filters.</p>
    <div class="range">
      <label>From<select id="fromDay"></select></label>
      <label>Through<select id="toDay"></select></label>
    </div>
    <p role="status"></p>
    <textarea readonly hidden aria-label="Progress JSON"></textarea>
    <div class="actions"><button id="closeProgress">Close</button><button id="copyJson">Copy JSON</button></div>`;
  document.body.append(dialog);
  const [from, to] = dialog.querySelectorAll('select');
  const status = dialog.querySelector('[role=status]');
  const fallback = dialog.querySelector('textarea');
  const copy = dialog.querySelector('#copyJson');

  function update() {
    fallback.hidden = true;
    const invalid = +from.value > +to.value;
    copy.disabled = invalid || !from.value;
    status.textContent = !from.value ? 'Dashboard data is not loaded yet. Reopen after loading.'
      : invalid ? 'Choose an end day on or after the start day.'
      : 'D' + from.value + ' – D' + to.value + ' · JSON';
  }

  launch.onclick = () => {
    const data = getData();
    if (data && !from.options.length) {
      for (const { learning_day: day } of data.days) {
        for (const select of [from, to]) select.add(new Option('D' + day, day));
      }
      to.selectedIndex = Math.min(4, to.options.length - 1);
    }
    update();
    dialog.showModal();
  };
  from.onchange = to.onchange = update;
  dialog.querySelector('#closeProgress').onclick = () => dialog.close();
  copy.onclick = async () => {
    const json = JSON.stringify(progress(getData(), +from.value, +to.value), null, 2);
    try {
      await navigator.clipboard.writeText(json);
      fallback.hidden = true;
      status.textContent = 'Copied D' + from.value + ' – D' + to.value + ' to clipboard.';
    } catch {
      status.textContent = 'Clipboard blocked. Copy the selected JSON manually.';
      fallback.value = json;
      fallback.hidden = false;
      fallback.select();
    }
  };
}
