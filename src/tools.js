import { z } from 'zod';
import { readState, changeState, reproject, RequestError } from './state.js';

const day = z.number().int().min(1).max(28);
const id = z.string().min(1).max(300);
const slug = z.string().max(160).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const section = z.enum(['must_solve','optional','mixed_practice','mock_interview']);
const tag = z.enum(['EXTRA','STANDARD']);
const task = z.strictObject({
  title: z.string().trim().min(1).max(180),
  difficulty: z.enum(['Easy','Medium','Hard']).optional(),
  description: z.string().trim().max(2400).optional(),
  leetcode_slug: slug.nullable().optional().describe('Path segment after /problems/ or null for a custom exercise.'),
  neetcode_slug: slug.optional().describe('Verified NeetCode question slug only.'),
  section: section.optional(), tag: tag.optional(),
  done: z.boolean().optional(), redo: z.boolean().optional(),
});
const batch = schema => z.array(schema).min(1).max(40);
const notes = z.string().max(2000).optional();
const filters = { done: z.boolean().optional(), tag: tag.optional(), section: section.optional() };
const dayRef = z.union([z.number().int().min(1).max(35),z.enum(['today','tomorrow'])]);
const definitions = {
  get_plan: ['Overview of study days, totals, outstanding tasks and reviews, and calendar mapping.', {}],
  get_progress: ['Get one day or an inclusive range. Original tasks and due reviews are separate. Omit done to see both statuses. Use numeric day 6 for D6.', {
    day: dayRef, through: dayRef.optional(), ...filters,
    kind: z.enum(['tasks','redos','all']).optional(), redo: z.boolean().optional(),
  }],
  get_redos: ['List scheduled reviews by due day, including source day, completion and IDs. Omit day for all. Use done=false for pending.', {
    day: dayRef.optional(), through: dayRef.optional(), done: z.boolean().optional(), source_day: day.optional(),
  }],
  search_tasks: ['Find agenda items by title or slug across days. Returns IDs for updates.', {
    query: z.string().trim().min(1).max(180), ...filters, day: day.optional(),
  }],
  add_tasks: ['Append tasks in supplied order. Defaults EXTRA, optional, unsolved, redo off. Set done=true when already solved. Reuses existing problems without changing global metadata. Same-day duplicates are skipped.', {
    day, tasks: batch(task),
  }, true],
  set_task_status: ['Use original item IDs from get_progress or search_tasks. Set done, redo, notes or section explicitly. Redo schedules reviews at +1,+3,+7. Turning redo off removes scheduled reviews including progress. Only do that on explicit request.', {
    changes: batch(z.strictObject({id, done:z.boolean().optional(), redo:z.boolean().optional(), section:section.optional(), notes})),
  }, true],
  set_redo_status: ['Mark individual scheduled reviews complete or incomplete, or edit notes. Use review IDs from get_redos, not original item IDs.', {
    changes: batch(z.strictObject({id, done:z.boolean().optional(), notes})),
  }, true],
  set_study_day: ['Anchor a study day to a date for today/tomorrow questions. Defaults to today in Europe/Budapest. Only set when the user confirms the study day.', {
    day, date:z.iso.date().optional(),
  }, true],
  remove_redo: ['Remove one scheduled review permanently like the dashboard delete button. Only on explicit request. Does not remove the original.', {id}, true],
};
export const tools = Object.entries(definitions).map(([name,[description,shape,write]]) => ({
  name, description, inputSchema:z.toJSONSchema(z.strictObject(shape),{target:'draft-7'}),
  annotations:{readOnlyHint:!write, destructiveHint:['remove_redo','set_task_status'].includes(name), openWorldHint:false},
}));
function requireValue(value,message) {
  if (!value) throw new RequestError(400,message);
  return value;
}
function today() {
  return new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Budapest'}).format(new Date());
}
function current(c) {
  const a=c.study_anchor;
  return a ? a.day+(Date.parse(today())-Date.parse(a.date))/86400000 : null;
}
function resolve(c,ref) {
  if (typeof ref==='number') return ref;
  const n=current(c);
  requireValue(n!==null,'Calendar unset. Ask which study day is today, then use set_study_day.');
  const result=n+Number(ref==='tomorrow');
  requireValue(result>=1 && result<=35,'Outside the plan. Confirm the current study day.');
  return result;
}
function agenda(c,d) {
  return d.items.map(i=>({...i,day:d.learning_day,tag:c.problems[i.problem_id]?.tag ?? 'STANDARD'}));
}
function reviews(c,d) {
  return c.redo_schedule.tasks.filter(t=>t.target_day===d).map(t=>({
    id:t.id,title:t.title,source_day:t.source_day,source_item_id:t.source_item_id,
    target_day:t.target_day,done:t.done,notes:t.notes,tag:c.problems[t.problem_id]?.tag ?? 'STANDARD',
  }));
}
function query(c,name,a) {
  const match=i=>['done','tag','section','redo'].every(k=>a[k]===undefined || i[k]===a[k]);
  if(name==='get_plan') {
    const counts=rows=>({total:rows.length,done:rows.filter(i=>i.done).length,open:rows.filter(i=>!i.done).length});
    return {date:today(),today_day:current(c),anchor:c.study_anchor??null,intervals:c.redo_schedule.intervals,
      days:c.days.map(d=>({day:d.learning_day,topic:d.topic,tasks:counts(d.items),redos:counts(reviews(c,d.learning_day))}))};
  }
  if(name==='search_tasks') {
    const q=a.query.toLowerCase();
    return {tasks:c.days.flatMap(d=>agenda(c,d)).filter(i=>(!a.day||a.day===i.day)&&match(i)&&
      (i.title.toLowerCase().includes(q)||i.problem_id.includes(q)))};
  }
  const from=resolve(c,a.day??1), to=a.through?resolve(c,a.through):a.day?from:35;
  requireValue(to>=from,'End day precedes start day.');
  const days=[];
  for(let n=from;n<=to;n++){
    const d=c.days.find(d=>d.learning_day===n)??{learning_day:n,topic:'Review',items:[]};
    const row={day:n,topic:d.topic};
    if(name!=='get_redos' && a.kind!=='redos') row.tasks=agenda(c,d).filter(match);
    if(a.kind!=='tasks') row.redos=reviews(c,n).filter(r=>{
      const source=c.days.find(d=>d.learning_day===r.source_day)?.items.find(i=>i.id===r.source_item_id);
      return (!a.source_day||r.source_day===a.source_day)&&match({...r,redo:true,section:source?.section});
    });
    if(name!=='get_redos'||row.redos.length||from===to) days.push(row);
  }
  return {days};
}
function add(c,d,t) {
  const normalized=t.title.toLowerCase();
  const generated=normalized.replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
  const existing=Object.values(c.problems).find(p=>p.title.toLowerCase()===normalized);
  const key=slug.parse(existing?.id??t.leetcode_slug??generated);
  requireValue(!['constructor','prototype'].includes(key),'Invalid problem slug.');
  const duplicate=d.items.find(i=>i.problem_id===key);
  if(duplicate) return {already_present:true,item:duplicate};
  const n=d.learning_day;
  const p=c.problems[key]??={
    id:key,title:t.title,description:t.description??'',difficulty:t.difficulty??'',first_learning_day:n,
    source_days:[],tag:t.tag??'EXTRA',leetcode_slug:t.leetcode_slug===undefined?key:t.leetcode_slug,
    neetcode:!!t.neetcode_slug,neetcode_slug:t.neetcode_slug,
  };
  requireValue(!t.tag||t.tag===p.tag,'Tag belongs to the shared problem. Existing tag: '+p.tag);
  if(!p.source_days.includes(n)) p.source_days.push(n);
  const item={id:'day'+n+'-mcp-'+key,problem_id:key,title:p.title,raw_title:p.title,
    difficulty:p.difficulty,section:t.section??'optional',done:t.done??false,redo:t.redo??false,notes:''};
  d.items.push(item);
  return {item,tag:p.tag};
}
function mutate(c,stamp,name,a) {
  if(name==='set_study_day') return c.study_anchor={day:a.day,date:a.date??today()};
  const schedule=c.redo_schedule;
  let result;
  if(name==='add_tasks'){
    const d=requireValue(c.days.find(d=>d.learning_day===a.day),'Unknown day');
    result=a.tasks.map(t=>add(c,d,t));
  } else if(name==='remove_redo'){
    if(!schedule.deleted_task_ids.includes(a.id)){
      const i=schedule.tasks.findIndex(t=>t.id===a.id);
      requireValue(i>=0,'Unknown review ID');
      schedule.deleted_task_ids.push(a.id);
      schedule.tasks.splice(i,1);
    }
    result={removed:a.id};
  } else {
    const list=name==='set_task_status'?c.days.flatMap(d=>d.items):schedule.tasks;
    result=a.changes.map(({id,...patch})=>{
      requireValue(Object.keys(patch).length,'Provide a field to update.');
      return Object.assign(requireValue(list.find(i=>i.id===id),'Unknown ID: '+id),patch);
    });
  }
  reproject(c,stamp);
  return {result};
}
export async function execute(db,name,args) {
  requireValue(Object.hasOwn(definitions,name),'Unknown tool');
  const [,shape,write]=definitions[name];
  const a=z.strictObject(shape).parse(args);
  if(!write) return query((await readState(db)).config,name,a);
  let output;
  await changeState(db,(c,stamp)=>{ output=mutate(c,stamp,name,a); });
  return output;
}
