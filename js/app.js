/* Academia — interfaz. El motor (planner.js) decide; aquí solo se muestra y se registra. */
import * as P from './planner.js';
import * as S from './store.js';

const VERSION = '1.0.0';
let state = null;
let today = S.todayISO();
const ui = { view: 'hoy', stack: [], weekOffset: 0, monthOffset: 0, editor: null, onb: 0, examId: null, missed: null, alts: null, taskIndex: new Map(), proposalHours: new Map() };

const $ = s => document.querySelector(s);
const main = $('#main');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (v, d = 1) => Number(Number(v).toFixed(d)).toLocaleString('es-ES');

/* ------------------------------------------------------------- formatos */
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MSHORT = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'];
const DAYS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
const DSHORT = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
const parts = iso => iso.split('-').map(Number);
const dlong = iso => { const [y, m, d] = parts(iso); return `${DAYS[P.weekday(P.toDay(iso))]} ${d} de ${MONTHS[m - 1]}`; };
const dmed = iso => { const [y, m, d] = parts(iso); return `${d} de ${MONTHS[m - 1]}`; };
const dshort = iso => { const [y, m, d] = parts(iso); return `${d} ${MSHORT[m - 1]}`; };
const daysBetween = (a, b) => P.toDay(b) - P.toDay(a);
function fmtMin(m) {
  m = Math.round(m || 0);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60), r = m % 60;
  return r ? `${h} h ${r} min` : `${h} h`;
}
const fmtH = (m, d = 1) => `${num((m || 0) / 60, d)} h`;
const STATUS = { viable: 'Viable', exigente: 'Exigente', inviable: 'Inviable' };
const TYPES = Object.entries(P.EXAM_TYPES).map(([k, v]) => [k, v.label]);
const unitWord = (u, n = 2) => (u === 'exercises' ? (n === 1 ? 'ejercicio' : 'ejercicios') : (n === 1 ? 'página' : 'páginas'));

/* ---------------------------------------------------------- arranque */
init();
async function init() {
  state = await S.load();
  today = S.todayISO();
  if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
  if (!state.onboarded) ui.view = 'onb';
  dayChange(true);
  await S.save(state);
  render();
  document.addEventListener('click', onClick);
  document.addEventListener('input', onInput);
  document.addEventListener('change', onChange);
  window.addEventListener('scroll', () => $('#top').classList.toggle('scrolled', scrollY > 8), { passive: true });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { if (S.todayISO() !== today) { dayChange(); commit(); } else tickTimer(); } });
  const net = () => { $('#net').hidden = navigator.onLine; };
  addEventListener('online', net); addEventListener('offline', net); net();
  setInterval(tickTimer, 1000);
  registerSW();
}

function dayChange(first) {
  const now = S.todayISO();
  const prevOpen = state.lastOpen;
  today = now;
  if (prevOpen && prevOpen < today && state.plan?.tasks) {
    const done = new Set(state.log.map(l => l.taskId));
    const missed = state.plan.tasks.filter(t => t.date >= prevOpen && t.date < today && !done.has(t.id)).reduce((s, t) => s + t.minutes, 0);
    if (missed >= 15) ui.missed = { minutes: missed, since: prevOpen };
  }
  state.lastOpen = today;
  S.recompute(state, today);
  if (ui.missed) {
    const useful = state.plan.days.filter(d => d.capacity > 0).length || 1;
    ui.missed.perDay = ui.missed.minutes / useful;
    ui.missed.days = useful;
  }
}

async function commit(msg, opts = {}) {
  const diff = S.recompute(state, today);
  if (state.settings.autoSpeed) {
    const props = S.speedProposals(state, today);
    if (props.length) {
      for (const p of props) S.setSpeed(state, { ...p, value: p.proposed, source: 'learned' });
      S.recompute(state, today);
      msg = (msg ? msg + ' · ' : '') + `Velocidad actualizada con tus sesiones (${props.length})`;
    }
  }
  await S.save(state);
  render();
  if (msg) toast(msg, opts.undo);
  else if (diff && opts.explain) toast(describeDiff(diff), opts.undo);
  else if (diff && diff.changed) toast(`Plan recalculado: ${STATUS[diff.statusBefore]} → ${STATUS[diff.statusAfter]}`);
}

function describeDiff(d) {
  const st = d.changed ? `${STATUS[d.statusBefore]} → ${STATUS[d.statusAfter]}` : `sigue ${STATUS[d.statusAfter]}`;
  const dm = d.deltaMinutes;
  const ch = Math.abs(dm) < 15 ? 'sin cambios de horas' : `${dm > 0 ? '+' : '−'}${fmtMin(Math.abs(dm))} en la agenda`;
  return `Agenda recalculada: ${ch}; ${st}`;
}

/* ------------------------------------------------------------- render */
function setTop(title, { back = false, actions = '' } = {}) {
  $('#ttl').textContent = title;
  $('#back').hidden = !back;
  $('#topAct').innerHTML = actions;
  $('#top').classList.toggle('sub', back);
  document.body.classList.toggle('sub', back || ui.view === 'onb');
  for (const b of document.querySelectorAll('.tabs button')) {
    if (b.dataset.tab === ui.view) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  }
}

function render() {
  ui.taskIndex = new Map();
  for (const t of state.plan?.tasks || []) ui.taskIndex.set(t.id, t);
  const v = ui.view;
  let html = '';
  if (v === 'onb') html = viewOnboarding();
  else if (v === 'hoy') html = viewHoy();
  else if (v === 'semana') html = viewSemana();
  else if (v === 'mes') html = viewMes();
  else if (v === 'examenes') html = viewExamenes();
  else if (v === 'examen') html = viewExamen();
  else if (v === 'editor') html = viewEditor();
  else if (v === 'ajustes') html = viewAjustes();
  main.innerHTML = html;
  if (v === 'editor') renderPreview();
}

function go(view, extra = {}) {
  if (['hoy', 'semana', 'mes', 'examenes', 'ajustes'].includes(view)) ui.stack = [];
  else ui.stack.push({ view: ui.view, examId: ui.examId });
  Object.assign(ui, extra, { view });
  render();
  scrollTo(0, 0);
}
function back() {
  const prev = ui.stack.pop();
  if (prev) Object.assign(ui, prev); else ui.view = 'hoy';
  render();
}

/* ---------------------------------------------------------------- piezas */
function statusCard(plan, { compact = false } = {}) {
  if (!plan || !plan.estimates.length) return '';
  const st = plan.status;
  return `<div class="status st-${st}">
    <i class="dot"></i>
    <div><b>${STATUS[st]}</b><p>${esc(plan.feasibility.message)}</p>${plan.feasibility.binding && st !== 'viable' ? `<p>Corte que más aprieta: ${esc(plan.feasibility.binding.subject)} (${plan.feasibility.binding.kind === 'temario' ? 'fin del temario' : 'examen'} el ${dmed(plan.feasibility.binding.date)})</p>` : ''}</div>
    ${st !== 'viable' && !compact ? `<button class="btn small sec act" data-act="alts">Alternativas</button>` : ''}
  </div>`;
}

function taskRow(t, { done = false, showDate = false } = {}) {
  const pr = P.priorityLabel(t.priority || 1);
  const tags = [];
  if (t.pinned) tags.push(`<span class="tag pin">${t.movedFrom ? 'movida' : 'fijada'}</span>`);
  if (t.late) tags.push('<span class="tag late">atrasada</span>');
  if (t.block) tags.push(`<span class="tag">bloque ${t.block}</span>`);
  if (done && t.status === 'partial') tags.push('<span class="tag">parcial</span>');
  if (done && t.status === 'skipped') tags.push('<span class="tag">saltada</span>');
  const sub = [t.subject, t.topic].filter(Boolean).map(esc).join(' · ');
  return `<button class="task${done ? ' done' : ''}" data-act="${done ? 'logitem' : 'task'}" data-id="${esc(t.id)}" style="--c:${esc(t.color)}">
    <i class="cbar"></i>
    <div class="tb">
      <div class="t1">${showDate ? `<b>${dshort(t.date)}</b> · ` : ''}${sub} ${tags.join(' ')}</div>
      <div class="t2">${esc(t.activity)}${t.phase && t.kind === 'phase' ? ` <span class="mut" style="font-weight:400">· vuelta ${t.phase}</span>` : ''}</div>
      <div class="t3">${esc(t.objective)}</div>
    </div>
    <div class="tr"><span class="dur">${fmtMin(done ? (t.minutes ?? t.plannedMinutes) : t.minutes)}</span>${done ? '' : `<span class="pri ${pr}" title="prioridad ${pr}"></span>`}</div>
  </button>`;
}

function tasksOn(date) {
  return (state.plan?.tasks || []).filter(t => t.date === date);
}

const subjOf = id => S.subjectOf(state, id) || { name: 'Asignatura', color: '#888' };

/* ------------------------------------------------------------------ HOY */
function viewHoy() {
  setTop('Hoy', { actions: state.exams.length ? `<button class="txt-btn" data-act="freeday" data-date="${today}">${state.availability.overrides[today]?.free ? 'Quitar libre' : '✕ Día libre'}</button>` : '' });
  const plan = state.plan;
  const list = tasksOn(today);
  const logs = S.logToday(state, today);
  const free = state.availability.overrides[today]?.free;
  const planned = list.reduce((s, t) => s + t.minutes, 0) + logs.reduce((s, l) => s + (l.plannedMinutes || 0), 0);
  const doneMin = logs.filter(l => l.status !== 'skipped').reduce((s, l) => s + (l.minutes || 0), 0);
  let h = `<h1 class="lt">Hoy</h1><p class="lsub">${dlong(today)}</p>`;
  if (!S.activeExams(state).length) {
    return h + `<div class="card empty"><b>Empieza por un examen</b>Añade la fecha, los temas y sus páginas. Academia calcula las horas, te dice si el plan cabe y organiza cada día.<br><button class="btn" data-act="new-exam">Crear examen</button></div>` + archivedHint();
  }
  h += statusCard(plan);
  h += banners();
  h += `<div class="daysum">
    <div><small>Planificado hoy</small><b>${fmtMin(planned)}</b></div>
    <div><small>Hecho</small><b>${fmtMin(doneMin)}</b><div class="bar"><i style="width:${planned ? Math.min(100, Math.round(doneMin / planned * 100)) : 0}%"></i></div></div>
  </div>`;
  if (free) h += `<div class="banner warn"><p><b>Día libre.</b> ${esc(state.availability.overrides[today].note || 'Hoy no hay tareas; lo pendiente se ha repartido en los días siguientes.')}</p><button class="btn small sec" data-act="freeday" data-date="${today}">Quitar</button></div>`;
  if (list.length) {
    h += `<h2 class="sh">Por hacer <span>${list.length} tarea${list.length > 1 ? 's' : ''}</span></h2><div class="tasks">${list.map(t => taskRow(t)).join('')}</div>`;
  } else if (!free) {
    const next = (plan?.tasks || []).find(t => t.date > today);
    h += `<div class="card empty" style="margin-top:14px"><b>${logs.length ? '¡Hecho por hoy!' : 'Nada para hoy'}</b>${next ? `Lo siguiente: ${esc(next.subject)} el ${dlong(next.date)}.` : 'No queda trabajo planificado.'}</div>`;
  }
  if (logs.length) h += `<h2 class="sh">Registrado hoy</h2><div class="tasks">${logs.map(l => taskRow({ ...l, id: l.id, minutes: l.status === 'skipped' ? l.plannedMinutes : l.minutes }, { done: true })).join('')}</div><p class="hint">Toca una tarea registrada para deshacerla.</p>`;
  return h;
}

