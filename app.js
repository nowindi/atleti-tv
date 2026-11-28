const channelNames = {
  DAZN: 'DAZN', M_PLUS: 'Movistar Plus+ Plan Libre',
  M_LALIGA: 'Movistar LaLiga', M_CHAMPIONS: 'Movistar Champions'
};
const tvChannels = new Set(['DAZN', 'M_PLUS']);
const SVG_NS = 'http://www.w3.org/2000/svg';
let matches = [], currentFilter = 'all';

function effectiveChannels(match) {
  if (match.verificationStatus !== 'verified') return [];
  return (match.channels || []).filter(channel => (match.channelEvidence?.[channel] || []).length);
}
function getViewingMode(match) {
  const channels = effectiveChannels(match);
  return channels.some(channel => tvChannels.has(channel)) ? 'tv' : channels.length ? 'ipad' : 'pending';
}
function sortDate(match) { return match.date || match.dateCandidates?.[0] || '9999'; }
function isUpcoming(match, today) {
  const days = match.dateCandidates?.length ? match.dateCandidates : match.date ? [match.date] : [];
  return !days.length || days.some(day => day >= today);
}
function isPending(match) {
  return getViewingMode(match) === 'pending' || match.scheduleStatus !== 'confirmed';
}
function isStale(checkedAt, now = Date.now()) {
  const stamp = Date.parse(checkedAt);
  return !Number.isFinite(stamp) || now - stamp > 48 * 3600 * 1000;
}
function createElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}
function createSvgIcon(kind, size = 16) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'icon');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.75');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  const add = (tag, attrs) => {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    svg.append(node);
  };
  if (kind === 'tv') {
    add('rect', { x: '2', y: '7', width: '20', height: '15', rx: '2' });
    add('polyline', { points: '17 2 12 7 7 2' });
  } else if (kind === 'ipad') {
    add('rect', { x: '4', y: '2', width: '16', height: '20', rx: '2' });
    add('line', { x1: '12', y1: '18', x2: '12.01', y2: '18' });
  } else if (kind === 'pending') {
    add('circle', { cx: '12', cy: '12', r: '10' });
    add('polyline', { points: '12 6 12 12 16 14' });
  } else if (kind === 'external') {
    add('path', { d: 'M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6' });
    add('polyline', { points: '15 3 21 3 21 9' });
    add('line', { x1: '10', y1: '14', x2: '21', y2: '3' });
  } else if (kind === 'chevron') {
    svg.setAttribute('class', 'icon icon-chevron');
    add('polyline', { points: '9 18 15 12 9 6' });
  }
  return svg;
}
function sourceLink(text, url) {
  const link = createElement('a', '');
  try {
    const target = new URL(url);
    if (target.protocol !== 'https:') return createElement('span', '', text);
    link.href = target.href;
  } catch { return createElement('span', '', text); }
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.append(createElement('span', '', text), createSvgIcon('external', 14));
  return link;
}
function dateDescription(match) {
  if (!match.date) return (match.dateLabel || 'Fecha pendiente') + ' · Hora pendiente';
  const date = new Date(match.date + 'T12:00:00Z').toLocaleDateString('es-ES', {
    weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Europe/Madrid'
  });
  return date + ' · ' + (match.time || 'Hora pendiente');
}
function formatShortDate(match) {
  if (!match.date) return match.dateLabel || 'Fecha pendiente';
  const formatted = new Date(match.date + 'T12:00:00Z').toLocaleDateString('es-ES', {
    weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Europe/Madrid'
  });
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}
function formatMonthHeading(match) {
  const iso = match.date || match.dateCandidates?.[0];
  if (!iso) return 'Fecha por confirmar';
  const label = new Date(iso + 'T12:00:00Z').toLocaleDateString('es-ES', {
    month: 'long', year: 'numeric', timeZone: 'Europe/Madrid'
  });
  return label.charAt(0).toUpperCase() + label.slice(1);
}
function formatFixtureTitle(match) {
  return match.home + ' vs ' + match.away;
}
function viewingLabel(mode) {
  if (mode === 'tv') return 'Ver en TV';
  if (mode === 'ipad') return 'Ver en iPad';
  return 'Operador pendiente';
}
function viewingCaption(mode) {
  if (mode === 'tv') return 'Según tu configuración';
  if (mode === 'ipad') return 'Según tu configuración';
  return 'Sin operador verificado';
}
const VALID_FILTERS = new Set(['all', 'tv', 'ipad', 'pending']);
function readFilterFromUrl() {
  if (typeof window === 'undefined') return 'all';
  const param = new URLSearchParams(window.location.search).get('filter');
  return VALID_FILTERS.has(param) ? param : 'all';
}
function syncFilterToUrl(filter) {
  if (typeof window === 'undefined' || !window.history?.replaceState) return;
  const url = new URL(window.location.href);
  if (filter === 'all') url.searchParams.delete('filter');
  else url.searchParams.set('filter', filter);
  window.history.replaceState(null, '', url.pathname + url.search + url.hash);
}
function setFilter(nextFilter, updateUrl = true) {
  currentFilter = VALID_FILTERS.has(nextFilter) ? nextFilter : 'all';
  if (updateUrl) syncFilterToUrl(currentFilter);
  document.querySelectorAll('nav button').forEach(item => {
    const active = item.dataset.filter === currentFilter;
    item.classList.toggle('active', active);
    item.setAttribute('aria-pressed', String(active));
  });
  renderMatches();
}
function renderNextMatch(upcoming, today) {
  const host = document.querySelector('#next-match');
  if (!host) return;
  host.replaceChildren();
  const next = upcoming[0];
  if (!next) {
    const body = createElement('div', 'next-match__body');
    const heading = createElement('h2', 'next-match__title', 'Sin próximos partidos');
    heading.id = 'next-match-heading';
    body.append(heading, createElement('p', 'next-match__placeholder', 'No hay encuentros programados a partir de hoy en el calendario oficial.'));
    host.append(body);
    return;
  }
  const mode = getViewingMode(next);
  const channels = effectiveChannels(next);

  const top = createElement('div', 'next-match__top');
  const label = createElement('span', 'next-match__label', next.date === today ? 'Partido de hoy' : 'Próximo partido');
  const comp = createElement('span', 'next-match__comp', next.competition);
  top.append(label, comp);

  const main = createElement('div', 'next-match__main');
  const heading = createElement('h2', 'next-match__title', formatFixtureTitle(next));
  heading.id = 'next-match-heading';
  const when = createElement('div', 'next-match__when');
  const timeEl = createElement('span', 'next-match__time', next.time || 'Por confirmar');
  const dateEl = createElement('span', 'next-match__date', formatShortDate(next));
  when.append(timeEl, dateEl);
  main.append(heading, when);

  const foot = createElement('div', 'next-match__foot');
  const verdict = createElement('span', 'next-match__verdict next-match__verdict--' + mode);
  verdict.append(createSvgIcon(mode, 16), createElement('span', '', viewingLabel(mode)));
  const channelWrap = createElement('div', 'next-match__channels');
  if (channels.length) {
    for (const channel of channels) {
      channelWrap.append(createElement('span', 'next-match__chip', channelNames[channel] || channel));
    }
  } else {
    channelWrap.append(createElement('span', 'next-match__chip', 'Operador pendiente'));
  }
  foot.append(verdict, channelWrap);
  host.append(top, main, foot);
}
function renderFilterCounts(upcoming) {
  const counts = {
    all: upcoming.length,
    tv: upcoming.filter(match => getViewingMode(match) === 'tv').length,
    ipad: upcoming.filter(match => getViewingMode(match) === 'ipad').length,
    pending: upcoming.filter(match => isPending(match)).length
  };
  for (const [key, value] of Object.entries(counts)) {
    const badge = document.querySelector('[data-count="' + key + '"]');
    if (badge) badge.textContent = String(value);
  }
}
function buildMatchCard(match) {
  const mode = getViewingMode(match);
  const card = createElement('article', 'match match--' + mode);
  const grid = createElement('div', 'match__grid');

  const when = createElement('div', 'match__when');
  const dateEl = createElement('span', 'match__date', formatShortDate(match));
  const timeEl = createElement(
    'span',
    match.time ? 'match__time' : 'match__time match__time--pending',
    match.time || 'Hora pendiente'
  );
  when.append(dateEl, timeEl);

  const body = createElement('div', 'match__body');
  body.append(
    createElement('span', 'match__comp', match.competition),
    createElement('h3', '', formatFixtureTitle(match))
  );
  const activeChannels = effectiveChannels(match);
  if (activeChannels.length) {
    const channels = createElement('div', 'channels');
    for (const channel of activeChannels) {
      channels.append(createElement('span', 'chip ' + (tvChannels.has(channel) ? 'tv' : 'ipad'), channelNames[channel] || channel));
    }
    body.append(channels);
  }

  const modeCol = createElement('div', 'match__mode');
  const badge = createElement('span', 'view-badge view-badge--' + mode);
  badge.append(createSvgIcon(mode, 16), createElement('span', '', viewingLabel(mode)));
  modeCol.append(badge);
  if (mode !== 'pending') {
    modeCol.append(createElement('span', 'view-caption', viewingCaption(mode)));
  }

  grid.append(when, body, modeCol);
  card.append(grid);

  if (match.scheduleStatus !== 'confirmed' || match.verificationStatus !== 'verified') {
    const notices = createElement('div', 'match__notices');
    if (match.scheduleStatus !== 'confirmed') {
      notices.append(createElement('p', 'match__notice', 'Fecha u hora pendiente de confirmación oficial.'));
    }
    if (match.verificationStatus !== 'verified') {
      notices.append(createElement('p', 'match__notice', 'Encuentro conservado del histórico, sin verificar en el calendario actual.'));
    }
    card.append(notices);
  }

  const details = createElement('details', 'evidence');
  const summary = createElement('summary', '');
  summary.append(createSvgIcon('chevron', 16), createElement('span', '', 'Fuentes y comprobación'));
  details.append(summary);
  const list = createElement('div', 'evidence__list');
  const schedule = createElement('p');
  schedule.append(sourceLink('Calendario oficial', match.scheduleSource || match.source));
  list.append(schedule);
  for (const channel of activeChannels) {
    for (const proof of match.channelEvidence[channel]) {
      const p = createElement('p');
      p.append(sourceLink(channelNames[channel] || channel, proof.url), createElement('span', '', ': ' + proof.text));
      list.append(p);
    }
  }
  if (match.channelCheckedAt) {
    list.append(createElement('small', '', 'Operadores consultados: ' + formatStamp(match.channelCheckedAt)));
  }
  details.append(list);
  card.append(details);
  return card;
}
function renderMatches() {
  const container = document.querySelector('#matches');
  const statusEl = document.querySelector('#filter-status');
  container.replaceChildren();
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Madrid' });
  const upcoming = matches.filter(match => isUpcoming(match, today));
  renderNextMatch(upcoming, today);
  renderFilterCounts(upcoming);

  const filtered = upcoming.filter(match =>
    currentFilter === 'all' || (currentFilter === 'pending' ? isPending(match) : getViewingMode(match) === currentFilter)
  );
  if (statusEl) {
    statusEl.textContent = filtered.length === 1 ? '1 encuentro' : filtered.length + ' encuentros';
  }
  if (!filtered.length) {
    const empty = createElement('div', 'state-msg');
    empty.append(createElement('p', '', 'No hay partidos programados para este filtro.'));
    if (currentFilter !== 'all') {
      const reset = createElement('button', 'btn-reset', 'Ver todos los partidos');
      reset.type = 'button';
      reset.addEventListener('click', () => setFilter('all'));
      empty.append(reset);
    }
    container.append(empty);
    return;
  }

  const groups = new Map();
  for (const match of filtered) {
    const key = formatMonthHeading(match);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(match);
  }
  for (const [monthLabel, items] of groups.entries()) {
    const group = createElement('div', 'month-group');
    group.append(createElement('p', 'month-title', monthLabel));
    const list = createElement('div', 'match-list');
    for (const match of items) list.append(buildMatchCard(match));
    group.append(list);
    container.append(group);
  }
}
function formatStamp(stamp) {
  return new Date(stamp).toLocaleString('es-ES', { timeZone: 'Europe/Madrid' });
}
function formatIsoDateEs(iso) {
  const label = new Date(iso + 'T12:00:00Z').toLocaleDateString('es-ES', {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Europe/Madrid'
  });
  return label;
}
function describeState(state) {
  if (Array.isArray(state)) return state.map(c => channelNames[c] || c).join(', ') || 'Operador pendiente';
  if (!state) return 'No figuraba en el calendario';
  const parts = [];
  if (state.date) {
    parts.push(formatIsoDateEs(state.date));
    parts.push(state.time || 'hora pendiente');
  } else {
    parts.push(state.dateLabel || 'fecha pendiente');
    parts.push('hora pendiente');
  }
  parts.push((state.channels || []).map(c => channelNames[c] || c).join(', ') || 'Operador pendiente');
  return parts.join(', ');
}
function renderHistory(history) {
  const container = document.querySelector('#changes');
  container.replaceChildren();
  for (const change of history.slice(-12).reverse()) {
    const match = matches.find(item => item.id === change.matchId);
    const item = createElement('div', 'change');
    const head = createElement('div', 'change__head');
    head.append(createElement('strong', '', match ? formatFixtureTitle(match) : change.matchId));
    const kind = change.kind === 'added' ? 'Añadido' : change.kind === 'unverified' ? 'Sin verificar' : 'Actualizado';
    head.append(createElement('span', 'change__kind', kind));
    item.append(head);
    item.append(createElement('small', '', formatStamp(change.at)));
    if (change.before) item.append(createElement('p', '', 'Antes: ' + describeState(change.before)));
    item.append(createElement('p', '', 'Ahora: ' + describeState(change.after)));
    container.append(item);
  }
  if (!history.length) container.textContent = 'Todavía no se han registrado cambios automáticos.';
  if (history.length) {
    const more = sourceLink('Ver histórico completo (' + history.length + ' cambios)', new URL('data/history.json', document.baseURI).href);
    more.className = 'history__more';
    container.append(more);
  }
}
async function loadCalendar() {
  try {
    const [dataResponse, historyResponse] = await Promise.all([
      fetch('data/matches.json', { cache: 'no-store' }), fetch('data/history.json', { cache: 'no-store' })
    ]);
    if (!dataResponse.ok || !historyResponse.ok) throw Error('No se pudo obtener el calendario');
    const data = await dataResponse.json();
    if (data.schemaVersion !== 2) throw Error('Calendario pendiente de verificación');
    matches = data.matches.sort((a, b) => sortDate(a).localeCompare(sortDate(b)));
    document.querySelector('#updated').textContent = 'Actualizado: ' + formatStamp(data.checkedAt) + ' (Madrid)';
    const warning = document.querySelector('#warning');
    warning.hidden = !isStale(data.checkedAt);
    warning.textContent = 'La última consulta tiene más de 48 horas. Revisa las fuentes antes del partido.';
    renderHistory(await historyResponse.json());
    setFilter(readFilterFromUrl(), false);
  } catch (error) {
    document.querySelector('#updated').textContent = error.message;
    const container = document.querySelector('#matches');
    if (container) {
      container.replaceChildren(createElement('p', 'state-msg', error.message + '. Recarga la página o revisa las fuentes oficiales en el pie.'));
    }
  }
}
if (typeof document !== 'undefined') {
  currentFilter = readFilterFromUrl();
  document.querySelectorAll('nav button').forEach(button => {
    const active = button.dataset.filter === currentFilter;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
    button.addEventListener('click', () => {
      setFilter(button.dataset.filter);
    });
  });
  loadCalendar();
}
if (typeof module !== 'undefined') module.exports = {
  effectiveChannels, getViewingMode, isUpcoming, isPending, sortDate, isStale, describeState, dateDescription
};
