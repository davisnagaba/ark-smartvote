import { fillElectionSelect } from './common.js';
import { getPositions } from '../services/positionService.js';
import { createCandidate, listenCandidates, deleteCandidate, updateCandidate } from '../services/candidateService.js';
import { listenArray } from '../firebase/database.js';
import { $, escapeHtml, initials, showToast, setLoading } from '../utils/helpers.js';

let candidatesCache = [];
let positionsCache = [];
let classesCache = [];
let streamsCache = [];
let renderTimer = null;
const CANDIDATE_RENDER_LIMIT = 250;

function candidateAvatar(candidate) {
  return candidate.photoUrl
    ? `<img class="candidate-photo" loading="lazy" decoding="async" src="${escapeHtml(candidate.photoUrl)}" alt="${escapeHtml(candidate.fullName)}">`
    : `<div class="candidate-photo">${initials(candidate.fullName)}</div>`;
}

function positionName(positionId) {
  return positionsCache.find(p => p.id === positionId)?.title || 'No position';
}
function renderClassStreamOptions() {
  const classNames = classesCache.map(x => x.name).filter(Boolean).sort();
  const streamNames = streamsCache.map(x => x.name).filter(Boolean).sort();
  $('#candidateClassSelect').innerHTML = '<option value="">Select class</option>' + classNames.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
  $('#candidateStreamSelect').innerHTML = '<option value="">Select stream</option>' + streamNames.map(s => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`).join('');
}

function renderCandidates() {
  const q = ($('#candidateSearch')?.value || '').toLowerCase();
  const filtered = candidatesCache
    .filter(c => [c.fullName, c.class, c.stream, positionName(c.positionId)].join(' ').toLowerCase().includes(q))
    .sort((a, b) => `${positionName(a.positionId)}-${a.fullName}`.localeCompare(`${positionName(b.positionId)}-${b.fullName}`));
  const visible = filtered.slice(0, CANDIDATE_RENDER_LIMIT);
  $('#candidateListMeta').textContent = `${filtered.length} candidate${filtered.length === 1 ? '' : 's'}${filtered.length > CANDIDATE_RENDER_LIMIT ? ` • showing first ${CANDIDATE_RENDER_LIMIT}` : ''}`;
  $('#candidatesList').innerHTML = visible.map(c => `<div class="entity-card candidate-card">${candidateAvatar(c)}<div><strong>${escapeHtml(c.fullName)}</strong><br><small>${escapeHtml(positionName(c.positionId))} • ${escapeHtml(c.class || '')} ${escapeHtml(c.stream || '')}</small>${c.photoStatus === 'uploading' ? '<br><small class="muted"><i class="fa-solid fa-spinner fa-spin"></i> Uploading photo…</small>' : c.photoStatus === 'failed' ? '<br><small class="danger-text"><i class="fa-solid fa-triangle-exclamation"></i> Photo failed</small>' : c.photoUrl ? '<br><small class="success-text"><i class="fa-solid fa-image"></i> Photo uploaded</small>' : '<br><small class="muted">Profile placeholder</small>'}</div><div class="row-actions"><button class="btn secondary" title="Edit candidate" aria-label="Edit candidate" data-edit="${c.id}"><i class="fa-solid fa-pen"></i><span>Edit</span></button><button class="btn danger" title="Remove candidate" aria-label="Remove candidate" data-delete="${c.id}"><i class="fa-solid fa-trash"></i><span>Delete</span></button></div></div>`).join('') || '<div class="empty-state">No candidates found.</div>';
}

function scheduleRenderCandidates() {
  clearTimeout(renderTimer);
  renderTimer = setTimeout(() => requestAnimationFrame(renderCandidates), 80);
}

export async function init() {
  const { selectedId } = await fillElectionSelect($('#candidateElectionSelect'));
  positionsCache = selectedId ? await getPositions(selectedId) : [];
  $('#candidatePositionSelect').innerHTML = positionsCache.map(p => `<option value="${p.id}">${escapeHtml(p.title)}</option>`).join('') || '<option value="">Add positions first</option>';
  const offClasses = listenArray('settings/voterClasses', items => { classesCache = items; renderClassStreamOptions(); });
  const offStreams = listenArray('settings/voterStreams', items => { streamsCache = items; renderClassStreamOptions(); });
  let off = () => {};
  if (selectedId) off = listenCandidates(selectedId, candidates => {
    candidatesCache = candidates;
    scheduleRenderCandidates();
  });
  $('#candidateSearch')?.addEventListener('input', scheduleRenderCandidates);

  $('#candidateForm').addEventListener('submit', async e => {
    e.preventDefault();
    const btn = e.submitter;
    setLoading(btn, true, 'Saving…');
    try {
      const fd = new FormData(e.target);
      const photoFile = fd.get('photo');
      const result = await createCandidate(selectedId, Object.fromEntries(fd), photoFile && photoFile.size ? photoFile : null);
      e.target.reset();
      showToast(photoFile && photoFile.size ? 'Candidate added. Photo is uploading in the background.' : 'Candidate added', 'success');
      if (result.uploadPromise) result.uploadPromise.then(() => showToast('Candidate photo uploaded.', 'success')).catch(err => showToast(err.message, 'error'));
    } catch (err) { showToast(err.message, 'error'); }
    finally { setLoading(btn, false); }
  });

  $('#candidatesList').addEventListener('click', async e => {
    try {
      const editBtn = e.target.closest('[data-edit]');
      const deleteBtn = e.target.closest('[data-delete]');
      if (editBtn) {
        const c = candidatesCache.find(x => x.id === editBtn.dataset.edit);
        const fullName = prompt('Candidate full name', c?.fullName || '');
        if (fullName === null) return;
        const className = prompt('Class', c?.class || '');
        const stream = prompt('Stream', c?.stream || '');
        await updateCandidate(selectedId, c.id, { fullName, class: className || '', stream: stream || '' });
        showToast('Candidate updated', 'success');
      }
      if (deleteBtn && confirm('Remove candidate?')) {
        await deleteCandidate(selectedId, deleteBtn.dataset.delete);
        showToast('Candidate removed', 'success');
      }
    } catch (err) { showToast(err.message, 'error'); }
  });
  return () => { off?.(); offClasses?.(); offStreams?.(); };
}