function banners() {
  let h = '';
  const t = state.timer;
  if (t) h += `<div class="banner"><p><b>Sesión en curso</b> · ${esc(t.task.activity)} · <span data-clock>${clock(S.timerElapsed(t))}</span></p><button class="btn small" data-act="timer-open">Abrir</button></div>`;
  if (ui.missed) {
    const m = ui.missed;
    h += `<div class="banner warn"><p>Hay ${fmtMin(m.minutes)} sin hacer ${m.since === P.addDays(today, -1) ? 'de ayer' : `desde el ${dmed(m.since)}`}. Repartidas en los próximos ${m.days} días: +${fmtMin(Math.max(1, Math.round(m.perDay)))}/día.</p><button class="btn small sec" data-act="missed-ok">Vale</button></div>`;
  }
  for (const e of S.activeExams(state).filter(e => e.date < today)) {
    h += `<div class="banner"><p>¿Cómo fue <b>${esc(subjOf(e.subjectId).name)}</b>? Archívalo para repartir su tiempo entre los demás.</p><button class="btn small" data-act="open-exam" data-id="${e.id}">Contar</button></div>`;
  }
  const props = S.speedProposals(state, today);
  if (props.length && !state.settings.autoSpeed) {
    const p = props[0];
    const d = proposalDelta(p);
    h += `<div class="banner"><p>${proposalText(p)} ¿Actualizar?${Math.abs(d) >= 30 ? ` El plan ${d < 0 ? 'bajaría' : 'subiría'} ${fmtH(Math.abs(d), 0)}.` : ''}</p><div class="row-gap"><button class="btn small" data-act="speed-accept" data-i="0">Sí</button><button class="btn small sec" data-act="speed-dismiss" data-i="0">No</button></div></div>`;
  }
  return h;
}

function proposalText(p) {
  const subj = p.subjectId ? subjOf(p.subjectId).name : 'todas las asignaturas';
  const u = p.unit === 'exercises' ? 'ejerc./h' : 'pág/h';
  const verb = { 1: 'Lees', 2: 'Esquematizas', 3: 'Memorizas', 4: 'Repasas' }[p.phase];
  return `${verb} ${num(p.proposed, 1)} ${u} en temas ${P.DIFF_LABEL[p.difficulty]}s de ${esc(subj)}, no ${num(p.current, 1)}.`;
}
function proposalDelta(p) {
  const key = S.proposalKey(p);
  if (ui.proposalHours.has(key)) return ui.proposalHours.get(key);
  const inp = S.engineInput(state, today);
  const tot = i => i.exams.filter(e => e.status !== 'archived' && e.date > today).reduce((s, e) => s + P.estimateExam(i, e).total, 0);
  const a = tot(inp);
  const speeds = inp.speeds.filter(x => !(x.subjectId === p.subjectId && x.unit === p.unit && Number(x.phase) === p.phase && x.difficulty === p.difficulty));
  speeds.push({ subjectId: p.subjectId, unit: p.unit, phase: p.phase, difficulty: p.difficulty, value: p.proposed });
  const b = tot({ ...inp, speeds });
  ui.proposalHours.set(key, b - a);
  return b - a;
}

function archivedHint() {
  const arch = state.exams.filter(e => e.status === 'archived');
  return arch.length ? `<p class="hint">Tienes ${arch.length} examen${arch.length > 1 ? 'es' : ''} archivado${arch.length > 1 ? 's' : ''} en Exámenes.</p>` : '';
}

