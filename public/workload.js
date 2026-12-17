const chartPreference = 'problem-dashboard.coding-days-only';
let codingOnly = false;
try { codingOnly = localStorage.getItem(chartPreference) === 'true'; } catch {}

document.getElementById('workload').addEventListener('click', event => {
  if (!event.target.closest('#codingOnly')) return;
  codingOnly = !codingOnly;
  try { localStorage.setItem(chartPreference, String(codingOnly)); } catch {}
  event.currentTarget.innerHTML = workloadChartHtml();
  document.getElementById('codingOnly').focus({preventScroll:true});
});

function workloadChartHtml(){
  const lastDay=Math.max(1,...config.days.map(d=>Number(d.learning_day)||0),...redoTasks().map(t=>Number(t.target_day)||0));
  // Check original assignments before tag filtering, including completed days.
  const numbers = codingOnly
    ? config.days.filter(d => d.items.length && !/\breview\b/i.test(d.topic)).map(d => Number(d.learning_day))
    : Array.from({length:lastDay}, (_,i) => i+1);
  const rows = numbers.map(workloadForDay);
  const max=Math.max(1,...rows.map(r=>r.total));
  const bars=rows.map(r=>{
    const mustH=r.must/max*100, optionalH=r.optional/max*100, redoH=r.redo/max*100;
    const title=`Day ${r.day}: ${r.total} total (${r.must} must/mixed, ${r.optional} optional, ${r.redo} redo todo)`;
    return `<div class="bar-wrap" title="${esc(title)}"><div class="bar-total">${r.total}</div><div class="bar"><div class="seg must" style="height:${mustH}%"></div><div class="seg optional" style="height:${optionalH}%"></div><div class="seg redo" style="height:${redoH}%"></div></div><div class="bar-label">D${r.day}</div></div>`;
  }).join('');
  const note = codingOnly ? 'Only days with assigned problems outside review sessions.' : `Open work for days 1&ndash;${lastDay}.`;
  return `<div class="workload-head">
    <div><div class="chart-heading"><h2>Daily workload projection</h2>
      <button id="codingOnly" type="button" aria-pressed="${codingOnly}">Coding days only</button>
    </div><div class="workload-note">${note}</div></div>
    <div class="legend"><span><i class="swatch sw-must"></i>must/mixed</span><span><i class="swatch sw-optional"></i>optional</span><span><i class="swatch sw-redo"></i>redo todo</span></div>
  </div>` + (rows.length
    ? `<div class="chart" style="grid-template-columns:repeat(${rows.length},minmax(18px,1fr))">${bars}</div>`
    : '<p>No coding days with assigned problems.</p>');
}
