import { fillElectionSelect, metric } from './common.js';
import { setElectionStatus } from '../services/electionService.js';
import { getPositions } from '../services/positionService.js';
import { getCandidates } from '../services/candidateService.js';
import { getVoters } from '../services/voterService.js';
import { getVotes } from '../services/voteService.js';
import { listenArray, pushValue, updateValue, removeValue } from '../firebase/database.js';
import { $, escapeHtml, showToast } from '../utils/helpers.js';
import { renderPie } from '../utils/charts.js';

let selectedId = '';
let election = null;
let votersCache = [];
let classesCache = [];
let streamsCache = [];

function renderLineChart(voters) {
  const box = $('#voterProgressLine');
  const votedTimes = voters.filter(v => v.votedAt).map(v => new Date(v.votedAt).getTime()).filter(Boolean).sort((a, b) => a - b);
  if (!votedTimes.length) { box.innerHTML = '<div class="empty-state">No voting progress yet.</div>'; return; }
  const start = new Date(election?.startedAt || election?.startDateTime || votedTimes[0]).getTime();
  const points = votedTimes.map((t, i) => ({ x: Math.max(0, Math.round((t - start) / 60000)), y: i + 1 }));
  const maxX = Math.max(1, ...points.map(p => p.x));
  const maxY = Math.max(1, points.length);
  const coords = points.map(p => `${(p.x / maxX) * 100},${100 - (p.y / maxY) * 85}`).join(' ');
  box.innerHTML = `<svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="Voter progress line graph"><polyline points="${coords}" fill="none" stroke="var(--primary)" stroke-width="3" vector-effect="non-scaling-stroke"/><line x1="0" y1="100" x2="100" y2="100" stroke="var(--line)" vector-effect="non-scaling-stroke"/><line x1="0" y1="0" x2="0" y2="100" stroke="var(--line)" vector-effect="non-scaling-stroke"/></svg><p class="muted small">${maxY} voters over ${maxX} minute${maxX === 1 ? '' : 's'}</p>`;
}

async function render() {
  const result = await fillElectionSelect($('#activeElectionSelect'));
  selectedId = result.selectedId;
  election = result.elections.find(e => e.id === selectedId);
  if (!selectedId) return;
  const [positions, candidates, voters, votes] = await Promise.all([getPositions(selectedId), getCandidates(selectedId), getVoters(selectedId), getVotes(selectedId)]);
  votersCache = voters;
  const voted = voters.filter(v => v.hasVoted).length;
  const pct = voters.length ? Math.round(voted / voters.length * 100) : 0;
  $('#dashboardMetrics').innerHTML = metric('Voters', voters.length) + metric('Voted', voted) + metric('Turnout', `${pct}%`) + metric('Votes cast', votes.length);
  $('#dashboardStatus').textContent = election?.status || 'none';
  $('#dashboardStatus').className = `pill status-${election?.status}`;
  $('#turnoutProgress').style.width = `${pct}%`;
  $('#turnoutText').textContent = `${voted} of ${voters.length} students have voted.`;
  renderPie($('#turnoutPie'), pct);
  renderLineChart(voters);
  $('#readinessList').innerHTML = [['Election', election?.title || 'Missing'], ['Positions', positions.length], ['Candidates', candidates.length], ['Voters', voters.length]].map(([a, b]) => `<div class="stat-row"><span>${a}</span><strong>${b}</strong></div>`).join('');
}