/* -------------------------------------------------------------- SEMANA */
function weekStart(offset) { const d = P.toDay(today); return d - P.weekday(d) + offset * 7; }
function viewSemana() {
  const ws = weekStart(ui.weekOffset);
  const dates = Array.from({ length: 7 }, (_, i) => P.fromDay(ws + i));
  setTop('Semana', { actions: `<button class="icon-btn" data-act="wk" data-d="-1" aria-label="Semana anterior">${chev(-1)}</button><button class="icon-btn" data-act="wk" data-d="1" aria-label="Semana siguiente">${chev(1)}</button>` });
  const cols = dates.map(d => {
    const tasks = tasksOn(d);
    const logs = d <= today ? state.log.filter(l => l.date === d && l.status !== 'skipped') : [];
    const by = new Map();
    for (const t of tasks) by.set(t.color, (by.get(t.color) || 0) + t.minutes);
    for (const l of logs) by.set(l.color, (by.get(l.color) || 0) + (l.minutes || 0));
    const total = [...by.values()].reduce((s, m) => s + m, 0);
    return { d, by, total, cap: P.dayHours(S.engineInput(state, today), d) * 60, free: state.availability.overrides[d]?.free, exams: S.activeExams(state).filter(e => e.date === d) };
  });
  const scale = Math.max(60, ...cols.map(c => Math.max(c.total, c.cap)));
  const sum = cols.reduce((s, c) => s + c.total, 0);
  const label = `${dshort(dates[0])} – ${dshort(dates[6])}`;
  let h = `<h1 class="lt">Semana</h1><p class="lsub">${label}${ui.weekOffset === 0 ? ' · esta semana' : ''} · ${fmtMin(sum)} de estudio</p>`;
  h += statusCard(state.plan, { compact: true });
  h += `<div class="card" style="margin-top:12px;padding:10px 6px"><div class="week">${cols.map((c, i) => `
    <button class="wcol${c.d === today ? ' today' : ''}${c.free ? ' free' : ''}" data-act="day" data-date="${c.d}" aria-label="${dlong(c.d)}: ${fmtMin(c.total)}">
      ${c.exams.map(e => `<span class="exm" style="--c:${subjOf(e.subjectId).color}">${esc(subjOf(e.subjectId).name.slice(0, 6))}</span>`).join('')}
      <div class="wstack">${[...c.by.entries()].map(([col, m]) => `<i style="height:${m / scale * 100}%;background:${esc(col)}"></i>`).join('')}${c.cap > 0 ? `<span class="capline" style="bottom:${c.cap / scale * 100}%"></span>` : ''}</div>
      <b>${c.total ? num(c.total / 60, 1) : '–'}</b><small>${DSHORT[i]} ${parts(c.d)[2]}</small>
    </button>`).join('')}</div>
    <div class="legend">${legend()}<span><i class="swatch" style="border:2px dashed var(--mut);background:none;height:0;width:14px"></i>disponible</span></div></div>`;
  // detalle por día
  h += `<h2 class="sh">Día a día</h2><div class="list">${cols.map(c => `<button class="row" data-act="day" data-date="${c.d}"><span class="rl"><span>${cap1(dlong(c.d))}</span><small>${c.free ? 'Día libre' : c.total ? [...new Set(tasksOn(c.d).map(t => t.subject))].join(', ') || 'Hecho' : 'Sin tareas'}</small></span><span class="rv">${c.total ? fmtMin(c.total) : ''}</span><span class="chev">${chev(1)}</span></button>`).join('')}</div>`;
  return h;
}
const cap1 = s => s.charAt(0).toUpperCase() + s.slice(1);
function legend() {
  return S.activeExams(state).map(e => subjOf(e.subjectId)).filter((s, i, a) => a.indexOf(s) === i).map(s => `<span><i class="swatch" style="background:${esc(s.color)}"></i>${esc(s.name)}</span>`).join('');
}
const chev = dir => `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="${dir < 0 ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'}" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

/* ----------------------------------------------------------------- MES */
function viewMes() {
  const [y0, m0] = parts(today);
  const mi = (m0 - 1) + ui.monthOffset;
  const y = y0 + Math.floor(mi / 12), m = ((mi % 12) + 12) % 12;
  const first = `${y}-${String(m + 1).padStart(2, '0')}-01`;
  const f = P.toDay(first);
  const start = f - P.weekday(f);
  setTop('Mes', { actions: `<button class="icon-btn" data-act="mo" data-d="-1" aria-label="Mes anterior">${chev(-1)}</button><button class="icon-btn" data-act="mo" data-d="1" aria-label="Mes siguiente">${chev(1)}</button>` });
  const exams = S.activeExams(state);
  const est = new Map((state.plan?.estimates || []).map(e => [e.examId, e]));
  const inp = S.engineInput(state, today);
  let cells = '';
  for (let i = 0; i < 42; i++) {
    const dd = start + i, d = P.fromDay(dd);
    const out = parts(d)[1] !== m + 1;
    if (i >= 35 && out) break;
    const tasks = tasksOn(d);
    const logs = d <= today ? state.log.filter(l => l.date === d && l.status !== 'skipped') : [];
    const cols = [...new Set([...tasks.map(t => t.color), ...logs.map(l => l.color)])];
    const mins = tasks.reduce((s, t) => s + t.minutes, 0) + logs.reduce((s, l) => s + (l.minutes || 0), 0);
    const ex = exams.find(e => e.date === d);
    const win = exams.find(e => { const es = est.get(e.id); return es && d >= es.windowStart && d < e.date; });
    const free = state.availability.overrides[d]?.free;
    const cls = ['mday', out && 'out', d < today && 'past', d === today && 'today', ex && 'exam', win && !ex && 'window', free && 'free'].filter(Boolean).join(' ');
    const sc = ex ? subjOf(ex.subjectId).color : win ? subjOf(win.subjectId).color + '33' : '';
    cells += `<button class="${cls}" data-act="day" data-date="${d}" style="${ex ? `--c:${sc}` : win ? `--wc:${sc}` : ''}" aria-label="${dlong(d)}${ex ? ', examen de ' + esc(subjOf(ex.subjectId).name) : ''}${free ? ', día libre' : ''}">
      <span class="dn">${parts(d)[2]}</span>
      ${ex ? `<span class="ex">${esc(subjOf(ex.subjectId).name.slice(0, 7))}</span>` : `<span class="dots">${cols.slice(0, 4).map(c => `<i style="--c:${esc(c)}"></i>`).join('')}</span>`}
      ${mins && !ex ? `<span class="mh">${num(mins / 60, 1)} h</span>` : ''}
    </button>`;
  }
  let h = `<h1 class="lt">${cap1(MONTHS[m])}</h1><p class="lsub">${y}${ui.monthOffset ? ` · <button class="txt-btn" style="min-height:0;padding:0" data-act="mo0">Volver a hoy</button>` : ''}</p>`;
  h += `<div class="mhead">${DSHORT.map(d => `<span>${d}</span>`).join('')}</div><div class="month">${cells}</div>`;
  h += `<div class="legend">${legend()}</div><p class="hint">Recuadro de color: examen. Fondo sombreado: ventana de repaso final. Tachado: día libre. Toca un día para ver sus tareas o marcarlo libre.</p>`;
  return h;
}

/* ----------------------------------------------------------- EXÁMENES */
function viewExamenes() {
  setTop('Exámenes', { actions: `<button class="txt-btn" data-act="new-exam">+ Nuevo</button>` });
  const act = S.activeExams(state).sort((a, b) => a.date.localeCompare(b.date));
  const arch = state.exams.filter(e => e.status === 'archived').sort((a, b) => b.date.localeCompare(a.date));
  const est = new Map((state.plan?.estimates || []).map(e => [e.examId, e]));
  let h = `<h1 class="lt">Exámenes</h1><p class="lsub">${act.length ? `${act.length} pendiente${act.length > 1 ? 's' : ''}` : 'Ninguno pendiente'}</p>`;
  if (!act.length) h += `<div class="card empty"><b>Sin exámenes</b>Crea el primero: asignatura, fecha y temas con sus páginas.<br><button class="btn" data-act="new-exam">Crear examen</button></div>`;
  else h += statusCard(state.plan) + '<div style="height:12px"></div>';
  for (const e of act) {
    const s = subjOf(e.subjectId), es = est.get(e.id);
    const done = state.log.filter(l => l.examId === e.id && l.status !== 'skipped').reduce((t, l) => t + (l.minutes || 0), 0);
    const left = es ? es.work : 0;
    const pct = done + left > 0 ? Math.round(done / (done + left) * 100) : 0;
    const dl = daysBetween(today, e.date);
    h += `<button class="ecard" data-act="open-exam" data-id="${e.id}" style="--c:${esc(s.color)}">
      <h3>${esc(s.name)}</h3>
      <p class="meta">${cap1(dlong(e.date))}${e.time ? ' · ' + esc(e.time) : ''} · ${dl > 1 ? `faltan ${dl} días` : dl === 1 ? 'mañana' : dl === 0 ? 'hoy' : 'ya pasó'}</p>
      <div class="nums"><span><b>${es ? fmtH(es.work, 0) : '–'}</b>pendientes</span><span><b>${es ? fmtH(es.margin, 0) : '–'}</b>margen</span><span><b>${pct} %</b>hecho</span><span><b>${num(e.target, 1)}</b>objetivo</span></div>
      <div class="bar"><i style="width:${pct}%;background:${esc(s.color)}"></i></div>
    </button>`;
  }
  if (arch.length) {
    h += `<h2 class="sh">Archivados</h2><div class="list">${arch.map(e => `<button class="row" data-act="open-exam" data-id="${e.id}"><i class="swatch" style="background:${esc(subjOf(e.subjectId).color)}"></i><span class="rl">${esc(subjOf(e.subjectId).name)}<small>${dmed(e.date)}${e.result?.grade != null ? ` · nota ${num(e.result.grade, 1)}` : ''}</small></span><span class="chev">${chev(1)}</span></button>`).join('')}</div>`;
  }
  return h;
}

/* --------------------------------------------------- ASIGNATURA / EXAMEN */
function viewExamen() {
  const e = S.examOf(state, ui.examId);
  if (!e) { ui.view = 'examenes'; return viewExamenes(); }
  const s = subjOf(e.subjectId);
  const archived = e.status === 'archived';
  setTop(s.name, { back: true, actions: archived ? '' : `<button class="txt-btn" data-act="edit-exam" data-id="${e.id}">Editar</button>` });
  const es = (state.plan?.estimates || []).find(x => x.examId === e.id);
  const topics = S.topicsOf(state, e.id);
  let h = `<h1 class="lt" style="color:${esc(s.color)}">${esc(s.name)}</h1>
    <p class="lsub">${cap1(dlong(e.date))} · ${esc(P.EXAM_TYPES[e.type]?.label || e.type)}${e.type === 'mixto' ? ` (${Math.round((e.theoryShare ?? .5) * 100)} % teoría)` : ''} · objetivo ${num(e.target, 1)} · importancia ${e.importance}</p>`;
  if (!archived && e.date < today) {
    h += `<div class="card"><b>¿Cómo fue?</b><p class="mut" style="font-size:15px;margin-top:4px">Si quieres, apunta la nota. Al archivarlo, su tiempo se reparte entre los demás exámenes.</p>
      <div class="field"><span>Nota (opcional)</span><input class="inp" id="gradeIn" type="number" inputmode="decimal" min="0" max="10" step="0.1" placeholder="7,5"></div>
      <div class="actions"><button class="btn wide" data-act="archive" data-id="${e.id}">Archivar examen</button></div></div>`;
  }
  if (archived) {
    const sum = S.examSummary(state, e.id);
    h += `<div class="card"><dl class="kv">
      ${e.result?.grade != null ? `<dt>Nota</dt><dd><b>${num(e.result.grade, 1)}</b></dd>` : ''}
      <dt>Horas reales</dt><dd>${fmtH(sum.minutes, 1)}</dd>
      ${e.estimatedMinutes ? `<dt>Horas previstas al crearlo</dt><dd>${fmtH(e.estimatedMinutes, 1)}</dd>` : ''}
      ${[1, 2, 3].filter(f => sum.byPhase[f]).map(f => `<dt>${P.PHASE_NAMES[f]}</dt><dd>${num(sum.byPhase[f].units / (sum.byPhase[f].minutes / 60), 1)} ${topics[0]?.unit === 'exercises' ? 'ejerc.' : 'pág'}/h</dd>`).join('')}
    </dl></div>
    <div class="actions"><button class="btn sec" data-act="unarchive" data-id="${e.id}">Reactivar</button><button class="btn danger" data-act="delete-exam" data-id="${e.id}">Eliminar</button></div>`;
    return h;
  }
  if (es) {
    const rows = [[P.PHASE_NAMES[1], es.byPhase[1]], [P.PHASE_NAMES[2], es.byPhase[2]], [P.PHASE_NAMES[3], es.byPhase[3]], [`${P.PHASE_NAMES[4]} (repasos)`, es.byPhase[4]], [`Repaso final (${es.simsLeft} simulacro${es.simsLeft === 1 ? '' : 's'})`, es.finalMin], [`Margen ${Math.round(es.g.beta * 100)} %`, es.margin]];
    h += `<h2 class="sh">Horas pendientes <span>${fmtH(es.total, 1)}</span></h2><div class="card"><table class="tbl"><tbody>${rows.map(([k, v]) => `<tr><td>${k}</td><td class="n">${fmtH(v, 1)}</td></tr>`).join('')}</tbody><tfoot><tr><td>Total</td><td class="n">${fmtH(es.total, 1)}</td></tr></tfoot></table>
      <p class="hint" style="margin:10px 0 0">Vueltas 1–3 hasta el ${dmed(P.addDays(es.windowStart, -1))}. Ventana de repaso final desde el ${dmed(es.windowStart)}. ${es.g.n} repaso${es.g.n > 1 ? 's' : ''} espaciado${es.g.n > 1 ? 's' : ''} por tema (± importancia), dominio mínimo ${Math.round(es.g.minMastery * 100)} %.</p></div>`;
    if (e.applied?.length) h += `<p class="hint">Alternativas aplicadas: ${e.applied.map(esc).join(' · ')}</p>`;
  }
  // línea de tiempo
  h += `<h2 class="sh">Calendario por tema</h2><div class="card">${timeline(e, topics)}</div>`;
  // temas
  const progress = state.progress;
  h += `<h2 class="sh">Temas <span>${topics.length}</span></h2>`;
  if (!topics.length) h += `<div class="card empty">Sin temas. <br><button class="btn small" data-act="edit-exam" data-id="${e.id}">Añadir temas</button></div>`;
  else h += `<div class="list">${topics.map(t => {
    const pr = progress[t.id] || {};
    const k = Number(t.initialPhase) || 0;
    const ph = [1, 2, 3].map(f => {
      const base = f <= k ? t.amount : f === k + 1 ? Number(t.initialProgress) || 0 : 0;
      return Math.min(1, (base + (Number(pr.units?.[f]) || 0)) / Math.max(1, t.amount));
    });
    const est2 = es?.topics.find(x => x.id === t.id);
    const mast = est2?.mastery?.count ? ` · dominio ${Math.round(est2.mastery.mastery * 100)} %` : '';
    return `<button class="row" data-act="topic" data-id="${t.id}"><span class="rl">${esc(t.name)}<small>${t.amount} ${unitWord(t.unit, t.amount)} · ${P.DIFF_LABEL[t.difficulty || e.difficulty]} · importancia ${t.importance || 'media'}${mast}</small>
      <span style="display:flex;gap:3px;margin-top:6px">${ph.map((p, i) => `<i style="flex:1;height:5px;border-radius:3px;background:linear-gradient(90deg,${['#9aa5ff', '#5b5bd6', '#2f2fa8'][i]} ${p * 100}%,var(--fill) ${p * 100}%)"></i>`).join('')}<i style="flex:1;height:5px;border-radius:3px;background:${(pr.reviewsDone || 0) > 0 ? '#e8a10c' : 'var(--fill)'}"></i></span></span><span class="chev">${chev(1)}</span></button>`;
  }).join('')}</div><p class="hint">Barras: comprensión, esquemas, memorización y repasos.</p>`;
  h += `<div class="actions"><button class="btn sec" data-act="subject-speeds" data-id="${e.subjectId}">Velocidades de la asignatura</button><button class="btn sec" data-act="archive-ask" data-id="${e.id}">Archivar</button><button class="btn danger wide" data-act="delete-exam" data-id="${e.id}">Eliminar examen</button></div>`;
  return h;
}

function timeline(e, topics) {
  const tasks = state.plan?.tasks || [];
  const map = P.topicTimeline(tasks, e.id);
  const start = P.toDay(today), end = P.toDay(e.date);
  const span = Math.max(1, end - start + 1);
  const pos = d => ((P.toDay(d) - start) / span) * 100;
  const w = (a, b) => ((P.toDay(b) - P.toDay(a) + 1) / span) * 100;
  const width = Math.max(100, span * 9);
  const ticks = [];
  const step = span > 60 ? 14 : span > 21 ? 7 : span > 10 ? 3 : 1;
  for (let d = start; d <= end; d += step) ticks.push(d);
  const es = (state.plan?.estimates || []).find(x => x.examId === e.id);
  let rows = topics.map(t => {
    const r = map.get(t.id) || {};
    let segs = '';
    for (const f of [1, 2, 3]) if (r[f]) segs += `<i class="ph${f}" style="left:${pos(r[f].from)}%;width:${w(r[f].from, r[f].to)}%" title="${P.PHASE_NAMES[f]}: ${dshort(r[f].from)}–${dshort(r[f].to)}"></i>`;
    if (r[4]) for (const d of r[4].dates) segs += `<b class="ph4" style="left:${pos(d) + 50 / span}%" title="Repaso ${dshort(d)}"></b>`;
    if (r.final) segs += `<i class="phf" style="left:${pos(r.final.from)}%;width:${w(r.final.from, r.final.to)}%;opacity:.55" title="Repaso final"></i>`;
    return `<div class="tl-row"><span class="tl-name">${esc(t.name)}</span><div class="tl-track">${segs}</div></div>`;
  }).join('');
  const win = es ? `<i style="position:absolute;top:0;bottom:0;left:${pos(es.windowStart)}%;right:0;background:var(--acc2);opacity:.6;border-radius:4px"></i>` : '';
  return `<div class="tl"><div class="tl-in" style="width:${width + 118}px">
    <div class="tl-axis"><div></div><div>${ticks.map(d => `<span style="left:${((d - start) / span) * 100}%">${dshort(P.fromDay(d))}</span>`).join('')}</div></div>
    ${rows || '<p class="mut">Sin temas</p>'}
    <div class="tl-row"><span class="tl-name">Repaso final</span><div class="tl-track">${win}${tasks.filter(t => t.examId === e.id && (t.kind === 'sim')).map(t => `<b class="phf" style="left:${pos(t.date) + 50 / span}%" title="Simulacro ${dshort(t.date)}"></b>`).join('')}</div></div>
  </div></div>
  <div class="legend"><span><i class="swatch ph1"></i>Comprensión</span><span><i class="swatch ph2"></i>Esquemas</span><span><i class="swatch ph3"></i>Memorización</span><span><i class="swatch ph4" style="border-radius:6px"></i>Repasos</span><span><i class="swatch phf"></i>Simulacros</span></div>`;
}

/* --------------------------------------------------------------- EDITOR */
function newDraft(e) {
  if (e) {
    return {
      exam: { ...e }, subjectName: subjOf(e.subjectId).name, color: subjOf(e.subjectId).color, subjectId: e.subjectId,
      topics: S.topicsOf(state, e.id).map(t => ({ ...t })), paste: '', isNew: false
    };
  }
  return {
    exam: { id: null, date: P.addDays(today, 28), time: '', type: 'desarrollo', theoryShare: 0.5, target: 7, importance: 'media', difficulty: 'media', finalReviewDays: 5, dailyCapHours: null, eveExclusive: true, eveOtherMin: 90 },
    subjectId: null, subjectName: '', color: S.nextColor(state), topics: [], paste: '', isNew: true
  };
}

function viewEditor() {
  const d = ui.editor;
  const e = d.exam;
  setTop(d.isNew ? 'Nuevo examen' : 'Editar examen', { back: true, actions: `<button class="txt-btn" data-act="save-exam">Guardar</button>` });
  const subjOpts = state.subjects.map(s => `<option value="${s.id}"${s.id === d.subjectId ? ' selected' : ''}>${esc(s.name)}</option>`).join('');
  const seg = (f, opts, val) => `<div class="seg" role="group">${opts.map(([k, l]) => `<button type="button" data-act="seg" data-f="${f}" data-v="${k}" aria-pressed="${String(val) === String(k)}">${l}</button>`).join('')}</div>`;
  let h = `<h1 class="lt">${d.isNew ? 'Nuevo examen' : 'Editar examen'}</h1><p class="lsub">Todo se puede cambiar después; cada cambio recalcula la agenda.</p>
  <div class="card">
    <label class="field"><span>Asignatura</span>
      ${state.subjects.length ? `<select class="inp" data-f="subjectId"><option value="">Nueva asignatura…</option>${subjOpts}</select>` : ''}
    </label>
    ${!d.subjectId ? `<label class="field"><span>Nombre</span><input class="inp" data-f="subjectName" value="${esc(d.subjectName)}" placeholder="Biotecnología Vegetal" autocomplete="off"></label>
    <div class="field"><span>Color</span><div class="colors">${S.SUBJECT_COLORS.map(c => `<button type="button" data-act="color" data-v="${c}" style="background:${c}" aria-pressed="${c === d.color}" aria-label="color"></button>`).join('')}</div></div>` : ''}
    <div class="two"><label class="field"><span>Fecha del examen</span><input class="inp" type="date" data-f="date" value="${esc(e.date)}" min="${P.addDays(today, 1)}"></label>
    <label class="field"><span>Hora (opcional)</span><input class="inp" type="time" data-f="time" value="${esc(e.time || '')}"></label></div>
    <label class="field"><span>Tipo</span><select class="inp" data-f="type">${TYPES.map(([k, l]) => `<option value="${k}"${k === e.type ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
    ${e.type === 'mixto' ? `<label class="field"><span>Teoría: ${Math.round((e.theoryShare ?? .5) * 100)} %</span><input type="range" min="0" max="100" step="5" data-f="theoryPct" value="${Math.round((e.theoryShare ?? .5) * 100)}"></label>` : ''}
    <div class="field"><span>Nota objetivo</span><div class="stepper"><button type="button" data-act="step" data-f="target" data-d="-0.5">−</button><b>${num(e.target, 1)}</b><button type="button" data-act="step" data-f="target" data-d="0.5">+</button></div></div>
    <div class="field"><span>Importancia del examen</span>${seg('importance', [['baja', 'Baja'], ['media', 'Media'], ['alta', 'Alta']], e.importance)}</div>
    <div class="field"><span>Dificultad global</span>${seg('difficulty', [['facil', 'Fácil'], ['media', 'Media'], ['dificil', 'Difícil']], e.difficulty)}</div>
    <div class="field"><span>Días de repaso final</span><div class="stepper"><button type="button" data-act="step" data-f="finalReviewDays" data-d="-1">−</button><b>${e.finalReviewDays}</b><button type="button" data-act="step" data-f="finalReviewDays" data-d="1">+</button></div></div>
    <div class="row" style="padding:12px 0 0"><span class="rl">Día anterior exclusivo<small>La víspera, las demás asignaturas suman como máximo ${e.eveOtherMin ?? 90} min</small></span><label class="switch"><input type="checkbox" data-f="eveExclusive" ${e.eveExclusive !== false ? 'checked' : ''}><i></i></label></div>
    <details style="margin-top:10px"><summary class="mut" style="font-size:15px">Más opciones</summary>
      <label class="field"><span>Tope diario de esta asignatura (horas, opcional)</span><input class="inp" type="number" inputmode="decimal" min="0" step="0.5" data-f="dailyCapHours" value="${e.dailyCapHours ?? ''}" placeholder="Sin tope"></label>
      <label class="field"><span>Minutos para otras asignaturas la víspera</span><input class="inp" type="number" inputmode="numeric" min="0" step="15" data-f="eveOtherMin" value="${e.eveOtherMin ?? 90}"></label>
    </details>
  </div>
  <h2 class="sh">Temas <span>${d.topics.length}</span></h2>
  <div class="card">
    <label class="field" style="margin-top:0"><span>Pega tu lista (una línea por tema)</span><textarea class="inp" data-f="paste" placeholder="Tema 1. Fotosíntesis — 23 págs&#10;Tema 2. Respiración — 18 págs&#10;Boletín 1 — 12 ejercicios">${esc(d.paste)}</textarea></label>
    <div class="row-gap" style="margin-top:10px"><button class="btn small" data-act="parse">Convertir en temas</button><button class="btn small sec" data-act="add-topic">+ Tema</button></div>
    <div id="trows">${d.topics.map((t, i) => topicRow(t, i, e)).join('')}</div>
  </div>
  <h2 class="sh">Vista previa</h2><div id="preview"></div>
  <div class="actions"><button class="btn wide" data-act="save-exam">Guardar y generar agenda</button>${d.isNew ? '' : `<button class="btn danger wide" data-act="delete-exam" data-id="${e.id}">Eliminar examen</button>`}</div>`;
  return h;
}

const INIT_PHASES = [['0', 'Sin empezar'], ['1', 'Leído'], ['2', 'Esquemas hechos'], ['3', 'Memorizado'], ['4', 'Repasado']];
function topicRow(t, i, e) {
  const sel = (f, opts, v) => `<select class="inp" data-ti="${i}" data-tf="${f}">${opts.map(([k, l]) => `<option value="${k}"${String(v ?? '') === k ? ' selected' : ''}>${l}</option>`).join('')}</select>`;
  return `<div class="trow">
    <input class="inp" data-ti="${i}" data-tf="name" value="${esc(t.name)}" placeholder="Nombre del tema" aria-label="Nombre">
    <input class="inp" data-ti="${i}" data-tf="amount" type="number" inputmode="numeric" min="0" value="${t.amount || ''}" placeholder="${t.unit === 'exercises' ? 'ejerc.' : 'págs.'}" aria-label="Cantidad">
    <div class="more">
      ${sel('unit', [['pages', 'Páginas'], ['exercises', 'Ejercicios']], t.unit || 'pages')}
      ${sel('difficulty', [['', `Dif.: ${P.DIFF_LABEL[e.difficulty]}`], ['facil', 'Fácil'], ['media', 'Media'], ['dificil', 'Difícil']], t.difficulty || '')}
      ${sel('importance', [['media', 'Imp. media'], ['baja', 'Imp. baja'], ['alta', 'Imp. alta']], t.importance || 'media')}
    </div>
    <div class="init">${sel('initialPhase', INIT_PHASES, String(t.initialPhase || 0))}
      ${Number(t.initialPhase || 0) < 4 ? `<input class="inp" data-ti="${i}" data-tf="initialProgress" type="number" inputmode="numeric" min="0" value="${t.initialProgress || ''}" placeholder="va por…" aria-label="Unidades hechas de la siguiente vuelta">` : '<span></span>'}</div>
    <button type="button" class="del" data-act="del-topic" data-i="${i}">Quitar</button>
  </div>`;
}

function draftState() {
  const d = ui.editor;
  const tmp = JSON.parse(JSON.stringify({ ...state, plan: null }));
  let subjectId = d.subjectId;
  if (!subjectId) { subjectId = '__draft'; tmp.subjects.push({ id: subjectId, name: d.subjectName || 'Nueva asignatura', color: d.color }); }
  const exam = { ...d.exam, id: d.exam.id || '__draftExam', subjectId };
  S.saveExam(tmp, exam, d.topics.filter(t => t.name || t.amount).map(t => ({ ...t, amount: Number(t.amount) || 0 })));
  return { tmp, examId: exam.id };
}

let previewTimer = null;
function renderPreview(delay = 0) {
  clearTimeout(previewTimer);
  previewTimer = setTimeout(() => {
    const el = $('#preview'); if (!el || !ui.editor) return;
    const d = ui.editor;
    if (!d.exam.date || d.exam.date <= today) { el.innerHTML = `<div class="card mut">Elige una fecha posterior a hoy.</div>`; return; }
    const { tmp, examId } = draftState();
    const plan = P.plan(S.engineInput(tmp, today));
    ui.editor.previewPlan = plan;
    const es = plan.estimates.find(x => x.examId === examId);
    if (!es) { el.innerHTML = ''; return; }
    const tl = P.topicTimeline(plan.tasks, examId);
    const topics = S.topicsOf(tmp, examId);
    el.innerHTML = `${statusCard(plan)}
      <div class="card" style="margin-top:12px"><table class="tbl"><tbody>
      ${[1, 2, 3].map(f => `<tr><td>${P.PHASE_NAMES[f]}</td><td class="n">${fmtH(es.byPhase[f])}</td></tr>`).join('')}
      <tr><td>Consolidación (repasos)</td><td class="n">${fmtH(es.byPhase[4])}</td></tr>
      <tr><td>Repaso final</td><td class="n">${fmtH(es.finalMin)}</td></tr>
      <tr><td>Margen ${Math.round(es.g.beta * 100)} %</td><td class="n">${fmtH(es.margin)}</td></tr></tbody>
      <tfoot><tr><td>Total</td><td class="n">${fmtH(es.total)}</td></tr></tfoot></table></div>
      ${topics.length ? `<div class="list" style="margin-top:12px">${topics.map(t => { const r = tl.get(t.id); const st = r && (r[1] || r[2] || r[3]); return `<div class="row"><span class="rl">${esc(t.name)}<small>${st ? `empieza el ${dmed([r[1], r[2], r[3]].filter(Boolean).map(x => x.from).sort()[0])}` : 'sin vueltas pendientes'}</small></span></div>`; }).join('')}</div>` : ''}
      <p class="hint">Valores iniciales de velocidad: la app los calibra con tus sesiones. Nunca promete una nota; ajusta la preparación al nivel que pides.</p>`;
  }, delay);
}

function readNum(v) { const n = Number(String(v).replace(',', '.')); return Number.isFinite(n) ? n : 0; }

/* -------------------------------------------------------------- AJUSTES */
function viewAjustes() {
  setTop('Ajustes');
  const w = state.availability.weekly;
  const ov = Object.entries(state.availability.overrides).filter(([d]) => d >= P.addDays(today, -7)).sort(([a], [b]) => a.localeCompare(b));
  const props = S.speedProposals(state, today);
  let h = `<h1 class="lt">Ajustes</h1><p class="lsub">Horario, velocidades y copia de seguridad</p>`;
  h += `<h2 class="sh">Horario tipo <span>${num(w.reduce((s, x) => s + x, 0), 1)} h/semana</span></h2><div class="list">${DAYS.map((d, i) => `
    <div class="wk"><span>${cap1(d)}</span><div class="stepper"><button data-act="wh" data-i="${i}" data-d="-0.5" aria-label="menos">−</button><b>${num(w[i], 1)} h</b><button data-act="wh" data-i="${i}" data-d="0.5" aria-label="más">+</button></div></div>`).join('')}</div>
    <p class="hint">Es global y compartido por todos los exámenes. El tope por asignatura es opcional, en cada examen.</p>`;
  h += `<h2 class="sh">Días especiales <button data-act="add-override">+ Añadir</button></h2>`;
  h += ov.length ? `<div class="list">${ov.map(([d, o]) => `<button class="row" data-act="day" data-date="${d}"><span class="rl">${cap1(dlong(d))}<small>${o.free ? 'Día libre' : `${num(o.hours, 1)} h`}${o.note ? ' · ' + esc(o.note) : ''}</small></span><span class="chev">${chev(1)}</span></button>`).join('')}</div>` : `<p class="hint">Festivos, viajes o días libres. También puedes marcarlos desde el calendario del mes.</p>`;
  // velocidades
  h += `<h2 class="sh">Velocidades <button data-act="speeds-reset">Restablecer</button></h2>`;
  h += speedTable(null, 'pages') + `<div style="height:10px"></div>` + speedTable(null, 'exercises');
  h += `<p class="hint">Páginas (o ejercicios) por hora en cada vuelta. En esquemas y memorización cuentan las páginas del material original que cubres. Son estimaciones de partida, no estadísticas: se calibran con tus sesiones.</p>`;
  h += `<h2 class="sh">Velocidad aprendida</h2><div class="list"><div class="row"><span class="rl">Aplicar sola<small>Si no, te pregunta antes de cambiarla</small></span><label class="switch"><input type="checkbox" data-set="autoSpeed" ${state.settings.autoSpeed ? 'checked' : ''}><i></i></label></div>
    ${props.map((p, i) => `<div class="row"><span class="rl" style="font-size:15px">${proposalText(p)}</span><div class="row-gap"><button class="btn small" data-act="speed-accept" data-i="${i}">Usar</button><button class="btn small sec" data-act="speed-dismiss" data-i="${i}">No</button></div></div>`).join('')}
    ${props.length ? '' : `<div class="row"><span class="rl mut" style="font-size:15px">Sin propuestas: hacen falta al menos 3 h registradas por fase y dificultad, y una diferencia de más del 15 %.</span></div>`}</div>`;
  h += `<h2 class="sh">Reparto diario</h2><div class="list">
    <div class="wk"><span>Máx. asignaturas por día</span><div class="stepper"><button data-act="set-step" data-k="maxSubjectsPerDay" data-d="-1">−</button><b>${state.settings.maxSubjectsPerDay}</b><button data-act="set-step" data-k="maxSubjectsPerDay" data-d="1">+</button></div></div>
    <div class="wk"><span>Bloque mínimo</span><div class="stepper"><button data-act="set-step" data-k="minBlock" data-d="-15">−</button><b>${state.settings.minBlock} min</b><button data-act="set-step" data-k="minBlock" data-d="15">+</button></div></div>
    <div class="wk"><span>Máx. de una asignatura al día</span><div class="stepper"><button data-act="set-step" data-k="maxShare" data-d="-0.1">−</button><b>${Math.round(state.settings.maxShare * 100)} %</b><button data-act="set-step" data-k="maxShare" data-d="0.1">+</button></div></div>
  </div><p class="hint">El tope por asignatura no se aplica en su ventana de repaso final ni si es la única con trabajo.</p>`;
  h += `<h2 class="sh">Copia de seguridad</h2><div class="list">
    <button class="row" data-act="export"><span class="rl">Guardar copia en Archivos<small>Un archivo JSON con todos tus datos</small></span><span class="chev">${chev(1)}</span></button>
    <label class="row" style="cursor:pointer"><span class="rl">Restaurar copia<small>Sustituye los datos de este dispositivo</small></span><input type="file" accept="application/json,.json" data-act="import" hidden><span class="chev">${chev(1)}</span></label>
  </div><p class="hint">Los datos viven solo en este dispositivo (sin cuenta ni servidor). Si borras la app de la pantalla de inicio se borran: guarda una copia de vez en cuando.</p>`;
  h += `<h2 class="sh">Instalar en el iPhone</h2><div class="card" style="font-size:15px">Safari → Compartir → <b>Añadir a pantalla de inicio</b>. Instalada se abre a pantalla completa y funciona sin conexión. Los datos de Safari y los de la app instalada están separados: úsala siempre desde el icono.</div>`;
  h += `<div class="actions"><button class="btn danger wide" data-act="reset">Borrar todos los datos</button></div><p class="hint" style="text-align:center">Academia ${VERSION} · motor ${P.ENGINE_VERSION}${state.plan ? ` · huella ${state.plan.inputHash}` : ''}</p>`;
  return h;
}

function speedTable(subjectId, unit) {
  const inp = S.engineInput(state, today);
  const head = unit === 'pages' ? 'Páginas/hora' : 'Ejercicios/hora';
  return `<div class="card" style="padding:10px 12px"><table class="tbl"><thead><tr><th>${head}</th>${P.DIFFS.map(d => `<th class="n">${P.DIFF_LABEL[d]}</th>`).join('')}</tr></thead><tbody>
    ${[1, 2, 3, 4].map(f => `<tr><td>${P.PHASE_NAMES[f]}</td>${P.DIFFS.map(d => {
      const own = state.speeds.find(x => (x.subjectId || null) === subjectId && x.unit === unit && Number(x.phase) === f && x.difficulty === d);
      const ref = subjectId ? P.speedFor({ ...inp, speeds: state.speeds.filter(x => !x.subjectId) }, null, unit, f, d).value : P.DEFAULT_SPEEDS[unit][f][d];
      return `<td class="n"><input type="number" inputmode="decimal" step="0.5" min="0" data-speed="${subjectId || ''}|${unit}|${f}|${d}" value="${own ? own.value : ''}" placeholder="${num(ref, 1)}" aria-label="${P.PHASE_NAMES[f]} ${P.DIFF_LABEL[d]}"${own?.source === 'learned' ? ' style="background:var(--okbg)"' : ''}></td>`;
    }).join('')}</tr>`).join('')}</tbody></table></div>`;
}

/* --------------------------------------------------------- ONBOARDING */
function viewOnboarding() {
  setTop('Academia');
  const steps = `<div class="steps">${[0, 1, 2].map(i => `<i class="${i === ui.onb ? 'on' : ''}"></i>`).join('')}</div>`;
  if (ui.onb === 0) {
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) && !navigator.standalone && !matchMedia('(display-mode: standalone)').matches;
    return `<div class="onb"><div class="hero"><img src="icons/icon-192.png" alt=""><h1>Academia</h1><p>Tu planificador de exámenes</p></div>${steps}
      <ul class="points"><li>Calcula cuántas horas pide cada examen según tus páginas, la dificultad y tu nota objetivo.</li><li>Te dice con números si el plan cabe y, si no, qué opciones tienes.</li><li>Organiza cada día en tareas concretas y se reajusta solo cuando algo no sale.</li></ul>
      ${ios ? `<div class="banner warn"><p>Para usarla como app: Compartir → <b>Añadir a pantalla de inicio</b>, y ábrela desde el icono. Los datos de Safari y los de la app instalada están separados.</p></div>` : ''}
      <div class="actions"><button class="btn wide" data-act="onb-next">Empezar</button><label class="btn ghost wide" style="cursor:pointer">Restaurar una copia<input type="file" accept="application/json,.json" data-act="import" hidden></label></div></div>`;
  }
  if (ui.onb === 1) {
    const w = state.availability.weekly;
    return `<div class="onb">${steps}<h1 class="lt">Tu horario tipo</h1><p class="lsub">Horas de estudio que tienes cada día de la semana. Las excepciones (Navidad, viajes) se marcan luego en el calendario.</p>
      <div class="list">${DAYS.map((d, i) => `<div class="wk"><span>${cap1(d)}</span><div class="stepper"><button data-act="wh" data-i="${i}" data-d="-0.5">−</button><b>${num(w[i], 1)} h</b><button data-act="wh" data-i="${i}" data-d="0.5">+</button></div></div>`).join('')}</div>
      <div class="actions"><button class="btn sec" data-act="onb-prev">Atrás</button><button class="btn" data-act="onb-next">Siguiente</button></div></div>`;
  }
  return `<div class="onb">${steps}<h1 class="lt">Velocidades de estudio</h1><p class="lsub">Páginas de apuntes por hora en cada vuelta. Son valores de partida: cámbialos si no se parecen a tu ritmo. La app los ajusta con tus sesiones reales.</p>
    ${speedTable(null, 'pages')}
    <p class="hint">Para temas prácticos se cuentan ejercicios (15 / 25 / 40 min cada uno según dificultad); se ajustan en Ajustes.</p>
    <div class="list" style="margin-top:14px"><div class="row"><span class="rl">Día anterior exclusivo<small>La víspera de un examen, las demás asignaturas suman como máximo 90 min (cada examen lo puede cambiar)</small></span></div></div>
    <div class="actions"><button class="btn sec" data-act="onb-prev">Atrás</button><button class="btn" data-act="onb-done">Crear mi primer examen</button></div></div>`;
}

