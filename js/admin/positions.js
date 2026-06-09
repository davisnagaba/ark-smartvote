import { fillElectionSelect } from './common.js';
import { createPosition, listenPositions, deletePosition, updatePosition } from '../services/positionService.js';
import { $, escapeHtml, showToast, setLoading } from '../utils/helpers.js';

let positionsCache = [];

export async function init() {
  const { selectedId } = await fillElectionSelect($('#positionElectionSelect'));
  let off = () => {};
  if (selectedId) off = listenPositions(selectedId, positions => {
    positionsCache = positions;
    $('#positionsList').innerHTML = positions.map(p => `<div class="entity-card"><div><strong>${escapeHtml(p.title)}</strong><br><small>${escapeHtml(p.description || '')} • Order ${p.order || 0}</small></div><div class="row-actions"><button class="btn icon-btn secondary" title="Edit position" aria-label="Edit position" data-edit="${p.id}"><i class="fa-solid fa-pen"></i></button><button class="btn icon-btn danger" title="Delete position" aria-label="Delete position" data-delete="${p.id}"><i class="fa-solid fa-trash"></i></button></div></div>`).join('') || '<div class="empty-state">No positions yet.</div>';
  });
  $('#positionForm').addEventListener('submit', async e => { e.preventDefault(); const btn = e.submitter; setLoading(btn, true, 'Saving…'); try { await createPosition(selectedId, Object.fromEntries(new FormData(e.target))); e.target.reset(); showToast('Position added', 'success'); } catch (err) { showToast(err.message, 'error'); } finally { setLoading(btn, false); } });
  $('#positionsList').addEventListener('click', async e => {
    try {
      if (e.target.dataset.edit) {
        const p = positionsCache.find(x => x.id === e.target.dataset.edit);
        const title = prompt('Position title', p?.title || '');
        if (title === null) return;
        const order = prompt('Display order', p?.order || 0);
        await updatePosition(selectedId, p.id, { title, order: Number(order || 0) });
        showToast('Position updated', 'success');
      }
      if (e.target.dataset.delete && confirm('Delete this position?')) { await deletePosition(selectedId, e.target.dataset.delete); showToast('Position deleted', 'success'); }
    } catch (err) { showToast(err.message, 'error'); }
  });
  return off;
}
