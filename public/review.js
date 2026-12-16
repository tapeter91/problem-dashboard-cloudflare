function shuffle(items) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// A repeated agenda entry or an alternate title for the same problem gets one ticket.
export function draw(groups, mode, count) {
  const unique = new Map(groups.flat().map(item => [item.key, item]));
  if (mode !== 'each') {
    const items = shuffle(unique.values());
    return mode === 'all' ? items : items.slice(0, count);
  }

  // Match slots to unique problems. A shared problem can move to another
  // day if that lets a day with fewer choices fill its quota.
  const owner = new Map();
  function assign(slot, visited) {
    for (const item of slot.choices) {
      if (visited.has(item.key)) continue;
      visited.add(item.key);
      const old = owner.get(item.key);
      if (!old || assign(old.slot, visited)) {
        owner.set(item.key, { slot, item });
        return true;
      }
    }
    return false;
  }
  const pools = groups.map(shuffle);
  for (let i = 0; i < count; i++) {
    for (const choices of shuffle(pools)) {
      if (i < choices.length) assign({ choices }, new Set());
    }
  }
  return shuffle([...owner.values()].map(entry => entry.item));
}

export function solvedDays(data, links) {
  return data.days.map(day => ({
    number: day.learning_day,
    items: day.items.filter(item => item.done === true).map(item => {
      const problem = data.problems[item.problem_id] ?? {};
      const { leetcode, neetcode, related } = links(item.problem_id, problem);
      return {
        key: related ? item.problem_id : leetcode || item.problem_id,
        title: item.title, difficulty: item.difficulty || problem.difficulty || 'Unrated',
        redo: !!item.redo, section: item.section, tag: problem.tag ?? 'STANDARD',
        leetcode, neetcode, related,
      };
    }),
  }));
}