/* --------------------------------------------------------------- HOJAS */
function openSheet(html) {
  $('#sheetBody').innerHTML = `<div class="grab"></div>` + html;
  $('#sheet').hidden = false;
  $('#sheetBody').scrollTop = 0;
}
function closeSheet() { $('#sheet').hidden = true; $('#sheetBody').innerHTML = ''; ui.sheet = null; }

function findTask(id) { return ui.taskIndex.get(id) || state.pinned.find(p => p.id === id) || (state.timer?.task?.id === id ? state.timer.task : null); }

function taskSheet(t) {
  ui.sheet = { kind: 'task', id: t.id };
  const isToday = t.date === today, isPast = t.date < today;
  const pinned = state.pinned.some(p => p.id === t.id);
  openSheet(`<p class="sub" style="color:${esc(t.color)};font-weight:600">${esc([t.subject, t.topic].filter(Boolean).join(' · '))}</p>
    <h2>${esc(t.activity)}</h2>
    <p class="sub">${esc(t.objective)}</p>
    <dl class="kv" style="margin-top:14px">
      <dt>Día</dt><dd>${cap1(dlong(t.date))}</dd>
      <dt>Duración</dt><dd>${fmtMin(t.minutes)}${t.block ? ` · bloque ${t.block}` : ''}</dd>
      ${t.kind === 'phase' ? `<dt>Fase</dt><dd>${t.phase} · ${P.PHASE_NAMES[t.phase]}</dd>` : ''}
      ${t.kind === 'phase' ? `<dt>${t.unit === 'exercises' ? 'Ejercicios' : 'Páginas'}</dt><dd>${num(t.units, 1)}</dd>` : ''}
      <dt>Prioridad</dt><dd>${P.priorityLabel(t.priority)} (P = ${num(t.priority, 2)})</dd>
    </dl>
    ${t.why ? `<div class="why"><small>Por qué ${isToday ? 'hoy' : 'ese día'}</small>${esc(t.why)}</div>` : ''}
    ${t.how ? `<div class="why"><small>De dónde salen los minutos</small>${esc(t.how)}</div>` : ''}
    <div class="actions">
      ${!isPast ? `<button class="btn wide" data-act="timer-start" data-id="${esc(t.id)}">▶ Empezar sesión</button>` : ''}
      <button class="btn sec" data-act="t-done" data-id="${esc(t.id)}">✓ Hecha</button>
      <button class="btn sec" data-act="t-partial" data-id="${esc(t.id)}">Parcial…</button>
      ${isToday ? `<button class="btn sec" data-act="t-skip" data-id="${esc(t.id)}">Saltar hoy</button>` : ''}
      <button class="btn sec" data-act="t-move" data-id="${esc(t.id)}">Mover…</button>
      <button class="btn sec" data-act="t-dur" data-id="${esc(t.id)}">Duración…</button>
      <button class="btn sec" data-act="${pinned ? 't-unpin' : 't-pin'}" data-id="${esc(t.id)}">${pinned ? 'Quitar fijación' : 'Fijar'}</button>
    </div>
    <p class="hint">Fijar: el reajuste no la toca. Saltar: lo que no hagas vuelve a repartirse en los días que quedan.</p>`);
}

