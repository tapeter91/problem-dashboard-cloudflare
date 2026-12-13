let config;
let canEdit=false;
const sectionNames={must_solve:'Must solve',optional:'Optional',mixed_practice:'Mixed practice',mock_interview:'Mock interview',task_redo:'Task redos'};
const difficultyRank={Easy:0,Medium:1,Hard:2};
const $=id=>document.getElementById(id);
const esc=s=>(s??'').toString().replace(/[&<>'"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]));

async function load(){
  const r=await fetch('/api/config');
  if(!r.ok)throw new Error(`Dashboard request failed (${r.status})`);
  config=await r.json();
  canEdit=r.headers.get('X-Dashboard-Role')==='admin';
  $('accessMode').hidden=canEdit;
  ensureClientRedoSchedule();
  render();
}
function ensureClientRedoSchedule(){
  config.redo_schedule=config.redo_schedule||{intervals:[1,3,7],tasks:[],deleted_task_ids:[]};
  config.redo_schedule.tasks=config.redo_schedule.tasks||[];
}
function problemTag(item){
  return config.problems[item.problem_id]?.tag==='EXTRA'?'EXTRA':'STANDARD';
}
function tagHtml(item){
  const tag=problemTag(item);
  return `<span class="problem-tag ${tag.toLowerCase()}">${tag}</span>`;
}
function matchesTag(item){
  const selected=$('tagFilter').value;
  return selected==='all'||problemTag(item)===selected;
}
function visibleDays(){
  return config.days.map(day=>({...day,items:day.items.filter(matchesTag)}));
}
function allItems(){
  return visibleDays().flatMap(d=>d.items.map(i=>({...i,day:d.learning_day,topic:d.topic,desc:(config.problems[i.problem_id]||{}).description||''})));
}
function redoTasks(){
  ensureClientRedoSchedule();
  return config.redo_schedule.tasks.filter(matchesTag);
}
function redoTasksForDay(dayNumber){
  return redoTasks().filter(t=>Number(t.target_day)===Number(dayNumber));
}
function render(){
  ensureClientRedoSchedule();
  const items=allItems(),done=items.filter(i=>i.done).length,redo=items.filter(i=>i.redo).length;
  const tasks=redoTasks(),redoDone=tasks.filter(t=>t.done).length;
  const percent=items.length?Math.round(done/items.length*100):0;
  if($('empty')){
    $('metrics').innerHTML=`<h2>Overall progress</h2>
      <div class="progress">
        <div class="ring"><svg viewBox="0 0 120 120" aria-hidden="true">
          <circle cx="60" cy="60" r="52"/>
          <circle cx="60" cy="60" r="52" pathLength="100" stroke-dasharray="${percent} 100"/>
        </svg>${percent}%</div>
        <div class="stats">
          <div>Solved <b>${done} / ${items.length}</b></div>
          <div>Marked redo <b>${redo}</b></div>
          <div>Redos done <b>${redoDone} / ${tasks.length}</b></div>
          <div>Plan <b>${config.days.length} days</b></div>
        </div>
      </div>`;
  }else{
    $('metrics').innerHTML=`<div class="metric"><strong>${config.days.length}</strong><span>learning days</span></div><div class="metric"><strong>${items.length}</strong><span>agenda solve items</span></div><div class="metric"><strong>${done}</strong><span>done</span></div><div class="metric"><strong>${redo}</strong><span>marked redo</span></div><div class="metric"><strong>${redoDone}/${tasks.length}</strong><span>projected redos done</span></div>`;
  }
  $('workload').innerHTML=workloadChartHtml();
  const states=new Map([...document.querySelectorAll('.day')].map(day=>[
    day.dataset.day, {open:day.open, redo:day.querySelector('.redo-details')?.open}
  ]));
  $('days').innerHTML=visibleDays().map(dayHtml).join('');
  for(const day of document.querySelectorAll('.day')){
    const state=states.get(day.dataset.day);
    if(!state)continue;
    day.open=state.open;
    const redo=day.querySelector('.redo-details');
    if(redo)redo.open=!!state.redo;
  }
  applyFilters();
}
function workloadForDay(dayNumber){
  const day=visibleDays().find(d=>Number(d.learning_day)===Number(dayNumber));
  const due=redoTasksForDay(dayNumber);
  const redoTodo=due.filter(t=>!t.done).length;
  if(!day)return {day:dayNumber,must:0,optional:0,redo:redoTodo,total:redoTodo};
  const must=day.items.filter(i=>['must_solve','mixed_practice','mock_interview'].includes(i.section)&&!i.done).length;
  const optional=day.items.filter(i=>i.section==='optional'&&!i.done).length;
  return {day:dayNumber,must,optional,redo:redoTodo,total:must+optional+redoTodo};
}
function workloadChartHtml(){
  const lastDay=Math.max(1,...config.days.map(d=>Number(d.learning_day)||0),...redoTasks().map(t=>Number(t.target_day)||0));
  const rows=Array.from({length:lastDay},(_,i)=>workloadForDay(i+1));
  const max=Math.max(1,...rows.map(r=>r.total));
  const bars=rows.map(r=>{
    const mustH=r.must/max*100, optionalH=r.optional/max*100, redoH=r.redo/max*100;
    const title=`Day ${r.day}: ${r.total} total (${r.must} must/mixed, ${r.optional} optional, ${r.redo} redo todo)`;
    return `<div class="bar-wrap" title="${esc(title)}"><div class="bar-total">${r.total}</div><div class="bar"><div class="seg must" style="height:${mustH}%"></div><div class="seg optional" style="height:${optionalH}%"></div><div class="seg redo" style="height:${redoH}%"></div></div><div class="bar-label">D${r.day}</div></div>`;
  }).join('');
  return `<div class="workload-head"><div><h2>Daily workload projection</h2><div class="workload-note">Open planned work for Day 1–${lastDay}: required/mixed + optional + redo todo.</div></div><div class="legend"><span><i class="swatch sw-must"></i>must/mixed</span><span><i class="swatch sw-optional"></i>optional</span><span><i class="swatch sw-redo"></i>redo todo</span></div></div><div class="chart" style="grid-template-columns:repeat(${lastDay},minmax(18px,1fr))">${bars}</div>`;
}
function dayHtml(day){
  const total=day.items.length,done=day.items.filter(i=>i.done).length;
  const due=redoTasksForDay(day.learning_day);
  const dueDone=due.filter(t=>t.done).length;
  const groups=['task_redo','must_solve','optional','mixed_practice','mock_interview'].map(sec=>sec==='task_redo'?redoSectionHtml(day,due):sectionHtml(day,sec)).join('');
  const redoSummary=due.length?`<span>${dueDone}/${due.length} redos</span>`:'';
  return `<details class="day" open data-topic="${esc(day.topic.toLowerCase())}" data-day="${day.learning_day}"><summary><div><span class="day-number">Day ${day.learning_day}</span><span class="day-topic">${esc(day.topic)}</span></div><div class="day-summary">${redoSummary}<span>${done}/${total} done</span><span>${total} items</span></div></summary><div class="day-body">${groups}</div></details>`;
}
function sectionHtml(day,sec){
  const items=day.items
    .filter(i=>i.section===sec)
    .slice()
    .sort((a,b)=>{
      const pa=config.problems[a.problem_id]||{};
      const pb=config.problems[b.problem_id]||{};
      const da=a.difficulty||pa.difficulty||'';
      const db=b.difficulty||pb.difficulty||'';
      const ra=Object.prototype.hasOwnProperty.call(difficultyRank,da)?difficultyRank[da]:3;
      const rb=Object.prototype.hasOwnProperty.call(difficultyRank,db)?difficultyRank[db]:3;
      return ra-rb || a.title.localeCompare(b.title);
    });
  if(!items.length)return '';
  return `<section class="day-section" data-section="${sec}"><h3>${sectionNames[sec]} <span class="count">${items.length}</span></h3><div class="cards">${items.map(i=>problemHtml(day,i)).join('')}</div></section>`;
}
function redoSectionHtml(day,tasks){
  if(!tasks.length)return '';
  const sorted=tasks.slice().sort((a,b)=>a.source_day-b.source_day || a.title.localeCompare(b.title) || a.interval-b.interval);
  const solved=sorted.filter(t=>t.done).length;
  const todo=sorted.length-solved;
  return `<details class="day-section redo-details" data-section="task_redo"><summary><span class="redo-title">Task redos</span><span class="redo-counts"><span><strong>${solved}</strong> solved</span><span class="todo"><strong>${todo}</strong> todo</span><span>${sorted.length} total</span></span></summary><div class="cards">${sorted.map(redoTaskHtml).join('')}</div></details>`;
}
function problemHtml(day,i){
  const p=config.problems[i.problem_id]||{};
  const desc=p.description||'';
  const diff=i.difficulty||p.difficulty||'';
  const redo=!!i.redo;
  const nc=!!p.neetcode;
  const ncTitle=p.neetcode_category?`NeetCode 150 - ${p.neetcode_category}`:'NeetCode 150';
  const id=esc(i.id);
  const rowAction=canEdit?`onclick="toggleProblem('${id}')"`:'';
  const checkboxAction=canEdit?`onclick="event.stopPropagation()" onchange="setDone('${id}',this.checked)"`:'disabled';
  const redoControl=canEdit
    ? `<button class="redo-btn ${redo?'active':''}" title="Mark this for future redo" onclick="event.stopPropagation(); setRedo('${id}',${!redo})">REDO</button>`
    : redo?'<span class="redo-btn active">REDO</span>':'';
  return `<article class="problem ${i.section} ${i.done?'done':''} ${redo?'redo':''}" data-problem-id="${esc(i.problem_id)}" data-kind="problem" data-id="${id}" data-title="${esc(i.title.toLowerCase())}" data-topic="${esc(day.topic.toLowerCase())}" data-section="${i.section}" data-done="${i.done}" data-redo="${redo}" data-neetcode="${nc}" ${rowAction}><input type="checkbox" ${i.done?'checked':''} ${checkboxAction}><div class="title-row"><span class="title">${esc(i.title)}</span>${tagHtml(i)}${diff?`<span class="difficulty diff-${esc(diff)}">${esc(diff)}</span>`:''}${nc?`<span class="neetcode-tag" title="${esc(ncTitle)}">NeetCode</span>`:''}</div>${redoControl}<div class="tip">${esc(desc)}${leetcodeHint(i.problem_id)}</div></article>`;
}
function redoTaskHtml(t){
  const diff=t.difficulty||((config.problems[t.problem_id]||{}).difficulty)||'';
  const desc=(config.problems[t.problem_id]||{}).description||'';
  const meta=`Day ${t.source_day} +${t.interval}`;
  const id=esc(t.id);
  const rowAction=canEdit?`onclick="toggleRedoTask('${id}')"`:'';
  const checkboxAction=canEdit?`onclick="event.stopPropagation()" onchange="setRedoTaskDone('${id}',this.checked)"`:'disabled';
  const deleteControl=canEdit?`<button class="delete-redo" title="Delete this projected redo" onclick="event.stopPropagation(); deleteRedoTask('${id}')">×</button>`:'';
  return `<article class="problem redo-task ${t.done?'done':''}" data-problem-id="${esc(t.problem_id)}" data-kind="redo-task" data-id="${id}" data-title="${esc((t.title||'').toLowerCase())}" data-topic="${esc((t.source_topic||'').toLowerCase())}" data-section="task_redo" data-done="${!!t.done}" data-redo="true" ${rowAction}><input type="checkbox" ${t.done?'checked':''} ${checkboxAction}><div class="title-row"><span class="title">${esc(t.title)}</span>${tagHtml(t)}${diff?`<span class="difficulty diff-${esc(diff)}">${esc(diff)}</span>`:''}<span class="redo-meta">${esc(meta)}</span></div>${deleteControl}<div class="tip">Redo from memory. Source: Day ${esc(t.source_day)} — ${esc(t.source_topic)}.${desc?`<br><br>${esc(desc)}`:''}${leetcodeHint(t.problem_id)}</div></article>`;
}
function findItem(id){
  for(const day of config.days){
    const item=day.items.find(i=>i.id===id);
    if(item)return item;
  }
  return null;
}
function findRedoTask(id){
  return redoTasks().find(t=>t.id===id)||null;
}
function toggleProblem(id){
  const item=findItem(id);
  if(item)setDone(id,!item.done);
}
function toggleRedoTask(id){
  const task=findRedoTask(id);
  if(task)setRedoTaskDone(id,!task.done);
}
async function setDone(id,done){
  return saveItem(id,{done});
}
async function setRedo(id,redo){
  return saveItem(id,{redo});
}
async function setRedoTaskDone(id,done){
  return saveRedoTask(id,{done});
}
async function saveItem(id,payload){
  return saveFetch('/api/item/'+encodeURIComponent(id),{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)},'Saving...','Saved');
}
async function saveRedoTask(id,payload){
  return saveFetch('/api/redo-task/'+encodeURIComponent(id),{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)},'Saving redo...','Saved');
}
async function deleteRedoTask(id){
  if(!confirm('Delete this projected redo task?'))return;
  return saveFetch('/api/redo-task/'+encodeURIComponent(id),{method:'DELETE'},'Deleting...','Deleted');
}
async function saveFetch(url,options,busy,ok){
  if(!canEdit)return;
  $('saveStatus').textContent=busy;
  $('saveStatus').className='save';
  try{
    const r=await fetch(url,options);
    if(!r.ok)throw new Error(await r.text());
    config=await r.json();
    ensureClientRedoSchedule();
    $('saveStatus').textContent=ok;
    $('saveStatus').className='save ok';
    render();
    setTimeout(()=>{$('saveStatus').textContent=''},1200);
    return config;
  }catch(e){
    $('saveStatus').textContent='Save failed';
    $('saveStatus').className='save err';
    alert(e.message);
    throw e;
  }
}
function applyFilters(){
  const q=$('search').value.trim().toLowerCase(),sec=$('sectionFilter').value,df=$('doneFilter').value,rf=$('redoFilter').value;
  document.querySelectorAll('.problem').forEach(el=>{
    const okQ=!q||el.dataset.title.includes(q)||el.dataset.topic.includes(q);
    const okS=sec==='all'||el.dataset.section===sec;
    const okD=df==='all'||(df==='done')===(el.dataset.done==='true');
    const okR=rf==='all'||(rf==='redo')===(el.dataset.redo==='true');
    el.classList.toggle('hidden',!(okQ&&okS&&okD&&okR));
  });
  document.querySelectorAll('.day-section').forEach(s=>s.classList.toggle('hidden',!s.querySelector('.problem:not(.hidden)')));
  document.querySelectorAll('.day').forEach(d=>d.classList.toggle('hidden',!d.querySelector('.problem:not(.hidden)')));
  if($('empty'))$('empty').hidden=!!document.querySelector('.day:not(.hidden)');
}
['search','sectionFilter','doneFilter','redoFilter'].forEach(id=>$(id).addEventListener('input',applyFilters));
$('tagFilter').onchange=render;
$('toggleDays').onclick=()=>{
  const ds=[...document.querySelectorAll('.day:not(.hidden)')];
  const anyOpen=ds.some(d=>d.open);
  ds.forEach(d=>d.open=!anyOpen);
  $('toggleDays').textContent=anyOpen?'Expand all':'Collapse all';
};
load().catch(()=>{
  $('saveStatus').textContent='Could not load the dashboard';
  $('saveStatus').className='save err';
});
