/* Academia — interfaz. Repetición espaciada: registras temas y sesiones, valoras cómo de difícil
   te resultó, y la app te dice cuándo repasar cada tema. El motor está en srs.js. */
import * as SR from './srs.js';
import * as S from './store.js';
import * as C from './coach.js';
import * as G from './garden.js';
import * as Gr from './grades.js';
import * as R from './rewards.js';
import * as St from './study.js';
import * as P from './plan.js';

const VERSION = '4.3.0';
let state = null;
let today = S.todayISO();
const ui = {
  view: 'hoy', stack: [], subjectId: null, topicId: null, subTab: 'temas',
  calOffset: 0, calDate: null, prog: 'memoria', heat: 'mes', heatOffset: 0, stats: 'mes', statsOffset: 0,
  study: null, rewardQueue: [], sheet: null, timerCtx: null, sched: new Map(), agenda: null, nextTask: new Map(), animate: false
};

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
const dlong = iso => { const [, m, d] = parts(iso); return `${DAYS[SR.weekday(SR.toDay(iso))]} ${d} de ${MONTHS[m - 1]}`; };
const dmed = iso => { const [, m, d] = parts(iso); return `${d} de ${MONTHS[m - 1]}`; };
const dshort = iso => { const [, m, d] = parts(iso); return `${d} ${MSHORT[m - 1]}`; };
const cap1 = s => s.charAt(0).toUpperCase() + s.slice(1);
const pct = r => `${Math.round(r * 100)} %`;
function fmtMin(m) {
  m = Math.round(m || 0);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60), r = m % 60;
  return r ? `${h} h ${r} min` : `${h} h`;
}
const fmtH = (m, d = 1) => `${num((m || 0) / 60, d)} h`;
/** «hoy», «mañana», «en 5 días», «hace 2 días» */
function rel(iso) {
  const n = SR.daysBetween(today, iso);
  if (n === 0) return 'hoy';
  if (n === 1) return 'mañana';
  if (n === -1) return 'ayer';
  if (n > 1) return n < 14 ? `en ${n} días` : `el ${dshort(iso)}`;
  return `hace ${-n} días`;
}
const inDays = n => (n === 1 ? 'mañana' : n < 1 ? 'hoy' : `en ${n} días`);
const RATE_EMOJI = { 1: '😵', 2: '😓', 3: '🙂', 4: '😎' };
const target = () => state.settings.srs.target;
const retClass = r => (r >= target() - 1e-9 ? 'good' : r >= 0.7 ? 'mid' : 'low');

const chev = dir => `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="${dir < 0 ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'}" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const ICONS = {
  plus: '<path d="M12 5v14M5 12h14"/>',
  book: '<path d="M4 5.5C4 4.7 4.7 4 5.5 4H11v16H5.5A1.5 1.5 0 0 1 4 18.5zM20 5.5c0-.8-.7-1.5-1.5-1.5H13v16h5.5c.8 0 1.5-.7 1.5-1.5z"/>',
  review: '<path d="M20 12a8 8 0 1 1-2.6-5.9M20 4v5h-5"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  cal: '<rect x="4" y="5" width="16" height="15" rx="3.5"/><path d="M4 10h16M9 3v4M15 3v4"/>',
  copy: '<rect x="8" y="8" width="11" height="12" rx="2.5"/><path d="M5 15V6.5C5 5.1 6.1 4 7.5 4H15"/>',
  timer: '<circle cx="12" cy="13.5" r="7.5"/><path d="M12 9.5v4l2.5 2M9.5 3h5"/>',
  trash: '<path d="M5 7h14M10 11v6M14 11v6M6.5 7l1 12.5c.1.8.8 1.5 1.6 1.5h5.8c.8 0 1.5-.7 1.6-1.5L17.5 7M9.5 7V4.5h5V7"/>',
  edit: '<path d="M4 20l4-1L19 8l-3-3L5 16zM14 7l3 3"/>',
  spark: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/>'
};
const icon = (k, size = 22) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[k] || ''}</svg>`;

const subjOf = id => S.subjectOf(state, id) || { id: '', name: 'Sin asignatura', color: '#8e8a80' };

/* ---------------------------------------------------------- arranque */
init();
async function init() {
  state = await S.load();
  today = S.todayISO();
  if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
  if (!state.onboarded) ui.view = 'onb';
  else if (!state.profile?.done) ui.view = 'perfil';
  state.lastOpen = today;
  await S.save(state);
  render();
  document.addEventListener('click', onClick);
  document.addEventListener('touchstart', () => {}, { passive: true }); // activa :active en iOS
  document.addEventListener('input', onInput);
  sheetDrag();
  document.addEventListener('change', onChange);
  document.addEventListener('pointermove', onChartPointer, { passive: true });
  document.addEventListener('pointerdown', onChartPointer, { passive: true });
  window.addEventListener('scroll', () => $('#top').classList.toggle('scrolled', scrollY > 30), { passive: true });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { if (S.todayISO() !== today) { today = S.todayISO(); ui.calDate = null; commit(); } else tickTimer(); } });
  const net = () => { $('#net').hidden = navigator.onLine; };
  addEventListener('online', net); addEventListener('offline', net); net();
  setInterval(tickTimer, 1000);
  registerSW();
}

/** Recalcula repasos, plan y agenda (se hace en cada cambio: así el plan se adapta solo). */
function refresh() {
  ui.sched = S.scheduleOf(state, today);
  ui.agenda = S.agendaOf(state, today, ui.sched);
  ui.nextTask = new Map();
  for (const d of [...ui.agenda.byDay.keys()].sort((a, b) => a - b)) for (const k of ui.agenda.byDay.get(d)) if (k.tid && !ui.nextTask.has(k.tid)) ui.nextTask.set(k.tid, k);
}
async function commit(msg, action) {
  refresh();
  const won = R.checkRewards(state.rewards, rewardCtx());
  await S.save(state);
  render();
  if (won.length) { ui.rewardQueue.push(...won); if (ui.sheet?.kind !== 'reward') setTimeout(nextReward, 450); }
  if (msg) toast(msg, action);
}

/* ------------------------------------------------------------- render */
const TABS = ['hoy', 'calendario', 'temas', 'progreso', 'ajustes'];
function setTop(title, { back = false, actions = '' } = {}) {
  $('#ttl').textContent = title;
  $('#back').hidden = !back;
  $('#topAct').innerHTML = actions;
  $('#top').classList.toggle('sub', back);
  document.body.classList.toggle('sub', back || ui.view === 'onb' || (ui.view === 'perfil' && !state.profile.done));
  const tabs = [...document.querySelectorAll('.tabs button')];
  for (const b of tabs) { if (b.dataset.tab === ui.view) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); }
  const i = tabs.findIndex(b => b.dataset.tab === ui.view);
  if (i >= 0) $('#tabs').style.setProperty('--i', i);
}

function render() {
  refresh();
  const v = ui.view;
  let html = '';
  if (v === 'onb') html = viewOnboarding();
  else if (v === 'perfil') html = viewPerfil();
  else if (v === 'hoy') html = viewHoy();
  else if (v === 'calendario') html = viewCalendario();
  else if (v === 'temas') html = viewTemas();
  else if (v === 'asignatura') html = viewAsignatura();
  else if (v === 'tema') html = viewTema();
  else if (v === 'progreso') html = viewProgreso();
  else if (v === 'ajustes') html = viewAjustes();
  main.innerHTML = html;
  const fab = (v === 'hoy' || v === 'temas') && state.subjects.length && !state.timer;
  $('#dock').classList.toggle('nofab', !fab);
  $('#fab').tabIndex = fab ? 0 : -1; $('#fab').setAttribute('aria-hidden', String(!fab));
  if (ui.animate) { main.classList.remove('nav'); void main.offsetWidth; main.classList.add('nav'); ui.animate = false; }
  else main.classList.remove('nav');
}

function go(view, extra = {}) {
  if (TABS.includes(view)) ui.stack = [];
  else ui.stack.push({ view: ui.view, subjectId: ui.subjectId, topicId: ui.topicId, subTab: ui.subTab });
  Object.assign(ui, extra, { view });
  ui.animate = true;
  render();
  scrollTo(0, 0);
}
function back() {
  const prev = ui.stack.pop();
  if (prev) Object.assign(ui, prev); else ui.view = 'hoy';
  ui.animate = true;
  render();
}

/* ------------------------------------------------------- datos de la vista */
const doneToday = () => state.log.filter(l => l.date === today && l.topicId && l.rating).sort((a, b) => (b.at || 0) - (a.at || 0));

/* ---------------------------------------------------------------- HOY */
function viewHoy() {
  setTop('Hoy', { actions: `<button class="glass-btn" data-act="study" aria-label="Registrar sesión">${icon('plus', 22)}</button>` });
  const [, m, d] = parts(today);
  let h = `<header class="hero"><p class="eyebrow">${cap1(DAYS[SR.weekday(SR.toDay(today))])}</p><h1 class="lt">${d} de ${MONTHS[m - 1]}</h1></header>`;
  h += noticeBanner();
  h += phraseCard();
  if (!state.subjects.length) {
    return h + `<div class="card empty hero-empty"><span class="big-emoji" aria-hidden="true">🧠</span><b>Empieza por una asignatura</b><p>Añade sus temas y, cada vez que estudies uno, dime cómo de difícil te resultó. Yo te digo cuándo repasarlo para no olvidarlo.</p><button class="btn" data-act="new-subject">Añadir asignatura</button></div>`;
  }
  const T = SR.toDay(today);
  const tasks = ui.agenda.byDay.get(T) || [], done = doneToday();
  const doneN = new Set([...done.map(l => l.topicId), ...state.topics.filter(t => Object.values(t.passes || {}).includes(today)).map(t => t.id)]).size;
  const total = tasks.length + doneN;
  const late = tasks.filter(k => k.late).length;
  const frac = total ? doneN / total : 1;
  const n = tasks.length;
  h += `<section class="card ring-card">
    <div class="pring${frac ? '' : ' zero'}"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="50" class="pr-bg"/><circle cx="60" cy="60" r="50" class="pr-fg" pathLength="100" stroke-dasharray="${(frac * 100).toFixed(1)} 100"/></svg><span><b>${n}</b><small>${n === 1 ? 'tarea' : 'tareas'}</small></span></div>
    <div class="rc-txt"><h2>${n ? (n === 1 ? 'Te queda una tarea' : `Te quedan ${n} tareas`) : total ? '¡Hecho por hoy!' : 'Hoy no hay nada planificado'}</h2>
    <p>${n ? `${doneN ? `${doneN} hecha${doneN === 1 ? '' : 's'} · ` : ''}${late ? `<span class="late">${late} atrasada${late === 1 ? '' : 's'}</span>` : 'todo de hoy'}` : total ? 'Tu memoria te lo agradece.' : state.subjects.some(x => !ui.agenda.info.get(x.id)?.active) ? 'Crea el plan de tus asignaturas y te diré qué hacer cada día.' : 'Disfruta del día.'}</p>
    <button class="btn small tint" data-act="study">${icon('book', 18)} Registrar estudio</button></div></section>`;
  h += reservedBanner(T);
  h += countdownCard();
  h += gameStrip(n, done.length);
  h += planWarnings();
  h += classesToday(T);
  if (n) h += `<h2 class="sh">Para hoy</h2><div class="list glass-list">${tasks.map(k => taskRow(k)).join('')}</div>`;
  if (done.length) {
    h += `<h2 class="sh">Hecho hoy</h2><div class="list glass-list">${done.map(l => doneRow(l)).join('')}</div>`;
  }
  h += advanceSection();
  h += `<h2 class="sh">Esta semana</h2>${weekStrip(T + 1, 7)}`;
  const noPlan = state.subjects.filter(x => !ui.agenda.info.get(x.id)?.active && ui.agenda.info.get(x.id)?.exam && S.topicsOfSubject(state, x.id).length);
  if (noPlan.length) h += `<div class="card plancta"><b class="ct">Organiza el examen</b><p class="mut small">Estas asignaturas tienen examen pero aún no tienen plan. Con él te digo qué vuelta o repaso hacer cada día.</p><div class="chips">${noPlan.map(x => `<button class="schip" data-act="open-subject" data-id="${x.id}" data-tab="plan" style="--c:${esc(x.color)}"><i></i>${esc(x.name)}</button>`).join('')}</div></div>`;
  return h;
}

function doneRow(l) {
  const t = S.topicOf(state, l.topicId); if (!t) return '';
  const s = subjOf(t.subjectId), x = ui.sched.get(t.id);
  return `<button class="trow done" data-act="log" data-id="${l.id}" style="--c:${esc(s.color)}">
    <span class="temo" aria-hidden="true">${RATE_EMOJI[l.rating]}</span><span class="tl"><b>${esc(t.name)}</b><small>${l.kind === 'learn' ? 'Estudiado' : 'Repasado'} · ${(l.kind === 'learn' ? SR.LEARN_LABEL : SR.REVIEW_LABEL)[l.rating].toLowerCase()}${x?.dueDate ? ` · próximo ${rel(x.dueDate)}` : ''}</small></span>${chev(1)}</button>`;
}

function noticeBanner() {
  if (state.notice === 'v4' || !S.hasLegacyCopy() || !state.subjects.length) return '';
  return `<div class="card notice"><b>Academia se ha renovado ✨</b><p>Ahora se centra en tus repasos: registras lo que estudias, valoras cómo de difícil te resultó y te digo cuándo repasar cada tema. He conservado tus asignaturas, temas, exámenes, horas, notas y cromos; tus sesiones anteriores ya cuentan en las curvas.</p>
    <div class="row-gap"><button class="btn small" data-act="notice-ok">Entendido</button><button class="btn small sec" data-act="reset-ask">Empezar de cero</button></div></div>`;
}

function phraseCard() {
  let fresh = false;
  try { if (localStorage.getItem('academia-frase') !== today) { fresh = true; localStorage.setItem('academia-frase', today); } } catch (e) {}
  if (fresh) ui.phraseAnimUntil = Date.now() + 1200; else if (Date.now() < (ui.phraseAnimUntil || 0)) fresh = true;
  return `<figure class="qcard${fresh ? ' fresh' : ''}"><span class="qmark" aria-hidden="true">“</span><blockquote>${esc(C.dailyPhrase(today))}</blockquote><figcaption>Frase del día</figcaption></figure>`;
}

/** Cuenta atrás: el examen más cercano en grande y los siguientes en burbujas. */
function countdownCard() {
  const next = S.activeExams(state).filter(e => e.date >= today && S.subjectOf(state, e.subjectId)).sort((a, b) => a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || ''));
  if (!next.length) return '';
  const [e0, ...rest] = next;
  const s0 = subjOf(e0.subjectId), n0 = SR.daysBetween(today, e0.date);
  const ts = S.topicsOfSubject(state, e0.subjectId);
  const studied = ts.filter(t => ui.sched.get(t.id)?.st);
  const avg = studied.length ? studied.reduce((a, t) => a + ui.sched.get(t.id).R, 0) / studied.length : null;
  const msg = n0 === 0 ? `¡Hoy es tu examen de <b>${esc(s0.name)}</b>!` : n0 === 1 ? `Mañana es tu examen de <b>${esc(s0.name)}</b>` : `Te quedan <b>${n0} días</b> para tu examen de <b>${esc(s0.name)}</b>`;
  const sub = n0 === 0 ? 'Repasa lo justo, come algo y confía en lo que has trabajado.'
    : `${cap1(dlong(e0.date))}${e0.time ? ' · ' + esc(e0.time) : ''} · ${studied.length}/${ts.length} temas estudiados${avg != null ? ` · recuerdo medio ${pct(avg)}` : ''}${e0.reward ? `<br>🎁 Premio si sacas un ${num(e0.target ?? 7, 1)}: ${esc(e0.reward)}` : ''}`;
  const big = n0 === 0 ? '<b>¡Hoy!</b>' : `<b>${n0}</b><small>${n0 === 1 ? 'día' : 'días'}</small>`;
  let h = `<div class="cdown" style="--c:${esc(s0.color)}">
    <button class="cd-main" data-act="open-subject" data-id="${e0.subjectId}" data-tab="examen">
      <span class="cd-num${n0 === 0 ? ' today' : ''}">${big}</span>
      <span class="cd-txt"><span class="cd-msg">${msg}</span><span class="cd-sub">${sub}</span></span>
    </button>`;
  if (rest.length) h += `<div class="cd-rest">${rest.map(e => { const s = subjOf(e.subjectId), n = SR.daysBetween(today, e.date); return `<button class="cd-pill" data-act="open-subject" data-id="${e.subjectId}" data-tab="examen" style="--c:${esc(s.color)}"><b>${n === 1 ? 'mañana' : n + ' d'}</b><span>${esc(s.name)}</span></button>`; }).join('')}</div>`;
  return h + '</div>';
}

/* ---------------------------------------------------------- CALENDARIO */
function viewCalendario() {
  setTop('Calendario');
  const [y0, m0] = parts(today);
  const mi = (m0 - 1) + ui.calOffset, y = y0 + Math.floor(mi / 12), m = ((mi % 12) + 12) % 12;
  const first = `${y}-${String(m + 1).padStart(2, '0')}-01`;
  const f = SR.toDay(first), start = f - SR.weekday(f), T = SR.toDay(today);
  const fc = new Map([...ui.agenda.byDay].map(([d, l]) => [SR.fromDay(d), l.length]));
  const doneBy = S.eventsByDay(state);
  const examsBy = new Map();
  for (const e of S.activeExams(state)) { if (!examsBy.has(e.date)) examsBy.set(e.date, []); examsBy.get(e.date).push(e); }
  const sel = ui.calDate || today;
  let cells = '';
  for (let i = 0; i < 42; i++) {
    const dd = start + i, d = SR.fromDay(dd), out = parts(d)[1] !== m + 1;
    if (i >= 35 && out) break;
    if (out) { cells += '<span class="cd out"></span>'; continue; }
    const past = dd < T;
    const n = past ? (doneBy.get(d) || []).length : fc.get(d) || 0;
    const ex = examsBy.get(d) || [];
    const rs = past ? [] : ui.agenda.reserved.get(dd) || [], hol = P.holidayOn(state.holidays, dd);
    const cc = ex.length ? subjOf(ex[0].subjectId).color : rs.length ? subjOf(rs[0]).color : null;
    cells += `<button class="cd${d === today ? ' now' : ''}${d === sel ? ' sel' : ''}${past ? ' past' : ''}${ex.length ? ' exam' : ''}${rs.length ? ' resv' : ''}${hol ? ' hol' : ''}" data-act="cal-day" data-date="${d}" ${cc ? `style="--c:${esc(cc)}"` : ''}>
      <span>${parts(d)[2]}</span>${n ? `<i class="${past ? 'ok' : 'due'}">${past ? '✓' : ''}${n}</i>` : ex.length ? '<i class="ex">●</i>' : ''}</button>`;
  }
  let h = `<h1 class="lt">Calendario</h1><p class="lsub">Qué toca cada día: vueltas, repasos y exámenes</p>
    <div class="card cal"><div class="hhead"><b>${cap1(MONTHS[m])} ${y}</b><span class="row-gap"><button class="icon-btn" data-act="cal-nav" data-d="-1" aria-label="Mes anterior">${chev(-1)}</button><button class="icon-btn" data-act="cal-nav" data-d="0" aria-label="Volver a hoy">Hoy</button><button class="icon-btn" data-act="cal-nav" data-d="1" aria-label="Mes siguiente">${chev(1)}</button></span></div>
    <div class="mhead">${DSHORT.map(x => `<span>${x}</span>`).join('')}</div><div class="cgrid">${cells}</div>
    <div class="clegend"><span><i class="due"></i>tareas</span><span><i class="ok"></i>hechas</span><span><i class="ex"></i>examen</span><span><i class="rv"></i>solo repaso</span></div></div>`;
  h += calDayDetail(sel);
  h += `<p class="hint">Las asignaturas con plan muestran todos sus días. Las que no lo tienen, solo el <b>próximo</b> repaso de cada tema.</p>`;
  return h;
}

function calDayDetail(d) {
  const T = SR.toDay(today), dd = SR.toDay(d);
  let h = `<h2 class="sh">${d === today ? 'Hoy' : cap1(dlong(d))}</h2>`;
  const exams = S.activeExams(state).filter(e => e.date === d);
  let body = exams.map(e => { const s = subjOf(e.subjectId); return `<button class="trow" data-act="open-subject" data-id="${e.subjectId}" data-tab="examen" style="--c:${esc(s.color)}"><span class="temo" aria-hidden="true">📝</span><span class="tl"><b>Examen de ${esc(s.name)}</b><small>${e.time ? esc(e.time) : 'Sin hora'}</small></span>${chev(1)}</button>`; }).join('');
  if (dd < T) {
    const logs = (S.eventsByDay(state).get(d) || []);
    body += logs.map(l => doneRow(l)).join('');
    const mins = S.minutesByDay(state).get(d);
    if (!body) body = `<div class="row"><span class="rl mut">Nada registrado este día</span></div>`;
    if (mins) body += `<div class="row"><span class="rl">Tiempo de estudio</span><b>${fmtMin(mins)}</b></div>`;
  } else {
    const rs = ui.agenda.reserved.get(dd) || [], hol = P.holidayOn(state.holidays, dd);
    if (rs.length) body += `<div class="row"><span class="rl"><b>Solo repaso de ${esc(rs.map(x => subjOf(x).name).join(' y '))}</b><small>Días para preparar el examen</small></span></div>`;
    if (hol) body += `<div class="row"><span class="rl">🌴 ${esc(hol.name)}<small>Sin clase</small></span></div>`;
    const cls = P.classesOn(state.subjects, state.term, state.holidays, dd);
    if (cls.length) body += `<div class="row"><span class="rl">Clases: ${num(cls.reduce((a, c) => a + c.hours, 0), 1)} h<small>${cls.map(c => { const v = (c.subject.sessions || []).find(z => z.date === d); return `${esc(c.slot.from)} ${esc(c.subject.name)}${v ? ` (${esc(v.title)}${v.rel === 'clave' ? ', clave' : v.rel === 'prescindible' ? ', prescindible' : ''})` : ''}`; }).join(' · ')}</small></span></div>`;
    body += (ui.agenda.byDay.get(dd) || []).map(k => taskRow(k)).join('');
    if (dd === T) body += doneToday().map(l => doneRow(l)).join('');
    if (!body) body = `<div class="row"><span class="rl mut">Nada planificado este día 🌿</span></div>`;
  }
  return h + `<div class="list glass-list">${body}</div>`;
}

/* --------------------------------------------------------------- TEMAS */
function subjectSummary(sid) {
  const ts = S.topicsOfSubject(state, sid);
  const st = ts.map(t => ui.sched.get(t.id)).filter(x => x?.st);
  const T = SR.toDay(today);
  const todayN = (ui.agenda.byDay.get(T) || []).filter(k => k.sid === sid).length;
  return {
    n: ts.length, studied: st.length, due: todayN,
    avg: st.length ? st.reduce((a, x) => a + x.R, 0) / st.length : null,
    next: st.filter(x => x.due > T).sort((a, b) => a.due - b.due)[0]?.dueDate || null
  };
}

function viewTemas() {
  setTop('Temas', { actions: `<button class="glass-btn" data-act="new-subject" aria-label="Nueva asignatura">${icon('plus', 22)}</button>` });
  let h = `<h1 class="lt">Temas</h1><p class="lsub">Tus asignaturas, sus temas y cuánto los recuerdas</p>`;
  if (!state.subjects.length) return h + `<div class="card empty"><b>Sin asignaturas</b><p>Crea una y pega la lista de temas (o pídesela a Claude).</p><button class="btn" data-act="new-subject">Añadir asignatura</button></div>`;
  h += `<div class="sgrid">`;
  for (const s of [...state.subjects].sort((a, b) => a.name.localeCompare(b.name, 'es'))) {
    const x = subjectSummary(s.id);
    const ex = S.activeExams(state).filter(e => e.subjectId === s.id && e.date >= today).sort((a, b) => a.date.localeCompare(b.date))[0];
    h += `<button class="scard" data-act="open-subject" data-id="${s.id}" style="--c:${esc(s.color)}"><span class="sblob" aria-hidden="true"></span>
      <span class="stop"><b>${esc(s.name)}</b>${x.avg != null ? `<span class="rchip ${retClass(x.avg)}">${pct(x.avg)}</span>` : ''}</span>
      <span class="smeta">${x.n ? `${x.studied}/${x.n} temas estudiados` : 'Sin temas'}${x.due ? ` · <b class="late">${x.due} para hoy</b>` : ''}</span>
      ${progressLine(s)}
      <span class="bar"><i style="width:${x.n ? x.studied / x.n * 100 : 0}%"></i></span>
      ${ex ? `<span class="sexam">📝 Examen ${rel(ex.date)} · ${dshort(ex.date)}</span>` : ''}</button>`;
  }
  return h + `</div>`;
}

/* --------------------------------------------------------- ASIGNATURA */
function viewAsignatura() {
  const s = S.subjectOf(state, ui.subjectId);
  if (!s) { ui.view = 'temas'; return viewTemas(); }
  setTop(s.name, { back: true, actions: `<button class="txt-btn" data-act="edit-subject" data-id="${s.id}">Editar</button>` });
  const x = subjectSummary(s.id);
  let h = `<header class="shero" style="--c:${esc(s.color)}"><h1 class="lt"><i class="subjdot"></i>${esc(s.name)}</h1>
    <p class="lsub">${x.n} tema${x.n === 1 ? '' : 's'} · ${x.studied} estudiado${x.studied === 1 ? '' : 's'}${x.avg != null ? ` · recuerdo medio ${pct(x.avg)}` : ''}</p></header>`;
  h += `<div class="seg big scroll" role="group">${[['temas', 'Temas'], ['plan', 'Plan'], ['progreso', 'Progreso'], ['clases', 'Clases'], ['examen', 'Exámenes'], ['notas', 'Notas']].map(([k, l]) => `<button data-act="subtab" data-v="${k}" aria-pressed="${ui.subTab === k}">${l}</button>`).join('')}</div>`;
  if (ui.subTab === 'plan') return h + subjectPlan(s);
  if (ui.subTab === 'clases') return h + subjectClasses(s);
  if (ui.subTab === 'examen') return h + subjectExams(s);
  if (ui.subTab === 'notas') return h + subjectGrades(s);
  if (ui.subTab === 'progreso') return h + subjectProgress(s);
  return h + subjectTopics(s);
}