function finishSheet(t, status, minutes) {
  ui.sheet = { kind: 'finish', id: t.id, status };
  const askScore = t.kind === 'sim' || t.kind === 'review';
  const unitsField = t.kind === 'phase' ? (() => {
    const from = Math.round(t.unitFrom) + 1, to = Math.max(from, Math.round(t.unitTo));
    return `<label class="field"><span>${t.unit === 'exercises' ? 'Ejercicios hechos' : 'Páginas hechas'} (de ${num(t.units, 1)} previstas${t.kind === 'phase' ? `: ${from}–${to}` : ''})</span><input class="inp" id="fUnits" type="number" inputmode="decimal" min="0" step="0.5" value="${status === 'partial' ? '' : num(t.units, 1).replace(',', '.')}" placeholder="${num(t.units / 2, 1)}"></label>`;
  })() : '';
  openSheet(`<h2>${status === 'partial' ? 'Hecha en parte' : 'Registrar sesión'}</h2><p class="sub">${esc(t.activity)} · ${esc(t.objective)}</p>
    <label class="field"><span>Minutos dedicados</span><input class="inp" id="fMin" type="number" inputmode="numeric" min="0" step="5" value="${Math.round(minutes ?? (status === 'partial' ? t.minutes / 2 : t.minutes))}"></label>
    ${unitsField}
    ${askScore ? `<label class="field"><span>${t.kind === 'sim' ? 'Nota del simulacro' : 'Aciertos en el test'} (%, opcional)</span><input class="inp" id="fScore" type="number" inputmode="numeric" min="0" max="100" step="1" placeholder="Ej.: 75"></label><p class="hint">Alimenta el dominio del tema: si queda por debajo del mínimo de tu nota objetivo, se añade un repaso extra.</p>` : ''}
    ${status === 'partial' && t.kind !== 'phase' ? '<p class="hint">Lo que falte vuelve a repartirse.</p>' : ''}
    <div class="actions"><button class="btn sec" data-act="close">Cancelar</button><button class="btn" data-act="f-save" data-id="${esc(t.id)}">Guardar</button></div>`);
  setTimeout(() => $('#fUnits')?.focus(), 350);
}