export function setupReview(getData) {
  const dialog = document.createElement('dialog');
  dialog.id = 'reviewDialog';
  dialog.setAttribute('aria-labelledby', 'reviewTitle');
  dialog.innerHTML = `
    <div class="rv-top"><h2 id="reviewTitle">Random review</h2>
      <button id="rvClose" aria-label="Close review">&times;</button></div>
    <div class="rv-columns">
      <div class="rv-settings">
        <div class="rv-line"><strong>Study days</strong><div>
          <button data-days="4">D1–4</button><button data-days="5">D1–5</button>
          <button data-days="all">All</button><button data-days="0">Clear</button>
        </div></div>
        <div id="rvDays"></div>
        <div class="rv-fields">
          <label>Draw<select id="rvMode"><option value="total">Total</option><option value="each">Per day</option><option value="all">All eligible</option></select></label>
          <label>Count<input id="rvCount" type="number" value="5" min="1" max="500" step="1"></label>
          <label>Tag<select id="rvTag"><option value="">All tags</option><option>STANDARD</option><option>EXTRA</option></select></label>
          <label>Section<select id="rvSection"><option value="">All sections</option><option value="must_solve">Must solve</option><option value="optional">Optional</option><option value="mixed_practice">Mixed practice</option><option value="mock_interview">Mock interview</option></select></label>
          <label>Redo flag<select id="rvRedo"><option value="">Any status</option><option value="true">Marked redo</option><option value="false">Unmarked</option></select></label>
          <label>Links<select id="rvLink"><option value="">All problems</option><option value="leetcode">LeetCode</option><option value="neetcode">NeetCode</option><option value="both">Both sites</option></select></label>
        </div>
        <strong>Difficulty</strong>
        <div id="rvLevels">${['Easy','Medium','Hard','Unrated'].map(level =>
          `<button aria-pressed="true" data-level="${level}">${level}</button>`).join('')}</div>
        <label class="rv-check"><input id="rvFresh" type="checkbox" checked> Skip previously drawn problems</label>
        <div class="rv-line"><span id="rvAvailable"></span><button id="rvReset">Reset history</button></div>
        <button id="rvDraw">Shuffle &amp; draw</button>
      </div>
      <div class="rv-output">
        <div class="rv-line"><strong id="rvHeading">Practice list</strong><button id="rvCopy" disabled>Copy names</button></div>
        <p id="rvNotice" role="status"></p>
        <textarea hidden readonly aria-label="Problem names"></textarea>
        <ol id="rvList"></ol>
        <p id="rvEmpty">Pick your days and draw a shuffled list of solved problems. Your progress and scheduled redos stay unchanged.</p>
      </div>
    </div>`;
  document.body.append(dialog);
  const el = id => dialog.querySelector('#rv' + id);
  const selected = new Set([1,2,3,4,5]);
  const seen = new Set();
  let days = [], results = [];
  const fallback = dialog.querySelector('textarea');
  const mode = () => el('Mode').value;

  function groups() {
    const levels = [...el('Levels').querySelectorAll('[aria-pressed=true]')].map(b => b.dataset.level);
    const link = el('Link').value;
    return days.filter(day => selected.has(day.number) && day.items.length).map(day =>
      day.items.filter(i =>
        levels.includes(i.difficulty) &&
        (!el('Tag').value || i.tag === el('Tag').value) &&
        (!el('Section').value || i.section === el('Section').value) &&
        (!el('Redo').value || String(i.redo) === el('Redo').value) &&
        (!link || (link === 'both' ? i.leetcode && i.neetcode : i[link])) &&
        (!el('Fresh').checked || !seen.has(i.key))
      )
    );
  }
  function update() {
    for (const b of el('Days').children) {
      b.setAttribute('aria-pressed', !b.disabled && selected.has(+b.dataset.day));
    }
    const pool = groups();
    const available = new Set(pool.flat().map(i => i.key)).size;
    el('Count').disabled = mode() === 'all';
    const invalid = !el('Count').checkValidity() || (mode() !== 'all' && !el('Count').value);
    el('Available').textContent = invalid ? 'Enter 1–500' : !pool.length ? 'Select a solved day' :
      available + ' eligible · ' + seen.size + ' drawn';
    el('Draw').disabled = invalid || !available;
    el('Reset').disabled = !seen.size;
  }
  function render() {
    const list = el('List');
    list.replaceChildren();
    for (const item of results) {
      const li = document.createElement('li');
      const title = document.createElement('span');
      title.textContent = item.title;
      li.append(title);
      for (const [label, url] of [['LeetCode',item.leetcode],['NeetCode',item.neetcode]]) {
        if (!url) continue;
        const a = document.createElement('a');
        a.href = url;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.textContent = label;
        if (label === 'LeetCode' && item.related) a.textContent += ' (related)';
        li.append(a);
      }
      li.onclick = event => {
        if (event.target.closest('a')) return;
        if ((event.ctrlKey || event.metaKey) && item.leetcode)
          window.open(item.leetcode,'_blank','noopener,noreferrer');
      };
      list.append(li);
    }
    list.scrollTop = 0;
    el('Empty').hidden = results.length > 0;
    el('Copy').disabled = !results.length;
    el('Heading').textContent = 'Practice list · ' + results.length;
    fallback.hidden = true;
  }
  document.getElementById('randomReview').onclick = () => {
    const data = getData();
    if (!data) return;
    days = solvedDays(data, window.practiceLinks);
    el('Days').innerHTML = days.map(({number,items}) =>
      `<button data-day="${number}" title="${items.length} solved" ${items.length?'':'disabled'}>D${number}</button>`).join('');
    const solved = new Set(days.flatMap(d => d.items.map(i => i.key)));
    results = results.filter(i => solved.has(i.key));
    el('Notice').textContent = '';
    render();
    update();
    dialog.showModal();
  };
  el('Close').onclick = () => dialog.close();
  dialog.querySelector('.rv-settings').oninput = update;
  dialog.querySelector('.rv-settings').onclick = event => {
    const button = event.target.closest('button');
    if (!button) return;
    const {day,days:limit,level} = button.dataset;
    if (day) selected.has(+day) ? selected.delete(+day) : selected.add(+day);
    if (limit) {
      selected.clear();
      for (const d of days) if (limit === 'all' || d.number <= +limit) selected.add(d.number);
    }
    if (level) button.setAttribute('aria-pressed', button.getAttribute('aria-pressed') !== 'true');
    if (button === el('Reset')) seen.clear();
    if (button === el('Draw')) {
      const pools = groups(), count = +el('Count').value;
      results = draw(pools, mode(), count);
      results.forEach(i => seen.add(i.key));
      const requested = mode()==='each' ? count*pools.length : mode()==='total' ? count : results.length;
      el('Notice').textContent = results.length < requested ?
        'Drew ' + results.length + ' of ' + requested + '. Some choices ran out of unique matches.' : '';
      render();
      if (window.matchMedia('(max-width: 760px)').matches) el('Heading').scrollIntoView({block:'center'});
    }
    update();
  };
  el('Copy').onclick = async () => {
    const names = results.map(i => i.title).join('\n');
    try {
      await navigator.clipboard.writeText(names);
      el('Notice').textContent = 'Names copied.';
    } catch {
      fallback.value = names;
      fallback.hidden = false;
      fallback.select();
      el('Notice').textContent = 'Clipboard blocked. Copy the selected names manually.';
    }
  };
}