function subjectTopics(s) {
  const ts = S.topicsOfSubject(state, s.id);
  let h = `<div class="row-gap act-row"><button class="btn small" data-act="add-topics" data-id="${s.id}">${icon('plus', 18)} Añadir temas</button><button class="btn small sec" data-act="study" data-subject="${s.id}">${icon('book', 18)} Registrar estudio</button></div>
    <button class="pchip wide prio-btn" data-act="prio" data-id="${s.id}">${icon('spark', 16)} Prioridades de temas y apartados con Claude</button>`;
  if (!ts.length) return h + `<div class="card empty"><b>Aún no hay temas</b><p>Añádelos uno a uno o pega la lista entera. Para cada uno, elige si es fácil, medio o difícil: cambia la curva.</p></div>`;
  h += `<div class="list glass-list">${ts.map(t => topicRow(t, s)).join('')}</div>`;
  h += `<p class="hint">Toca un tema para ver su curva del olvido, su historial y mover su próximo repaso.</p>`;
  return h;
}

function topicRow(t, s) {
  const x = ui.sched.get(t.id);
  const T = SR.toDay(today);
  let meta, chip = '';
  if (!x?.st) meta = 'Sin estudiar';
  else {
    meta = nextTaskText(t) || 'Al día';
    chip = `<span class="rchip ${retClass(x.R)}">${pct(x.R)}</span>`;
  }
  if (!x?.st && ui.nextTask.get(t.id)) meta = `Sin estudiar · ${nextTaskText(t)}`;
  return `<button class="trow" data-act="topic" data-id="${t.id}" style="--c:${esc(s.color)}"><i class="tdot${x?.st ? '' : ' hollow'}"></i>
    <span class="tl"><b>${impMark(t)}${esc(t.name)}</b><small><span class="dchip d-${t.difficulty}">${SR.DIFF_LABEL[t.difficulty]}</span> ${meta}${s.passes?.length ? ` · ${s.passes.filter(v => t.passes?.[v.id]).length}/${s.passes.length} pasos` : ''}</small></span>${chip}${chev(1)}</button>`;
}

function subjectExams(s) {
  const ex = state.exams.filter(e => e.subjectId === s.id).sort((a, b) => a.date.localeCompare(b.date));
  let h = `<div class="row-gap act-row"><button class="btn small" data-act="new-exam" data-id="${s.id}">${icon('plus', 18)} Añadir examen</button></div>`;
  if (!ex.length) return h + `<div class="card empty"><b>Sin exámenes</b><p>Con la fecha del examen, los repasos que caerían después se adelantan a los días previos, repartidos para que no se junten todos la víspera.</p></div>`;
  h += ex.map(e => {
    const n = SR.daysBetween(today, e.date);
    const g = e.result?.grade;
    return `<button class="card excard" data-act="edit-exam" data-id="${e.id}" style="--c:${esc(s.color)}"><span class="exn">${n >= 0 ? `<b>${n}</b><small>${n === 1 ? 'día' : 'días'}</small>` : g != null ? `<b>${num(g, 1)}</b><small>nota</small>` : '<b>✓</b><small>hecho</small>'}</span>
      <span class="tl"><b>${e.name ? esc(e.name) : 'Examen'} · ${cap1(dlong(e.date))}</b><small>${e.time ? esc(e.time) + ' · ' : ''}objetivo ${num(e.target ?? 7, 1)}${e.reward ? ` · 🎁 ${esc(e.reward)}` : ''}${g != null ? ` · sacaste un ${num(g, 2)}${g >= (e.target ?? 7) ? ' 🏆' : ''}` : ''}</small></span>${chev(1)}</button>`;
  }).join('');
  return h;
}

/* ---------------------------------------------------------------- TEMA */
function viewTema() {
  const t = S.topicOf(state, ui.topicId);
  if (!t) { back(); return ''; }
  const s = subjOf(t.subjectId), x = ui.sched.get(t.id);
  setTop(t.name, { back: true, actions: `<button class="txt-btn" data-act="edit-topic" data-id="${t.id}">Editar</button>` });
  let h = `<header class="shero" style="--c:${esc(s.color)}"><p class="eyebrow"><i class="subjdot"></i>${esc(s.name)}</p><h1 class="lt sm">${esc(t.name)}</h1></header>`;
  h += `<div class="field"><span>Dificultad del tema</span><div class="seg" role="group">${SR.DIFFS.map(k => `<button data-act="topic-diff" data-id="${t.id}" data-v="${k}" aria-pressed="${t.difficulty === k}">${SR.DIFF_LABEL[k]}</button>`).join('')}</div></div>`;
  h += topicPlanBlock(t, s);
  if (!x?.st) {
    h += `<div class="card empty"><span class="big-emoji" aria-hidden="true">🌱</span><b>Aún no lo has estudiado</b><p>Cuando lo estudies (leer, subrayar, esquematizar…), regístralo y dime cómo de difícil te pareció. Ahí empieza su curva del olvido.</p>
      <div class="row-gap center"><button class="btn" data-act="study-topic" data-id="${t.id}">Lo he estudiado</button><button class="btn sec" data-act="timer-topic" data-id="${t.id}">${icon('timer', 18)} Con temporizador</button></div></div>`;
    return h + subsCard(t);
  }
  const T = SR.toDay(today), st = x.st;
  const dueTxt = x.due <= T ? (x.due < T ? `Atrasado ${T - x.due} día${T - x.due === 1 ? '' : 's'}` : 'Hoy') : cap1(rel(x.dueDate));
  h += `<div class="tiles">
    <div class="tile"><small>Recuerdo hoy</small><b class="${retClass(x.R)}">${pct(x.R)}</b><span>estimado</span></div>
    ${ui.nextTask.get(t.id) ? (() => { const k = ui.nextTask.get(t.id); return `<div class="tile"><small>Próximo paso</small><b>${k.day <= T ? 'Hoy' : cap1(rel(SR.fromDay(k.day)))}</b><span>${esc(taskLabel(k))}</span></div>`; })() : `<div class="tile"><small>Próximo repaso</small><b>${dueTxt}</b><span>${dshort(x.dueDate)}${x.manual ? ' · a mano' : x.guarded ? ' · por el examen' : ''}</span></div>`}
    <div class="tile"><small>Estabilidad</small><b>${st.S < 10 ? num(st.S, 1) : Math.round(st.S)} d</b><span>hasta bajar al 90 %</span></div>
    <div class="tile"><small>Repasos</small><b>${st.reps}</b><span>${st.lapses ? `${st.lapses} olvido${st.lapses === 1 ? '' : 's'}` : 'sin olvidos'}</span></div></div>`;
  const nk = ui.nextTask.get(t.id);
  h += `<div class="row-gap act-row"><button class="btn" data-act="task" data-id="${t.id}" data-p="${nk?.passId || ''}">${icon('review', 18)} ${nk?.kind === 'pass' ? esc(subjOf(t.subjectId).passes.find(v => v.id === nk.passId)?.name || 'Hacer') : 'Repasar'}</button><button class="btn sec" data-act="move-due" data-id="${t.id}">${icon('cal', 18)} Mover repaso</button></div>`;
  h += `<div class="card"><b class="ct">Curva del olvido</b>${topicChart(t, x, s)}<p class="mut small">Cada punto es una sesión: el recuerdo vuelve a 100 % y la curva baja más despacio. La línea discontinua es el ${pct(target())}: cuando la curva llega ahí, toca repasar.</p></div>`;
  h += `<div class="card"><b class="ct">Repasar con Claude</b><p class="mut small">Recuperar de memoria (antes de mirar los apuntes) es lo que más fija. Copia un prompt, pégalo en Claude con tus apuntes y valora el repaso al terminar.</p><div class="pgrid">${C.REVIEW_PROMPTS.map(k => `<button class="pchip" data-act="prompt" data-k="${k}" data-id="${t.id}">${icon('copy', 16)} ${C.PROMPT_LABEL[k]}</button>`).join('')}</div></div>`;
  h += subsCard(t);
  h += `<h2 class="sh">Historial</h2><div class="list glass-list">${[...st.history].reverse().map((ev, i) => {
    const l = state.log.find(z => z.topicId === t.id && z.date === ev.date && z.rating === ev.rating && z.kind === ev.kind);
    return `<button class="trow" ${l ? `data-act="log" data-id="${l.id}"` : ''} style="--c:${esc(s.color)}"><span class="temo" aria-hidden="true">${RATE_EMOJI[ev.rating]}</span>
      <span class="tl"><b>${ev.kind === 'learn' && i === st.history.length - 1 ? 'Estudiado' : ev.kind === 'learn' ? 'Estudiado otra vez' : 'Repaso'} · ${(ev.kind === 'learn' ? SR.LEARN_LABEL : SR.REVIEW_LABEL)[ev.rating]}</b>
      <small>${cap1(dlong(ev.date))}${ev.R != null ? ` · recordabas ~${pct(ev.R)}` : ''} · estabilidad ${ev.S < 10 ? num(ev.S, 1) : Math.round(ev.S)} d</small></span>${l ? chev(1) : ''}</button>`;
  }).join('')}</div>`;
  return h;
}

function topicChart(t, x, s) {
  const T = SR.toDay(today), st = x.st;
  const first = SR.toDay(st.history[0].date);
  const a = Math.max(first, T - 60);
  const b = Math.max(T + 14, x.due + 5);
  const series = [];
  for (let d = a; d <= b; d++) series.push(SR.retentionAt(st, d));
  const marks = st.history.map(e => SR.toDay(e.date)).filter(d => d >= a);
  const ex = x.exam ? SR.toDay(x.exam.date) : null;
  return lineChart(series, a, T, { color: s.color, exam: ex, label: t.name, marks, due: x.due });
}

/* ------------------------------------------------------------ PROGRESO */
const PROG_TABS = [['memoria', 'Memoria'], ['horas', 'Horas'], ['stats', 'Números'], ['jardin', 'Jardín'], ['cromos', 'Cromos']];
function viewProgreso() {
  setTop('Progreso');
  let h = `<h1 class="lt">Progreso</h1><p class="lsub">Lo que recuerdas, tus horas, tus números, tus plantas y tus cromos</p>
    <div class="seg big ptabs" role="group">${PROG_TABS.map(([k, l]) => `<button data-act="prog" data-v="${k}" aria-pressed="${ui.prog === k}">${l}</button>`).join('')}</div>`;
  if (ui.prog === 'horas') return h + hoursSection();
  if (ui.prog === 'stats') return h + statsSection();
  if (ui.prog === 'jardin') return h + gardenSection();
  if (ui.prog === 'cromos') return h + albumSection();
  return h + memorySection();
}

function memorySection() {
  const T = SR.toDay(today);
  const all = state.topics.filter(t => !t.archived).map(t => ({ t, x: ui.sched.get(t.id) }));
  const st = all.filter(o => o.x?.st);
  if (!st.length) return `<div class="card empty" style="margin-top:14px"><b>Aún no hay curvas</b><p>Aparecen cuando registras que has estudiado un tema y cómo de difícil te resultó.</p></div>`;
  const avg = st.reduce((a, o) => a + o.x.R, 0) / st.length;
  const late = st.filter(o => o.x.due < T).length;
  const recent = S.statsFor(state, SR.addDays(today, -29), today);
  let h = `<div class="tiles">
    <div class="tile"><small>Temas estudiados</small><b>${st.length}<em>/${all.length}</em></b></div>
    <div class="tile"><small>Recuerdo medio hoy</small><b class="${retClass(avg)}">${pct(avg)}</b><span>estimado</span></div>
    <div class="tile"><small>Recordados (30 días)</small><b>${recent.recall != null ? pct(recent.recall) : '–'}</b><span>${recent.reviews} repasos</span></div>
    <div class="tile"><small>Atrasados</small><b class="${late ? 'low' : ''}">${late}</b><span>${late ? 'repásalos primero' : 'al día 👏'}</span></div></div>`;
  // previsión 14 días
  const vals = Array.from({ length: 14 }, (_, i) => (ui.agenda.byDay.get(SR.toDay(today) + i) || []).length);
  const mx = Math.max(1, ...vals);
  h += `<div class="card"><b class="ct">Tareas de las próximas 2 semanas</b><div class="fcast">${vals.map((v, i) => { const d = SR.addDays(today, i); return `<div class="fc" data-tip="${esc(cap1(dlong(d)))}: ${v} tarea${v === 1 ? '' : 's'}${i === 0 ? ' (con las atrasadas)' : ''}"><b>${v || ''}</b><span><i style="height:${v ? Math.max(6, v / mx * 100) : 0}%"></i></span><small>${i === 0 ? 'hoy' : DSHORT[SR.weekday(SR.toDay(d))]}</small></div>`; }).join('')}</div><p class="tipline" aria-live="polite">Vueltas y repasos del plan.</p></div>`;
  for (const s of state.subjects) {
    const rows = st.filter(o => o.t.subjectId === s.id);
    if (!rows.length) continue;
    const av = rows.reduce((a, o) => a + o.x.R, 0) / rows.length;
    h += `<div class="card subjmem" style="--c:${esc(s.color)}"><div class="smh"><b>${esc(s.name)}</b><span class="rchip ${retClass(av)}">${pct(av)}</span></div>
      <p class="mut small">Recuerdo medio estimado de ${rows.length} tema${rows.length === 1 ? '' : 's'} estudiado${rows.length === 1 ? '' : 's'}: últimos 30 días y los 14 siguientes si no repasas.</p>
      ${subjectChart(s, rows)}
      <div class="rlist">${rows.sort((p, q) => p.x.R - q.x.R).slice(0, 6).map(o => `<button class="rrow" data-act="topic" data-id="${o.t.id}"><span class="rl"><span>${esc(o.t.name)}</span><small>${o.x.due <= T ? 'toca repasar' : `repaso ${rel(o.x.dueDate)}`}</small></span><span class="rbar"><i class="${retClass(o.x.R)}" style="width:${Math.round(o.x.R * 100)}%"></i></span><b class="rv">${pct(o.x.R)}</b></button>`).join('')}</div></div>`;
  }
  h += evidenceBox();
  return h;
}

function subjectChart(s, rows) {
  const T = SR.toDay(today), a = T - 30, b = T + 14;
  const series = [];
  for (let d = a; d <= b; d++) {
    let sum = 0, n = 0;
    for (const o of rows) { const v = SR.retentionAt(o.x.st, d); if (v == null) continue; sum += v; n++; }
    series.push(n ? sum / n : null);
  }
  const ex = S.activeExams(state).filter(e => e.subjectId === s.id && e.date >= today).sort((p, q) => p.date.localeCompare(q.date))[0];
  return lineChart(series, a, T, { color: s.color, exam: ex ? SR.toDay(ex.date) : null, label: s.name });
}

function evidenceBox() {
  return `<details class="card evid"><summary>¿Cómo calcula la app cuándo repasar?</summary>
    <p><b>Lo que está bien demostrado:</b> repartir el estudio en el tiempo (práctica espaciada) y recuperar de memoria (autoevaluarse) mejoran el recuerdo a largo plazo frente a estudiar todo seguido o releer. Así lo concluyen la revisión de Dunlosky y colaboradores (2013) y el metaanálisis de Cepeda y colaboradores (2006). La curva del olvido se remonta a Ebbinghaus (1885).</p>
    <p><b>El modelo que usa la app:</b> la curva de potencia de FSRS v4, un programador de código abierto: R = 1 / (1 + t / 9S). Aquí t son los días desde la última sesión y S la «estabilidad», los días que tardas en bajar al 90 %. Te toca repasar cuando R baja a tu objetivo (${pct(target())}).</p>
    <p><b>Lo que es una aproximación:</b> la estabilidad inicial y cuánto crece con cada valoración son reglas sencillas, parecidas a las de Anki o SM-2, no los parámetros optimizados de FSRS. No están calibradas con tus datos y puedes cambiarlas en Ajustes. Úsalas para decidir cuándo repasar, no como un porcentaje exacto de lo que recuerdas.</p></details>`;
}

/* --- horas de estudio (calendario de calor) --- */
function heatLevel(min) {
  if (!min) return 0;
  const [a, b, c] = state.settings.heat;
  const h = min / 60;
  return h >= c ? 4 : h >= b ? 3 : h >= a ? 2 : 1;
}
function heatLegend() {
  const [a, b, c] = state.settings.heat;
  const lab = ['0', `< ${num(a, 1)} h`, `${num(a, 1)}–${num(b, 1)} h`, `${num(b, 1)}–${num(c, 1)} h`, `≥ ${num(c, 1)} h`];
  return `<div class="hlegend">${lab.map((l, i) => `<span><i class="hc l${i}"></i>${l}</span>`).join('')}</div>`;
}
function heatStats(mins, from, to) {
  let total = 0, days = 0, best = 0;
  for (const [d, m] of mins) if (d >= from && d <= to) { total += m; days++; best = Math.max(best, m); }
  return { total, days, best, avg: days ? total / days : 0 };
}
function heatMonth(mins, y, m) {
  const first = `${y}-${String(m + 1).padStart(2, '0')}-01`;
  const f = SR.toDay(first), start = f - SR.weekday(f);
  let cells = '';
  for (let i = 0; i < 42; i++) {
    const d = SR.fromDay(start + i), out = parts(d)[1] !== m + 1;
    if (i >= 35 && out) break;
    const v = out ? 0 : mins.get(d) || 0;
    cells += out ? '<span class="hd out"></span>' : `<span class="hd l${heatLevel(v)}${d === today ? ' now' : ''}" data-tip="${esc(dmed(d))}: ${v ? fmtMin(v) : 'sin estudio'}"><span>${parts(d)[2]}</span>${v ? `<small>${num(v / 60, 1)}</small>` : ''}</span>`;
  }
  return `<div class="mhead">${DSHORT.map(d => `<span>${d}</span>`).join('')}</div><div class="hmonth">${cells}</div>`;
}
function heatYear(mins, y) {
  let h = '<div class="hyear">';
  for (let m = 0; m < 12; m++) {
    const f = SR.toDay(`${y}-${String(m + 1).padStart(2, '0')}-01`), start = f - SR.weekday(f);
    let cells = '', tot = 0;
    for (let i = 0; i < 42; i++) {
      const d = SR.fromDay(start + i), out = parts(d)[1] !== m + 1;
      if (i >= 35 && out) break;
      const v = out ? 0 : mins.get(d) || 0; tot += v;
      cells += out ? '<i class="out"></i>' : `<i class="hc l${heatLevel(v)}${d === today ? ' now' : ''}" data-tip="${esc(dmed(d))}: ${v ? fmtMin(v) : 'sin estudio'}"></i>`;
    }
    h += `<button class="ymon" data-act="heat-month" data-y="${y}" data-m="${m}"><b>${cap1(MSHORT[m])}</b><small>${tot ? fmtH(tot, 0) : ''}</small><span class="ygrid">${cells}</span></button>`;
  }
  return h + '</div>';
}
function heatLife(mins) {
  const dates = [...mins.keys()].sort();
  const y0 = dates.length ? parts(dates[0])[0] : parts(today)[0], y1 = parts(today)[0];
  let h = '';
  for (let y = y1; y >= y0; y--) {
    const f = SR.toDay(`${y}-01-01`), start = f - SR.weekday(f), end = SR.toDay(`${y}-12-31`);
    let cols = '', tot = 0;
    for (let w = start; w <= end; w += 7) {
      let col = '';
      for (let k = 0; k < 7; k++) {
        const dd = w + k, d = SR.fromDay(dd);
        if (dd < f || dd > end) { col += '<i class="out"></i>'; continue; }
        const v = mins.get(d) || 0; tot += v;
        col += `<i class="hc l${heatLevel(v)}${d === today ? ' now' : ''}" data-tip="${esc(dmed(d))} ${y}: ${v ? fmtMin(v) : 'sin estudio'}"></i>`;
      }
      cols += `<span>${col}</span>`;
    }
    h += `<div class="lyear"><div class="lyh"><b>${y}</b><small>${fmtH(tot, 0)}</small></div><div class="lgrid">${cols}</div></div>`;
  }
  return h;
}
function hoursSection() {
  const mins = S.minutesByDay(state);
  const [y0, m0] = parts(today);
  const seg = `<div class="seg" role="group">${[['mes', 'Mes'], ['año', 'Año'], ['siempre', 'Siempre']].map(([k, l]) => `<button data-act="heat" data-v="${k}" aria-pressed="${ui.heat === k}">${l}</button>`).join('')}</div>`;
  let title = '', body = '', from = '0000', to = '9999';
  if (ui.heat === 'mes') {
    const mi = (m0 - 1) + ui.heatOffset, y = y0 + Math.floor(mi / 12), m = ((mi % 12) + 12) % 12;
    title = `${cap1(MONTHS[m])} ${y}`; from = `${y}-${String(m + 1).padStart(2, '0')}-01`; to = `${y}-${String(m + 1).padStart(2, '0')}-31`;
    body = heatMonth(mins, y, m);
  } else if (ui.heat === 'año') {
    const y = y0 + ui.heatOffset; title = String(y); from = `${y}-01-01`; to = `${y}-12-31`; body = heatYear(mins, y);
  } else { title = 'Desde el principio'; body = heatLife(mins); }
  const st = heatStats(mins, from, to);
  const nav = ui.heat !== 'siempre' ? `<span class="row-gap"><button class="icon-btn" data-act="heat-nav" data-d="-1" aria-label="Anterior">${chev(-1)}</button><button class="icon-btn" data-act="heat-nav" data-d="1" aria-label="Siguiente">${chev(1)}</button></span>` : '';
  return `<div style="margin-top:14px">${seg}</div>
    <div class="card heat"><div class="hhead"><b>${title}</b>${nav}</div>
    <div class="stats"><span><b>${fmtH(st.total, st.total >= 600 ? 0 : 1)}</b>en total</span><span><b>${st.days}</b>días</span><span><b>${fmtH(st.avg, 1)}</b>media/día</span><span><b>${S.activityStreak(state, today)}</b>racha</span></div>
    ${body}${heatLegend()}<p class="tipline" aria-live="polite"></p></div>
    <p class="hint">Cuenta el tiempo que apuntas al registrar sesiones o con el temporizador (es opcional: los repasos no dependen de él). Los umbrales de color se cambian en Ajustes.</p>`;
}

/* --- números --- */
function statsRange() {
  const T = SR.toDay(today), o = ui.statsOffset;
  const [y0, m0] = parts(today);
  if (ui.stats === 'semana') { const a = T - SR.weekday(T) + o * 7; return { from: SR.fromDay(a), to: SR.fromDay(a + 6), title: o === 0 ? 'Esta semana' : `${dshort(SR.fromDay(a))} – ${dshort(SR.fromDay(a + 6))}` }; }
  if (ui.stats === 'mes') {
    const mi = m0 - 1 + o, y = y0 + Math.floor(mi / 12), m = ((mi % 12) + 12) % 12;
    const from = `${y}-${String(m + 1).padStart(2, '0')}-01`;
    const to = SR.fromDay(SR.toDay(m === 11 ? `${y + 1}-01-01` : `${y}-${String(m + 2).padStart(2, '0')}-01`) - 1);
    return { from, to, title: `${cap1(MONTHS[m])} ${y}` };
  }
  if (ui.stats === 'año') { const y = y0 + o; return { from: `${y}-01-01`, to: `${y}-12-31`, title: String(y) }; }
  return { from: '0000-01-01', to: '9999-12-31', title: 'Desde el principio' };
}
function hbars(rows, { max = null } = {}) {
  max = max || Math.max(1, ...rows.map(r => r.v));
  return `<div class="hbars">${rows.map(r => `<div class="hb" data-tip="${esc(r.tip || `${r.label}: ${fmtMin(r.v)}`)}"><span class="hbl">${r.dot ? `<i class="swatch" style="background:${esc(r.dot)}"></i>` : ''}${esc(r.label)}</span><span class="hbt"><i style="width:${Math.max(1.5, r.v / max * 100)}%;background:${esc(r.dot || 'var(--acc)')}"></i></span><b class="hbv">${r.text ?? fmtH(r.v, 1)}</b></div>`).join('')}</div>`;
}
function statsSection() {
  const rg = statsRange();
  const st = S.statsFor(state, rg.from, rg.to);
  const seg = `<div class="seg" role="group">${[['semana', 'Semana'], ['mes', 'Mes'], ['año', 'Año'], ['todo', 'Todo']].map(([k, l]) => `<button data-act="stats" data-v="${k}" aria-pressed="${ui.stats === k}">${l}</button>`).join('')}</div>`;
  const nav = ui.stats !== 'todo' ? `<span class="row-gap"><button class="icon-btn" data-act="stats-nav" data-d="-1" aria-label="Anterior">${chev(-1)}</button><button class="icon-btn" data-act="stats-nav" data-d="1" aria-label="Siguiente"${ui.statsOffset >= 0 ? ' disabled' : ''}>${chev(1)}</button></span>` : '';
  let h = `<div style="margin-top:14px">${seg}</div><div class="hhead" style="margin:12px 4px 0"><b style="font-size:20px">${rg.title}</b>${nav}</div>`;
  if (!st.sessions) return h + `<div class="card empty"><b>Sin registros en este periodo</b><p>Las estadísticas salen de lo que registras: estudios, repasos y tiempo.</p></div>`;
  h += `<div class="tiles">
    <div class="tile"><small>Repasos</small><b>${st.reviews}</b><span>${st.learns} tema${st.learns === 1 ? '' : 's'} estudiado${st.learns === 1 ? '' : 's'}</span></div>
    <div class="tile"><small>Recordados</small><b>${st.recall != null ? pct(st.recall) : '–'}</b><span>repasos sin «no lo recordaba»</span></div>
    <div class="tile"><small>Horas</small><b>${fmtH(st.total, st.total >= 600 ? 0 : 1)}</b><span>${st.days} día${st.days === 1 ? '' : 's'} con tiempo</span></div>
    <div class="tile"><small>Racha</small><b>${S.activityStreak(state, today)}</b><span>días seguidos</span></div></div>`;
  if (st.reviews) h += `<div class="card"><b class="ct">Cómo te fueron los repasos</b>${hbars([4, 3, 2, 1].map(k => ({ label: `${RATE_EMOJI[k]} ${SR.REVIEW_LABEL[k]}`, v: st.ratings[k], text: String(st.ratings[k]), dot: { 1: '#ff5f57', 2: '#ff9f0a', 3: '#30c15b', 4: '#3a8bff' }[k], tip: `${SR.REVIEW_LABEL[k]}: ${st.ratings[k]} (${Math.round(st.ratings[k] / st.reviews * 100)} %)` })))}<p class="tipline" aria-live="polite">Si casi todo es «Fácil», puedes subir el crecimiento en Ajustes; si olvidas mucho, subir la retención objetivo.</p></div>`;
  if (st.total) {
    h += `<div class="card"><b class="ct">Horas por asignatura</b>${hbars(st.bySubject.map(r => { const sj = subjOf(r.subjectId); return { label: sj.name, v: r.minutes, dot: sj.color, tip: `${sj.name}: ${fmtMin(r.minutes)} (${Math.round(r.minutes / st.total * 100)} %)` }; }))}<p class="tipline" aria-live="polite"></p></div>`;
    const wmax = Math.max(1, ...st.byWeekday);
    h += `<div class="card"><b class="ct">Por día de la semana</b><div class="cols">${st.byWeekday.map((m, i) => `<div class="col" data-tip="${cap1(DAYS[i])}: ${fmtMin(m)} en total"><b>${m ? num(m / 60, m >= 600 ? 0 : 1) : ''}</b><span><i style="height:${m ? Math.max(3, m / wmax * 100) : 0}%"></i></span><small>${DSHORT[i]}</small></div>`).join('')}</div><p class="tipline" aria-live="polite">Horas totales de cada día de la semana.</p></div>`;
  }
  return h;
}

