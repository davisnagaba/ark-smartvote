import { createElection, listenElections, setElectionStatus, updateElection, deleteElection } from '../services/electionService.js';
import { setSelectedElectionId } from './common.js';
import { $, escapeHtml, formatDateTime, showToast, setLoading } from '../utils/helpers.js';

let electionsCache = [];

function actionButton({ label, tone = 'secondary', status, id, disabled = false, title = label }) {
  return `<button class="btn ${tone} election-text-btn" title="${escapeHtml(title)}" ${status ? `data-id="${id}" data-status="${status}"` : ''} ${disabled ? 'disabled' : ''}>${escapeHtml(label)}</button>`;
}

function renderElections(elections) {
  electionsCache = elections;
  $('#electionsList').innerHTML = elections.map(e => {
    const isActive = e.status === 'active';
    const isEnded = e.status === 'ended';
    const isArchived = e.status === 'archived';
    return `<div class="entity-card election-card">
      <div class="election-title-row">
        <strong title="${escapeHtml(e.title)}">${escapeHtml(e.title)}</strong>
        <span class="election-title-icons"><button class="btn icon-btn secondary election-edit-icon" title="Edit election" aria-label="Edit election" data-edit="${e.id}"><i class="fa-solid fa-pen"></i></button><button class="btn icon-btn danger election-delete-icon" title="Delete election" aria-label="Delete election" data-delete="${e.id}"><i class="fa-solid fa-trash"></i></button></span>
      </div>
      <div class="election-meta-row"><small>${escapeHtml(e.description || 'No description')} • Starts ${formatDateTime(e.startDateTime)}</small><span class="pill status-${e.status}">${e.status}</span></div>
      <div class="row-actions election-actions">
        ${actionButton({ label: 'Start', tone: 'success', status: 'active', id: e.id, disabled: isActive || isEnded || isArchived, title: isActive ? 'Election is already running' : 'Start election' })}
        ${actionButton({ label: 'Pause', tone: 'warning', status: 'paused', id: e.id, disabled: isEnded || isArchived || !isActive, title: isEnded ? 'Election has already ended' : 'Pause election' })}
        ${actionButton({ label: 'End', tone: 'danger', status: 'ended', id: e.id, disabled: isEnded || isArchived, title: isEnded ? 'Election has already ended' : 'End election and open reports' })}
      </div>
    </div>`;
  }).join('') || '<div class="empty-state">No elections created yet.</div>';
}

export async function init() {
  const form = $('#electionForm');
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const btn = form.querySelector('button');
    setLoading(btn, true, 'Creating…');
    try { await createElection(Object.fromEntries(new FormData(form))); form.reset(); showToast('Election created.', 'success'); }
    catch (err) { showToast(err.message, 'error'); }
    finally { setLoading(btn, false); }
  });

  const off = listenElections(renderElections);

  $('#electionsList').addEventListener('click', async e => {
    const statusBtn = e.target.closest('[data-id][data-status]');
    const editBtn = e.target.closest('[data-edit]');
    const deleteBtn = e.target.closest('[data-delete]');
    const statusId = statusBtn?.dataset.id;
    const status = statusBtn?.dataset.status;
    const editId = editBtn?.dataset.edit;
    const deleteId = deleteBtn?.dataset.delete;
    try {
      if (statusId && status) {
        await setElectionStatus(statusId, status);
        setSelectedElectionId(statusId);
        if (status === 'ended') {
          showToast('Election ended. Opening results and reports…', 'success');
          location.hash = '#/reports';
          return;
        }
        showToast(status === 'active' ? 'Election started.' : `Election set to ${status}.`, 'success');
      }
      if (editId) {
        const election = electionsCache.find(x => x.id === editId);
        const title = prompt('Election title', election?.title || '');
        if (title === null) return;
        const description = prompt('Description', election?.description || '');
        await updateElection(editId, { title, description: description || '' });
        showToast('Election updated.', 'success');
      }
      if (deleteId && confirm('Delete this election? This does not automatically delete related voters/votes.')) {
        await deleteElection(deleteId);
        showToast('Election deleted.', 'success');
      }
    } catch (err) { showToast(err.message, 'error'); }
  });
  return off;
}
