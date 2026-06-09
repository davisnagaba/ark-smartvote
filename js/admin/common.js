import { getElections } from '../services/electionService.js';
import { escapeHtml } from '../utils/helpers.js';

export const ELECTION_KEY = 'arkSmartVote.selectedElectionId';
export function getSelectedElectionId() { return localStorage.getItem(ELECTION_KEY) || ''; }
export function setSelectedElectionId(id) { if (id) localStorage.setItem(ELECTION_KEY, id); }

export async function fillElectionSelect(select, preferredId = getSelectedElectionId()) {
  const elections = await getElections();
  if (!elections.length) { select.innerHTML = '<option value="">No elections yet</option>'; return { elections, selectedId: '' }; }
  const selectedId = elections.some(e => e.id === preferredId) ? preferredId : elections[0].id;
  setSelectedElectionId(selectedId);
  select.innerHTML = elections.map(e => `<option value="${e.id}" ${e.id===selectedId?'selected':''}>${escapeHtml(e.title)} (${e.status})</option>`).join('');
  select.addEventListener('change', () => { setSelectedElectionId(select.value); location.reload(); });
  return { elections, selectedId };
}

export function metric(label, value, hint = '') { return `<div class="metric"><small>${label}</small><strong>${value}</strong>${hint ? `<span class="trend">${hint}</span>` : ''}</div>`; }