/* --- jardín: una planta por asignatura --- */
function plantData(s) {
  const ts = S.topicsOfSubject(state, s.id);
  const xs = ts.map(t => ui.sched.get(t.id)).filter(x => x?.st);
  const T = SR.toDay(today);
  // crece con los temas aprendidos y lo bien que los recuerdas
  const frac = ts.length ? xs.reduce((a, x) => a + x.R, 0) / ts.length : 0;
  const worst = xs.length ? Math.max(0, ...xs.map(x => T - x.due)) : null;
  const thirst = !xs.length ? 'seed' : worst >= 3 ? 'wilted' : worst >= 1 ? 'thirsty' : 'fresh';
  const due = xs.filter(x => x.due <= T).length;
  return { frac, thirst, due, sp: G.speciesOf(s.id), stage: G.stageOf(frac) };
}
function gardenSection() {
  if (!state.subjects.length) return `<div class="card empty" style="margin-top:14px"><b>Aún no hay plantas</b><p>Cada asignatura es una planta.</p></div>`;
  let h = `<p class="mut" style="font-size:15px;margin:14px 4px 0">Cada asignatura es una planta. Crece con los temas que aprendes y con lo bien que los recuerdas, y se mustia si dejas repasos atrasados. Se riega repasando 💧.</p><div class="garden">`;
  for (const s of state.subjects) {
    const d = plantData(s);
    h += `<button class="pot ${d.thirst}" data-act="open-subject" data-id="${s.id}" style="--c:${esc(s.color)}">${G.plantSVG({ species: d.sp.k, stage: d.stage, state: d.thirst, pot: s.color, size: 96, label: `${s.name}: ${d.sp.name}, ${G.STAGES[d.stage]}` })}
      <b>${esc(s.name)}</b><small>${G.STAGES[d.stage]} · ${pct(d.frac)}</small><small class="th">${d.thirst === 'wilted' ? 'Mustia 🥀' : d.thirst === 'thirsty' ? `Tiene sed · ${d.due} por repasar` : d.thirst === 'seed' ? 'Sin estudiar aún' : 'Bien regada 💧'}</small></button>`;
  }
  return h + `</div><p class="hint">La etapa es el recuerdo medio estimado de todos sus temas (los no estudiados cuentan como 0).</p>`;
}