function timerSheet() {
  const tm = state.timer; if (!tm) return;
  ui.sheet = { kind: 'timer' };
  const t = tm.task;
  openSheet(`<p class="sub" style="color:${esc(t.color)};font-weight:600;text-align:center">${esc([t.subject, t.topic].filter(Boolean).join(' · '))}</p>
    <div class="timer">
      <h2>${esc(t.activity)}</h2><p class="sub">${esc(t.objective)}</p>
      <div class="ring"><svg viewBox="0 0 120 120" width="220" height="220"><circle cx="60" cy="60" r="52" fill="none" stroke="var(--fill)" stroke-width="10"/><circle id="ringP" cx="60" cy="60" r="52" fill="none" stroke="${esc(t.color)}" stroke-width="10" stroke-linecap="round" stroke-dasharray="326.7" stroke-dashoffset="326.7"/></svg><div class="clock" data-clock>${clock(S.timerElapsed(tm))}</div></div>
      <p class="sub">Previsto: ${fmtMin(t.minutes)}</p>
    </div>
    <div class="actions">
      <button class="btn sec" data-act="${tm.running ? 'timer-pause' : 'timer-resume'}">${tm.running ? 'Pausa' : 'Seguir'}</button>
      <button class="btn" data-act="timer-finish">Terminar</button>
      <button class="btn ghost wide" data-act="timer-cancel">Descartar sesión</button>
    </div>`);
  tickTimer();
}

function clock(ms) {
  const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  return (h ? h + ':' + String(m).padStart(2, '0') : String(m)) + ':' + String(x).padStart(2, '0');
}
function tickTimer() {
  const tm = state?.timer; if (!tm) return;
  const el = S.timerElapsed(tm);
  for (const c of document.querySelectorAll('[data-clock]')) c.textContent = clock(el);
  const r = document.getElementById('ringP');
  if (r) r.setAttribute('stroke-dashoffset', String(326.7 * (1 - Math.min(1, el / 60000 / Math.max(1, tm.task.minutes)))));
}

function daySheet(date) {
  ui.sheet = { kind: 'day', date };
  const list = tasksOn(date);
  const logs = state.log.filter(l => l.date === date);
  const ov = state.availability.overrides[date];
  const hours = P.dayHours(S.engineInput(state, today), date);
  const exams = state.exams.filter(e => e.date === date);
  const past = date < today;
  openSheet(`<h2>${cap1(dlong(date))}</h2>
    <p class="sub">${ov?.free ? 'Día libre' : `${num(hours, 1)} h disponibles${ov ? ' (excepción)' : ''}`}${ov?.note ? ' · ' + esc(ov.note) : ''}${exams.length ? ` · examen de ${exams.map(e => esc(subjOf(e.subjectId).name)).join(', ')}` : ''}</p>
    <div class="tasks" style="margin-top:12px">${list.map(t => taskRow(t)).join('')}${logs.map(l => taskRow({ ...l }, { done: true })).join('')}</div>
    ${!list.length && !logs.length ? `<p class="mut" style="margin-top:12px">${ov?.free ? 'Sin tareas: es día libre.' : past ? 'Sin registro.' : 'Sin tareas planificadas.'}</p>` : ''}
    ${past ? '' : `<div class="actions">
      <button class="btn ${ov?.free ? '' : 'sec'} wide" data-act="freeday" data-date="${date}">${ov?.free ? 'Quitar día libre' : '✕ Marcar día libre'}</button>
      <button class="btn sec wide" data-act="day-hours" data-date="${date}">Cambiar horas de este día</button>
      ${ov && !ov.free ? `<button class="btn ghost wide" data-act="day-clear" data-date="${date}">Volver al horario tipo</button>` : ''}
    </div>`}`);
}

function hoursSheet(date) {
  const cur = P.dayHours(S.engineInput(state, today), date);
  ui.sheet = { kind: 'hours', date, value: cur };
  openSheet(`<h2>Horas el ${dmed(date)}</h2><p class="sub">Solo para este día. El horario tipo no cambia.</p>
    <div class="field"><span>Horas de estudio</span><div class="stepper"><button data-act="hs" data-d="-0.5">−</button><b id="hsv">${num(cur, 1)} h</b><button data-act="hs" data-d="0.5">+</button></div></div>
    <label class="field"><span>Nota (opcional)</span><input class="inp" id="hsNote" placeholder="Viaje, festivo…" value="${esc(state.availability.overrides[date]?.note || '')}"></label>
    <div class="actions"><button class="btn sec" data-act="close">Cancelar</button><button class="btn" data-act="hs-save">Guardar</button></div>`);
}

function moveSheet(t) {
  const e = S.examOf(state, t.examId);
  ui.sheet = { kind: 'move', id: t.id };
  openSheet(`<h2>Mover tarea</h2><p class="sub">${esc(t.activity)} · ${esc(t.objective)}</p>
    <label class="field"><span>Nuevo día</span><input class="inp" id="mvDate" type="date" min="${today}" max="${e ? P.addDays(e.date, -1) : ''}" value="${P.addDays(t.date, 1) < (e?.date || '9999') ? P.addDays(t.date, 1) : t.date}"></label>
    <p class="hint">Queda fijada en ese día y el resto del plan se reajusta alrededor.</p>
    <div class="actions"><button class="btn sec" data-act="close">Cancelar</button><button class="btn" data-act="mv-save" data-id="${esc(t.id)}">Mover</button></div>`);
}

function durSheet(t) {
  ui.sheet = { kind: 'dur', id: t.id, value: t.minutes };
  openSheet(`<h2>Duración</h2><p class="sub">${esc(t.activity)} · ${esc(t.objective)}</p>
    <div class="field"><span>Minutos</span><div class="stepper"><button data-act="ds" data-d="-15">−</button><b id="dsv">${fmtMin(t.minutes)}</b><button data-act="ds" data-d="15">+</button></div></div>
    <p class="hint">La tarea queda fijada con esa duración; lo que sobre o falte se reparte en los demás días.</p>
    <div class="actions"><button class="btn sec" data-act="close">Cancelar</button><button class="btn" data-act="ds-save" data-id="${esc(t.id)}">Guardar</button></div>`);
}

function topicSheet(id) {
  const t = S.topicOf(state, id); if (!t) return;
  const e = S.examOf(state, t.examId);
  const pr = state.progress[id] || {};
  const tests = state.assessments.filter(a => a.topicId === id).sort((a, b) => b.date.localeCompare(a.date));
  const m = P.masteryOf(state.assessments, id);
  const k = Number(t.initialPhase) || 0;
  const done = f => Math.min(t.amount, (f <= k ? t.amount : f === k + 1 ? Number(t.initialProgress) || 0 : 0) + (Number(pr.units?.[f]) || 0));
  ui.sheet = { kind: 'topic', id };
  openSheet(`<h2>${esc(t.name)}</h2><p class="sub">${esc(subjOf(e?.subjectId).name)} · ${t.amount} ${unitWord(t.unit, t.amount)} · ${P.DIFF_LABEL[t.difficulty || e?.difficulty || 'media']} · importancia ${t.importance || 'media'}</p>
    <dl class="kv" style="margin-top:14px">${[1, 2, 3].map(f => `<dt>${P.PHASE_NAMES[f]}</dt><dd>${num(done(f), 1)} / ${t.amount}</dd>`).join('')}
      <dt>Repasos hechos</dt><dd>${(pr.reviewsDone || 0) + (k >= 4 ? '+' : '')}</dd>
      <dt>Dominio</dt><dd>${m.count ? `${Math.round(m.mastery * 100)} % (${m.count} test${m.count > 1 ? 's' : ''})` : 'sin tests'}</dd></dl>
    <label class="field"><span>Registrar un test de este tema (% de aciertos)</span><input class="inp" id="tsScore" type="number" inputmode="numeric" min="0" max="100" placeholder="Ej.: 70"></label>
    <div class="actions"><button class="btn wide" data-act="ts-save" data-id="${id}">Guardar test</button></div>
    ${tests.length ? `<h3 class="sh" style="font-size:17px">Historial</h3><div class="list">${tests.slice(0, 8).map(a => `<div class="row"><span class="rl">${dmed(a.date)}<small>${a.kind}</small></span><span class="rv">${Math.round(a.score * 100)} %</span></div>`).join('')}</div>` : ''}
    <p class="hint">El dominio pesa más los tests recientes. Por debajo del mínimo de tu nota objetivo, el tema recibe un repaso extra.</p>`);
}

function subjectSpeedsSheet(subjectId) {
  ui.sheet = { kind: 'speeds', subjectId };
  const units = new Set(state.topics.filter(t => state.exams.some(e => e.id === t.examId && e.subjectId === subjectId)).map(t => t.unit || 'pages'));
  openSheet(`<h2>Velocidades de ${esc(subjOf(subjectId).name)}</h2><p class="sub">Déjalas en blanco para usar las generales (en gris).</p>
    <div style="margin-top:12px">${speedTable(subjectId, 'pages')}${units.has('exercises') ? '<div style="height:10px"></div>' + speedTable(subjectId, 'exercises') : ''}</div>
    <div class="actions"><button class="btn wide" data-act="close">Listo</button></div>`);
}

async function altsSheet() {
  ui.sheet = { kind: 'alts' };
  openSheet(`<h2>Alternativas</h2><p class="sub">Cada una se calcula volviendo a ejecutar el motor con el cambio. Solo se aplica si la eliges.</p><p class="loading">Calculando…</p>`);
  await new Promise(r => setTimeout(r, 30));
  const alts = P.alternatives(S.engineInput(state, today));
  ui.alts = alts;
  if (ui.sheet?.kind !== 'alts') return;
  openSheet(`<h2>Alternativas</h2><p class="sub">${esc(state.plan.feasibility.message)}</p>
    <div style="display:flex;flex-direction:column;gap:10px;margin-top:14px">${alts.length ? alts.map((a, i) => `<div class="card"><div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><b>${esc(a.label)}</b><span class="chip st-${a.result}">${STATUS[a.result]}</span></div><p class="mut" style="font-size:15px;margin-top:4px">${esc(a.detail)}</p><button class="btn small ${a.insufficient ? 'sec' : ''}" style="margin-top:10px" data-act="alt-apply" data-i="${i}">Aplicar</button></div>`).join('')
      : `<div class="card">Ninguna combinación razonable lo hace viable. Prioriza los exámenes por importancia: baja la nota objetivo o la profundidad de los menos importantes.</div>`}</div>
    <p class="hint">Las alternativas aplicadas quedan anotadas en el examen.</p>`);
}

