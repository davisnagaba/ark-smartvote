import { getSelectedElectionId, setSelectedElectionId } from './common.js';
import { getElections, setElectionStatus } from '../services/electionService.js';
import { getPositions } from '../services/positionService.js';
import { getCandidates } from '../services/candidateService.js';
import { getVoters } from '../services/voterService.js';
import { $, escapeHtml, showToast } from '../utils/helpers.js';

function setBarContent(bar, html) {
  bar.classList.remove('hidden');
  bar.innerHTML = html;
}

export async function renderGlobalControls() {
  const bar = $('#globalElectionControls');
  if (!bar) return;

  setBarContent(bar, `<div><strong>Election controls</strong><small>Loading selected election…</small></div><div class="action-row"><button class="btn secondary" disabled><i class="fa-solid fa-spinner fa-spin"></i><span>Loading</span></button></div>`);

  try {
    const selectedId = getSelectedElectionId();
    const elections = await getElections();
    const election = elections.find(e => e.id === selectedId) || elections[0];

    if (!election) {
      setBarContent(bar, `<div><strong>No election created</strong><small>Create an election to enable global controls.</small></div><div class="action-row"><a class="btn primary" href="#/elections"><i class="fa-solid fa-plus"></i><span>Create Election</span></a></div>`);
      return;
    }

    setSelectedElectionId(election.id);

    const [positionsResult, candidatesResult, votersResult] = await Promise.allSettled([
      getPositions(election.id),
      getCandidates(election.id),
      getVoters(election.id)
    ]);

    const positions = positionsResult.status === 'fulfilled' ? positionsResult.value : [];
    const candidates = candidatesResult.status === 'fulfilled' ? candidatesResult.value : [];
    const voters = votersResult.status === 'fulfilled' ? votersResult.value : [];

    const ready = positions.length > 0 && candidates.length > 0 && voters.length > 0;
    const active = election.status === 'active';
    const ended = election.status === 'ended' || election.status === 'archived';
    const readinessText = ready ? 'Ready' : `Needs setup: ${!positions.length ? 'positions ' : ''}${!candidates.length ? 'candidates ' : ''}${!voters.length ? 'voters' : ''}`.trim();

    setBarContent(bar, `<div class="global-control-summary"><strong>${escapeHtml(election.title || 'Untitled election')}</strong><small>${escapeHtml(election.status || 'draft')} • ${positions.length} positions • ${candidates.length} candidates • ${voters.length} voters • ${escapeHtml(readinessText)}</small></div><div class="action-row"><button class="btn success" data-global-status="active" ${(!ready || active || ended) ? 'disabled' : ''} title="Start election"><i class="fa-solid fa-play"></i><span>Start</span></button><button class="btn warning" data-global-status="paused" ${(!active || ended) ? 'disabled' : ''} title="Pause election"><i class="fa-solid fa-pause"></i><span>Pause</span></button><button class="btn danger" data-global-status="ended" ${(!active || ended) ? 'disabled' : ''} title="End election"><i class="fa-solid fa-stop"></i><span>End</span></button></div>`);

    bar.querySelectorAll('[data-global-status]').forEach(btn => btn.addEventListener('click', async () => {
      await setElectionStatus(election.id, btn.dataset.globalStatus);
      showToast(`Election set to ${btn.dataset.globalStatus}.`, 'success');
      if (btn.dataset.globalStatus === 'ended') location.hash = '#/reports';
      await renderGlobalControls();
    }));
  } catch (error) {
    console.warn('Global election controls failed to render:', error);
    setBarContent(bar, `<div><strong>Election controls unavailable</strong><small>${escapeHtml(error.message || 'Could not load election controls.')}</small></div><div class="action-row"><button class="btn secondary" id="retryGlobalControls"><i class="fa-solid fa-rotate-right"></i><span>Retry</span></button></div>`);
    $('#retryGlobalControls')?.addEventListener('click', renderGlobalControls);
  }
}