/* ------------------------------------------------------------ gráficos */
function lineChart(series, a, T, { color, exam, label, marks = [], due = null }) {
  const W = 320, H = 140, L = 32, Rr = 8, top = 10, bot = 22;
  const n = series.length;
  const x = i => L + (i / Math.max(1, n - 1)) * (W - L - Rr);
  const y = v => top + (1 - v) * (H - top - bot);
  const path = (from, to) => {
    let d = '', pen = false;
    for (let i = from; i <= to; i++) { const v = series[i]; if (v == null) { pen = false; continue; } d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`; pen = true; }
    return d;
  };
  const area = (from, to) => { const p = path(from, to); if (!p) return ''; let i0 = from; while (i0 <= to && series[i0] == null) i0++; return `${p}L${x(to).toFixed(1)},${y(0)}L${x(i0).toFixed(1)},${y(0)}Z`; };
  const ti = Math.max(0, Math.min(n - 1, T - a));
  const ticks = [0, ti, n - 1].filter((v, i, arr) => arr.indexOf(v) === i);
  const ex = exam != null && exam - a >= 0 && exam - a < n ? exam - a : null;
  const du = due != null && due - a >= 0 && due - a < n ? due - a : null;
  const data = series.map(v => (v == null ? '' : Math.round(v * 100))).join(',');
  const gid = 'g' + Math.random().toString(36).slice(2, 7);
  return `<div class="chart" data-a="${a}" data-n="${n}" data-l="${L}" data-r="${Rr}" data-w="${W}" data-h="${H}" data-series="${data}" data-label="${esc(label)}">
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Curva del olvido de ${esc(label)}">
      <defs><linearGradient id="${gid}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${esc(color)}" stop-opacity=".32"/><stop offset="1" stop-color="${esc(color)}" stop-opacity="0"/></linearGradient></defs>
      ${[0, 0.5, 1].map(v => `<line x1="${L}" x2="${W - Rr}" y1="${y(v)}" y2="${y(v)}" class="grid"/><text x="${L - 5}" y="${y(v) + 3.5}" class="axis" text-anchor="end">${v * 100}%</text>`).join('')}
      <line x1="${L}" x2="${W - Rr}" y1="${y(target())}" y2="${y(target())}" class="thr"/>
      <path d="${area(0, ti)}" fill="url(#${gid})"/>
      <line x1="${x(ti)}" x2="${x(ti)}" y1="${top}" y2="${H - bot}" class="today"/>
      ${ex != null ? `<line x1="${x(ex)}" x2="${x(ex)}" y1="${top}" y2="${H - bot}" class="examl" style="stroke:${esc(color)}"/><text x="${x(ex)}" y="${top - 2}" class="axis" text-anchor="middle">examen</text>` : ''}
      <path d="${path(0, ti)}" class="ln" style="stroke:${esc(color)}"/>
      <path d="${path(ti, n - 1)}" class="ln proj" style="stroke:${esc(color)}"/>
      ${du != null && series[du] != null ? `<circle cx="${x(du)}" cy="${y(series[du])}" r="5" class="duemk" style="stroke:${esc(color)}"/>` : ''}
      ${marks.map(m => (m - a >= 0 && m - a < n ? `<circle cx="${x(m - a)}" cy="${y(1)}" r="4" class="mk" style="fill:${esc(color)}"/>` : '')).join('')}
      ${ticks.map(i => `<text x="${x(i)}" y="${H - 6}" class="axis" text-anchor="${i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'}">${i === ti ? 'hoy' : dshort(SR.fromDay(a + i))}</text>`).join('')}
      <g class="cross" visibility="hidden"><line y1="${top}" y2="${H - bot}"/><circle r="4.5" style="fill:${esc(color)}"/></g>
    </svg><p class="tipline"> </p></div>`;
}

function onChartPointer(ev) {
  const tipEl = ev.target.closest?.('[data-tip]');
  if (tipEl) { const box = tipEl.closest('.card'); const tl = box?.querySelector('.tipline'); if (tl) tl.textContent = tipEl.dataset.tip; }
  const c = ev.target.closest?.('.chart');
  if (!c) return;
  const svg = c.querySelector('svg'), rect = svg.getBoundingClientRect();
  const W = Number(c.dataset.w), H = Number(c.dataset.h), L = Number(c.dataset.l), Rr = Number(c.dataset.r), n = Number(c.dataset.n), a = Number(c.dataset.a);
  const px = (ev.clientX - rect.left) / rect.width * W;
  const i = Math.max(0, Math.min(n - 1, Math.round((px - L) / (W - L - Rr) * (n - 1))));
  const v = c.dataset.series.split(',')[i];
  const g = c.querySelector('.cross'), tl = c.querySelector('.tipline');
  if (v === '' || v == null) { g.setAttribute('visibility', 'hidden'); tl.textContent = `${dmed(SR.fromDay(a + i))}: sin estudiar aún`; return; }
  const x = L + i / Math.max(1, n - 1) * (W - L - Rr), y = 10 + (1 - Number(v) / 100) * (H - 10 - 22);
  g.setAttribute('visibility', 'visible');
  g.querySelector('line').setAttribute('x1', x); g.querySelector('line').setAttribute('x2', x);
  g.querySelector('circle').setAttribute('cx', x); g.querySelector('circle').setAttribute('cy', y);
  const d = a + i;
  tl.textContent = `${dmed(SR.fromDay(d))}${d > SR.toDay(today) ? ' (si no repasas)' : ''}: ${v} % estimado`;
}

/* ------------------------------------------------------------- AJUSTES */
function viewAjustes() {
  setTop('Ajustes');
  const st = state.settings, c = st.srs;
  const stepRow = (label, k, d, val) => `<div class="row"><span class="rl">${label}</span><div class="stepper"><button data-act="set-step" data-k="${k}" data-d="-${d}" aria-label="menos">−</button><b>${val}</b><button data-act="set-step" data-k="${k}" data-d="${d}" aria-label="más">+</button></div></div>`;
  const prev = SR.previewIntervals(c), prevHard = SR.previewIntervals(c, { learn: 2, ratings: [2, 2, 2, 2, 2] });
  let h = `<h1 class="lt">Ajustes</h1><p class="lsub">Tus repasos, a tu manera</p>`;
  h += `<div class="list"><button class="row" data-act="go-perfil"><span class="rl">Perfil de estudiante<small>${St.SPEEDS.find(x => x[0] === state.profile.speed)[1]} · repasos: ${St.REVIEWS.find(x => x[0] === state.profile.reviews)[1].toLowerCase()} · ${state.profile.likes.length} técnicas que te gustan</small></span>${chev(1)}</button></div>`;
  h += `<h2 class="sh">Cómo se programan los repasos</h2><div class="seg big" role="group"><button data-act="srs-mode" data-v="curva" aria-pressed="${c.mode === 'curva'}">Curva del olvido</button><button data-act="srs-mode" data-v="pasos" aria-pressed="${c.mode === 'pasos'}">Intervalos fijos</button></div>`;
  if (c.mode === 'curva') {
    h += `<div class="list">${stepRow(`Repasar cuando el recuerdo baje al<small>Más alto = repasos más frecuentes y más seguros</small>`, 'srs.target', 0.05, pct(c.target))}</div>
      <p class="hint">Se adapta a cada tema: cuanto mejor lo recuerdas, más se espacian los repasos. Además lo mueven la prioridad de cada tema y la <b>nota objetivo</b> de la asignatura: con un 7 no cambia, con un 9 sube 3 puntos, con un 5 baja 3.</p>`;
  } else {
    h += `<div class="card"><label class="field" style="margin-top:0"><span>Días entre repasos (separados por comas)</span><input class="inp" data-srs-steps value="${esc(c.steps.join(', '))}" inputmode="text"></label>
      <p class="mut small" style="margin-top:8px">Al estudiar un tema empiezas en el primero. En cada repaso: <b>Bien</b> → siguiente · <b>Fácil</b> → te saltas uno · <b>Me costó</b> → repites el mismo · <b>No lo recordaba</b> → vuelves al primero. Al llegar al último, se repite.</p></div>`;
  }
  h += `<div class="card preview"><b class="ct">Así quedaría un tema de dificultad media</b>
    <p class="pv"><span>Si todo va <b>bien</b></span>${prev.map(n => `<i>${n} d</i>`).join('<em>→</em>')}</p>
    <p class="pv"><span>Si siempre <b>te cuesta</b></span>${prevHard.map(n => `<i>${n} d</i>`).join('<em>→</em>')}</p></div>`;
  h += `<div class="list"><div class="row"><span class="rl">Ajustar al examen<small>Si un repaso cae el día del examen o después, se adelanta a los días previos</small></span><label class="switch"><input type="checkbox" data-srs-bool="examGuard" ${c.examGuard ? 'checked' : ''}><i></i></label></div>
    ${c.examGuard ? stepRow(`Repartirlos en los últimos<small>Para que no caigan todos la víspera</small>`, 'srs.examWindow', 1, `${c.examWindow} día${c.examWindow === 1 ? '' : 's'}`) : ''}
    ${stepRow('Intervalo máximo', 'srs.maxDays', 30, `${c.maxDays} días`)}</div>`;
  if (c.mode === 'curva') {
    const nf = (k, v, step = 0.1) => `<input class="inp mini" inputmode="decimal" data-srs-num="${k}" value="${String(v).replace('.', ',')}" step="${step}">`;
    h += `<details class="card adv"><summary>Ajustes avanzados de la curva</summary>
      <p class="mut small">Son reglas sencillas, no valores científicos exactos: cámbialas si ves que repasas demasiado (o demasiado poco).</p>
      <b class="ct">Estabilidad al estudiar (días hasta bajar al 90 %)</b>
      <div class="agrid">${SR.RATINGS.map(k => `<label><span>${RATE_EMOJI[k]} ${SR.LEARN_LABEL[k]}</span>${nf('s0.' + k, c.s0[k])}</label>`).join('')}</div>
      <b class="ct">Dificultad del tema (multiplica la estabilidad)</b>
      <div class="agrid">${SR.DIFFS.map(k => `<label><span>${SR.DIFF_LABEL[k]}</span>${nf('diff.' + k, c.diff[k])}</label>`).join('')}</div>
      <b class="ct">Al repasar, la estabilidad se multiplica por</b>
      <div class="agrid"><label><span>${RATE_EMOJI[1]} No lo recordaba</span>${nf('lapse', c.lapse)}</label>${[2, 3, 4].map(k => `<label><span>${RATE_EMOJI[k]} ${SR.REVIEW_LABEL[k]}</span>${nf('grow.' + k, c.grow[k])}</label>`).join('')}</div>
      <p class="mut small">Repasar cuando ya se te había olvidado algo (sin olvidarlo del todo) multiplica algo más; repasar muy pronto, algo menos.</p>
      <div class="actions"><button class="btn sec wide" data-act="srs-reset">Restablecer valores</button></div></details>`;
  }
  const L = state.settings.load;
  h += `<h2 class="sh">Tu semana</h2><div class="list">
    ${stepRow('Tareas que te caben al día<small>Vueltas o repasos de un tema. El plan no pone más</small>', 'load.perDay', 1, `${L.perDay}`)}
    ${stepRow('Menos tareas con muchas clases<small>Desde estas horas de clase, cada 2 h más cabe una tarea menos</small>', 'load.heavyFrom', 1, `${L.heavyFrom} h`)}</div>
    <div class="card"><b class="ct">Días que no estudias</b><div class="chips">${DAYS.map((d, i) => `<button class="schip" data-act="off-day" data-v="${i}" aria-pressed="${L.offDays.includes(i)}">${cap1(d.slice(0, 3))}</button>`).join('')}</div><p class="mut small">Esos días el plan no pone vueltas ni repasos (los días de repaso antes de un examen sí cuentan).</p></div>
    <h2 class="sh">Curso y vacaciones</h2><div class="card"><div class="two"><label class="field" style="margin-top:0"><span>Empiezan las clases</span><input class="inp" type="date" data-term="start" value="${esc(state.term.start || '')}"></label><label class="field" style="margin-top:0"><span>Acaban</span><input class="inp" type="date" data-term="end" value="${esc(state.term.end || '')}"></label></div>
    <p class="mut small">Con esto y el horario de cada asignatura (pestaña Clases) sé qué días tienes clase y cuántas horas.</p></div>
    ${state.holidays.length ? `<div class="list">${state.holidays.map(v => `<div class="row"><span class="rl"><b>🌴 ${esc(v.name)}</b><small>${v.to !== v.from ? `del ${dmed(v.from)} al ${dmed(v.to)}` : dmed(v.from)}</small></span><button class="gx" data-act="hol-del" data-id="${v.id}" aria-label="Quitar">×</button></div>`).join('')}</div>` : ''}
    <div class="card"><b class="ct">Añadir vacaciones o días sin clase</b><div class="two"><label class="field" style="margin-top:0"><span>Desde</span><input class="inp" type="date" id="holFrom"></label><label class="field" style="margin-top:0"><span>Hasta</span><input class="inp" type="date" id="holTo"></label></div>
    <div class="addrow"><input class="inp" id="holName" placeholder="Navidad, Semana Santa, puente…" maxlength="40"><button class="btn small" data-act="hol-add">Añadir</button></div></div>`;
  h += `<h2 class="sh">Pomodoro</h2><div class="list">
    ${stepRow('Concentración', 'pomo.work', 5, `${st.pomo.work} min`)}
    ${stepRow('Descanso', 'pomo.brk', 1, `${st.pomo.brk} min`)}
    ${stepRow('Descanso largo', 'pomo.long', 5, `${st.pomo.long} min`)}
    ${stepRow('Descanso largo cada', 'pomo.every', 1, `${st.pomo.every} pomodoros`)}</div>`;
  h += `<h2 class="sh">Calendario de horas</h2><div class="list">
    ${stepRow('Intensidad 2 desde', 'heat.0', 0.5, `${num(st.heat[0], 1)} h`)}
    ${stepRow('Intensidad 3 desde', 'heat.1', 0.5, `${num(st.heat[1], 1)} h`)}
    ${stepRow('Intensidad 4 desde', 'heat.2', 0.5, `${num(st.heat[2], 1)} h`)}</div>`;
  h += `<h2 class="sh">Tus datos</h2><div class="list">
    <button class="row" data-act="export"><span class="rl">Guardar copia en Archivos<small>Un archivo con todos tus datos</small></span>${chev(1)}</button>
    <label class="row" style="cursor:pointer"><span class="rl">Restaurar copia<small>Sustituye los datos de este dispositivo</small></span><input type="file" accept="application/json,.json" data-act="import" hidden>${chev(1)}</label>
    ${S.hasLegacyCopy() ? `<button class="row" data-act="export-legacy"><span class="rl">Copia de la versión anterior<small>Tus datos tal como estaban antes de esta versión</small></span>${chev(1)}</button>` : ''}
    <button class="row danger" data-act="reset-ask"><span class="rl">Empezar de cero<small>Borra asignaturas, temas, historial y notas</small></span>${chev(1)}</button></div>
    <p class="hint">Todo se guarda solo en este iPhone. Haz una copia de vez en cuando.</p>`;
  h += evidenceBox();
  h += `<p class="ver">Academia ${VERSION}</p>`;
  return h;
}

function setStep(k, d) {
  const st = state.settings;
  if (k.startsWith('pomo.')) {
    const f = k.slice(5), lim = { work: [5, 90], brk: [1, 30], long: [5, 60], every: [2, 8] }[f];
    st.pomo[f] = Math.max(lim[0], Math.min(lim[1], st.pomo[f] + d)); S.save(state); render(); return;
  }
  if (k.startsWith('heat.')) {
    const i = Number(k.slice(5)), h = st.heat.slice();
    h[i] = Math.max(0.5, Math.min(16, h[i] + d));
    for (let j = 1; j < 3; j++) if (h[j] <= h[j - 1]) { if (j > i) h[j] = h[j - 1] + 0.5; else h[j - 1] = Math.max(0.5, h[j] - 0.5); }
    st.heat = h; S.save(state); render(); return;
  }
  if (k.startsWith('load.')) {
    const f = k.slice(5), L = st.load;
    if (f === 'perDay') L.perDay = Math.max(1, Math.min(12, L.perDay + d));
    if (f === 'heavyFrom') L.heavyFrom = Math.max(1, Math.min(10, L.heavyFrom + d));
    return commit('Plan recalculado');
  }
  if (k.startsWith('srs.')) {
    const f = k.slice(4), c = st.srs;
    if (f === 'target') c.target = Math.round(Math.max(0.7, Math.min(0.95, c.target + d)) * 100) / 100;
    if (f === 'examWindow') c.examWindow = Math.max(1, Math.min(14, c.examWindow + d));
    if (f === 'maxDays') c.maxDays = Math.max(30, Math.min(720, c.maxDays + d));
    st.srs = SR.normalizeSrs(c);
    return commit('Repasos recalculados');
  }
}

/* ------------------------------------------------- PERFIL Y CÓMO ESTUDIAR */
function comboSteps(keys) {
  return `<div class="combo">${keys.map((k, i) => { const a = St.ACT[k]; return `<span class="cstep"><i>${i + 1}</i>${a.e} ${esc(a.name)}</span>`; }).join('<em aria-hidden="true">›</em>')}</div>`;
}
const impMark = t => (t.importance === 'alta' ? '<i class="imp" title="Prioridad alta" aria-label="Prioridad alta">★</i>' : '');

function viewPerfil() {
  const first = !state.profile.done;
  setTop('Perfil de estudiante', { back: !first });
  const p = ui.prof || (ui.prof = { ...St.normalizeProfile(state.profile), likes: [...state.profile.likes] });
  const seg = (k, opts) => `<div class="seg big" role="group">${opts.map(([v, l]) => `<button data-act="pf-set" data-k="${k}" data-v="${v}" aria-pressed="${p[k] === v}">${l}</button>`).join('')}</div>`;
  let h = `<header class="hero"><p class="eyebrow">${first ? 'Antes de empezar' : 'Tu forma de estudiar'}</p><h1 class="lt">Tu perfil de estudiante</h1>
    <p class="lsub" style="margin:6px 0 0">Con esto ajusto tus repasos y te propongo cómo estudiar cada asignatura. Es un punto de partida: después mandan tus valoraciones, y lo puedes cambiar cuando quieras.</p></header>`;
  h += `<div class="card pq"><b class="ct">¿A qué velocidad sientes que aprendes?</b>${seg('speed', St.SPEEDS)}<p class="mut small">Cambia cuánto aguanta un tema recién estudiado (×${num(St.PROFILE_PACE[p.speed], 2)}), y con eso cuándo llegan los primeros repasos.</p></div>`;
  h += `<div class="card pq"><b class="ct">¿Necesitas muchos repasos o pocos?</b>${seg('reviews', St.REVIEWS)}<p class="mut small">Te avisaré cuando tu recuerdo estimado baje al ${pct(St.PROFILE_TARGET[p.reviews])}. Más alto = más repasos.</p></div>`;
  h += `<div class="card pq"><b class="ct">¿Te gusta estudiar por vueltas?</b>${seg('vueltas', St.VUELTAS_PREF)}<p class="mut small">Por vueltas: una pasada por todos los temas (leer), luego otra (esquemas)… Si no, tema a tema. Se elige en cada asignatura y tú decides qué es una vuelta.</p></div>`;
  h += `<div class="card pq"><b class="ct">¿Qué te gusta hacer al estudiar?</b><p class="mut small">Marca todo lo que quieras. Te enseño también cuánto respaldo tiene cada técnica.</p>
    <div class="actgrid">${St.ACTIVITIES.map(a => { const on = p.likes.includes(a.k); return `<button class="actchip${on ? ' on' : ''}" data-act="pf-like" data-v="${a.k}" aria-pressed="${on}"><span class="ae">${a.e}</span><b>${esc(a.name)}</b><i class="ev ev-${a.ev}">${St.EV_LABEL[a.ev]}</i><small>${esc(a.note)}</small></button>`; }).join('')}</div></div>`;
  h += `<h2 class="sh">Tu combinación recomendada</h2>`;
  const whys = new Set();
  for (const [k, l, d] of St.KINDS) { const r = St.recommend(p, k); r.why.forEach(w => whys.add(w)); h += `<div class="card"><b class="ct">Asignatura ${l.toLowerCase()} <small class="mut">· ${d.toLowerCase()}</small></b>${comboSteps(r.steps)}</div>`; }
  h += `<div class="card evid-mini"><p><b>Por qué esta mezcla:</b> lo que más ayuda a recordar a largo plazo es sacar la información de memoria (tests, flashcards, ejercicios) y repasarla espaciada. Leer y subrayar sirven para entrar en el tema, pero por sí solos rinden poco (Dunlosky y colaboradores, 2013). Por eso siempre incluyo un paso de recordar sin mirar.</p>${whys.size ? `<ul class="why">${[...whys].map(w => `<li>${esc(w)}</li>`).join('')}</ul>` : ''}</div>`;
  h += `<div class="actions"><button class="btn wide" data-act="pf-save">${first ? 'Guardar y seguir' : 'Guardar perfil'}</button></div>
    <p class="hint center">${first ? 'Después crearás tu primera asignatura y podrás cambiar su combinación.' : 'Las asignaturas en las que aún no has marcado ningún paso tomarán la combinación nueva.'}</p>`;
  return h;
}

function progressLine(s) {
  const pr = St.progressOf(s, S.topicsOfSubject(state, s.id)), sh = St.sheetsSummary(s.sheets);
  if (!pr.total && !sh.total) return '';
  const m = St.METHODS.find(x => x[0] === s.method)?.[1] || '';
  return `<span class="smeta">${m}${pr.total ? ` · ${pct(pr.frac)} de los pasos${s.method === 'vueltas' && pr.round != null ? ` (vuelta ${pr.round + 1}/${pr.passes})` : ''}` : ''}${sh.total ? ` · ${sh.done}/${sh.total} ejercicios` : ''}</span>`;
}

function advanceSection() {
  const rows = state.subjects.filter(s => s.method !== 'libre' && !ui.agenda.info.get(s.id)?.active).map(s => ({ s, pr: St.progressOf(s, S.topicsOfSubject(state, s.id)) })).filter(o => o.pr.next);
  if (!rows.length) return '';
  return `<h2 class="sh">Para avanzar</h2><div class="list glass-list">${rows.map(({ s, pr }) => `<button class="trow" data-act="open-subject" data-id="${s.id}" data-tab="progreso" style="--c:${esc(s.color)}"><i class="tdot hollow"></i><span class="tl"><b>${esc(pr.next.pass.name)} · ${impMark(pr.next.topic)}${esc(pr.next.topic.name)}</b><small>${esc(s.name)}${s.method === 'vueltas' ? ` · vuelta ${pr.round + 1} de ${pr.passes}` : ''} · ${pct(pr.frac)} hecho</small></span>${chev(1)}</button>`).join('')}</div>`;
}


/* ------------------------------------------------------- AGENDA Y PLAN */
function taskLabel(k, short = false) {
  const s = subjOf(k.sid);
  if (k.kind === 'pass') return P.stepLabel(s, k.passId);
  return k.kind === 'final' ? (short ? 'Repaso final' : 'Repaso para el examen') : 'Repaso';
}
function taskRow(k, { when = false } = {}) {
  if (k.kind === 'mock') { const s = subjOf(k.sid); return `<button class="trow" data-act="mock" data-id="${s.id}" style="--c:${esc(s.color)}"><span class="temo" aria-hidden="true">📝</span><span class="tl"><b>Simulacro de examen</b><small><span class="klabel k-final">Examen de otro año</span> ${esc(s.name)}${when ? ` · ${rel(SR.fromDay(k.day))}` : ''}</small></span>${chev(1)}</button>`; }
  const t = S.topicOf(state, k.tid); if (!t) return '';
  const s = subjOf(k.sid), x = ui.sched.get(t.id), T = SR.toDay(today);
  const late = k.late ? T - (k.ideal ?? T) : 0;
  return `<button class="trow" data-act="task" data-id="${t.id}" data-p="${k.passId || ''}" style="--c:${esc(s.color)}"><i class="tdot${k.kind === 'pass' ? ' hollow' : ''}"></i>
    <span class="tl"><b>${impMark(t)}${esc(t.name)}</b><small><span class="klabel k-${k.kind}">${esc(taskLabel(k))}</span> ${esc(s.name)}${when ? ` · ${rel(SR.fromDay(k.day))}` : ''}${late > 0 ? ` · <span class="late">atrasada ${late === 1 ? '1 día' : `${late} días`}</span>` : ''}</small></span>
    ${x?.st ? `<span class="rchip ${retClass(x.R)}" title="Recuerdo estimado">${pct(x.R)}</span>` : ''}${chev(1)}</button>`;
}
/** «V2 · Esquemas mañana», para listas de temas. */
function nextTaskText(t) {
  const k = ui.nextTask.get(t.id); if (!k) return '';
  const T = SR.toDay(today);
  const when = k.day <= T ? (k.late ? `<span class="late">atrasado</span>` : '<span class="late">hoy</span>') : rel(SR.fromDay(k.day));
  return `${esc(taskLabel(k))} ${when}`;
}
function reservedBanner(T) {
  const sids = ui.agenda.reserved.get(T) || [];
  if (!sids.length) return '';
  return sids.map(id => { const s = subjOf(id), e = ui.agenda.info.get(id)?.exam; const n = e ? SR.daysBetween(today, e.date) : null;
    return `<button class="card resvb" data-act="open-subject" data-id="${id}" data-tab="plan" style="--c:${esc(s.color)}"><b>Hoy, solo repaso de ${esc(s.name)}</b><span>${n != null ? `Examen ${n === 1 ? 'mañana' : `en ${n} días`}. ` : ''}Las demás asignaturas esperan.</span></button>`; }).join('');
}
function planWarnings() {
  let h = '';
  for (const s of state.subjects) {
    const inf = ui.agenda.info.get(s.id);
    if (!inf?.active || (!inf.overflow.length && !inf.tooLate)) continue;
    h += `<button class="card warnc" data-act="open-subject" data-id="${s.id}" data-tab="plan" style="--c:${esc(s.color)}"><b>⚠️ ${esc(s.name)}: no te da tiempo a todo</b><span>${inf.tooLate ? 'Los días de repaso ya han empezado y quedan vueltas sin hacer.' : `Faltan ${inf.overflow.length} vuelta${inf.overflow.length === 1 ? '' : 's'} por colocar antes de los días de repaso.`} Toca para ajustar el plan.</span></button>`;
  }
  return h;
}
function weekStrip(from, n) {
  return `<div class="week">${Array.from({ length: n }, (_, i) => {
    const d = from + i, dd = SR.fromDay(d), c = (ui.agenda.byDay.get(d) || []).length;
    const rs = ui.agenda.reserved.get(d) || [], hol = P.holidayOn(state.holidays, d);
    return `<button class="wday${c ? ' on' : ''}${rs.length ? ' resv' : ''}" data-act="cal-go" data-date="${dd}" ${rs.length ? `style="--c:${esc(subjOf(rs[0]).color)}"` : ''}><small>${DSHORT[SR.weekday(d)]}</small><b>${parts(dd)[2]}</b><i>${c || (hol ? '🌴' : '')}</i></button>`;
  }).join('')}</div>`;
}
function classesToday(T) {
  const hol = P.holidayOn(state.holidays, T);
  const cls = P.classesOn(state.subjects, state.term, state.holidays, T);
  const tomorrow = SR.addDays(today, 1);
  const keyTom = state.subjects.flatMap(s => (s.sessions || []).filter(v => v.date === tomorrow && v.rel === 'clave').map(v => ({ s, v })));
  let h = '';
  if (cls.length) {
    h += `<h2 class="sh">Clases de hoy <small class="mut">${num(cls.reduce((a, c) => a + c.hours, 0), 1)} h</small></h2><div class="list glass-list">${cls.map(({ subject: s, slot }) => {
      const ses = (s.sessions || []).find(v => v.date === today), miss = s.attendance.missed.includes(today);
      return `<div class="row clsrow" style="--c:${esc(s.color)}"><i class="tdot"></i><span class="rl"><b>${esc(slot.from)}–${esc(slot.to)} · ${esc(s.name)}</b><small>${slot.kind ? esc(slot.kind) : 'Clase'}${ses ? ` · ${esc(ses.title)} <span class="srel r-${ses.rel}">${P.SESSION_LABEL[ses.rel]}</span>` : ''}</small></span><button class="miss${miss ? ' on' : ''}" data-act="miss" data-id="${s.id}" data-date="${today}" aria-pressed="${miss}">${miss ? 'Falté' : '¿Faltaste?'}</button></div>`;
    }).join('')}</div>`;
  } else if (hol && state.subjects.some(s => s.slots?.length)) h += `<p class="hint">🌴 Hoy no hay clase: ${esc(hol.name)}.</p>`;
  if (keyTom.length) h += `<div class="card keyc">${keyTom.map(({ s, v }) => `<p><b>Mañana, clase clave de ${esc(s.name)}:</b> ${esc(v.title)}${v.why ? ` <span class="mut">· ${esc(v.why)}</span>` : ''}</p>`).join('')}</div>`;
  return h;
}

/* --- pestaña Plan de una asignatura --- */
function subjectPlan(s) {
  const ex = S.activeExams(state).filter(e => e.subjectId === s.id && e.date >= today).sort((a, b) => a.date.localeCompare(b.date))[0];
  const ts = S.topicsOfSubject(state, s.id), p = s.plan, inf = ui.agenda.info.get(s.id) || {};
  if (!ex) return `<div class="card empty"><span class="big-emoji" aria-hidden="true">🗓️</span><b>Primero, la fecha del examen</b><p>Con ella y el día en que quieras empezar, reparto las vueltas y los repasos de todos los temas hasta el examen.</p><button class="btn" data-act="new-exam" data-id="${s.id}">Añadir examen</button></div>`;
  if (!ts.length) return `<div class="card empty"><b>Añade antes los temas</b><p>El plan reparte las vueltas de cada tema.</p><button class="btn" data-act="add-topics" data-id="${s.id}">Añadir temas</button></div>`;
  if (!p.start) return `<div class="card empty"><span class="big-emoji" aria-hidden="true">🧭</span><b>Tu plan hasta el examen</b><p>Cuéntame cómo es el examen y cuándo quieres empezar. Yo elijo las vueltas (con tus técnicas favoritas y lo que quieras sí o sí) y las reparto, espaciadas, hasta el examen ${rel(ex.date)} (${dshort(ex.date)}).</p>
    <div class="row-gap center"><button class="btn" data-act="design" data-id="${s.id}">${icon('spark', 18)} Diseñar mi plan</button><button class="btn sec" data-act="plan-create" data-id="${s.id}">Con mis vueltas</button></div></div>`;
  const vw = s.method === 'vueltas';
  const seg = (k, opts, cur) => `<div class="seg" role="group">${opts.map(([v, l]) => `<button data-act="plan-set" data-id="${s.id}" data-k="${k}" data-v="${v}" aria-pressed="${cur === v}">${l}</button>`).join('')}</div>`;
  const exd = examSummary(p.exam);
  let h = `<button class="card designc" data-act="design" data-id="${s.id}"><span class="tl"><b>${icon('spark', 16)} ${exd ? 'Rediseñar con el examen' : 'Que la app elija tus vueltas'}</b><small>${exd ? esc(exd) : 'Según cómo es el examen, tus técnicas favoritas y lo que quieras sí o sí'}</small></span>${chev(1)}</button>
    <div class="card plancfg"><b class="ct">Cómo lo quieres</b>
    <div class="two"><label class="field"><span>Empiezo el</span><input class="inp" type="date" data-plan="start" data-id="${s.id}" value="${esc(p.start)}" max="${esc(ex.date)}"></label>
    <label class="field"><span>Termino las vueltas</span><input class="inp" type="date" data-plan="end" data-id="${s.id}" value="${esc(p.end || '')}" min="${esc(p.start)}" max="${esc(ex.date)}"></label></div>
    <small class="fhint">${p.end ? 'Entre ese día y los días de repaso, solo repasos espaciados.' : 'Sin fecha: las vueltas llegan hasta los días de repaso.'}</small>
    <div class="row inrow"><span class="rl">Días solo para repasar<small>Antes del examen. Esos días las demás asignaturas no ponen vueltas</small></span><div class="stepper"><button data-act="plan-rd" data-id="${s.id}" data-d="-1" aria-label="menos">−</button><b>${p.reviewDays}</b><button data-act="plan-rd" data-id="${s.id}" data-d="1" aria-label="más">+</button></div></div>
    ${vw ? `<div class="field"><span>Las vueltas</span>${seg('style', P.STYLES, p.style)}<small class="fhint">${P.STYLES.find(x => x[0] === p.style)[2]}</small></div>` : ''}
    <div class="field"><span>Orden de los temas</span>${seg('order', P.ORDERS, p.order)}<small class="fhint">${P.ORDERS.find(x => x[0] === p.order)[2]}${p.order !== 'orden' && !ts.some(t => t.importance) ? '. Aún no hay temas marcados: <button class="lnk" data-act="prio" data-id="' + s.id + '">pídeselo a Claude</button>' : ''}</small></div></div>`;
  // resumen
  const E = SR.toDay(ex.date);
  h += `<div class="card plansum" style="--c:${esc(s.color)}">`;
  if (inf.tooLate) h += `<p class="warnp">Con ${p.reviewDays} días de repaso, el repaso empieza ${rel(inf.windowStart)}: ya no queda tiempo para vueltas.</p>`;
  else h += `<div class="psrow"><i class="ps-v"></i><span><b>Vueltas</b> del ${dshort(inf.start)} al ${dshort(inf.studyEnd)}${inf.finish ? ` · terminas el ${dshort(inf.finish)}` : ''}</span></div>`;
  if (p.reviewDays) h += `<div class="psrow"><i class="ps-r"></i><span><b>Solo repaso</b> del ${dshort(inf.windowStart)} al ${dshort(SR.fromDay(E - 1))}</span></div>`;
  h += `<div class="psrow"><i class="ps-e"></i><span><b>Examen</b> ${dlong(ex.date)}${ex.target != null ? ` · objetivo ${num(ex.target, 1)}` : ''}</span></div>`;
  if (inf.style === 'escalonado' && !inf.tooLate) h += `<p class="mut small">Separación entre vueltas: <b>${pct(inf.f)}</b> de la que pide tu curva del olvido.${inf.f < 1 ? ' La he comprimido para que te dé tiempo: si empiezas antes o dejas menos días de repaso, se espacian más.' : ' Con tiempo de sobra.'}</p>`;
  if (inf.overflow?.length) h += `<div class="warnp"><b>No caben ${inf.overflow.length} vuelta${inf.overflow.length === 1 ? '' : 's'}</b> antes de los días de repaso${inf.overflow.length <= 6 ? `: ${inf.overflow.map(o => `${esc(P.stepLabel(s, o.passId))} de ${esc(S.topicOf(state, o.tid)?.name || '')}`).join('; ')}` : ''}. Puedes empezar antes, dejar menos días de repaso, quitar alguna vuelta o subir las tareas al día en Ajustes.</div>`;
  h += `</div>`;
  // llegada al examen
  if (inf.reviewsBefore) {
    h += `<h2 class="sh">Cómo llega cada tema</h2><div class="list glass-list">${ts.map(t => {
      const n = inf.reviewsBefore.get(t.id) || 0, k = ui.nextTask.get(t.id);
      return `<button class="trow" data-act="topic" data-id="${t.id}" style="--c:${esc(s.color)}"><i class="tdot${ui.sched.get(t.id)?.st ? '' : ' hollow'}"></i><span class="tl"><b>${impMark(t)}${esc(t.name)}</b><small>${k ? `Próximo: ${nextTaskText(t)}` : 'Todo hecho'}</small></span><span class="rcount" title="Repasos antes de los días de repaso">${n}<small>rep.</small></span>${chev(1)}</button>`;
    }).join('')}</div><p class="hint">«rep.»: repasos (hechos y previstos) antes de los días de repaso. Los temas que empiezas antes llegan con más.</p>`;
  }
  // día a día
  const T = SR.toDay(today), rows = [];
  for (let d = T; d < E; d++) {
    const list = (ui.agenda.byDay.get(d) || []).filter(k => k.sid === s.id);
    const rs = (ui.agenda.reserved.get(d) || []).includes(s.id), other = (ui.agenda.reserved.get(d) || []).filter(x => x !== s.id);
    if (!list.length && !rs && !other.length) continue;
    rows.push(`<div class="tlday${rs ? ' resv' : ''}${d === T ? ' now' : ''}"><span class="tld"><b>${parts(SR.fromDay(d))[2]}</b><small>${d === T ? 'hoy' : DSHORT[SR.weekday(d)] + ' ' + MSHORT[parts(SR.fromDay(d))[1] - 1]}</small></span><div class="tlt">${other.length && !list.length ? `<span class="mut small">Repaso de ${esc(other.map(x => subjOf(x).name).join(', '))}</span>` : ''}${list.map(k => { if (k.kind === 'mock') return `<button class="tchip k-final" data-act="mock" data-id="${s.id}"><em>Simulacro</em>📝 Examen de otro año</button>`; const t = S.topicOf(state, k.tid); return `<button class="tchip k-${k.kind}" data-act="task" data-id="${k.tid}" data-p="${k.passId || ''}"><em>${esc(taskLabel(k, true))}</em>${esc(t?.name || '')}</button>`; }).join('')}</div></div>`);
  }
  rows.push(`<div class="tlday exam"><span class="tld"><b>${parts(ex.date)[2]}</b><small>${MSHORT[parts(ex.date)[1] - 1]}</small></span><div class="tlt"><b>📝 Examen</b></div></div>`);
  h += `<h2 class="sh">Día a día</h2><div class="card tline" style="--c:${esc(s.color)}">${rows.slice(0, 14).join('')}${rows.length > 14 ? `<details><summary>Ver hasta el examen (${rows.length - 14} días más)</summary>${rows.slice(14).join('')}</details>` : ''}</div>
    <p class="hint">Es una guía que se rehace sola cada vez que registras algo o te saltas un día. Las fechas lejanas suponen que vas valorando «Normal»; si un tema te cuesta, sus vueltas se acercan.</p>
    <div class="row-gap act-row"><button class="btn small ghost danger" data-act="plan-off" data-id="${s.id}">Quitar el plan</button></div>`;
  return h;
}


/* --- diseñar el plan a partir del examen --- */
function examSummary(e) {
  if (!e) return '';
  const f = Object.entries(e.formats || {}).sort((a, b) => b[1] - a[1]);
  if (!f.length) return '';
  const tot = f.reduce((a, [, w]) => a + w, 0);
  const lab = Object.fromEntries(P.EXAM_FORMATS);
  return `${f.map(([k, w]) => `${lab[k]}${f.length > 1 && tot > f.length ? ` ${Math.round(w / tot * 100)} %` : ''}`).join(' · ')}${e.open === 'si' ? ' · con apuntes' : e.open === 'formulario' ? ' · con formulario' : ''}${e.penalty ? ' · restan fallos' : ''}${e.past ? ' · con exámenes de otros años' : ''}`;
}
function designSheet(sid, keep = false) {
  const sj = S.subjectOf(state, sid); if (!sj) return;
  const ex = S.activeExams(state).filter(e => e.subjectId === sid && e.date >= today).sort((a, b) => a.date.localeCompare(b.date))[0];
  if (!keep || ui.sheet?.kind !== 'design' || ui.sheet.id !== sid) {
    const p = sj.plan, e = p.exam;
    ui.sheet = { kind: 'design', id: sid, view: 'form', formats: { ...e.formats }, open: e.open, penalty: e.penalty, past: e.past, notes: e.notes, reply: '',
      must: [...p.must], start: p.start || today, end: p.end, reviewDays: p.reviewDays, result: null };
  }
  const f = ui.sheet;
  if (f.view === 'result' && f.result) return designResult(sj, ex);
  const hasW = Object.values(f.formats).some(w => w > 1);
  const exam = { formats: f.formats, open: f.open, penalty: f.penalty, past: f.past, notes: f.notes };
  openSheet(`<h2>Diseña tu plan</h2><p class="sub">${esc(sj.name)}${ex ? ` · examen ${dlong(ex.date)}` : ''}</p>
    <div class="card dz"><b class="ct">¿Cómo es el examen?</b>
      <textarea class="inp area" rows="3" data-sheet="notes" placeholder="Cuéntamelo con tus palabras: «70 % tipo test, los fallos restan, y 30 % de problemas; se puede llevar formulario; tengo exámenes de otros años»…">${esc(f.notes)}</textarea>
      <div class="row-gap"><button class="btn small tint" data-act="dz-read">Leer mi descripción</button><button class="btn small sec" data-act="dz-prompt">${icon('copy', 16)} Prompt para Claude</button></div>
      ${f.claude ? `<textarea class="inp area" rows="4" data-sheet="reply" placeholder="Pega aquí la respuesta de Claude (TEST: 60…)">${esc(f.reply)}</textarea><button class="btn small" data-act="dz-reply">Leer la respuesta de Claude</button>` : ''}
      <p class="qh sm">Tipo de preguntas</p>
      <div class="chips">${P.EXAM_FORMATS.map(([k, l]) => { const w = f.formats[k] || 0; return `<button class="schip" data-act="dz-fmt" data-v="${k}" aria-pressed="${!!w}">${l}${w && hasW ? ` · ${w} %` : ''}</button>`; }).join('')}</div>
      <p class="qh sm">¿Puedes llevar apuntes?</p>
      <div class="seg" role="group">${P.OPEN_BOOK.map(([k, l]) => `<button data-act="dz-open" data-v="${k}" aria-pressed="${f.open === k}">${l}</button>`).join('')}</div>
      <div class="row inrow"><span class="rl">Los fallos restan<small>En el tipo test</small></span><label class="switch"><input type="checkbox" data-dzb="penalty" ${f.penalty ? 'checked' : ''}><i></i></label></div>
      <div class="row inrow"><span class="rl">Tengo exámenes de otros años<small>Te pondré un simulacro al empezar los días de repaso</small></span><label class="switch"><input type="checkbox" data-dzb="past" ${f.past ? 'checked' : ''}><i></i></label></div>
      ${Object.keys(f.formats).length ? `<p class="fhint">${esc(examSummary(exam))}</p>` : '<p class="fhint">Sin marcar nada, supongo lo típico de una asignatura ' + St.KINDS.find(k => k[0] === sj.kind)[1].toLowerCase() + '.</p>'}</div>
    <div class="card dz"><b class="ct">Lo que quiero hacer sí o sí</b><p class="mut small">Nunca lo quitaré, aunque falte tiempo. Lo demás lo elijo yo con tus favoritas: ${state.profile.likes.map(k => St.ACT[k]?.name.toLowerCase()).filter(Boolean).join(', ') || 'ninguna'}.</p>
      <div class="chips">${St.ACTIVITIES.filter(a => !['lectura', 'repasar'].includes(a.k)).map(a => { const on = f.must.includes(a.k); return `<button class="schip pass${on ? ' on' : ''}" data-act="dz-must" data-v="${a.k}" aria-pressed="${on}">${on ? '✓ ' : ''}${a.e} ${esc(a.name)}</button>`; }).join('')}</div></div>
    <div class="card dz"><b class="ct">Fechas</b>
      <div class="two"><label class="field" style="margin-top:0"><span>Empiezo el</span><input class="inp" type="date" data-dz="start" value="${esc(f.start || '')}" ${ex ? `max="${esc(ex.date)}"` : ''}></label>
      <label class="field" style="margin-top:0"><span>Termino las vueltas</span><input class="inp" type="date" data-dz="end" value="${esc(f.end || '')}" ${ex ? `max="${esc(ex.date)}"` : ''}></label></div>
      <div class="row inrow"><span class="rl">Días solo para repasar<small>Justo antes del examen</small></span><div class="stepper"><button data-act="dz-rd" data-d="-1" aria-label="menos">−</button><b>${f.reviewDays}</b><button data-act="dz-rd" data-d="1" aria-label="más">+</button></div></div></div>
    <div class="actions"><button class="btn sec" data-act="close">Cancelar</button><button class="btn" data-act="dz-make" ${ex ? '' : 'disabled'}>Crear mi plan</button></div>
    ${ex ? '' : '<p class="hint center">Añade antes la fecha del examen.</p>'}`);
}
function designResult(sj, ex) {
  const f = ui.sheet, d = f.result, inf = d.info || {};
  const passes = d.steps;
  const firstDays = [];
  if (d.agenda) for (const day of [...d.agenda.byDay.keys()].sort((a, b) => a - b)) {
    const l = d.agenda.byDay.get(day).filter(k => k.sid === sj.id);
    if (!l.length) continue;
    firstDays.push(`<div class="tlday"><span class="tld"><b>${parts(SR.fromDay(day))[2]}</b><small>${day === SR.toDay(today) ? 'hoy' : DSHORT[SR.weekday(day)]}</small></span><div class="tlt">${l.map(k => k.kind === 'mock' ? '<span class="tchip k-final"><em>Simulacro</em>📝 Examen</span>' : `<span class="tchip k-${k.kind}"><em>${esc(k.kind === 'pass' ? (d.passes.find(v => v.id === k.passId)?.name || '') : k.kind === 'final' ? 'Repaso final' : 'Repaso')}</em>${esc(S.topicOf(state, k.tid)?.name || '')}</span>`).join('')}</div></div>`);
    if (firstDays.length >= 4) break;
  }
  // nombres de los pasos ya existentes (id real) en la vista previa
  const lost = S.lostTicks(state, sj.id, passes);
  openSheet(`<h2>Tu plan para ${esc(sj.name)}</h2><p class="sub">${esc(examSummary({ formats: f.formats, open: f.open, penalty: f.penalty, past: f.past })) || 'Sin formato marcado: supongo lo típico'}${ex ? ` · examen ${dshort(ex.date)}` : ''}</p>
    <div class="card"><b class="ct">Tus vueltas con cada tema</b>
      <ol class="dsteps">${passes.map((k, i) => { const a = St.ACT[k]; return `<li><span class="dsn">${k === 'repasar' ? '🔁' : `V${i + 1}`}</span><span class="dst"><b>${a.e} ${esc(St.stepName(d, k))}${d.core.includes(k) && f.must.includes(k) ? ' <em class="mustt">sí o sí</em>' : ''}</b><small>${esc(d.why[k] || '')}</small><i class="ev ev-${a.ev}">${St.EV_LABEL[a.ev]}</i></span></li>`; }).join('')}</ol>
      ${d.dropped.length ? `<p class="warnp">No da tiempo a todo: he quitado ${d.dropped.map(k => esc(St.ACT[k].name.toLowerCase())).join(', ')}.</p>` : ''}
      ${d.unused.length ? `<p class="mut small">No he puesto ${d.unused.map(k => esc(St.ACT[k].name.toLowerCase())).join(', ')} como vuelta: puedes usarlas dentro de otra (por ejemplo, en los repasos). Si las quieres sí o sí, márcalas.</p>` : ''}</div>
    <div class="card plansum">${inf.tooLate ? '<p class="warnp">Con esos días de repaso ya no queda tiempo para vueltas.</p>' : `<div class="psrow"><i class="ps-v" style="--c:${esc(sj.color)}"></i><span><b>Vueltas</b> del ${dshort(inf.start)} al ${dshort(inf.studyEnd || inf.start)}${inf.finish ? ` · terminas el ${dshort(inf.finish)}` : ''}</span></div>`}
      ${f.reviewDays ? `<div class="psrow"><i class="ps-r" style="--c:${esc(sj.color)}"></i><span><b>Solo repaso</b> desde el ${dshort(inf.windowStart)}</span></div>` : ''}
      ${inf.style === 'escalonado' && !inf.tooLate ? `<p class="mut small">Separación entre vueltas: <b>${pct(inf.f)}</b> de la ideal${inf.f < 0.5 ? '. Es bastante apretado: si puedes, empieza antes o quita alguna vuelta' : ''}.</p>` : ''}
      ${inf.overflow?.length ? `<p class="warnp"><b>Aun así no caben ${inf.overflow.length} vueltas.</b> Empieza antes, deja menos días de repaso, desmarca algo de «sí o sí» o sube las tareas al día en Ajustes.</p>` : ''}</div>
    ${firstDays.length ? `<h3 class="qh sm">Así empezarías</h3><div class="card tline" style="--c:${esc(sj.color)}">${firstDays.join('')}</div>` : ''}
    ${lost ? `<p class="hint">Ojo: ${lost} tema${lost === 1 ? '' : 's'} tienen marcados pasos que desaparecen; esas marcas se borrarán.</p>` : ''}
    <div class="actions"><button class="btn sec" data-act="dz-back">Cambiar</button><button class="btn" data-act="dz-apply">Usar este plan</button></div>
    <p class="hint center">Luego puedes retocar las vueltas en Editar.</p>`);
}
function dzOpts() { const f = ui.sheet; return { exam: { formats: f.formats, open: f.open, penalty: f.penalty, past: f.past, notes: f.notes }, must: f.must, start: f.start || today, end: f.end || null, reviewDays: f.reviewDays }; }

/* --- simulacro --- */
function mockSheet(sid) {
  const sj = subjOf(sid);
  ui.sheet = { kind: 'mock', id: sid, grade: '' };
  const open = sj.plan?.exam?.open;
  let plannedDay = null; for (const [, l] of ui.agenda?.byDay || []) for (const k of l) if (k.kind === 'mock' && k.sid === sid) plannedDay = k.day;
  const early = plannedDay != null && plannedDay > SR.toDay(today) + 7;
  ui.sheet.early = early;
  openSheet(`<h2>Simulacro de examen</h2><p class="sub">${esc(sj.name)}${plannedDay != null ? ` · previsto ${rel(SR.fromDay(plannedDay))}` : ''}</p>
    ${early ? `<p class="mut small">Falta bastante para el examen: si lo haces ahora cuenta como práctica y el simulacro final <b>sigue en el plan</b>, porque el que más se parece al de verdad es el que haces con todo el temario visto.</p>` : ''}
    <div class="tipbox">${icon('spark', 18)}<span>Coge un examen de otro año y hazlo <b>como si fuera el de verdad</b>: con el tiempo real y ${open === 'si' ? 'solo con los apuntes que te dejen llevar' : open === 'formulario' ? 'solo con el formulario' : 'sin apuntes'}. Al corregirlo, apunta por qué fallaste cada pregunta: no lo sabía, lo confundí con otra cosa, leí mal o me faltó tiempo. Lo que salga, repásalo primero.</span></div>
    <label class="field"><span>Nota (opcional)</span><input class="inp" inputmode="decimal" data-sheet="grade" placeholder="Sobre 10"></label>
    <div class="actions"><button class="btn sec" data-act="close">Ahora no</button><button class="btn" data-act="mock-done" data-id="${sid}">Hecho</button></div>`);
}

/* --- pestaña Clases --- */
function subjectClasses(s) {
  const att = P.attendanceOf(s, state.term, state.holidays, today);
  let h = `<h2 class="sh">Horario</h2>`;
  h += s.slots.length ? `<div class="list">${s.slots.map(sl => `<div class="row"><span class="rl"><b>${cap1(DAYS[sl.wd])}</b><small>${esc(sl.from)}–${esc(sl.to)} · ${num(P.slotHours(sl), 1)} h${sl.kind ? ' · ' + esc(sl.kind) : ''}</small></span><button class="gx" data-act="slot-del" data-id="${s.id}" data-a="${sl.id}" aria-label="Quitar">×</button></div>`).join('')}</div>` : '';
  h += `<div class="card slotadd"><b class="ct">${s.slots.length ? 'Añadir otra clase' : 'Añade tus clases de la semana'}</b>
    <div class="three"><select class="inp" id="slWd" aria-label="Día">${DAYS.map((d, i) => `<option value="${i}">${cap1(d)}</option>`).join('')}</select><input class="inp" type="time" id="slFrom" value="09:00" aria-label="Desde"><input class="inp" type="time" id="slTo" value="11:00" aria-label="Hasta"></div>
    <div class="addrow"><input class="inp" id="slKind" placeholder="Teoría, prácticas, seminario… (opcional)" maxlength="30"><button class="btn small" data-act="slot-add" data-id="${s.id}">Añadir</button></div>
    <p class="mut small">Los días con muchas horas de clase el plan te pone menos tareas.</p></div>`;
  if (!state.term.start) h += `<button class="card warnc" data-act="go-ajustes"><b>¿Cuándo hay clase?</b><span>Pon en Ajustes cuándo empiezan y acaban las clases y tus vacaciones. Así sé qué días hay clase y cuento tu asistencia.</span></button>`;
  h += `<h2 class="sh">Asistencia</h2><div class="tiles">
    <div class="tile"><small>Asistencia</small><b class="${att.pct == null ? '' : att.pct >= (s.attendance.min || 0) / 100 ? 'good' : 'low'}">${att.pct == null ? '–' : pct(att.pct)}</b><span>${att.held != null ? `${att.held} clases hasta hoy` : 'falta el horario o el curso'}</span></div>
    <div class="tile"><small>Faltas</small><b>${att.missed}</b><span>${att.left != null ? (att.left >= 0 ? `te quedan ${att.left}` : `<span class="late">${-att.left} de más</span>`) : 'márcalas en Hoy'}</span></div></div>
    <div class="list"><div class="row"><span class="rl">Asistencia mínima obligatoria<small>Si la hay (prácticas, seminarios…)</small></span><div class="stepper"><button data-act="att-min" data-id="${s.id}" data-d="-5" aria-label="menos">−</button><b>${s.attendance.min ? s.attendance.min + ' %' : 'No'}</b><button data-act="att-min" data-id="${s.id}" data-d="5" aria-label="más">+</button></div></div>
    ${s.attendance.missed.slice(-6).reverse().map(d => `<div class="row"><span class="rl">Faltaste el ${dlong(d)}</span><button class="gx" data-act="miss" data-id="${s.id}" data-date="${d}" aria-label="Quitar falta">×</button></div>`).join('')}</div>`;
  const up = (s.sessions || []).filter(v => v.date >= today), past = (s.sessions || []).filter(v => v.date < today);
  h += `<h2 class="sh">Qué se explica en cada clase</h2>
    <button class="pchip wide prio-btn" data-act="sess" data-id="${s.id}">${icon('spark', 16)} Valorar el programa de clases con Claude</button>`;
  if (up.length) h += `<div class="list glass-list">${up.slice(0, 15).map(v => sessRow(s, v)).join('')}</div>${up.length > 15 ? `<details class="card"><summary>${up.length - 15} sesiones más</summary><div class="list">${up.slice(15).map(v => sessRow(s, v)).join('')}</div></details>` : ''}`;
  else h += `<div class="card"><p class="mut small">Si tu profesor publica qué explicará en cada sesión, pégalo en Claude con el prompt: te marcará las clases clave y las que parecen prescindibles, y te avisaré la víspera de las clave.</p></div>`;
  if (past.length) h += `<p class="hint">${past.length} sesiones ya pasadas.</p>`;
  h += `<div class="card evid-mini"><p><b>Sobre ir a clase:</b> en un metaanálisis con estudiantes universitarios, la asistencia a clase se relacionaba con las notas más que otros predictores habituales (Credé, Roth y Kieszczynka, 2010, <i>Review of Educational Research</i>). Es una correlación: no dice cuánto vale cada clase concreta. Por eso no calculo si «te renta» ir. Te digo qué sesiones parecen clave o prescindibles según el programa, y decides tú.</p></div>`;
  return h;
}
function sessRow(s, v) {
  return `<div class="row sessrow"><span class="rl"><b>${cap1(dshort(v.date))} · ${esc(v.title)}</b>${v.why ? `<small>${esc(v.why)}</small>` : ''}</span><button class="srel r-${v.rel}" data-act="sess-rel" data-id="${s.id}" data-a="${v.id}">${P.SESSION_LABEL[v.rel]}</button><button class="gx" data-act="sess-del" data-id="${s.id}" data-a="${v.id}" aria-label="Quitar">×</button></div>`;
}
function sessSheet(sid) {
  if (!(ui.sheet?.kind === 'sess' && ui.sheet.id === sid)) ui.sheet = { kind: 'sess', id: sid, text: '', preview: null };
  const f = ui.sheet, sj = subjOf(sid);
  if (f.preview) {
    openSheet(`<h2>Revisa antes de aplicar</h2><p class="sub">${f.preview.length} sesiones leídas. Si ya tenías alguna de esas fechas, se sustituye.</p>
      <div class="list prio-list">${f.preview.map(v => `<div class="row prow2"><span class="rl"><b>${cap1(dshort(v.date))} · ${esc(v.title)}</b><small>${esc(v.why || '')}</small></span><span class="srel r-${v.rel}">${P.SESSION_LABEL[v.rel]}</span></div>`).join('')}</div>
      <p class="hint">Es la opinión de Claude con el programa que le has dado. Puedes cambiar cada una tocando su etiqueta.</p>
      <div class="actions"><button class="btn sec" data-act="sess-back">Atrás</button><button class="btn" data-act="sess-apply">Aplicar</button></div>`);
    return;
  }
  openSheet(`<h2>Programa de clases con Claude</h2><p class="sub">${esc(sj.name)} · Claude marca qué sesiones son clave y cuáles parecen prescindibles.</p>
    <ol class="psteps"><li><button class="pchip" data-act="sess-copy">${icon('copy', 16)} Copiar el prompt</button></li>
      <li>Pégalo en Claude y <b>adjunta el programa del profesor</b> (qué se da cada día) y, si quieres, tus apuntes o exámenes.</li>
      <li>Copia su respuesta y pégala aquí:</li></ol>
    <textarea class="inp area" rows="8" data-sheet="text" placeholder="2027-02-10 | Ciclo de Calvin | clave | sale en todos los exámenes&#10;2027-02-12 | Presentación de prácticas | prescindible | está en el campus virtual">${esc(f.text)}</textarea>
    <div class="actions"><button class="btn sec" data-act="close">Cancelar</button><button class="btn" data-act="sess-read">Revisar</button></div>`);
}

function subjectProgress(s) {
  const ts = S.topicsOfSubject(state, s.id);
  const pr = St.progressOf(s, ts), sh = St.sheetsSummary(s.sheets);
  const m = St.METHODS.find(x => x[0] === s.method);
  const next = s.method === 'libre' ? null : pr.next;
  let h = `<div class="card proghead" style="--c:${esc(s.color)}"><div class="smh"><b>${m[1]}</b><button class="txt-btn" data-act="edit-subject" data-id="${s.id}">Cambiar</button></div>
    <div class="combo">${s.passes.map((v, i) => `<span class="cstep"><i>${s.method === 'vueltas' ? 'V' : ''}${i + 1}</i>${esc(v.name)}</span>`).join('<em aria-hidden="true">›</em>') || '<span class="mut small">Sin pasos. Toca «Cambiar» para elegirlos.</span>'}</div>
    ${pr.total ? `<div class="bar"><i style="width:${pr.frac * 100}%"></i></div><p class="mut small" style="margin-top:6px">${pr.done} de ${pr.total} pasos (${pct(pr.frac)})${s.method === 'vueltas' && pr.round != null ? ` · vas por la vuelta ${pr.round + 1} de ${pr.passes}` : ''}</p>` : ''}
    ${next ? `<button class="nextstep" data-act="pass" data-id="${next.topic.id}" data-p="${next.pass.id}"><small>Siguiente</small><b>${esc(next.pass.name)} · ${impMark(next.topic)}${esc(next.topic.name)}</b><span>Toca cuando lo hayas hecho</span></button>` : pr.total && pr.done === pr.total ? '<p class="donemsg">✓ Todos los pasos hechos. Ahora, a mantenerlo con los repasos.</p>' : ''}</div>`;
  if (!ts.length) h += `<div class="card empty"><b>Sin temas</b><p>Añádelos en la pestaña Temas.</p></div>`;
  else if (s.passes.length) {
    h += `<div class="card gridcard" style="--c:${esc(s.color)}"><div class="ptable-wrap"><table class="ptable"><thead><tr><th scope="col"><span class="sr">Tema</span></th>${s.passes.map((v, i) => `<th scope="col" title="${esc(v.name)}"><span>${s.method === 'vueltas' ? `V${i + 1}` : i + 1}</span>${esc(v.name)}</th>`).join('')}</tr></thead>
      <tbody>${ts.map(t => `<tr><th scope="row"><button data-act="topic" data-id="${t.id}">${impMark(t)}${esc(t.name)}</button></th>${s.passes.map(v => { const on = !!t.passes?.[v.id]; return `<td><button class="pcell${on ? ' on' : ''}" data-act="pass" data-id="${t.id}" data-p="${v.id}" aria-pressed="${on}" aria-label="${esc(v.name)}: ${esc(t.name)}">${on ? icon('check', 16) : ''}</button></td>`; }).join('')}</tr>`).join('')}</tbody></table></div>
      <p class="hint" style="margin:10px 2px 0">Toca una casilla para marcarla. La curva del olvido de un tema empieza cuando lo valoras al registrar el estudio.</p></div>`;
  }
  h += `<h2 class="sh">Boletines${sh.total ? ` <small class="mut">${sh.done}/${sh.total} ejercicios</small>` : ''}</h2>`;
  if (!(s.sheets || []).length) h += `<div class="card"><p class="mut small">Añade tus boletines con cuántos ejercicios tienen y ve sumando los que haces.</p></div>`;
  else h += `<div class="list" style="--c:${esc(s.color)}">${s.sheets.map(b => { const t = S.topicOf(state, b.topicId); return `<div class="row brow"><button class="rl" data-act="sheet-edit" data-id="${b.id}"><b>${esc(b.name)}${b.done >= b.total && b.total ? ' ✓' : ''}</b><small>${t ? esc(t.name) + ' · ' : ''}${b.done} de ${b.total} ejercicios</small><span class="bar"><i style="width:${b.total ? b.done / b.total * 100 : 0}%"></i></span></button><div class="stepper"><button data-act="sheet-bump" data-id="${b.id}" data-d="-1" aria-label="Uno menos">−</button><button data-act="sheet-bump" data-id="${b.id}" data-d="1" aria-label="Uno más">+</button></div></div>`; }).join('')}</div>`;
  h += `<div class="row-gap act-row"><button class="btn small sec" data-act="sheet-new" data-id="${s.id}">${icon('plus', 18)} Añadir boletín</button></div>`;
  return h;
}

function topicPlanBlock(t, s) {
  let h = `<div class="field"><span>Prioridad para el examen</span><div class="seg" role="group">${[['', 'Sin marcar'], ['alta', 'Alta'], ['media', 'Media'], ['baja', 'Baja']].map(([k, l]) => `<button data-act="topic-imp" data-id="${t.id}" data-v="${k}" aria-pressed="${(t.importance || '') === k}">${l}</button>`).join('')}</div>${t.why ? `<small class="fhint">Claude: ${esc(t.why)}</small>` : '<small class="fhint">Alta: se repasa algo más a menudo y queda más cerca del examen. Baja: algo menos.</small>'}</div>`;
  if (s.passes?.length) h += `<div class="field"><span>Lo que llevas hecho</span><div class="chips">${s.passes.map(v => { const on = !!t.passes?.[v.id]; return `<button class="schip pass${on ? ' on' : ''}" data-act="pass" data-id="${t.id}" data-p="${v.id}" aria-pressed="${on}">${on ? '✓ ' : ''}${esc(v.name)}</button>`; }).join('')}</div></div>`;
  return h;
}

function subsCard(t) {
  const subs = t.subs || [];
  return `<div class="card subs"><b class="ct">Apartados</b><p class="mut small">${subs.length ? 'Toca la prioridad para cambiarla. Al repasar te recuerdo los prioritarios.' : 'Divide el tema en apartados (o pídeselo a Claude desde la asignatura) para saber en qué centrarte.'}</p>
    ${subs.map(a => `<div class="srow"><span>${esc(a.name)}</span><button class="ichip i-${a.importance}" data-act="sub-imp" data-id="${t.id}" data-a="${a.id}">${St.IMP_LABEL[a.importance]}</button><button class="gx" data-act="sub-del" data-id="${t.id}" data-a="${a.id}" aria-label="Quitar apartado">×</button></div>`).join('')}
    <div class="addrow"><input class="inp" id="subName" placeholder="Nuevo apartado…" maxlength="120"><button class="btn small" data-act="sub-add" data-id="${t.id}">Añadir</button></div></div>`;
}

function focusSubs(t) {
  const hi = (t.subs || []).filter(a => a.importance === 'alta');
  if (!hi.length) return '';
  return `<div class="focus"><b>★ Céntrate en</b><ul>${hi.map(a => `<li>${esc(a.name)}</li>`).join('')}</ul></div>`;
}

/* ---------------------------------------------------------- ONBOARDING */
function viewOnboarding() {
  setTop('Academia');
  return `<div class="onb">
    <div class="onb-art" aria-hidden="true"><span>🧠</span></div>
    <h1 class="lt center">Repasa justo antes de olvidar</h1>
    <ol class="onb-steps">
      <li><b>Apunta tus temas</b> y si son fáciles, medios o difíciles.</li>
      <li><b>Cuando estudies o repases</b> uno, dime cómo de difícil te resultó.</li>
      <li><b>Yo te digo cuándo repasarlo</b> según tu curva del olvido. Tú no te preocupas del calendario.</li>
      <li><b>Me cuentas cómo te gusta estudiar</b> y te propongo una combinación para cada asignatura, que puedes cambiar.</li></ol>
    <div class="actions"><button class="btn wide" data-act="onb-go">Crear mi perfil de estudiante</button></div>
    <label class="btn ghost wide" style="cursor:pointer">Restaurar una copia<input type="file" accept="application/json,.json" data-act="import" hidden></label>
    <p class="hint center">Tus datos se quedan en este dispositivo.</p></div>`;
}

/* -------------------------------------------------------------- HOJAS */
let sheetTimer = null, sheetKind = null;
function openSheet(html) {
  const wrap = $('#sheet'), body = $('#sheetBody');
  clearTimeout(sheetTimer);
  const closing = wrap.classList.contains('closing');
  wrap.classList.remove('closing');
  const same = !wrap.hidden && !closing && sheetKind === (ui.sheet?.kind ?? null);
  const y = body.scrollTop;
  body.innerHTML = `<div class="grab"></div>` + html;
  resetDrag();
  wrap.hidden = false;
  body.scrollTop = same ? y : 0;
  sheetKind = ui.sheet?.kind ?? null;
}
function closeSheet() {
  const wasReward = ui.sheet?.kind === 'reward';
  ui.sheet = null; sheetKind = null;
  if (wasReward && ui.rewardQueue.length) setTimeout(nextReward, 320);
  const wrap = $('#sheet');
  if (wrap.hidden || wrap.classList.contains('closing')) return;
  wrap.classList.add('closing');
  sheetTimer = setTimeout(() => { wrap.hidden = true; wrap.classList.remove('closing'); $('#sheetBody').innerHTML = ''; resetDrag(); }, 280);
}

/* Deslizar hacia abajo para cerrar, como en iOS. Solo arrastra la hoja si el
   gesto es vertical hacia abajo y empieza con el contenido arriba del todo
   (o sobre la barrita); si no, se deja el scroll normal. */
const drag = { on: false, y0: 0, x0: 0, t0: 0, dy: 0, lock: null, top: false, hist: [] };
function resetDrag() {
  const b = $('#sheetBody'), sc = $('#sheet .scrim');
  b.style.transform = b.style.transition = ''; sc.style.opacity = sc.style.transition = '';
  drag.on = false; drag.lock = null; drag.dy = 0;
}
function sheetDrag() {
  const b = $('#sheetBody'), sc = $('#sheet .scrim');
  b.addEventListener('touchstart', e => {
    if (e.touches.length !== 1 || $('#sheet').classList.contains('closing')) return;
    const tg = e.target;
    if (tg.closest('textarea, select, input[type=range]')) return;
    const t = e.touches[0];
    Object.assign(drag, { on: true, y0: t.clientY, x0: t.clientX, dy: 0, lock: null,
      top: b.scrollTop <= 0 || !!tg.closest('.grab'), hist: [[t.clientY, e.timeStamp]] });
  }, { passive: true });
  b.addEventListener('touchmove', e => {
    if (!drag.on) return;
    const t = e.touches[0], dy = t.clientY - drag.y0, dx = t.clientX - drag.x0;
    if (drag.lock === null) {
      if (Math.abs(dy) < 6 && Math.abs(dx) < 6) return;
      drag.lock = drag.top && dy > 0 && Math.abs(dy) > Math.abs(dx) ? 'y' : 'no';
      if (drag.lock === 'y') { b.style.transition = 'none'; sc.style.transition = 'none'; document.activeElement?.blur?.(); }
    }
    if (drag.lock !== 'y') { drag.on = false; return; }
    e.preventDefault();
    drag.dy = Math.max(0, dy);
    drag.hist.push([t.clientY, e.timeStamp]); if (drag.hist.length > 4) drag.hist.shift();
    b.style.transform = `translateY(${drag.dy}px)`;
    sc.style.opacity = String(Math.max(0, 1 - drag.dy / (b.offsetHeight || 1)));
  }, { passive: false });
  const end = () => {
    if (!drag.on || drag.lock !== 'y') { drag.on = false; return; }
    drag.on = false;
    const [a, z] = [drag.hist[0], drag.hist[drag.hist.length - 1]];
    const v = z && a && z[1] > a[1] ? (z[0] - a[0]) / (z[1] - a[1]) : 0; // px/ms
    if (drag.dy > Math.min(140, b.offsetHeight * .3) || (v > .4 && drag.dy > 30)) { b.style.transition = sc.style.transition = ''; closeSheet(); return; }
    b.style.transition = 'transform .45s cubic-bezier(.2,1.1,.3,1)'; sc.style.transition = 'opacity .3s';
    b.style.transform = ''; sc.style.opacity = '';
  };
  b.addEventListener('touchend', end); b.addEventListener('touchcancel', end);
}

/** Botones de valoración con el próximo repaso que daría cada uno. */
function rateButtons(t, kind, date, act, extra = '') {
  const evs = S.eventsByTopic(state).get(t.id) || [];
  const wi = SR.whatIf(t, evs, state.settings.srs, date, kind);
  const labels = kind === 'learn' ? SR.LEARN_LABEL : SR.REVIEW_LABEL, hints = kind === 'learn' ? SR.LEARN_HINT : SR.REVIEW_HINT;
  return `<div class="rate">${SR.RATINGS.map(r => `<button class="rbtn r${r}" data-act="${act}" data-r="${r}" data-id="${t.id}" ${extra}><span class="re">${RATE_EMOJI[r]}</span><b>${labels[r]}</b><small>${hints[r]}</small><em>repaso ${inDays(SR.daysBetween(today, SR.addDays(date, wi[r])))}</em></button>`).join('')}</div>`;
}

/* --- repasar un tema --- */
function reviewSheet(id, pass = null) {
  const t = S.topicOf(state, id); if (!t) return;
  const s = subjOf(t.subjectId), x = ui.sched.get(t.id);
  const kind = x?.st ? 'review' : 'learn';
  const same = ui.sheet?.kind === 'review' && ui.sheet.id === id;
  if (!same && pass === null) pass = ui.nextTask.get(id)?.passId || null;
  ui.sheet = { kind: 'review', id, minutes: same ? ui.sheet.minutes : '', passes: same ? ui.sheet.passes : pass ? [pass] : [], pass: same ? ui.sheet.pass : pass };
  const pv = ui.sheet.pass ? s.passes.find(v => v.id === ui.sheet.pass) : null;
  openSheet(`<p class="eyebrow center"><i class="subjdot" style="background:${esc(s.color)}"></i>${esc(s.name)}${pv ? ` · ${esc(P.stepLabel(s, pv.id))}` : ''}</p><h2 class="center">${esc(t.name)}</h2>
    ${x?.st ? `<p class="sub center">Última sesión ${rel(x.st.lastDate)} · recuerdo estimado ${pct(x.R)}</p>` : '<p class="sub center">Primera vez</p>'}
    ${kind === 'review' && !pv ? `<div class="tipbox">${icon('spark', 18)}<span><b>Antes de abrir los apuntes</b>, intenta recordar el tema: escribe un esquema, explícatelo en voz alta o hazte preguntas. Después compruébalo y valora con sinceridad.</span></div>
    <div class="pgrid">${C.REVIEW_PROMPTS.map(k => `<button class="pchip" data-act="prompt" data-k="${k}" data-id="${t.id}">${icon('copy', 16)} ${C.PROMPT_LABEL[k]}</button>`).join('')}</div>` : ''}
    ${focusSubs(t)}
    ${s.passes?.length ? `<p class="qh sm">¿Qué has hecho? <span class="mut">(opcional)</span></p><div class="chips">${s.passes.map(v => { const on = ui.sheet.passes.includes(v.id); return `<button class="schip pass${on ? ' on' : ''}" data-act="rs-pass" data-id="${t.id}" data-p="${v.id}" aria-pressed="${on}">${on ? '✓ ' : t.passes?.[v.id] ? '<span class="mut">✓</span> ' : ''}${esc(v.name)}</button>`; }).join('')}</div>` : ''}
    <h3 class="qh">${kind === 'learn' ? '¿Cómo de difícil te ha parecido?' : pv ? `¿Cómo te ha ido ${esc(pv.name.toLowerCase())}?` : '¿Cómo te ha ido el repaso?'}</h3>
    ${rateButtons(t, kind, today, 'review-rate')}
    <label class="field"><span>Tiempo (opcional, para tu calendario de horas)</span><input class="inp" type="number" inputmode="numeric" min="0" step="5" placeholder="Minutos" data-sheet="minutes" value="${esc(ui.sheet.minutes)}"></label>
    <div class="actions"><button class="btn ghost wide" data-act="close">Ahora no</button></div>`);
}

/* --- registrar una sesión (uno o varios temas) --- */
function newStudy(extra = {}) {
  const sid = extra.subjectId || state.subjects[0]?.id || '';
  return { date: today, minutes: '', subjectId: sid, picks: {}, kinds: {}, passes: {}, newName: '', newDiff: 'media', ...extra };
}
function studySheet() {
  const f = ui.study; if (!f) return;
  ui.sheet = { kind: 'study' };
  const ts = S.topicsOfSubject(state, f.subjectId), sj = subjOf(f.subjectId);
  const T = SR.toDay(f.date);
  const ev = S.eventsByTopic(state);
  const rows = ts.map(t => {
    const on = t.id in f.picks;
    const studied = (ev.get(t.id) || []).some(e => SR.toDay(e.date) <= T);
    const kind = f.kinds[t.id] || (studied ? 'review' : 'learn');
    return `<div class="pick${on ? ' on' : ''}"><button class="pickh" data-act="pick" data-id="${t.id}"><i class="ck">${on ? icon('check', 16) : ''}</i><span class="tl"><b>${esc(t.name)}</b><small>${studied ? 'Ya estudiado' : 'Sin estudiar'} · ${SR.DIFF_LABEL[t.difficulty].toLowerCase()}</small></span></button>
      ${on ? `${studied ? `<div class="seg mini" role="group"><button data-act="pick-kind" data-id="${t.id}" data-v="review" aria-pressed="${kind === 'review'}">Repaso</button><button data-act="pick-kind" data-id="${t.id}" data-v="learn" aria-pressed="${kind === 'learn'}">Lo he vuelto a estudiar</button></div>` : ''}
        ${sj.passes?.length ? `<p class="qh sm">¿Qué has hecho?</p><div class="chips">${sj.passes.map(v => { const on = (f.passes[t.id] || []).includes(v.id); return `<button class="schip pass${on ? ' on' : ''}" data-act="pick-pass" data-id="${t.id}" data-p="${v.id}" aria-pressed="${on}">${on ? '✓ ' : t.passes?.[v.id] ? '<span class="mut">✓</span> ' : ''}${esc(v.name)}</button>`; }).join('')}</div>` : ''}
        <p class="qh sm">${kind === 'learn' ? '¿Cómo de difícil te ha parecido?' : '¿Cómo te ha ido?'}</p>${rateButtons(t, kind, f.date, 'pick-rate', '').replace(/class="rbtn r(\d)"/g, (m, r) => `class="rbtn r${r}${Number(f.picks[t.id]) === Number(r) ? ' sel' : ''}"`)}` : ''}</div>`;
  }).join('');
  const picked = Object.keys(f.picks);
  const ready = picked.length ? picked.every(id => f.picks[id]) : Number(f.minutes) > 0;
  openSheet(`<h2>Registrar sesión</h2><p class="sub">Marca lo que has estudiado o repasado y valora cada tema.</p>
    <div class="two"><label class="field"><span>Día</span><input class="inp" type="date" data-study="date" value="${esc(f.date)}" max="${today}"></label>
    <label class="field"><span>Tiempo (opcional)</span><input class="inp" type="number" inputmode="numeric" min="0" step="5" placeholder="Minutos" data-study="minutes" value="${esc(f.minutes)}"></label></div>
    <div class="field"><span>Asignatura</span><div class="chips">${state.subjects.map(s => `<button class="schip" data-act="study-subj" data-id="${s.id}" aria-pressed="${s.id === f.subjectId}" style="--c:${esc(s.color)}"><i></i>${esc(s.name)}</button>`).join('')}</div></div>
    <div class="picks">${rows || '<p class="mut small">Esta asignatura aún no tiene temas.</p>'}</div>
    <div class="addrow"><input class="inp" data-study="newName" placeholder="Añadir un tema nuevo…" value="${esc(f.newName)}" autocomplete="off"><button class="btn small" data-act="study-add-topic">Añadir</button></div>
    <div class="actions"><button class="btn sec" data-act="close">Cancelar</button><button class="btn" data-act="study-save" ${ready ? '' : 'disabled'}>Guardar</button></div>`);
}

/* --- asignaturas, temas y exámenes --- */
function subjectSheet(id, keep = false) {
  const s = id ? S.subjectOf(state, id) : null;
  if (!keep || ui.sheet?.kind !== 'subject') {
    const kind = s?.kind || 'teorica';
    ui.sheet = { kind: 'subject', id, name: s?.name || '', color: s?.color || S.nextColor(state), skind: kind,
      method: s?.method || (state.profile.vueltas === 'no' ? 'temas' : 'vueltas'),
      passes: s ? s.passes.map(v => ({ ...v })) : St.defaultPasses(state.profile, kind, S.uid), newPass: '', touched: false };
  }
  const f = ui.sheet;
  const rec = St.recommend(state.profile, f.skind);
  const used = new Set(f.passes.map(v => v.k).filter(Boolean));
  const vw = f.method === 'vueltas';
  openSheet(`<h2>${s ? 'Editar asignatura' : 'Nueva asignatura'}</h2>
    <label class="field"><span>Nombre</span><input class="inp" data-sj="name" value="${esc(f.name)}" placeholder="Biotecnología Vegetal" autocomplete="off" maxlength="60"></label>
    <div class="field"><span>Color</span><div class="colors">${S.SUBJECT_COLORS.map(c => `<button class="cdot" data-act="sj-color" data-v="${c}" aria-pressed="${c === f.color}" style="background:${c}" aria-label="Color"></button>`).join('')}</div></div>
    <div class="field"><span>Tipo de asignatura</span><div class="seg" role="group">${St.KINDS.map(([k, l]) => `<button data-act="sj-kind" data-v="${k}" aria-pressed="${f.skind === k}">${l}</button>`).join('')}</div><small class="fhint">${St.KINDS.find(x => x[0] === f.skind)[2]}</small></div>
    <div class="field"><span>¿Cómo la vas a estudiar?</span><div class="seg" role="group">${St.METHODS.map(([k, l]) => `<button data-act="sj-method" data-v="${k}" aria-pressed="${f.method === k}">${l}</button>`).join('')}</div><small class="fhint">${St.METHODS.find(x => x[0] === f.method)[2]}</small></div>
    <div class="field"><span>${vw ? 'Qué es una vuelta para ti (en orden)' : 'Tus pasos con cada tema (en orden)'}</span>
      <div class="plist">${f.passes.map((v, i) => `<div class="prow"><i>${vw ? 'V' : ''}${i + 1}</i><input class="inp" data-sj-pass="${i}" value="${esc(v.name)}" maxlength="40" aria-label="Paso ${i + 1}"><button class="pbtn" data-act="sj-pup" data-i="${i}" aria-label="Subir" ${i ? '' : 'disabled'}>↑</button><button class="pbtn del" data-act="sj-pdel" data-i="${i}" aria-label="Quitar">×</button></div>`).join('') || '<p class="mut small">Sin pasos: añade al menos uno.</p>'}</div>
      <div class="addrow"><input class="inp" data-sj="newPass" value="${esc(f.newPass)}" placeholder="Otro paso: memorizar, repasar ejercicios…" maxlength="40"><button class="btn small" data-act="sj-padd">Añadir</button></div>
      <div class="qchips">${St.ACTIVITIES.filter(a => !used.has(a.k)).map(a => `<button class="qchip" data-act="sj-padd-k" data-v="${a.k}">+ ${a.e} ${a.name}</button>`).join('')}</div></div>
    <div class="card recbox"><b class="ct">Recomendada para ti</b>${comboSteps(rec.steps)}${rec.why.length ? `<ul class="why">${rec.why.map(w => `<li>${esc(w)}</li>`).join('')}</ul>` : ''}<button class="btn small tint" data-act="sj-prec">Usar esta combinación</button></div>
    <div class="actions"><button class="btn sec" data-act="close">Cancelar</button><button class="btn" data-act="sj-save">${s ? 'Guardar' : 'Crear'}</button>
    ${s ? `<button class="btn ghost danger wide" data-act="sj-del" data-id="${s.id}">${icon('trash', 18)} Borrar asignatura</button>` : ''}</div>`);
}

/* --- boletines --- */
function bolSheet(sid, id) {
  const sj = subjOf(sid), b = id ? (sj.sheets || []).find(x => x.id === id) : null;
  ui.sheet = { kind: 'bol', sid, id };
  openSheet(`<h2>${b ? 'Boletín' : 'Nuevo boletín'}</h2><p class="sub">${esc(sj.name)}</p>
    <label class="field"><span>Nombre</span><input class="inp" id="bolName" value="${esc(b?.name || `Boletín ${(sj.sheets || []).length + 1}`)}" maxlength="60"></label>
    <label class="field"><span>Número de ejercicios</span><input class="inp" id="bolTotal" type="number" inputmode="numeric" min="1" value="${b?.total || ''}" placeholder="20"></label>
    <div class="field"><span>Tema (opcional)</span><select class="inp" id="bolTopic"><option value="">Varios / ninguno</option>${S.topicsOfSubject(state, sid).map(t => `<option value="${t.id}" ${b?.topicId === t.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select></div>
    ${b ? `<p class="hint">Llevas ${b.done} de ${b.total}. Los vas sumando con + y − en la pestaña Progreso.</p>` : ''}
    <div class="actions"><button class="btn sec" data-act="close">Cancelar</button><button class="btn" data-act="bol-save">Guardar</button>
    ${b ? `<button class="btn ghost danger wide" data-act="bol-del">${icon('trash', 18)} Borrar boletín</button>` : ''}</div>`);
}

/* --- prioridades con Claude --- */
function prioSheet(sid) {
  if (!(ui.sheet?.kind === 'prio' && ui.sheet.id === sid)) ui.sheet = { kind: 'prio', id: sid, text: '', preview: null };
  const f = ui.sheet, sj = subjOf(sid);
  if (f.preview) {
    const nNew = f.preview.filter(m => !m.topic).length;
    openSheet(`<h2>Revisa antes de aplicar</h2><p class="sub">${f.preview.length} temas leídos${nNew ? ` · ${nNew} no coinciden con tus temas y se crearán nuevos` : ''}. Los apartados de cada tema se sustituyen por los de Claude.</p>
      <div class="list prio-list">${f.preview.map(m => `<div class="row prow2"><span class="rl"><b>${esc(m.topic ? m.topic.name : m.name)}${m.topic ? '' : ' <em class="newtag">nuevo</em>'}</b><small>${m.why ? esc(m.why) : 'Sin motivo'}${m.subs.length ? ` · ${m.subs.length} apartados (${m.subs.filter(x => x.importance === 'alta').length} prioritarios)` : ''}</small></span>${m.importance ? `<span class="ichip i-${m.importance}">${St.IMP_LABEL[m.importance]}</span>` : ''}</div>`).join('')}</div>
      <p class="hint">Es la opinión de Claude con lo que le has dado: si algo no te cuadra, cámbialo luego en cada tema. Un tema de prioridad baja se sigue repasando, solo que algo menos.</p>
      <div class="actions"><button class="btn sec" data-act="prio-back">Atrás</button><button class="btn" data-act="prio-apply">Aplicar</button></div>`);
    return;
  }
  openSheet(`<h2>Prioridades con Claude</h2><p class="sub">${esc(sj.name)} · Claude marca qué temas y apartados pesan más en el examen, y esos se repasan más (sobre todo los días previos).</p>
    <ol class="psteps"><li><button class="pchip" data-act="prio-copy">${icon('copy', 16)} Copiar el prompt</button></li>
      <li>Pégalo en Claude y <b>adjunta tus apuntes</b> y, si los tienes, <b>exámenes de otros años</b> (PDF o fotos).</li>
      <li>Copia su respuesta entera y pégala aquí:</li></ol>
    <textarea class="inp area" rows="8" data-sheet="text" placeholder="# 1 | Tema 1. Fotosíntesis | alta | sale en 4 de 5 exámenes&#10;- Fase luminosa | alta&#10;- Fotorrespiración | media">${esc(f.text)}</textarea>
    <div class="actions"><button class="btn sec" data-act="close">Cancelar</button><button class="btn" data-act="prio-read">Revisar</button></div>`);
}

function addTopicsSheet(sid) {
  const s = subjOf(sid);
  ui.sheet = { kind: 'add-topics', id: sid, diff: ui.sheet?.kind === 'add-topics' ? ui.sheet.diff : 'media' };
  openSheet(`<h2>Añadir temas</h2><p class="sub">${esc(s.name)} · uno por línea. Puedes indicar la dificultad así: «Tema 3. Fotosíntesis | difícil».</p>
    <textarea class="inp area" id="tpText" rows="7" placeholder="Tema 1. Introducción&#10;Tema 2. Ciclo de Calvin | difícil&#10;Tema 3. Hormonas vegetales | fácil"></textarea>
    <div class="field"><span>Dificultad si no la indicas</span><div class="seg" role="group">${SR.DIFFS.map(k => `<button data-act="tp-diff" data-v="${k}" aria-pressed="${ui.sheet.diff === k}">${SR.DIFF_LABEL[k]}</button>`).join('')}</div></div>
    <button class="pchip wide" data-act="prompt-list" data-id="${sid}">${icon('copy', 16)} Copiar prompt para que Claude saque la lista de tus apuntes</button>
    <div class="actions"><button class="btn sec" data-act="close">Cancelar</button><button class="btn" data-act="tp-save" data-id="${sid}">Añadir</button></div>`);
}

function topicEditSheet(id) {
  const t = S.topicOf(state, id); if (!t) return;
  ui.sheet = { kind: 'topic-edit', id };
  openSheet(`<h2>Editar tema</h2>
    <label class="field"><span>Nombre</span><input class="inp" id="teName" value="${esc(t.name)}" maxlength="120"></label>
    <div class="field"><span>Asignatura</span><select class="inp" id="teSubj">${state.subjects.map(s => `<option value="${s.id}" ${s.id === t.subjectId ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></div>
    <div class="row-gap"><button class="btn small sec" data-act="te-move" data-id="${t.id}" data-d="-1">↑ Subir</button><button class="btn small sec" data-act="te-move" data-id="${t.id}" data-d="1">↓ Bajar</button></div>
    <div class="actions"><button class="btn sec" data-act="close">Cancelar</button><button class="btn" data-act="te-save" data-id="${t.id}">Guardar</button>
    <button class="btn ghost danger wide" data-act="te-del" data-id="${t.id}">${icon('trash', 18)} Borrar tema y su historial</button></div>`);
}

function moveDueSheet(id) {
  const t = S.topicOf(state, id), x = ui.sched.get(id); if (!t || !x?.st) return;
  ui.sheet = { kind: 'move', id };
  const quick = [1, 2, 3, 7].map(n => SR.addDays(today, n));
  openSheet(`<h2>Mover el próximo repaso</h2><p class="sub">${esc(t.name)} · ahora ${dlong(x.dueDate)}. Vale hasta que lo repases; después la app vuelve a calcularlo.</p>
    <div class="chips">${quick.map(d => `<button class="schip" data-act="move-to" data-id="${id}" data-date="${d}">${cap1(rel(d))} · ${dshort(d)}</button>`).join('')}</div>
    <label class="field"><span>Otro día</span><input class="inp" type="date" id="mvDate" min="${SR.addDays(x.st.lastDate, 1)}" value="${esc(x.dueDate)}"></label>
    <div class="actions"><button class="btn sec" data-act="close">Cancelar</button><button class="btn" data-act="move-save" data-id="${id}">Guardar</button>
    ${x.manual ? `<button class="btn ghost wide" data-act="move-clear" data-id="${id}">Volver a la fecha calculada</button>` : ''}</div>`);
}

function examSheet(id, sid) {
  const e = id ? S.examOf(state, id) : null;
  const subj = subjOf(e?.subjectId || sid);
  ui.sheet = { kind: 'exam', id, sid: e?.subjectId || sid };
  openSheet(`<h2>${e ? 'Examen' : 'Nuevo examen'}</h2><p class="sub">${esc(subj.name)}</p>
    <div class="two"><label class="field"><span>Fecha</span><input class="inp" type="date" id="exDate" value="${esc(e?.date || SR.addDays(today, 30))}"></label>
    <label class="field"><span>Hora</span><input class="inp" type="time" id="exTime" value="${esc(e?.time || '')}"></label></div>
    <label class="field"><span>Nombre (opcional)</span><input class="inp" id="exName" value="${esc(e?.name || '')}" placeholder="Parcial 1, final…" maxlength="40"></label>
    <div class="two"><label class="field"><span>Nota objetivo</span><input class="inp" id="exTarget" inputmode="decimal" value="${esc(String(e?.target ?? 7).replace('.', ','))}"></label>
    <label class="field"><span>Nota que sacaste</span><input class="inp" id="exGrade" inputmode="decimal" placeholder="Cuando la sepas" value="${e?.result?.grade != null ? esc(String(e.result.grade).replace('.', ',')) : ''}"></label></div>
    <p class="fhint">La nota objetivo ajusta los repasos: cuanto más alta, antes repasas cada tema.</p>
    <label class="field"><span>Premio si superas el objetivo (opcional)</span><input class="inp" id="exReward" value="${esc(e?.reward || '')}" placeholder="Una cena, una peli…" maxlength="80"></label>
    <div class="actions"><button class="btn sec" data-act="close">Cancelar</button><button class="btn" data-act="ex-save">Guardar</button>
    ${e ? `<button class="btn ghost danger wide" data-act="ex-del" data-id="${e.id}">${icon('trash', 18)} Borrar examen</button>` : ''}</div>`);
}

function logSheet(id) {
  const l = state.log.find(x => x.id === id); if (!l) return;
  const t = S.topicOf(state, l.topicId), s = subjOf(l.subjectId);
  ui.sheet = { kind: 'log', id };
  openSheet(`<h2>${l.kind === 'learn' ? 'Estudio' : 'Repaso'} · ${t ? esc(t.name) : 'Sesión'}</h2>
    <p class="sub">${esc(s.name)} · ${cap1(dlong(l.date))}${l.minutes ? ` · ${fmtMin(l.minutes)}` : ''}</p>
    ${l.rating ? `<p class="bigrate">${RATE_EMOJI[l.rating]} ${(l.kind === 'learn' ? SR.LEARN_LABEL : SR.REVIEW_LABEL)[l.rating]}</p>` : ''}
    <div class="actions"><button class="btn sec" data-act="close">Cerrar</button><button class="btn danger" data-act="log-del" data-id="${l.id}">${icon('trash', 18)} Borrar registro</button></div>
    <p class="hint center">Al borrarlo, los repasos de este tema se recalculan sin él.</p>`);
}

/* --- temporizador --- */
function timerStartSheet(ctx = {}) {
  ui.sheet = { kind: 'timer-start' };
  ui.timerCtx = { mode: ui.timerCtx?.mode || 'pomodoro', ...ctx };
  const t = S.topicOf(state, ui.timerCtx.topicId);
  const p = state.settings.pomo;
  openSheet(`<h2>Sesión de estudio</h2><p class="sub">${t ? `${esc(t.name)} · ` : ''}Al terminar te pregunto qué has estudiado y cómo te ha ido.</p>
    <div class="seg big" role="group"><button data-act="tm-mode" data-v="pomodoro" aria-pressed="${ui.timerCtx.mode === 'pomodoro'}">Pomodoro ${p.work}/${p.brk}</button><button data-act="tm-mode" data-v="stopwatch" aria-pressed="${ui.timerCtx.mode === 'stopwatch'}">Cronómetro</button></div>
    <div class="actions"><button class="btn sec" data-act="close">Cancelar</button><button class="btn" data-act="timer-start">${icon('timer', 18)} Empezar</button></div>`);
}
function clock(ms) {
  const s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  return (h ? h + ':' + String(m).padStart(2, '0') : String(m)) + ':' + String(x).padStart(2, '0');
}
const clockText = tm => (tm.mode === 'pomodoro' ? clock(S.pomoInfo(tm).left) : clock(S.timerElapsed(tm)));
const pomoLabel = pi => (pi.phase === 'work' ? `Concentración · pomodoro ${pi.n}` : pi.long ? 'Descanso largo' : 'Descanso');
function timerTitle(tm) {
  const t = S.topicOf(state, tm.ctx?.topicId), s = S.subjectOf(state, tm.ctx?.subjectId || t?.subjectId);
  return [s?.name, t?.name].filter(Boolean).join(' · ') || 'Sesión de estudio';
}
function timerSheet() {
  const tm = state.timer; if (!tm) return;
  ui.sheet = { kind: 'timer' };
  const t = S.topicOf(state, tm.ctx?.topicId), col = subjOf(tm.ctx?.subjectId || t?.subjectId).color;
  const pomo = tm.mode === 'pomodoro', pi = pomo ? S.pomoInfo(tm) : null;
  openSheet(`<p class="sub center" style="font-weight:600">${esc(timerTitle(tm))}</p>
    <div class="timer"><p class="pphase" id="pPhase">${pomo ? pomoLabel(pi) : 'Cronómetro'}</p>
      <div class="ring"><svg viewBox="0 0 120 120" width="230" height="230"><circle cx="60" cy="60" r="52" fill="none" class="rbg" stroke-width="10"/><circle id="ringP" cx="60" cy="60" r="52" fill="none" stroke="${esc(col)}" stroke-width="10" stroke-linecap="round" stroke-dasharray="326.7" stroke-dashoffset="326.7"/></svg><div class="clock" data-clock>${clockText(tm)}</div></div>
      <p class="sub center" id="pStudy">${pomo ? `Estudio: ${fmtMin(Math.round(pi.study / 60000))}` : ''}</p></div>
    <div class="actions"><button class="btn sec" data-act="${tm.running ? 'timer-pause' : 'timer-resume'}">${tm.running ? 'Pausa' : 'Seguir'}</button><button class="btn" data-act="timer-finish">Terminar</button>
      ${pomo ? `<button class="btn sec wide" data-act="timer-skip" id="pSkip" ${pi.phase === 'break' ? '' : 'hidden'}>Saltar descanso</button>` : ''}
      <button class="btn ghost wide" data-act="timer-cancel">Descartar sesión</button></div>`);
  tickTimer();
}
let lastPomo = null, audio = null;
function beep() {
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const o = audio.createOscillator(), g = audio.createGain();
    o.connect(g); g.connect(audio.destination); o.frequency.value = 880;
    g.gain.setValueAtTime(0.0001, audio.currentTime); g.gain.exponentialRampToValueAtTime(0.25, audio.currentTime + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + 0.6);
    o.start(); o.stop(audio.currentTime + 0.65);
  } catch (e) {}
  navigator.vibrate?.([200, 100, 200]);
}
function tickTimer() {
  const tm = state?.timer;
  const pill = $('#tpill');
  if (!tm) { lastPomo = null; if (pill) pill.hidden = true; return; }
  if (pill) { pill.hidden = false; pill.querySelector('b').textContent = clockText(tm); pill.classList.toggle('paused', !tm.running); }
  for (const c of document.querySelectorAll('[data-clock]')) c.textContent = clockText(tm);
  const r = document.getElementById('ringP');
  if (tm.mode === 'pomodoro') {
    const pi = S.pomoInfo(tm), key = pi.phase + pi.n;
    if (lastPomo && lastPomo !== key && tm.running) { beep(); toast(pi.phase === 'work' ? '¡A estudiar! Empieza otro pomodoro' : pi.long ? 'Descanso largo' : 'Descanso'); }
    lastPomo = key;
    if (r) r.setAttribute('stroke-dashoffset', String(326.7 * (pi.left / pi.len)));
    const ph = document.getElementById('pPhase'); if (ph) ph.textContent = pomoLabel(pi);
    const sd = document.getElementById('pStudy'); if (sd) sd.textContent = `Estudio: ${fmtMin(Math.round(pi.study / 60000))}`;
    const sk = document.getElementById('pSkip'); if (sk) sk.hidden = pi.phase !== 'break';
  } else if (r) {
    r.setAttribute('stroke-dashoffset', String(326.7 * (1 - Math.min(1, S.timerElapsed(tm) / 60000 / 60))));
  }
}

/* ------------------------------------------------------------ BIOCROMOS */
function rewardCtx() {
  const pending = (ui.agenda?.byDay.get(SR.toDay(today)) || []).length;
  const any = state.log.some(l => l.date === today && l.topicId && l.rating);
  const exams = state.exams.filter(e => e.result && e.result.grade != null && e.target != null).map(e => ({ id: e.id, subject: subjOf(e.subjectId).name, target: e.target, grade: e.result.grade, reward: e.reward }));
  const subjects = Object.entries(state.grades || {}).filter(([id]) => S.subjectOf(state, id)).map(([id, g]) => { const c = Gr.computeGrades(g); return { id, name: subjOf(id).name, reached: c.reachedTarget, grade: c.final, target: c.target, reward: g.reward }; });
  return { today, log: any ? [{ date: today, minutes: 1, status: 'done' }] : [], pendingToday: pending, addDays: SR.addDays, exams, subjects };
}

function cardHTML(c, { big = false } = {}) {
  return `<span class="bc r-${c.r}${big ? ' big' : ''}"><span class="bc-r"><i>#${String(c.no).padStart(3, '0')}</i>${R.RARITY[c.r]}</span><span class="bc-e" aria-hidden="true">${c.e}</span><b class="bc-n">${esc(c.name)}</b>${big ? `<span class="bc-c">${esc(R.COLLECTION[c.col])}</span><span class="bc-f">${esc(c.fact)}</span>` : ''}</span>`;
}

function gameStrip(pending, doneN) {
  const rw = state.rewards;
  const got = rw.days[today];
  const streak = R.streakOf(rw, got ? today : SR.addDays(today, -1), SR.addDays);
  const owned = Object.keys(rw.cards).length;
  if (got) return `<button class="game done" data-act="prog-cromos"><span class="gpack" aria-hidden="true">${R.CARD[got[0]]?.e || '🎴'}</span><span class="gtx"><b>¡Día completado!</b><small>Sobre de hoy abierto · álbum ${owned}/${R.CARDS.length}</small></span>${streak > 1 ? `<span class="gstreak">🔥 ${streak}</span>` : ''}</button>`;
  const total = pending + doneN;
  const dots = total ? Array.from({ length: Math.min(total, 10) }, (_, i) => `<i class="${i < doneN ? 'on' : ''}"></i>`).join('') : '';
  const msg = pending === 0 ? 'Estudia o repasa un tema hoy y abre un sobre de Biocromos'
    : pending === 1 ? 'Te queda <b>una tarea</b> para abrir el sobre de hoy' : `Haz las <b>${pending} tareas</b> de hoy y abre un sobre de ${R.PACK_SIZE} Biocromos`;
  const st = streak ? `🔥 ${streak} día${streak > 1 ? 's' : ''} seguido${streak > 1 ? 's' : ''} · ${7 - streak % 7} más para un sobre especial` : '7 días completos seguidos = sobre especial con un raro seguro';
  return `<button class="game" data-act="prog-cromos"><span class="gpack" aria-hidden="true">🎴</span><span class="gtx"><span class="gmsg">${msg}</span>${dots ? `<span class="gdots">${dots}</span>` : ''}<small>${st}</small></span></button>`;
}

function albumSection() {
  const rw = state.rewards;
  const owned = R.CARDS.filter(c => rw.cards[c.id]).length, dups = R.dupCount(rw);
  const tradeBtn = r => `<button class="btn small${R.canTrade(rw, r) ? '' : ' sec'}" data-act="trade" data-v="${r}" ${R.canTrade(rw, r) ? '' : 'disabled'}>${R.TRADE[r]} → 1 ${r === 'comun' ? 'común' : r === 'rara' ? 'raro' : 'legendario'}</button>`;
  let h = `<div class="card albhead"><div class="albn"><b>${owned}</b><span>/ ${R.CARDS.length} Biocromos</span></div>
    <div class="bar"><i style="width:${owned / R.CARDS.length * 100}%"></i></div>
    <div class="albstats"><span><b>${R.CARDS.filter(c => c.r === 'rara' && rw.cards[c.id]).length}</b>/${R.CARDS.filter(c => c.r === 'rara').length} raros</span><span><b>${R.CARDS.filter(c => c.r === 'legendaria' && rw.cards[c.id]).length}</b>/${R.CARDS.filter(c => c.r === 'legendaria').length} legendarios</span><span><b>${dups}</b> repetidos</span></div>
    <details class="rulesd"><summary>Cómo se consiguen</summary><ul class="rules">
    <li><b>Haz todos los repasos del día</b> (o, si no toca ninguno, estudia o repasa algún tema) → un sobre de ${R.PACK_SIZE} cromos.</li>
    <li><b>7 días completos seguidos</b> → sobre especial con un raro seguro.</li>
    <li><b>Supera tu nota objetivo</b> en un examen o en la nota final → sobre dorado con un legendario nuevo y tu premio.</li>
    <li><b>Completa una colección</b> → sobre de regalo.</li>
    <li>Ojo: <b>salen muchos repetidos</b>, como en los álbumes de verdad. Cámbialos aquí abajo.</li></ul></details></div>
  <h2 class="sh">Cambiar repetidos</h2><div class="card trade"><p>Tienes <b>${dups}</b> repetido${dups === 1 ? '' : 's'}. Cámbialos por un cromo que <b>no</b> tengas.</p><div class="row-gap">${tradeBtn('comun')}${tradeBtn('rara')}${tradeBtn('legendaria')}</div></div>`;
  if (owned === R.CARDS.length) h += '<p class="albdone card">🏆 ¡Álbum completo! Eres oficialmente una máquina de la biotecnología.</p>';
  for (const [k, name] of R.COLLECTIONS) {
    const cs = R.CARDS.filter(c => c.col === k), have = cs.filter(c => rw.cards[c.id]).length;
    h += `<h2 class="sh">${esc(name)} <small class="mut">${rw.cols[k] ? '✓ ' : ''}${have}/${cs.length}</small></h2><div class="album">`;
    h += cs.map(c => rw.cards[c.id]
      ? `<button class="slot" data-act="card" data-id="${c.id}">${cardHTML(c)}${rw.cards[c.id].n > 1 ? `<i class="dupn">×${rw.cards[c.id].n}</i>` : ''}</button>`
      : `<span class="slot locked r-${c.r}" aria-label="Cromo ${c.no} sin conseguir"><span>${String(c.no).padStart(3, '0')}</span></span>`).join('');
    h += '</div>';
  }
  return h;
}

const WHY = { day: 'día completado', streak: 'racha de 7 días', exam: 'objetivo superado en un examen', subject: 'nota final por encima del objetivo', collection: 'colección completada', trade: 'cambio de repetidos' };
function cardSheet(id) {
  const c = R.CARD[id], got = state.rewards.cards[id]; if (!c || !got) return;
  ui.sheet = { kind: 'card' };
  openSheet(`<div class="cardview">${cardHTML(c, { big: true })}</div><p class="hint center">Conseguido el ${dmed(got.date)} · ${WHY[got.why] || ''}${got.n > 1 ? ` · lo tienes ×${got.n}` : ''}</p><div class="actions"><button class="btn wide" data-act="close">Cerrar</button></div>`);
}
function nextReward() { const w = ui.rewardQueue.shift(); if (w) rewardSheet(w); }
function rewardSheet(w) {
  ui.sheet = { kind: 'reward' };
  const big = w.kind === 'exam' || w.kind === 'subject';
  const f2 = x => num(Gr.r2(x), 2);
  const title = w.kind === 'day' ? '¡Día completado!' : w.kind === 'streak' ? `¡${w.streak} días seguidos!` : w.kind === 'collection' ? '¡Colección completa!' : `¡Objetivo superado en ${esc(w.label)}!`;
  const sub = w.kind === 'day' ? `${w.streak > 1 ? `🔥 ${w.streak} días seguidos. ` : ''}Repasos del día hechos. Te has ganado un sobre.`
    : w.kind === 'streak' ? 'Una semana entera sin fallar un día: sobre especial con un raro seguro.'
    : w.kind === 'collection' ? `Has completado «${esc(w.label)}». Sobre de regalo.`
    : `${w.kind === 'exam' ? 'Has sacado' : 'Tu nota final es'} un ${f2(w.grade)} y tu objetivo era ${num(w.target, 1)}. Sobre dorado con un legendario.`;
  const nNew = w.cards.filter(x => !x.dup).length;
  openSheet(`<div class="rw" data-big="${big ? 1 : 0}"><h2>${title}</h2><p class="sub">${sub}</p>
    ${w.reward ? `<div class="prize">🎁 Te has ganado: <b>${esc(w.reward)}</b></div>` : ''}
    <div class="packstage">
      <button class="pack${big ? ' gold' : w.kind === 'streak' ? ' blue' : ''}" data-act="open-pack" aria-label="Abrir el sobre"><span class="tear"></span><span class="packart" aria-hidden="true">🧬</span><b>Biocromos</b><small>${R.PACK_SIZE} cromos · toca para abrir</small></button>
      <div class="fan">${w.cards.map((x, i) => `<div class="fcard" style="--i:${i}"><div class="fin">${cardHTML(x.card)}<span class="badge ${x.dup ? 'dup' : 'new'}">${x.dup ? `Repe ×${x.n}` : '¡Nuevo!'}</span></div></div>`).join('')}</div>
    </div>
    <p class="packsum" hidden>${nNew ? `<b>${nNew} nuevo${nNew > 1 ? 's' : ''}</b>` : '<b>Ninguno nuevo</b>'} · ${w.cards.length - nNew} repetido${w.cards.length - nNew === 1 ? '' : 's'}${nNew ? '' : '. Mala suerte… ¡cámbialos en el álbum!'}</p>
    <div class="actions"><button class="btn wide" id="rwNext" data-act="rw-next" hidden>${ui.rewardQueue.length ? 'Siguiente sobre' : 'Guardar en el álbum'}</button></div></div>`);
  if (big) setTimeout(() => burst(50), 250);
}
function burst(n) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const box = document.createElement('div'); box.className = 'confetti'; box.setAttribute('aria-hidden', 'true');
  const cols = ['#ffcc00', '#ff8a3d', '#4cb963', '#26a98d', '#6f8cff', '#ff6fa1'];
  for (let i = 0; i < n; i++) {
    const p = document.createElement('i');
    p.style.cssText = `left:${50 + (Math.random() - .5) * 70}%;background:${cols[i % cols.length]};--dx:${(Math.random() - .5) * 220}px;--dy:${-(160 + Math.random() * 260)}px;--rot:${(Math.random() - .5) * 900}deg;animation-delay:${Math.random() * 120}ms`;
    box.appendChild(p);
  }
  document.body.appendChild(box);
  setTimeout(() => box.remove(), 2000);
}

/* ---------------------------------------------------------------- NOTAS */
function gradesOf(sid) {
  if (!state.grades[sid]) {
    const ex = state.exams.filter(e => e.subjectId === sid).sort((a, b) => b.date.localeCompare(a.date))[0];
    state.grades[sid] = Gr.emptyGrades(Math.max(5, ex?.target ?? 7));
  }
  return state.grades[sid];
}
const n2 = x => num(Gr.r2(x), 2);
const gfmt = x => (x == null ? '' : String(x).replace('.', ','));
function readNum(v) { const n = Number(String(v).replace(',', '.')); return Number.isFinite(n) ? n : 0; }

function notasSummary(g) {
  const c = Gr.computeGrades(g);
  const big = c.finished ? n2(c.final) : c.provisional != null ? n2(c.provisional) : '–';
  const lab = c.finished ? 'Nota final' : c.provisional != null ? 'Media de lo calificado' : 'Aún sin notas';
  const L = [];
  if (c.gradedWeight > 0 && !c.finished) L.push(`Llevas asegurados <b>${n2(c.secured)}</b> puntos de 10: has evaluado el ${num(c.gradedWeight, 0)} % de la asignatura.`);
  if (!c.finished && c.pendingWeight > 0 && c.target != null) {
    if (c.needed <= 0) L.push(`🎉 Tu objetivo (${num(c.target, 1)}) ya está asegurado, pase lo que pase en lo que queda.`);
    else if (c.needed > 10) L.push(`Con lo que queda, el máximo posible es <b>${n2(c.maxPossible)}</b>: tu objetivo de ${num(c.target, 1)} ya no se alcanza. Puedes bajarlo arriba.`);
    else L.push(`Para llegar a tu <b>${num(c.target, 1)}</b> necesitas una media de <b>${n2(c.needed)}</b> en lo que te queda (${num(c.pendingWeight, 0)} % de la nota).`);
    if (c.passNeeded > 10) L.push('⚠️ Ni con un 10 en lo que queda llegarías al 5.');
    else if (c.passNeeded > 0 && c.target > 5) L.push(`Para aprobar (5): una media de ${n2(c.passNeeded)}.`);
  }
  for (const comp of c.components) if (comp.min != null && !comp.done) L.push(`En «${esc(comp.name)}» necesitas al menos un ${num(comp.min, 1)} para que haga media.`);
  for (const comp of c.belowMin) L.push(`⚠️ No llegas al mínimo de ${num(comp.min, 1)} en «${esc(comp.name)}» (tienes ${n2(comp.avg)}). Según tu guía docente, la asignatura podría quedar suspensa aunque la media dé más: compruébalo.`);
  if (c.finished) L.push(c.reachedTarget ? `🏆 ¡Objetivo superado! Tu objetivo era un ${num(c.target, 1)}.` : c.final >= 5 && !c.belowMin.length ? `Aprobada. Tu objetivo era un ${num(c.target, 1)}.` : '');
  if (Math.abs(c.weightSum - 100) > 0.01) L.push(`⚠️ Los apartados suman ${num(c.weightSum, 1)} %, no 100 %. Revisa los porcentajes de la guía docente.`);
  return `<div class="gsum card${c.reachedTarget ? ' win' : ''}"><div class="gsh"><small>${lab}</small><b>${big}</b></div>${c.gradedWeight > 0 ? `<div class="bar"><i style="width:${Math.min(100, c.gradedWeight)}%"></i></div>` : ''}${L.filter(Boolean).map(x => `<p>${x}</p>`).join('')}</div>`;
}

function subjectGrades(s) {
  const sid = s.id, g = gradesOf(sid), c = Gr.computeGrades(g);
  let h = `<div id="gsum">${notasSummary(g)}</div>`;
  for (const e of state.exams.filter(e => e.subjectId === sid && e.result?.grade != null && !g.items.some(i => i.examId === e.id) && !(g.skipped || []).includes(e.id))) {
    h += `<div class="card notice"><p>Apuntaste un <b>${num(e.result.grade, 2)}</b> en el examen del ${dmed(e.date)}. ¿Lo añado a tus notas?</p><div class="row-gap"><button class="btn small" data-act="g-import" data-id="${e.id}">Añadir</button><button class="btn small sec" data-act="g-skip-import" data-id="${e.id}">No</button></div></div>`;
  }
  h += `<h2 class="sh">Objetivo</h2><div class="list">
    <div class="row"><span class="rl">Nota final objetivo</span><div class="stepper"><button data-act="g-target" data-d="-0.5">−</button><b>${num(g.target, 1)}</b><button data-act="g-target" data-d="0.5">+</button></div></div>
    <label class="row"><span class="rl">Premio<small>Si la nota final supera el objetivo</small></span><input class="ginp gprize" data-g="reward" value="${esc(g.reward || '')}" placeholder="Opcional" maxlength="80"></label></div>`;
  h += `<h2 class="sh">Evaluación</h2>`;
  for (const comp of c.components) {
    h += `<div class="gcomp card">
      <div class="gch"><input class="ginp gname" data-g="cname" data-id="${comp.id}" value="${esc(comp.name)}" aria-label="Nombre del apartado" maxlength="40">
        <label class="gpct"><input class="ginp num" data-g="cweight" data-id="${comp.id}" inputmode="decimal" value="${gfmt(comp.weight)}" aria-label="Porcentaje"><span>%</span></label>
        <button class="gx" data-act="g-del-comp" data-id="${comp.id}" aria-label="Borrar apartado">×</button></div>
      <label class="gmin"><span>Nota mínima para hacer media</span><input class="ginp num" data-g="cmin" data-id="${comp.id}" inputmode="decimal" value="${gfmt(comp.min)}" placeholder="—"></label>
      ${comp.items.length ? `<div class="gitems"><div class="gihead"><span>Prueba</span><span>Nota</span><span>Peso</span><span></span></div>${comp.items.map(i => `<div class="gitem">
        <input class="ginp" data-g="iname" data-id="${i.id}" value="${esc(i.name)}" aria-label="Nombre de la prueba" maxlength="40">
        <input class="ginp num gg" data-g="igrade" data-id="${i.id}" inputmode="decimal" value="${gfmt(i.grade)}" placeholder="–" aria-label="Nota">
        <input class="ginp num" data-g="iweight" data-id="${i.id}" inputmode="decimal" value="${gfmt(i.weight)}" aria-label="Peso dentro del apartado">
        <button class="gx" data-act="g-del-item" data-id="${i.id}" aria-label="Borrar nota">×</button></div>`).join('')}</div>` : ''}
      <div class="gfoot"><button class="txt-btn" data-act="g-add-item" data-id="${comp.id}">+ Añadir nota</button><span class="gavg" data-avg="${comp.id}">${comp.avg != null ? `Media: ${n2(comp.avg)}` : 'Sin nota aún'}</span></div></div>`;
  }
  h += `<div class="actions"><button class="btn sec wide" data-act="g-add-comp">+ Añadir apartado</button></div>
    <p class="hint">Copia los apartados y porcentajes de la guía docente. Si una prueba aún no la has hecho, añádela <b>sin nota</b>: así la app sabe cuánto pesa lo que te queda. El <b>peso</b> reparte el apartado entre sus notas.</p>`;
  return h;
}

let gradeSaveT = null;
function gradeInput(el) {
  const g = gradesOf(ui.subjectId), k = el.dataset.g, id = el.dataset.id, v = el.value;
  const nOrNull = x => { const t = String(x).trim(); if (t === '') return null; return Math.max(0, readNum(t)); };
  if (k === 'reward') g.reward = v.slice(0, 80);
  else if (k[0] === 'c') {
    const c = g.components.find(x => x.id === id); if (!c) return;
    if (k === 'cname') c.name = v.slice(0, 40);
    if (k === 'cweight') c.weight = Math.min(100, nOrNull(v) ?? 0);
    if (k === 'cmin') { const n = nOrNull(v); c.min = n == null ? null : Math.min(10, n); }
  } else {
    const i = g.items.find(x => x.id === id); if (!i) return;
    if (k === 'iname') i.name = v.slice(0, 40);
    if (k === 'igrade') { const n = nOrNull(v); i.grade = n == null ? null : Math.min(10, n); }
    if (k === 'iweight') { const n = nOrNull(v); i.weight = n == null ? 1 : n; }
  }
  const box = $('#gsum'); if (box) box.innerHTML = notasSummary(g);
  for (const comp of Gr.computeGrades(g).components) { const sp = document.querySelector(`[data-avg="${comp.id}"]`); if (sp) sp.textContent = comp.avg != null ? `Media: ${n2(comp.avg)}` : 'Sin nota aún'; }
  clearTimeout(gradeSaveT); gradeSaveT = setTimeout(() => S.save(state), 400);
}

/* -------------------------------------------------------------- EVENTOS */
async function onClick(ev) {
  const tab = ev.target.closest('[data-tab]:not([data-act])');
  if (tab) { closeSheet(); go(tab.dataset.tab); return; }
  const b = ev.target.closest('[data-act]');
  if (!b || b.disabled) return;
  const act = b.dataset.act, id = b.dataset.id;
  if (b.tagName === 'INPUT') return;
  switch (act) {
    case 'close': closeSheet(); return;
    case 'back': back(); return;
    case 'reload': navigator.serviceWorker?.getRegistration().then(r => r?.waiting?.postMessage('skip')); setTimeout(() => location.reload(), 300); return;
    case 'notice-ok': state.notice = 'v4'; await S.save(state); render(); return;
    case 'onb-go': state.onboarded = true; state.notice = 'v4'; await S.save(state); ui.prof = null; go('perfil'); return;
    case 'go-perfil': ui.prof = null; go('perfil'); return;
    case 'pf-set': ui.prof[b.dataset.k] = b.dataset.v; render(); return;
    case 'pf-like': { const l = ui.prof.likes; const i = l.indexOf(b.dataset.v); if (i >= 0) l.splice(i, 1); else l.push(b.dataset.v); render(); return; }
    case 'pf-save': {
      const first = !state.profile.done;
      S.applyProfile(state, ui.prof); ui.prof = null;
      if (first) { ui.stack = []; await commit(); go('hoy'); if (!state.subjects.length) setTimeout(() => subjectSheet(null), 350); else toast('Perfil guardado: he puesto la combinación recomendada en tus asignaturas (puedes cambiarla)'); return; }
      ui.stack.length ? back() : go('ajustes');
      return commit('Perfil guardado: repasos y combinaciones actualizados');
    }
    /* asignatura: tipo, método y pasos */
    case 'sj-kind': { const f = ui.sheet; f.skind = b.dataset.v; if (!f.id && !f.touched) f.passes = St.defaultPasses(state.profile, f.skind, S.uid); return subjectSheet(f.id, true); }
    case 'sj-method': ui.sheet.method = b.dataset.v; return subjectSheet(ui.sheet.id, true);
    case 'sj-pup': { const a = ui.sheet.passes, i = Number(b.dataset.i); if (i > 0) [a[i - 1], a[i]] = [a[i], a[i - 1]]; ui.sheet.touched = true; return subjectSheet(ui.sheet.id, true); }
    case 'sj-pdel': ui.sheet.passes.splice(Number(b.dataset.i), 1); ui.sheet.touched = true; return subjectSheet(ui.sheet.id, true);
    case 'sj-padd': { const n = (ui.sheet.newPass || '').trim(); if (!n) return; ui.sheet.passes.push({ id: S.uid('v'), name: n.slice(0, 40), k: null }); ui.sheet.newPass = ''; ui.sheet.touched = true; return subjectSheet(ui.sheet.id, true); }
    case 'sj-padd-k': { const a = St.ACT[b.dataset.v]; ui.sheet.passes.push({ id: S.uid('v'), name: a.name, k: a.k }); ui.sheet.touched = true; return subjectSheet(ui.sheet.id, true); }
    case 'sj-prec': ui.sheet.passes = St.defaultPasses(state.profile, ui.sheet.skind, S.uid); ui.sheet.touched = true; return subjectSheet(ui.sheet.id, true);
    /* vueltas, boletines, apartados y prioridades */
    case 'pass': {
      const t = S.topicOf(state, id); if (!t) return;
      const v = subjOf(t.subjectId).passes.find(x => x.id === b.dataset.p);
      const on = S.togglePass(state, id, b.dataset.p, today);
      const fresh = on && !ui.sched.get(id)?.st;
      return commit(on ? `✓ ${v?.name || 'Hecho'} · ${t.name}` : 'Desmarcado', on ? { label: fresh ? 'Valorar' : 'Registrar sesión', fn: () => { ui.study = newStudy({ subjectId: t.subjectId, picks: { [id]: null } }); studySheet(); } } : null);
    }
    case 'sheet-new': return bolSheet(id, null);
    case 'sheet-edit': return bolSheet(ui.subjectId, id);
    case 'sheet-bump': S.bumpSheet(state, ui.subjectId, id, Number(b.dataset.d)); return commit();
    case 'bol-save': {
      const total = Math.round(readNum($('#bolTotal').value));
      if (!(total > 0)) { toast('Indica cuántos ejercicios tiene'); return; }
      S.saveSheet(state, ui.sheet.sid, { id: ui.sheet.id, name: $('#bolName').value.trim() || 'Boletín', total, topicId: $('#bolTopic').value || null });
      closeSheet(); return commit('Boletín guardado');
    }
    case 'bol-del': if (!confirm('¿Borrar este boletín?')) return; S.deleteSheet(state, ui.sheet.sid, ui.sheet.id); closeSheet(); return commit('Boletín borrado');
    case 'topic-imp': { const t = S.topicOf(state, id); t.importance = b.dataset.v || null; return commit(t.importance ? `Prioridad ${St.IMP_LABEL[t.importance].toLowerCase()}: repasos recalculados` : 'Sin prioridad'); }
    case 'sub-imp': { const t = S.topicOf(state, id); const a = t.subs.find(x => x.id === b.dataset.a); if (!a) return; a.importance = St.IMPORTANCE[(St.IMPORTANCE.indexOf(a.importance) + 1) % 3]; return commit(); }
    case 'sub-del': { const t = S.topicOf(state, id); t.subs = t.subs.filter(x => x.id !== b.dataset.a); return commit(); }
    case 'sub-add': { const t = S.topicOf(state, id); const n = $('#subName').value.trim(); if (!n) return; t.subs.push({ id: S.uid('a'), name: n.slice(0, 120), importance: 'media' }); return commit(); }
    case 'prio': return prioSheet(id);
    case 'prio-copy': return copyText(St.priorityPrompt(subjOf(ui.sheet.id).name, S.topicsOfSubject(state, ui.sheet.id)), 'Prompt copiado: pégalo en Claude y adjunta tus apuntes y exámenes');
    case 'prio-read': {
      const parsed = St.parsePriorities(ui.sheet.text);
      if (!parsed.length) { toast('No encuentro temas con el formato «# 1 | Tema | alta | motivo». Pega la respuesta completa de Claude.'); return; }
      ui.sheet.preview = St.matchPriorities(parsed, S.topicsOfSubject(state, ui.sheet.id)); return prioSheet(ui.sheet.id);
    }
    case 'prio-back': ui.sheet.preview = null; return prioSheet(ui.sheet.id);
    case 'prio-apply': { const r = S.applyPriorities(state, ui.sheet.id, ui.sheet.preview, today); closeSheet(); return commit(`Prioridades aplicadas a ${r.updated} tema${r.updated === 1 ? '' : 's'}${r.created ? ` y ${r.created} nuevo${r.created === 1 ? '' : 's'}` : ''}`); }
    case 'rs-pass': { const a = ui.sheet.passes; const i = a.indexOf(b.dataset.p); if (i >= 0) a.splice(i, 1); else a.push(b.dataset.p); return reviewSheet(id); }
    case 'pick-pass': { const m = ui.study.passes; const a = m[id] = m[id] || []; const i = a.indexOf(b.dataset.p); if (i >= 0) a.splice(i, 1); else a.push(b.dataset.p); return studySheet(); }
    /* hoy y calendario */
    case 'study': ui.study = newStudy({ subjectId: b.dataset.subject || state.subjects[0]?.id }); return studySheet();
    case 'study-topic': { const t = S.topicOf(state, id); ui.study = newStudy({ subjectId: t.subjectId, picks: { [id]: null } }); return studySheet(); }
    case 'review': return reviewSheet(id);
    case 'task': return reviewSheet(id, b.dataset.p || null);
    case 'mock': return mockSheet(id);
    case 'mock-done': { const g = String(ui.sheet?.grade || '').replace(',', '.'); S.markMock(state, id, today, g === '' ? null : Number(g)); const early = ui.sheet?.early; closeSheet(); return commit(early ? 'Anotado como práctica; el final sigue en el plan' : 'Simulacro hecho 💪'); }
    case 'design': return designSheet(id);
    case 'dz-fmt': { const fm = ui.sheet.formats, k = b.dataset.v; if (fm[k]) delete fm[k]; else fm[k] = 1; return designSheet(ui.sheet.id, true); }
    case 'dz-open': ui.sheet.open = b.dataset.v; return designSheet(ui.sheet.id, true);
    case 'dz-must': { const a = ui.sheet.must, i = a.indexOf(b.dataset.v); if (i >= 0) a.splice(i, 1); else a.push(b.dataset.v); return designSheet(ui.sheet.id, true); }
    case 'dz-rd': ui.sheet.reviewDays = Math.max(0, Math.min(21, ui.sheet.reviewDays + Number(b.dataset.d))); return designSheet(ui.sheet.id, true);
    case 'dz-read': {
      const r = St.readExamText(ui.sheet.notes);
      if (!Object.keys(r.formats).length && r.open === 'no' && !r.penalty && !r.past) { toast('No he reconocido nada: marca las opciones a mano o usa el prompt para Claude'); return; }
      Object.assign(ui.sheet, { formats: Object.keys(r.formats).length ? r.formats : ui.sheet.formats, open: r.open, penalty: r.penalty, past: r.past || ui.sheet.past });
      designSheet(ui.sheet.id, true); toast('He marcado lo que he entendido: revísalo'); return;
    }
    case 'dz-prompt': ui.sheet.claude = true; await copyText(St.examPrompt(subjOf(ui.sheet.id).name, ui.sheet.notes), 'Prompt copiado: pégalo en Claude con la guía docente'); if (ui.sheet?.kind === 'design') designSheet(ui.sheet.id, true); return;
    case 'dz-reply': {
      const r = St.parseExamReply(ui.sheet.reply);
      if (!Object.keys(r.formats).length && r.open == null) { toast('No encuentro líneas como «TEST: 60»'); return; }
      ui.sheet.formats = r.formats; if (r.open) ui.sheet.open = r.open; if (r.penalty != null) ui.sheet.penalty = r.penalty;
      if (r.summary) ui.sheet.notes = (ui.sheet.notes ? ui.sheet.notes + '\n' : '') + 'Claude: ' + r.summary;
      designSheet(ui.sheet.id, true); toast('Leído: revísalo'); return;
    }
    case 'dz-make': {
      const o = dzOpts(), ex = S.activeExams(state).find(e => e.subjectId === ui.sheet.id && e.date >= today);
      if (o.end && ex && o.end >= ex.date) { toast('Las vueltas tienen que acabar antes del examen'); return; }
      if (o.end && o.end < o.start) { toast('La fecha de fin es anterior a la de inicio'); return; }
      ui.sheet.result = S.designPlanFor(state, ui.sheet.id, o, today); ui.sheet.view = 'result'; return designSheet(ui.sheet.id, true);
    }
    case 'dz-back': ui.sheet.view = 'form'; return designSheet(ui.sheet.id, true);
    case 'dz-apply': {
      const sid = ui.sheet.id, d = ui.sheet.result;
      const lost = S.lostTicks(state, sid, d.steps);
      if (lost && !confirm(`Se borrarán las marcas de pasos que desaparecen en ${lost} tema${lost === 1 ? '' : 's'}. ¿Seguir?`)) return;
      S.applyDesign(state, sid, d, dzOpts()); closeSheet(); ui.subTab = 'plan';
      return commit('Plan creado: mira «Día a día»');
    }
    /* plan */
    case 'plan-create': S.savePlan(state, id, { start: today }); return commit('Plan creado');
    case 'plan-off': if (!confirm('¿Quitar el plan? Tus temas y repasos no se borran.')) return; S.savePlan(state, id, { start: null }); return commit('Plan quitado');
    case 'plan-rd': { const sj = S.subjectOf(state, id); S.savePlan(state, id, { reviewDays: sj.plan.reviewDays + Number(b.dataset.d) }); return commit(); }
    case 'plan-set': S.savePlan(state, id, { [b.dataset.k]: b.dataset.v }); return commit('Plan recalculado');
    /* clases */
    case 'slot-add': { const r = S.addSlot(state, id, { wd: $('#slWd').value, from: $('#slFrom').value, to: $('#slTo').value, kind: $('#slKind').value.trim() }); if (!r) { toast('Revisa las horas'); return; } return commit('Clase añadida'); }
    case 'slot-del': S.deleteSlot(state, id, b.dataset.a); return commit();
    case 'att-min': { const sj = S.subjectOf(state, id); const v = Math.max(0, Math.min(100, (sj.attendance.min || 0) + Number(b.dataset.d))); sj.attendance.min = v || null; return commit(); }
    case 'miss': { const on = S.toggleMissed(state, id, b.dataset.date); return commit(on ? 'Falta anotada' : 'Falta quitada'); }
    case 'sess': return sessSheet(id);
    case 'sess-copy': return copyText(P.sessionsPrompt(subjOf(ui.sheet.id).name, S.topicsOfSubject(state, ui.sheet.id)), 'Prompt copiado: pégalo en Claude con el programa de clases');
    case 'sess-read': { const list = P.parseSessions(ui.sheet.text); if (!list.length) { toast('No encuentro líneas con el formato «AAAA-MM-DD | título | clave | motivo»'); return; } ui.sheet.preview = list; return sessSheet(ui.sheet.id); }
    case 'sess-back': ui.sheet.preview = null; return sessSheet(ui.sheet.id);
    case 'sess-apply': { const n = S.applySessions(state, ui.sheet.id, ui.sheet.preview); closeSheet(); return commit(`${n} sesiones guardadas`); }
    case 'sess-rel': { const v = subjOf(id).sessions.find(z => z.id === b.dataset.a); if (!v) return; const ks = P.SESSION_REL.map(r => r[0]); S.setSessionRel(state, id, v.id, ks[(ks.indexOf(v.rel) + 1) % ks.length]); return commit(); }
    case 'sess-del': S.deleteSession(state, id, b.dataset.a); return commit();
    case 'off-day': { const L = state.settings.load, i = Number(b.dataset.v); L.offDays = L.offDays.includes(i) ? L.offDays.filter(x => x !== i) : [...L.offDays, i].sort(); return commit('Plan recalculado'); }
    case 'hol-add': { const from = $('#holFrom').value, to = $('#holTo').value; if (!from) { toast('Elige el primer día'); return; } S.addHoliday(state, { from, to, name: $('#holName').value.trim() }); return commit('Vacaciones añadidas'); }
    case 'hol-del': S.deleteHoliday(state, id); return commit();
    case 'go-ajustes': go('ajustes'); return;
    case 'log': return logSheet(id);
    case 'cal-go': go('calendario', { calDate: b.dataset.date, calOffset: monthOffset(b.dataset.date) }); return;
    case 'cal-day': ui.calDate = b.dataset.date; render(); return;
    case 'cal-nav': { const d = Number(b.dataset.d); if (d === 0) { ui.calOffset = 0; ui.calDate = today; } else ui.calOffset += d; render(); return; }
    /* registrar */
    case 'review-rate': {
      const keepPass = ui.sheet?.pass;
      const t = S.topicOf(state, id); if (!t) return;
      const kind = ui.sched.get(id)?.st ? 'review' : 'learn';
      const mins = ui.sheet?.minutes || '', passes = ui.sheet?.passes || [];
      const made = S.recordSession(state, { date: today, minutes: mins, items: [{ topicId: id, kind, rating: Number(b.dataset.r), passes }] });
      closeSheet(); void keepPass;
      refresh();
      const nk = ui.nextTask.get(id);
      return commit(`${RATE_EMOJI[b.dataset.r]} Guardado${nk ? ` · próximo: ${taskLabel(nk)} ${rel(SR.fromDay(nk.day))}` : ''}`, { label: 'Deshacer', fn: () => undoSession(made[0]?.sid) });
    }
    case 'study-subj': ui.study.subjectId = id; ui.study.picks = {}; ui.study.kinds = {}; return studySheet();
    case 'pick': {
      const p = ui.study.picks;
      if (id in p) delete p[id];
      else { p[id] = null; const t = S.topicOf(state, id), np = t && P.nextPass(subjOf(t.subjectId), t); if (np && !(ui.study.passes[id] || []).length) ui.study.passes[id] = [np.id]; }
      return studySheet();
    }
    case 'pick-kind': ui.study.kinds[id] = b.dataset.v; ui.study.picks[id] = null; return studySheet();
    case 'pick-rate': ui.study.picks[id] = Number(b.dataset.r); return studySheet();
    case 'study-add-topic': {
      const n = (ui.study.newName || '').trim(); if (!n || !ui.study.subjectId) return;
      const [t] = S.addTopics(state, ui.study.subjectId, [{ name: n, difficulty: 'media' }], today);
      ui.study.newName = ''; ui.study.picks[t.id] = null; await S.save(state); return studySheet();
    }
    case 'study-save': {
      const f = ui.study;
      const items = Object.entries(f.picks).filter(([, r]) => r).map(([topicId, rating]) => {
        const studied = (S.eventsByTopic(state).get(topicId) || []).some(e => e.date <= f.date);
        return { topicId, rating, kind: f.kinds[topicId] || (studied ? 'review' : 'learn'), passes: f.passes[topicId] || [] };
      });
      const made = S.recordSession(state, { date: f.date || today, minutes: f.minutes, subjectId: f.subjectId, items });
      ui.study = null; closeSheet();
      return commit(items.length ? `Guardado: ${items.length} tema${items.length === 1 ? '' : 's'}` : 'Tiempo guardado', made.length ? { label: 'Deshacer', fn: () => undoSession(made[0].sid) } : null);
    }
    case 'log-del': { const l = state.log.find(x => x.id === id); if (!l) return; S.deleteLog(state, id); closeSheet(); return commit('Registro borrado'); }
    /* asignaturas */
    case 'new-subject': return subjectSheet(null);
    case 'edit-subject': return subjectSheet(id);
    case 'sj-color': ui.sheet.color = b.dataset.v; for (const x of document.querySelectorAll('.cdot')) x.setAttribute('aria-pressed', String(x.dataset.v === b.dataset.v)); return;
    case 'sj-save': {
      const f = ui.sheet, n = (f.name || '').trim(); if (!n) { toast('Escribe el nombre'); return; }
      const passes = f.passes.map(v => ({ ...v, name: v.name.trim() })).filter(v => v.name);
      if (f.id) {
        const keep = new Set(passes.map(v => v.id));
        const lost = S.topicsOfSubject(state, f.id).filter(t => Object.keys(t.passes || {}).some(k => !keep.has(k))).length;
        if (lost && !confirm(`Has quitado pasos que ya tenías marcados en ${lost} tema${lost === 1 ? '' : 's'}. ¿Borrar esas marcas?`)) return;
      }
      const s = S.saveSubject(state, { id: f.id, name: n.slice(0, 60), color: f.color, kind: f.skind, method: f.method, passes });
      const isNew = !ui.sheet.id;
      closeSheet(); state.onboarded = true;
      if (isNew) { await S.save(state); go('asignatura', { subjectId: s.id, subTab: 'temas' }); setTimeout(() => addTopicsSheet(s.id), 350); return; }
      return commit('Asignatura guardada');
    }
    case 'sj-del': {
      const s = S.subjectOf(state, id); if (!s || !confirm(`¿Borrar «${s.name}» con sus temas, exámenes y notas? Las horas estudiadas se quedan en el calendario.`)) return;
      S.deleteSubject(state, id); closeSheet(); ui.stack = []; ui.view = 'temas'; return commit('Asignatura borrada');
    }
    case 'open-subject': closeSheet(); go('asignatura', { subjectId: id, subTab: b.dataset.tab || 'temas' }); return;
    case 'subtab': ui.subTab = b.dataset.v; render(); return;
    case 'add-topics': return addTopicsSheet(id);
    case 'tp-diff': ui.sheet.diff = b.dataset.v; for (const x of b.parentElement.children) x.setAttribute('aria-pressed', String(x === b)); return;
    case 'tp-save': {
      const list = S.parseTopicList($('#tpText').value, ui.sheet.diff);
      if (!list.length) { toast('Escribe al menos un tema'); return; }
      S.addTopics(state, id, list, today); closeSheet(); return commit(`${list.length} tema${list.length === 1 ? '' : 's'} añadido${list.length === 1 ? '' : 's'}`);
    }
    case 'prompt-list': return copyText(C.PROMPTS.topicList({ subject: subjOf(id).name }), 'Prompt copiado: pégalo en Claude con tus apuntes y pega aquí su respuesta');
    case 'prompt': { const t = S.topicOf(state, id); if (!t) return; return copyText(C.PROMPTS[b.dataset.k]({ topic: t.name, subject: subjOf(t.subjectId).name }), 'Prompt copiado: pégalo en Claude junto a tus apuntes'); }
    /* temas */
    case 'topic': closeSheet(); go('tema', { topicId: id }); return;
    case 'topic-diff': { const t = S.topicOf(state, id); t.difficulty = b.dataset.v; return commit('Dificultad cambiada: repasos recalculados'); }
    case 'edit-topic': return topicEditSheet(id);
    case 'te-save': { const t = S.topicOf(state, id); const n = $('#teName').value.trim(); if (n) t.name = n.slice(0, 120); const ns = $('#teSubj').value; if (ns && ns !== t.subjectId) { t.subjectId = ns; t.position = 9999; } closeSheet(); return commit('Tema guardado'); }
    case 'te-move': S.moveTopic(state, id, Number(b.dataset.d)); await S.save(state); toast(Number(b.dataset.d) < 0 ? 'Subido' : 'Bajado'); return;
    case 'te-del': { const t = S.topicOf(state, id); if (!t || !confirm(`¿Borrar «${t.name}» y su historial de repasos?`)) return; S.deleteTopic(state, id); closeSheet(); back(); return commit('Tema borrado'); }
    case 'move-due': return moveDueSheet(id);
    case 'move-to': case 'move-save': {
      const x = ui.sched.get(id); const d = act === 'move-to' ? b.dataset.date : $('#mvDate').value;
      if (!d || !x?.st || d <= x.st.lastDate) { toast('Elige un día posterior a la última sesión'); return; }
      S.setManualDue(state, id, d, x.st.lastDate); closeSheet(); return commit(`Repaso movido a ${rel(d)}`);
    }
    case 'move-clear': S.setManualDue(state, id, null); closeSheet(); return commit('Fecha calculada otra vez');
    case 'timer-topic': { const t = S.topicOf(state, id); ui.timerCtx = { mode: ui.timerCtx?.mode || 'pomodoro' }; return timerStartSheet({ subjectId: t.subjectId, topicId: id }); }
    /* exámenes */
    case 'new-exam': return examSheet(null, id);
    case 'edit-exam': return examSheet(id);
    case 'ex-save': {
      const date = $('#exDate').value; if (!date) { toast('Elige la fecha'); return; }
      const gtxt = $('#exGrade').value.trim();
      const e = S.saveExam(state, { id: ui.sheet.id || undefined, subjectId: ui.sheet.sid, date, time: $('#exTime').value, name: $('#exName').value.trim(), target: Math.min(10, Math.max(0, readNum($('#exTarget').value) || 7)), reward: $('#exReward').value.trim() });
      e.result = gtxt ? { grade: Math.min(10, Math.max(0, readNum(gtxt))) } : null;
      closeSheet(); return commit('Examen guardado');
    }
    case 'ex-del': if (!confirm('¿Borrar este examen?')) return; S.deleteExam(state, id); closeSheet(); return commit('Examen borrado');
    /* progreso */
    case 'prog': ui.prog = b.dataset.v; render(); return;
    case 'prog-cromos': go('progreso', { prog: 'cromos' }); return;
    case 'heat': ui.heat = b.dataset.v; ui.heatOffset = 0; render(); return;
    case 'heat-nav': ui.heatOffset += Number(b.dataset.d); render(); return;
    case 'heat-month': { const [y0, m0] = parts(today); ui.heat = 'mes'; ui.heatOffset = (Number(b.dataset.y) - y0) * 12 + Number(b.dataset.m) - (m0 - 1); render(); return; }
    case 'stats': ui.stats = b.dataset.v; ui.statsOffset = 0; render(); return;
    case 'stats-nav': ui.statsOffset += Number(b.dataset.d); render(); return;
    /* cromos */
    case 'open-pack': {
      const st = $('#sheet .packstage'); if (!st || st.classList.contains('open')) return;
      st.classList.add('open');
      const rd = matchMedia('(prefers-reduced-motion: reduce)').matches;
      setTimeout(() => { burst(st.closest('.rw').dataset.big === '1' ? 70 : 30); $('#sheet .packsum').hidden = false; $('#rwNext').hidden = false; }, rd ? 0 : 1300);
      return;
    }
    case 'trade': {
      const c = R.trade(state.rewards, b.dataset.v, today); if (!c) return;
      await S.save(state); render();
      ui.sheet = { kind: 'card' };
      openSheet(`<h2 class="center">¡Cambio hecho!</h2><p class="sub center">${R.TRADE[b.dataset.v]} repetidos por un cromo nuevo</p><div class="cardview">${cardHTML(c, { big: true })}</div><div class="actions"><button class="btn wide" data-act="close">Al álbum</button></div>`);
      burst(30); return;
    }
    case 'rw-next': closeSheet(); return;
    case 'card': return cardSheet(id);
    /* notas */
    case 'g-add-comp': { const g = gradesOf(ui.subjectId); g.components.push({ id: S.uid('gc'), name: 'Nuevo apartado', weight: 0, min: null }); return commit(); }
    case 'g-del-comp': { const g = gradesOf(ui.subjectId); const c = g.components.find(x => x.id === id); if (!c) return; if (g.items.some(i => i.compId === id) && !confirm(`¿Borrar «${c.name}» y sus notas?`)) return; g.components = g.components.filter(x => x.id !== id); g.items = g.items.filter(i => i.compId !== id); return commit(); }
    case 'g-add-item': { const g = gradesOf(ui.subjectId); const n = g.items.filter(i => i.compId === id).length; g.items.push({ id: S.uid('gi'), compId: id, name: `Nota ${n + 1}`, grade: null, weight: 1 }); return commit(); }
    case 'g-del-item': { const g = gradesOf(ui.subjectId); g.items = g.items.filter(i => i.id !== id); return commit(); }
    case 'g-target': { const g = gradesOf(ui.subjectId); g.target = Math.max(5, Math.min(10, (Number(g.target) || 7) + Number(b.dataset.d))); return commit(); }
    case 'g-import': { const e = S.examOf(state, id); const g = gradesOf(ui.subjectId); if (!e?.result || e.result.grade == null) return; const comp = g.components.find(c => /exam/i.test(c.name)) || [...g.components].sort((a, c) => c.weight - a.weight)[0]; if (!comp) { toast('Añade antes un apartado'); return; } g.items.push({ id: S.uid('gi'), compId: comp.id, name: `Examen del ${dmed(e.date)}`, grade: e.result.grade, weight: 1, examId: e.id }); return commit(`Nota añadida a «${comp.name}»`); }
    case 'g-skip-import': { const g = gradesOf(ui.subjectId); g.skipped = [...(g.skipped || []), id]; return commit(); }
    /* ajustes */
    case 'set-step': return setStep(b.dataset.k, Number(b.dataset.d));
    case 'srs-mode': state.settings.srs = SR.normalizeSrs({ ...state.settings.srs, mode: b.dataset.v }); return commit(b.dataset.v === 'pasos' ? 'Intervalos fijos: repasos recalculados' : 'Curva del olvido: repasos recalculados');
    case 'srs-reset': state.settings.srs = SR.normalizeSrs({ ...SR.DEFAULT_SRS, mode: state.settings.srs.mode, steps: state.settings.srs.steps, target: St.PROFILE_TARGET[state.profile.reviews], pace: St.PROFILE_PACE[state.profile.speed] }); return commit('Valores restablecidos');
    case 'export': return doExport();
    case 'export-legacy': return downloadText(S.legacyCopy() || '{}', `academia-version-anterior-${today}.json`);
    case 'reset-ask': {
      if (!confirm('¿Borrar asignaturas, temas, historial, exámenes y notas de este iPhone? Tus cromos se conservan. Si quieres, guarda antes una copia.')) return;
      const rw = state.rewards; state = S.emptyState(); state.rewards = rw; state.onboarded = false; state.notice = 'v4';
      ui.view = 'onb'; ui.stack = []; closeSheet(); return commit('Empiezas de cero');
    }
    /* temporizador */
    case 'fab': unlockAudio(); if (state.timer) return timerSheet(); return timerStartSheet({});
    case 'tm-mode': ui.timerCtx.mode = b.dataset.v; for (const x of b.parentElement.children) x.setAttribute('aria-pressed', String(x === b)); return;
    case 'timer-start': unlockAudio(); S.startTimer(state, { mode: ui.timerCtx.mode, ctx: { subjectId: ui.timerCtx.subjectId || null, topicId: ui.timerCtx.topicId || null } }); await S.save(state); lastPomo = null; render(); return timerSheet();
    case 'timer-open': return timerSheet();
    case 'timer-pause': S.pauseTimer(state); await S.save(state); timerSheet(); return;
    case 'timer-resume': S.resumeTimer(state); await S.save(state); timerSheet(); return;
    case 'timer-skip': S.skipBreak(state); await S.save(state); lastPomo = null; timerSheet(); return;
    case 'timer-cancel': if (!confirm('¿Descartar la sesión? No se registrará nada.')) return; S.cancelTimer(state); closeSheet(); return commit();
    case 'timer-finish': {
      const tm = state.timer; if (!tm) return;
      const mins = S.timerStudyMinutes(tm), ctx = tm.ctx || {};
      S.cancelTimer(state); await S.save(state); render();
      const t = S.topicOf(state, ctx.topicId);
      ui.study = newStudy({ minutes: String(mins), subjectId: ctx.subjectId || t?.subjectId || state.subjects[0]?.id, picks: t ? { [t.id]: null } : {} });
      return studySheet();
    }
  }
}

function monthOffset(iso) { const [y, m] = parts(iso), [y0, m0] = parts(today); return (y - y0) * 12 + (m - m0); }
async function undoSession(sid) { if (!sid) return; S.deleteSessionGroup(state, sid); await commit('Deshecho'); }
function unlockAudio() { try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); audio.resume?.(); } catch (e) {} }

async function onInput(ev) {
  const el = ev.target;
  if (el.dataset.g && ui.view === 'asignatura') return gradeInput(el);
  if (el.dataset.study && ui.study) { ui.study[el.dataset.study] = el.value; if (el.dataset.study === 'minutes') { const btn = document.querySelector('[data-act="study-save"]'); if (btn && !Object.keys(ui.study.picks).length) btn.disabled = !(Number(el.value) > 0); } return; }
  if (el.dataset.sheet && ui.sheet) { ui.sheet[el.dataset.sheet] = el.value; return; }
  if (el.dataset.sj && ui.sheet?.kind === 'subject') { ui.sheet[el.dataset.sj] = el.value; return; }
  if (el.dataset.sjPass && ui.sheet?.kind === 'subject') { const v = ui.sheet.passes[Number(el.dataset.sjPass)]; if (v) { v.name = el.value.slice(0, 40); v.k = null; ui.sheet.touched = true; } return; }
}

async function onChange(ev) {
  const el = ev.target;
  if (el.dataset.act === 'import' && el.files?.[0]) {
    try {
      const next = S.importJSON(await el.files[0].text());
      if (state.subjects.length && !confirm('¿Sustituir los datos de este dispositivo por los de la copia?')) return;
      state = next; state.onboarded = true; state.notice = 'v4'; ui.view = 'hoy'; ui.stack = [];
      return commit('Copia restaurada');
    } catch (e) { toast('No se pudo leer la copia: ' + e.message); }
    return;
  }
  if (el.dataset.plan === 'start') { if (!el.value) return render(); S.savePlan(state, el.dataset.id, { start: el.value }); return commit('Plan recalculado'); }
  if (el.dataset.plan === 'end') { S.savePlan(state, el.dataset.id, { end: el.value || null }); return commit('Plan recalculado'); }
  if (el.dataset.dz && ui.sheet?.kind === 'design') { ui.sheet[el.dataset.dz] = el.value || null; return; }
  if (el.dataset.term) { state.term[el.dataset.term] = el.value || null; return commit(); }
  if (el.dataset.study === 'date' && ui.study) { ui.study.date = el.value > today ? today : el.value || today; ui.study.picks = Object.fromEntries(Object.keys(ui.study.picks).map(k => [k, null])); return studySheet(); }
  if (el.hasAttribute('data-srs-steps')) {
    const steps = el.value.split(/[,;\s]+/).map(Number).filter(n => Number.isFinite(n) && n >= 1);
    if (!steps.length) { toast('Escribe al menos un número de días'); return render(); }
    state.settings.srs = SR.normalizeSrs({ ...state.settings.srs, steps });
    return commit(`Intervalos: ${state.settings.srs.steps.join(', ')} días`);
  }
  if (el.dataset.dzb && ui.sheet?.kind === 'design') { ui.sheet[el.dataset.dzb] = el.checked; return; }
  if (el.dataset.srsBool) { state.settings.srs = SR.normalizeSrs({ ...state.settings.srs, [el.dataset.srsBool]: el.checked }); return commit('Repasos recalculados'); }
  if (el.dataset.srsNum) {
    const [k, sub] = el.dataset.srsNum.split('.');
    const c = JSON.parse(JSON.stringify(state.settings.srs));
    const v = readNum(el.value);
    if (sub) c[k][sub] = v; else c[k] = v;
    state.settings.srs = SR.normalizeSrs(c);
    return commit('Repasos recalculados');
  }
}

/* ----------------------------------------------------------- utilidades */
async function copyText(text, msg) {
  try { await navigator.clipboard.writeText(text); toast(msg); }
  catch (e) { ui.sheet = { kind: 'copy' }; openSheet(`<h2>Copia el texto</h2><textarea class="inp area" rows="10" readonly>${esc(text)}</textarea><div class="actions"><button class="btn wide" data-act="close">Hecho</button></div>`); }
}
async function doExport() {
  const blob = new Blob([S.exportJSON(state)], { type: 'application/json' });
  const name = `academia-${today}.json`;
  try {
    const file = new File([blob], name, { type: 'application/json' });
    if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: 'Copia de Academia' }); return; }
  } catch (e) { if (e.name === 'AbortError') return; }
  downloadBlob(blob, name);
}
function downloadText(text, name) { downloadBlob(new Blob([text], { type: 'application/json' }), name); }
function downloadBlob(blob, name) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

let toastTimer = null;
function toast(msg, action) {
  const el = $('#toast');
  el.innerHTML = `<span>${esc(msg)}</span>${action ? ` <button class="toast-act" id="toastAct">${esc(action.label)}</button>` : ''}`;
  el.hidden = false;
  if (action) $('#toastAct').onclick = () => { el.hidden = true; action.fn?.(); };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, action ? 6000 : 3200);
}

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
