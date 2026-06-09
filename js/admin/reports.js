import { fillElectionSelect } from './common.js';
import { getElection, getElections } from '../services/electionService.js';
import { buildElectionReport } from '../services/reportService.js';
import { $, escapeHtml, showToast } from '../utils/helpers.js';
import { generateElectionPDF } from '../utils/pdfGenerator.js';
import { exportWorkbook } from '../utils/excelImport.js';

let selectedId, election, report, electionsCache = [];

function hasActionableReport(currentReport = report, currentElection = election) {
  return Boolean(currentElection && currentReport && (currentReport.results?.length || currentReport.voters?.length || currentReport.votes?.length));
}

function setReportActionState() {
  const enabled = hasActionableReport();
  ['#generatePdfBtn', '#exportResultsExcelBtn', '#printReportBtn', '#openReportPreviewBtn'].forEach(selector => {
    const btn = $(selector);
    if (btn) {
      btn.disabled = !enabled;
      btn.title = enabled ? (btn.getAttribute('aria-label') || btn.title || 'Report action') : 'No report available for the selected election';
    }
  });
}

function reportHtml(reportElection, electionReport) {
  const rankedSections = electionReport.results.map(result => {
    const rows = [...result.rows].sort((a, b) => b.votes - a.votes);
    const ended = reportElection?.status === 'ended' || reportElection?.status === 'archived';
    const winnerId = ended ? result.winner?.candidate?.id : null;
    return `<section class="report-position-card">
      <div class="report-position-head">
        <span class="report-position-name"><i class="fa-solid fa-award"></i>${escapeHtml(result.position.title)}</span>
        <span class="report-position-total">${result.total} valid vote${result.total === 1 ? '' : 's'}</span>
      </div>
      <div class="report-ranking-list">
        ${rows.map((row, index) => {
          const isWinner = row.candidate.id === winnerId && row.votes > 0;
          return `<div class="report-rank-row ${isWinner ? 'winner-row' : ''}">
            <div class="rank-badge">${index + 1}</div>
            <div class="report-candidate-name">${escapeHtml(row.candidate.fullName)}</div>
            <div class="report-candidate-position">${escapeHtml(result.position.title)}</div>
            <div class="report-vote-number">${row.votes}<small>votes</small></div>
            ${isWinner ? '<div class="winner-chip"><i class="fa-solid fa-trophy"></i> Winner</div>' : ''}
          </div>`;
        }).join('') || '<div class="empty-state">No candidates for this position.</div>'}
      </div>
    </section>`;
  }).join('');

  return `<div class="report-cover">
    <div>
      <span class="pill">Election Report</span>
      <h2>${escapeHtml(reportElection.title || 'Untitled election')}</h2>
      <p class="muted">Candidates are ranked from highest to lowest votes. Winners are highlighted only after the election has ended.</p>
    </div>
    <div class="report-turnout-card"><small>Turnout</small><strong>${electionReport.turnout.percent}%</strong><span>${electionReport.turnout.voted}/${electionReport.turnout.registered} voters</span></div>
  </div>${rankedSections || '<div class="empty-state">No report data available.</div>'}`;
}

function renderReportPreview() {
  $('#reportPreview').innerHTML = hasActionableReport()
    ? reportHtml(election, report)
    : '<div class="empty-state">No report is available for the selected election yet.</div>';
  setReportActionState();
}

async function load() {
  const filled = await fillElectionSelect($('#reportElectionSelect'));
  selectedId = filled.selectedId;
  electionsCache = filled.elections || [];
  if (!selectedId) {
    election = null;
    report = null;
    $('#reportPreview').innerHTML = '<div class="empty-state">Create an election before generating reports.</div>';
    setReportActionState();
    return;
  }
  election = await getElection(selectedId);
  report = await buildElectionReport(selectedId);
  renderReportPreview();
}

async function buildSelectedReports(ids) {
  const output = [];
  for (const id of ids) {
    const selectedElection = electionsCache.find(e => e.id === id) || { id, ...(await getElection(id)) };
    const selectedReport = await buildElectionReport(id);
    if (hasActionableReport(selectedReport, selectedElection)) output.push({ election: selectedElection, report: selectedReport });
  }
  if (!output.length) throw new Error('No selected report has data to export or print.');
  return output;
}

