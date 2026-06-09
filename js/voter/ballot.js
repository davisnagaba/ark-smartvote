import { buildBallot, submitAnonymousVote } from '../services/voteService.js';
import { getElection } from '../services/electionService.js';
import { $, escapeHtml, initials, showToast, setLoading } from '../utils/helpers.js';
import { createVoterProblemNotification } from '../services/notificationService.js';

function openProblemModal(session) {
  const modal = document.createElement('div');
  modal.className = 'modal-backdrop';
  modal.innerHTML = `<form class="modal form" id="problemForm"><div class="section-head"><div><h2>Report a Problem</h2><p class="muted">Describe the issue. The administrator will receive it immediately.</p></div><button type="button" class="btn icon-btn secondary" data-close><i class="fa-solid fa-xmark"></i></button></div><div class="field"><label>What problem are you facing?</label><textarea name="message" required placeholder="Example: My candidate is missing, token issue, screen froze..."></textarea></div><button class="btn primary"><i class="fa-solid fa-paper-plane"></i><span>Send to Admin</span></button></form>`;
  document.body.append(modal);
  modal.addEventListener('click', e => { if (e.target === modal || e.target.closest('[data-close]')) modal.remove(); });
  modal.querySelector('#problemForm').addEventListener('submit', async e => {
    e.preventDefault();
    const btn = e.submitter;
    setLoading(btn, true, 'Sending…');
    try {
      await createVoterProblemNotification({ message: new FormData(e.target).get('message'), electionId: session.electionId, voterDeviceId: localStorage.getItem('arkSmartVote.voterDeviceId') || '' });
      showToast('Problem sent to admin.', 'success');
      modal.remove();
    } catch (err) { showToast(err.message, 'error'); }
    finally { setLoading(btn, false); }
  });
}

export async function renderBallot(app, session, onSuccess, onCancel) {
  let isSubmitting = false;
  app.innerHTML = await fetch('pages/voter/ballot.html', { cache: 'no-store' }).then(r => r.text());
  const election = await getElection(session.electionId);
  $('#ballotTitle').textContent = election.title;
  const ballot = await buildBallot(session.electionId);
  $('#ballotPositions').innerHTML = ballot.map(position => `<fieldset class="position-block"><legend><strong>${escapeHtml(position.title)}</strong></legend><div class="candidate-grid">${position.candidates.map(c=>`<label class="candidate-option"><input type="radio" name="${position.id}" value="${c.id}"><span class="candidate-avatar ${c.photoUrl ? '' : 'placeholder-avatar'}">${c.photoUrl?`<img class="candidate-avatar" src="${escapeHtml(c.photoUrl)}" alt="${escapeHtml(c.fullName)}">`:'<span class="material-symbols-rounded">person</span>'}</span><strong>${escapeHtml(c.fullName)}</strong><small>${escapeHtml(c.class||'')} ${escapeHtml(c.stream||'')}</small></label>`).join('')}<label class="candidate-option skip"><input type="radio" name="${position.id}" value="SKIP"><span class="candidate-avatar">–</span><strong>Skip this position</strong><small>No vote will be counted here.</small></label></div></fieldset>`).join('');
  $('#cancelBallotBtn').addEventListener('click', onCancel);
  $('#reportProblemBtn').addEventListener('click', () => openProblemModal(session));
  $('#ballotForm').addEventListener('submit', async e => {
    e.preventDefault();
    if (isSubmitting) return;
    isSubmitting = true;
    const btn = e.submitter;
    setLoading(btn, true, 'Submitting…');
    try {
      const choices = ballot.map(p => ({ positionId: p.id, candidateId: document.querySelector(`input[name="${p.id}"]:checked`)?.value || 'SKIP' }));
      await submitAnonymousVote(session.electionId, session.voterId, choices);
      onSuccess();
    } catch (err) {
      isSubmitting = false;
      showToast(err.message, 'error');
      setLoading(btn, false);
    }
  });
}