/* -------------------------------------------------------------- acciones */
async function onClick(ev) {
  const tab = ev.target.closest('[data-tab]');
  if (tab) { closeSheet(); go(tab.dataset.tab); return; }
  const b = ev.target.closest('[data-act]');
  if (!b) return;
  const act = b.dataset.act, id = b.dataset.id;
  if (b.tagName === 'INPUT') return; // los file inputs se gestionan en change
  switch (act) {
    case 'close': closeSheet(); return;
    case 'back': back(); return;
    case 'reload': navigator.serviceWorker?.getRegistration().then(r => r?.waiting?.postMessage('skip')); setTimeout(() => location.reload(), 300); return;
    case 'new-exam': ui.editor = newDraft(); go('editor'); return;
    case 'edit-exam': ui.editor = newDraft(S.examOf(state, id)); go('editor'); return;
    case 'open-exam': closeSheet(); go('examen', { examId: id }); return;
    case 'task': { const t = findTask(id); if (t) taskSheet(t); return; }
    case 'logitem': return logSheet(id);
    case 'alts': return altsSheet();
    case 'missed-ok': ui.missed = null; render(); return;
    case 'wk': ui.weekOffset += Number(b.dataset.d); render(); return;
    case 'mo': ui.monthOffset += Number(b.dataset.d); render(); return;
    case 'mo0': ui.monthOffset = 0; render(); return;
    case 'day': return daySheet(b.dataset.date);
    case 'day-hours': return hoursSheet(b.dataset.date);
    case 'day-clear': S.clearOverride(state, b.dataset.date); closeSheet(); return commit('Vuelve al horario tipo', { explain: true });
    case 'hs': { const s = ui.sheet; s.value = Math.max(0, Math.min(16, s.value + Number(b.dataset.d))); $('#hsv').textContent = `${num(s.value, 1)} h`; return; }
    case 'hs-save': { const s = ui.sheet; S.setDayHours(state, s.date, s.value, $('#hsNote').value.trim()); closeSheet(); return commit(null, { explain: true }); }
    case 'freeday': return toggleFreeDay(b.dataset.date);
    case 'topic': return topicSheet(id);
    case 'ts-save': {
      const v = readNum($('#tsScore').value);
      if (!$('#tsScore').value) return;
      const t = S.topicOf(state, id);
      state.assessments.push({ id: S.uid('a'), topicId: id, examId: t.examId, kind: 'test', date: today, score: Math.max(0, Math.min(100, v)) / 100 });
      closeSheet(); return commit('Test registrado: el dominio del tema se ha actualizado');
    }
    case 'subject-speeds': return subjectSpeedsSheet(id);
    case 'timer-start': { const t = findTask(id); if (!t) return; if (state.timer && state.timer.task.id !== t.id && !confirm('Ya hay una sesión en curso. ¿Descartarla y empezar esta?')) return; S.startTimer(state, t); await S.save(state); render(); timerSheet(); return; }
    case 'timer-open': return timerSheet();
    case 'timer-pause': S.pauseTimer(state); await S.save(state); timerSheet(); return;
    case 'timer-resume': S.resumeTimer(state); await S.save(state); timerSheet(); return;
    case 'timer-cancel': if (!confirm('¿Descartar la sesión? No se registrará nada.')) return; S.cancelTimer(state); closeSheet(); return commit();
    case 'timer-finish': { const tm = state.timer; S.pauseTimer(state); const mins = Math.max(1, Math.round(S.timerElapsed(tm) / 60000)); finishSheet(tm.task, 'done', mins); return; }
    case 't-done': {
      const t = findTask(id); if (!t) return;
      if (t.kind === 'review' || t.kind === 'sim') return finishSheet(t, 'done');
      S.finishTask(state, t, 'done', { minutes: t.minutes }, today);
      closeSheet(); return commit(`Hecho: ${t.activity}`, { undo: lastLogUndo() });
    }
    case 't-partial': { const t = findTask(id); if (t) finishSheet(t, 'partial'); return; }
    case 'f-save': {
      const t = findTask(id) || state.timer?.task; if (!t) return;
      const s = ui.sheet;
      const minutes = readNum($('#fMin').value);
      const units = $('#fUnits') ? readNum($('#fUnits').value) : null;
      const scoreRaw = $('#fScore')?.value;
      const score = scoreRaw ? Math.max(0, Math.min(100, readNum(scoreRaw))) / 100 : null;
      let status = s.status;
      if (t.kind === 'phase' && units != null && units < t.units - 0.05) status = 'partial';
      S.finishTask(state, t, status, { minutes, units, score }, today);
      closeSheet(); return commit(status === 'partial' ? 'Registrado en parte: lo que falta se reparte' : `Hecho: ${t.activity}`, { undo: lastLogUndo() });
    }
    case 't-skip': { const t = findTask(id); if (!t) return; S.finishTask(state, t, 'skipped', {}, today); closeSheet(); return commit(null, { explain: true, undo: lastLogUndo() }); }
    case 't-move': { const t = findTask(id); if (t) moveSheet(t); return; }
    case 'mv-save': { const t = findTask(id); const d = $('#mvDate').value; if (!t || !d || d < today) return; S.pinTask(state, t, d); closeSheet(); return commit(`Movida al ${dlong(d)} y fijada`, { explain: true }); }
    case 't-dur': { const t = findTask(id); if (t) durSheet(t); return; }
    case 'ds': { const s = ui.sheet; s.value = Math.max(15, Math.min(240, s.value + Number(b.dataset.d))); $('#dsv').textContent = fmtMin(s.value); return; }
    case 'ds-save': { const t = findTask(id); if (!t) return; S.pinTask(state, t, t.date, ui.sheet.value); closeSheet(); return commit(null, { explain: true }); }
    case 't-pin': { const t = findTask(id); if (!t) return; S.pinTask(state, t, t.date); closeSheet(); return commit('Fijada: el reajuste no la moverá'); }
    case 't-unpin': S.unpinTask(state, id); closeSheet(); return commit('Ya no está fijada', { explain: true });
    case 'speed-accept': { const p = S.speedProposals(state, today)[Number(b.dataset.i)]; if (!p) return; S.setSpeed(state, { ...p, value: p.proposed, source: 'learned' }); ui.proposalHours.clear(); return commit('Velocidad actualizada', { explain: true }); }
    case 'speed-dismiss': { const p = S.speedProposals(state, today)[Number(b.dataset.i)]; if (!p) return; state.dismissed.push(S.proposalKey(p)); await S.save(state); render(); return; }
    case 'speeds-reset': if (!confirm('¿Volver a las velocidades iniciales? Se borran las manuales y las aprendidas generales.')) return; state.speeds = state.speeds.filter(s => s.subjectId); return commit('Velocidades restablecidas', { explain: true });
    case 'wh': {
      const i = Number(b.dataset.i);
      state.availability.weekly[i] = Math.max(0, Math.min(16, state.availability.weekly[i] + Number(b.dataset.d)));
      if (ui.view === 'onb') { await S.save(state); render(); return; }
      return commit(null);
    }
    case 'set-step': {
      const k = b.dataset.k, d = Number(b.dataset.d);
      const lim = { maxSubjectsPerDay: [1, 6], minBlock: [15, 90], maxShare: [0.3, 1] }[k];
      state.settings[k] = Math.round(Math.max(lim[0], Math.min(lim[1], state.settings[k] + d)) * 100) / 100;
      return commit(null, { explain: true });
    }
    case 'add-override': return daySheetPick();
    case 'pick-day': { const d = $('#pickDate').value; if (!d) return; daySheet(d); return; }
    case 'export': return doExport();
    case 'reset': if (!confirm('¿Borrar todos los datos de este dispositivo? No se puede deshacer.')) return; state = S.emptyState(); ui.view = 'onb'; ui.onb = 0; closeSheet(); await S.save(state); render(); return;
    case 'onb-next': ui.onb++; await S.save(state); render(); scrollTo(0, 0); return;
    case 'onb-prev': ui.onb = Math.max(0, ui.onb - 1); render(); return;
    case 'onb-done': state.onboarded = true; await S.save(state); ui.editor = newDraft(); ui.view = 'examenes'; go('editor'); return;
    // editor
    case 'seg': ui.editor.exam[b.dataset.f] = b.dataset.v; rerenderEditor(); return;
    case 'step': {
      const f = b.dataset.f, d = Number(b.dataset.d), e = ui.editor.exam;
      if (f === 'target') e.target = Math.max(0, Math.min(10, (Number(e.target) || 0) + d));
      if (f === 'finalReviewDays') e.finalReviewDays = Math.max(0, Math.min(14, (Number(e.finalReviewDays) || 0) + d));
      rerenderEditor(); return;
    }
    case 'color': ui.editor.color = b.dataset.v; rerenderEditor(); return;
    case 'parse': {
      const rows = P.parseTopicList(ui.editor.paste);
      if (!rows.length) { toast('Pega una línea por tema, por ejemplo «Tema 1. Fotosíntesis — 23 págs»'); return; }
      ui.editor.topics.push(...rows.map(r => ({ name: r.name, amount: r.amount, unit: r.unit, difficulty: '', importance: 'media', initialPhase: 0, initialProgress: 0 })));
      ui.editor.paste = '';
      rerenderEditor(); toast(`${rows.length} tema${rows.length > 1 ? 's' : ''} añadido${rows.length > 1 ? 's' : ''}: revisa las páginas`); return;
    }
    case 'add-topic': ui.editor.topics.push({ name: `Tema ${ui.editor.topics.length + 1}`, amount: 0, unit: 'pages', difficulty: '', importance: 'media', initialPhase: 0, initialProgress: 0 }); rerenderEditor(); return;
    case 'del-topic': ui.editor.topics.splice(Number(b.dataset.i), 1); rerenderEditor(); return;
    case 'save-exam': return saveEditor();
    case 'delete-exam': {
      if (!confirm('¿Eliminar este examen, sus temas y su progreso?')) return;
      S.deleteExam(state, id); ui.stack = []; ui.editor = null; ui.view = 'examenes'; closeSheet();
      return commit('Examen eliminado', { explain: true });
    }
    case 'archive-ask': { if (!confirm('¿Archivar el examen? Sus tareas desaparecen de la agenda.')) return; S.archiveExam(state, id, null); ui.view = 'examenes'; ui.stack = []; return commit('Examen archivado', { explain: true }); }
    case 'archive': {
      const g = $('#gradeIn')?.value; S.archiveExam(state, id, { grade: g ? readNum(g) : null });
      return commit('Examen archivado: su tiempo se reparte entre los demás', { explain: true });
    }
    case 'unarchive': { const e = S.examOf(state, id); e.status = 'active'; return commit('Examen reactivado', { explain: true }); }
    case 'alt-apply': return applyAlt(ui.alts?.[Number(b.dataset.i)]);
    case 'undo-log': return undoLast(id);
  }
}

function lastLogUndo() { const l = state.log[state.log.length - 1]; return l ? { label: 'Deshacer', id: l.id } : null; }

async function onInput(ev) {
  const el = ev.target;
  if (ui.view === 'editor' && ui.editor) {
    if (el.dataset.f) {
      const f = el.dataset.f, e = ui.editor.exam;
      if (f === 'subjectName') ui.editor.subjectName = el.value;
      else if (f === 'paste') { ui.editor.paste = el.value; return; }
      else if (f === 'date' || f === 'time') e[f] = el.value;
      else if (f === 'theoryPct') { e.theoryShare = Number(el.value) / 100; el.closest('.field').querySelector('span').textContent = `Teoría: ${el.value} %`; }
      else if (f === 'dailyCapHours') e.dailyCapHours = el.value ? readNum(el.value) : null;
      else if (f === 'eveOtherMin') e.eveOtherMin = el.value === '' ? 90 : Math.max(0, readNum(el.value));
      renderPreview(250);
      return;
    }
    if (el.dataset.ti != null) {
      const t = ui.editor.topics[Number(el.dataset.ti)];
      const f = el.dataset.tf;
      if (f === 'name') t.name = el.value;
      else if (f === 'amount') t.amount = Math.max(0, readNum(el.value));
      else if (f === 'initialProgress') t.initialProgress = Math.max(0, readNum(el.value));
      renderPreview(300);
    }
  }
}