function renderSettingsList(items, selector, type) {
  const target = $(selector);
  if (!target) return;
  target.innerHTML = items.map(item => `<div class="stat-row"><span>${escapeHtml(item.name)}</span><span class="row-actions"><button class="btn icon-btn secondary" data-edit-${type}="${item.id}" title="Edit ${type}"><i class="fa-solid fa-pen"></i></button><button class="btn icon-btn danger" data-delete-${type}="${item.id}" title="Delete ${type}"><i class="fa-solid fa-trash"></i></button></span></div>`).join('') || `<div class="empty-state">No ${type}s created yet.</div>`;
}
async function addSetting(type, name) {
  const clean = String(name || '').trim();
  if (!clean) return showToast(`Enter a ${type} name.`, 'error');
  await pushValue(`settings/voter${type === 'class' ? 'Classes' : 'Streams'}`, { name: clean, createdAt: new Date().toISOString() });
  showToast(`${type} added.`, 'success');
}
async function editSetting(type, id, cache) {
  const item = cache.find(x => x.id === id);
  if (!item) return;
  const name = prompt(`Edit ${type}`, item.name);
  if (name === null || !name.trim()) return;
  await updateValue(`settings/voter${type === 'class' ? 'Classes' : 'Streams'}/${id}`, { name: name.trim(), updatedAt: new Date().toISOString() });
}
async function deleteSetting(type, id) {
  if (!confirm(`Delete this ${type}?`)) return;
  await removeValue(`settings/voter${type === 'class' ? 'Classes' : 'Streams'}/${id}`);
}

function openSettingManager(type) {
  const isClass = type === 'class';
  const title = isClass ? 'Manage Classes' : 'Manage Streams';
  const placeholder = isClass ? 'e.g. S5' : 'e.g. PCM';
  const listId = isClass ? 'modalClassesList' : 'modalStreamsList';
  const inputId = isClass ? 'modalClassInput' : 'modalStreamInput';
  const formId = isClass ? 'modalClassForm' : 'modalStreamForm';
  const cache = () => isClass ? classesCache : streamsCache;
  const modal = document.createElement('div');
  modal.className = 'modal-backdrop';
  modal.innerHTML = `<div class="modal"><div class="section-head"><div><h2>${title}</h2><p class="muted">Create, edit, or delete ${isClass ? 'class' : 'stream'} names.</p></div><button type="button" class="btn icon-btn secondary" data-close title="Close"><i class="fa-solid fa-xmark"></i></button></div><form id="${formId}" class="inline-form"><div class="field"><label>${isClass ? 'Class' : 'Stream'} name</label><input id="${inputId}" placeholder="${placeholder}"></div><button class="btn primary"><i class="fa-solid fa-plus"></i><span>Add</span></button></form><div id="${listId}" class="stat-list" style="margin-top:1rem"></div></div>`;
  document.body.append(modal);
  const refresh = () => renderSettingsList(cache(), `#${listId}`, type);
  refresh();
  modal.addEventListener('click', e => { if (e.target === modal || e.target.closest('[data-close]')) modal.remove(); });
  $(`#${formId}`, modal).addEventListener('submit', async e => { e.preventDefault(); await addSetting(type, $(`#${inputId}`, modal).value); e.target.reset(); refresh(); });
  $(`#${listId}`, modal).addEventListener('click', async e => {
    const edit = e.target.closest(`[data-edit-${type}]`);
    const del = e.target.closest(`[data-delete-${type}]`);
    if (edit) await editSetting(type, edit.dataset[`edit${type[0].toUpperCase() + type.slice(1)}`], cache());
    if (del) await deleteSetting(type, del.dataset[`delete${type[0].toUpperCase() + type.slice(1)}`]);
  });
}

export async function init() {
  await render();
  const liveTimer = setInterval(render, 15000);
  const offClasses = listenArray('settings/voterClasses', items => { classesCache = items; renderSettingsList(items, '#dashClassesList', 'class'); });
  const offStreams = listenArray('settings/voterStreams', items => { streamsCache = items; renderSettingsList(items, '#dashStreamsList', 'stream'); });
  $('#refreshDashboardBtn')?.addEventListener('click', render);
  $('#openClassManager')?.addEventListener('click', () => openSettingManager('class'));
  $('#openStreamManager')?.addEventListener('click', () => openSettingManager('stream'));
  return () => { clearInterval(liveTimer); offClasses?.(); offStreams?.(); };
}