function askReportSelection(actionLabel, onConfirm) {
  const actionable = electionsCache.filter(e => e.id);
  if (!actionable.length) {
    showToast('No reports are available yet.', 'error');
    return;
  }
  if (actionable.length === 1) {
    onConfirm([actionable[0].id]);
    return;
  }

  const modal = document.createElement('div');
  modal.className = 'modal-backdrop';
  modal.innerHTML = `<div class="modal">
    <div class="section-head">
      <div><h2>Select Reports</h2><p class="muted">Choose the election reports to ${escapeHtml(actionLabel.toLowerCase())}.</p></div>
      <button class="btn icon-btn secondary" data-close-report-select title="Close"><i class="fa-solid fa-xmark"></i></button>
    </div>
    <div class="stat-list modal-scroll-list">
      ${actionable.map(e => `<label class="stat-row"><span><input type="checkbox" class="report-select-check" value="${e.id}" ${e.id === selectedId ? 'checked' : ''}> ${escapeHtml(e.title || 'Untitled election')} <small class="muted">${escapeHtml(e.status || 'draft')}</small></span></label>`).join('')}
    </div>
    <div class="action-row"><button class="btn primary" id="confirmReportSelection"><i class="fa-solid fa-check"></i><span>${escapeHtml(actionLabel)}</span></button><button class="btn secondary" data-close-report-select>Cancel</button></div>
  </div>`;
  document.body.append(modal);
  modal.addEventListener('click', e => { if (e.target === modal || e.target.closest('[data-close-report-select]')) modal.remove(); });
  $('#confirmReportSelection', modal).addEventListener('click', async () => {
    const ids = [...modal.querySelectorAll('.report-select-check:checked')].map(input => input.value);
    if (!ids.length) return showToast('Select at least one report.', 'error');
    modal.remove();
    await onConfirm(ids);
  });
}

async function generatePdfFor(ids) {
  try {
    const reports = await buildSelectedReports(ids);
    reports.forEach((item, index) => setTimeout(() => generateElectionPDF(item.election, item.report), index * 450));
    showToast(`Preparing ${reports.length} PDF report${reports.length === 1 ? '' : 's'}...`, 'success');
  } catch (e) { showToast(e.message, 'error'); }
}

async function exportExcelFor(ids) {
  try {
    const reports = await buildSelectedReports(ids);
    exportWorkbook('ark-smartvote-selected-reports.xlsx', {
      Results: reports.flatMap(({ election: reportElection, report: electionReport }) => electionReport.results.flatMap(r => [...r.rows].sort((a, b) => b.votes - a.votes).map((x, index) => ({ election: reportElection.title, rank: index + 1, position: r.position.title, candidate: x.candidate.fullName, votes: x.votes, winner: (reportElection.status === 'ended' || reportElection.status === 'archived') && r.winner?.candidate.id === x.candidate.id && x.votes > 0 ? 'Yes' : 'No' })))),
      Voters: reports.flatMap(({ election: reportElection, report: electionReport }) => electionReport.voters.map(v => ({ election: reportElection.title, fullName: v.fullName, class: v.class, stream: v.stream, gender: v.gender, status: v.hasVoted ? 'Voted' : 'Not voted' })))
    });
  } catch (e) { showToast(e.message, 'error'); }
}

async function previewAndPrintFor(ids, shouldPrint = false) {
  try {
    const reports = await buildSelectedReports(ids);
    $('#reportPreview').innerHTML = reports.map(item => reportHtml(item.election, item.report)).join('<hr>');
    $('#reportPreviewModal').classList.remove('hidden');
    if (shouldPrint) setTimeout(() => print(), 250);
  } catch (e) { showToast(e.message, 'error'); }
}

export async function init() {
  await load();
  setReportActionState();
  $('#generatePdfBtn').addEventListener('click', () => askReportSelection('Generate PDF', generatePdfFor));
  $('#exportResultsExcelBtn').addEventListener('click', () => askReportSelection('Export Excel', exportExcelFor));
  $('#printReportBtn').addEventListener('click', () => askReportSelection('Print Reports', ids => previewAndPrintFor(ids, true)));
  $('#openReportPreviewBtn')?.addEventListener('click', () => askReportSelection('Preview Reports', ids => previewAndPrintFor(ids, false)));
  $('#reportPreviewModal')?.addEventListener('click', e => {
    if (e.target.id === 'reportPreviewModal' || e.target.closest('[data-close-report-modal]')) $('#reportPreviewModal').classList.add('hidden');
  });
}