async function onChange(ev) {
  const el = ev.target;
  if (el.dataset.act === 'import' && el.files?.[0]) {
    try {
      const text = await el.files[0].text();
      const next = S.importJSON(text);
      if (state.exams.length && !confirm('¿Sustituir los datos de este dispositivo por los de la copia?')) return;
      state = next; state.onboarded = true; ui.view = 'hoy'; ui.stack = [];
      return commit('Copia restaurada');
    } catch (e) { toast('No se pudo leer la copia: ' + e.message); }
    return;
  }
  if (el.dataset.set) { state.settings[el.dataset.set] = el.checked; return commit(null); }
  if (el.dataset.speed != null) {
    const [subj, unit, phase, diff] = el.dataset.speed.split('|');
    S.setSpeed(state, { subjectId: subj || null, unit, phase: Number(phase), difficulty: diff, value: el.value ? readNum(el.value) : 0, source: 'manual' });
    ui.proposalHours.clear();
    if (ui.view === 'onb') { await S.save(state); return; }
    const keep = ui.sheet?.kind === 'speeds';
    await commit(null, { explain: true });
    if (keep) subjectSpeedsSheet(ui.sheet?.subjectId || subj);
    return;
  }
  if (ui.view === 'editor' && ui.editor) {
    if (el.dataset.f === 'subjectId') {
      ui.editor.subjectId = el.value || null;
      if (el.value) { const s = S.subjectOf(state, el.value); ui.editor.subjectName = s.name; ui.editor.color = s.color; }
      else { ui.editor.subjectName = ''; ui.editor.color = S.nextColor(state); }
      rerenderEditor(); return;
    }
    if (el.dataset.f === 'type') { ui.editor.exam.type = el.value; rerenderEditor(); return; }
    if (el.dataset.f === 'eveExclusive') { ui.editor.exam.eveExclusive = el.checked; renderPreview(); return; }
    if (el.dataset.ti != null && el.tagName === 'SELECT') {
      const t = ui.editor.topics[Number(el.dataset.ti)];
      const f = el.dataset.tf;
      t[f] = f === 'initialPhase' ? Number(el.value) : el.value;
      if (f === 'initialPhase' || f === 'unit') rerenderEditor(); else renderPreview();
    }
  }
}

function rerenderEditor() {
  const y = scrollY;
  render();
  scrollTo(0, y);
}

async function saveEditor() {
  const d = ui.editor, e = d.exam;
  const name = (d.subjectId ? S.subjectOf(state, d.subjectId)?.name : d.subjectName || '').trim();
  if (!name) { toast('Escribe el nombre de la asignatura'); return; }
  if (!e.date || e.date <= today) { toast('La fecha del examen tiene que ser posterior a hoy'); return; }
  const subj = d.subjectId ? S.subjectOf(state, d.subjectId) : S.saveSubject(state, { name, color: d.color });
  const topics = d.topics.filter(t => (t.name || '').trim() || t.amount).map(t => ({ ...t, name: (t.name || '').trim() || 'Tema', amount: Number(t.amount) || 0, difficulty: t.difficulty || null }));
  const exam = { ...e, subjectId: subj.id, target: Number(e.target) || 5, finalReviewDays: Number(e.finalReviewDays) || 0 };
  delete exam.subjectName;
  if (d.isNew) { delete exam.id; }
  const saved = S.saveExam(state, exam, topics);
  if (d.isNew) {
    const est = P.estimateExam(S.engineInput(state, today), S.examOf(state, saved.id));
    S.examOf(state, saved.id).estimatedMinutes = est.total;
  }
  ui.editor = null;
  ui.stack = [];
  ui.view = 'examen'; ui.examId = saved.id;
  await commit(d.isNew ? 'Examen creado: la agenda ya está en Hoy' : null, { explain: !d.isNew });
  scrollTo(0, 0);
}

async function toggleFreeDay(date) {
  const ov = state.availability.overrides[date];
  if (ov?.free) { S.clearOverride(state, date); closeSheet(); return commit(`${cap1(dlong(date))} vuelve a ser de estudio`, { explain: true }); }
  // avisos: víspera o ventana final
  const warn = [];
  for (const e of S.activeExams(state)) {
    const es = state.plan?.estimates.find(x => x.examId === e.id);
    if (date === P.addDays(e.date, -1)) warn.push(`es la víspera del examen de ${subjOf(e.subjectId).name}`);
    else if (es && date >= es.windowStart && date < e.date) warn.push(`cae en la ventana de repaso final de ${subjOf(e.subjectId).name}`);
  }
  if (warn.length && !confirm(`Ojo: ${warn.join(' y ')}. Ahí es donde más cuesta recolocar. ¿Marcarlo libre igualmente?`)) return;
  const note = prompt('Motivo (opcional): enferma, un plan, un viaje…', '');
  if (note === null) return;
  const pinnedThere = state.pinned.filter(p => p.date === date);
  if (pinnedThere.length) {
    const to = prompt(`Tienes ${pinnedThere.length} tarea${pinnedThere.length > 1 ? 's' : ''} fijada${pinnedThere.length > 1 ? 's' : ''} ese día. ¿A qué día la${pinnedThere.length > 1 ? 's' : ''} muevo? (AAAA-MM-DD; vacío para devolverlas a la bolsa)`, P.addDays(date, 1));
    if (to === null) return;
    for (const p of pinnedThere) { if (/^\d{4}-\d{2}-\d{2}$/.test(to) && to > date) { p.date = to; p.movedFrom = date; } else S.unpinTask(state, p.id); }
  }
  const lost = tasksOn(date).reduce((s, t) => s + t.minutes, 0);
  const lastExam = S.activeExams(state).map(e => e.date).sort().pop();
  S.setFreeDay(state, date, note.trim());
  closeSheet();
  S.recompute(state, today);
  const useful = state.plan.days.filter(d => d.date > date && d.capacity > 0).length || 1;
  const per = Math.round(lost / useful);
  await S.save(state); render();
  toast(`Día libre el ${dmed(date)}: ${per ? `+${fmtMin(per)}/día hasta el ${dmed(lastExam)}` : 'no cambia el reparto'}. El plan ${state.plan.status === 'viable' ? 'sigue Viable' : `queda ${STATUS[state.plan.status]}`}.`, { label: 'Deshacer', fn: async () => { S.clearOverride(state, date); await commit('Día libre deshecho', { explain: true }); } });
}

function daySheetPick() {
  ui.sheet = { kind: 'pick' };
  openSheet(`<h2>Añadir día especial</h2><label class="field"><span>Día</span><input class="inp" id="pickDate" type="date" min="${today}" value="${P.addDays(today, 1)}"></label>
    <div class="actions"><button class="btn sec" data-act="close">Cancelar</button><button class="btn" data-act="pick-day">Siguiente</button></div>`);
}

function logSheet(id) {
  const l = state.log.find(x => x.id === id); if (!l) return;
  ui.sheet = { kind: 'log', id };
  openSheet(`<h2>${esc(l.activity)}</h2><p class="sub">${esc([l.subject, l.topic].filter(Boolean).join(' · '))} · ${esc(l.objective || '')}</p>
    <dl class="kv" style="margin-top:12px"><dt>Estado</dt><dd>${{ done: 'hecha', partial: 'parcial', skipped: 'saltada' }[l.status]}</dd><dt>Minutos</dt><dd>${l.minutes}</dd>${l.units != null ? `<dt>Unidades</dt><dd>${num(l.units, 1)}</dd>` : ''}${l.score != null ? `<dt>Resultado</dt><dd>${Math.round(l.score * 100)} %</dd>` : ''}</dl>
    ${l === state.log[state.log.length - 1] ? `<div class="actions"><button class="btn danger wide" data-act="undo-log" data-id="${l.id}">Deshacer este registro</button></div>` : '<p class="hint">Solo se puede deshacer el último registro.</p>'}`);
}

async function undoLast(id) {
  const l = state.log[state.log.length - 1];
  if (!l || l.id !== id) return;
  // revertir el progreso de ese registro
  if (l.status !== 'skipped') {
    const pr = state.progress[l.topicId];
    if (l.kind === 'phase' && pr?.units) {
      pr.units[l.phase] = Math.max(0, (pr.units[l.phase] || 0) - (l.units || 0));
      if (l.phase === 3) pr.memDone = null;
      const si = state.sessions.map(s => s.date === l.date && s.phase === l.phase && Math.abs(s.units - (l.units || 0)) < 1e-6).lastIndexOf(true);
      if (si >= 0) state.sessions.splice(si, 1);
    } else if (l.kind === 'review' && pr) {
      if (l.status === 'done' && (pr.reviewsDone || 0) > 0 && pr.lastReview === l.date) pr.reviewsDone--; else pr.reviewPartial = Math.max(0, (pr.reviewPartial || 0) - l.minutes);
      if (l.score != null) { const ai = state.assessments.map(a => a.topicId === l.topicId && a.date === l.date).lastIndexOf(true); if (ai >= 0) state.assessments.splice(ai, 1); }
    } else if (l.kind === 'directed' && pr) pr.directedDone = Math.max(0, (pr.directedDone || 0) - l.minutes);
    else if (l.kind === 'sim') { const ep = state.examProgress[l.examId]; if (ep) ep.simsDone = Math.max(0, (ep.simsDone || 0) - 1); if (l.score != null) state.assessments = state.assessments.filter(a => !(a.examId === l.examId && a.date === l.date && a.kind === 'simulacro')); }
    else if (l.kind === 'errors') { const ep = state.examProgress[l.examId]; if (ep) ep.errorsDone = Math.max(0, (ep.errorsDone || 0) - 1); }
  }
  state.log.pop();
  closeSheet();
  return commit('Registro deshecho');
}

async function applyAlt(a) {
  if (!a) return;
  const p = a.patch;
  const note = `${a.label}: ${a.detail} (${dmed(today)})`;
  if (p.addHours != null) {
    state.availability.weekly = state.availability.weekly.map(h => (h > 0 ? h + p.addHours : h));
    for (const o of Object.values(state.availability.overrides)) if (o.hours > 0) o.hours += p.addHours;
    for (const e of S.activeExams(state)) e.applied = [...(e.applied || []), note];
  } else if (p.addDays) {
    for (const d of p.addDays) state.availability.overrides[d] = { hours: p.hours, note: 'Día añadido (alternativa)' };
    for (const e of S.activeExams(state)) e.applied = [...(e.applied || []), note];
  } else if (p.examId) {
    const e = S.examOf(state, p.examId);
    if (p.finalReviewDays != null) e.finalReviewDays = p.finalReviewDays;
    if (p.target != null) e.target = p.target;
    e.applied = [...(e.applied || []), note];
  } else if (p.minDepthLow) {
    for (const e of S.activeExams(state)) { e.minDepthLow = true; e.applied = [...(e.applied || []), note]; }
  }
  closeSheet();
  return commit(`Aplicado: ${a.label}`, { explain: true });
}

async function doExport() {
  const blob = new Blob([S.exportJSON(state)], { type: 'application/json' });
  const name = `academia-${today}.json`;
  try {
    const file = new File([blob], name, { type: 'application/json' });
    if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: 'Copia de Academia' }); return; }
  } catch (e) { if (e.name === 'AbortError') return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/* --------------------------------------------------------------- avisos */
let toastTimer = null;
function toast(msg, action) {
  const el = $('#toast');
  el.innerHTML = `<span>${esc(msg)}</span>${action ? ` <button style="color:var(--acc);font-weight:700;margin-left:8px" id="toastAct">${esc(action.label)}</button>` : ''}`;
  el.hidden = false;
  if (action) $('#toastAct').onclick = () => { el.hidden = true; if (action.fn) action.fn(); else if (action.id) undoLast(action.id); };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, action ? 6000 : 3500);
}

/* ------------------------------------------------------- service worker */
function registerSW() {
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
  navigator.serviceWorker.register('sw.js').then(reg => {
    const show = () => { if (reg.waiting && navigator.serviceWorker.controller) $('#update').hidden = false; };
    show();
    reg.addEventListener('updatefound', () => { const w = reg.installing; w?.addEventListener('statechange', () => { if (w.state === 'installed') show(); }); });
    setInterval(() => reg.update().catch(() => {}), 60 * 60 * 1000);
  }).catch(() => {});
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!reloaded) { reloaded = true; location.reload(); } });
}
