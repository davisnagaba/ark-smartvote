import { fillElectionSelect, metric } from './common.js';
import { getElection } from '../services/electionService.js';
import { buildElectionReport } from '../services/reportService.js';
import { $, escapeHtml } from '../utils/helpers.js';
import { renderBarChart } from '../utils/charts.js';

async function render() {
  const { selectedId } = await fillElectionSelect($('#resultsElectionSelect'));
  if (!selectedId) return;
  const [report, election] = await Promise.all([buildElectionReport(selectedId), getElection(selectedId)]);
  const ended = election?.status === 'ended' || election?.status === 'archived';
  $('#resultsSummary').innerHTML = metric('Registered', report.turnout.registered) + metric('Voted', report.turnout.voted) + metric('Turnout', `${report.turnout.percent}%`) + metric('Vote records', report.votes.length);
  $('#resultsContainer').innerHTML = report.results.map((r, i) => `<div class="result-block"><h3>${escapeHtml(r.position.title)} ${ended && r.winner?.votes ? `<span class="result-winner">Winner: ${escapeHtml(r.winner.candidate.fullName)}</span>` : '<span class="muted small">Live update - winner shown after election ends</span>'}</h3><div id="resultChart${i}"></div></div>`).join('') || '<div class="empty-state">No results yet.</div>';
  report.results.forEach((r, i) => renderBarChart($(`#resultChart${i}`), r.rows.map(x => ({ label: x.candidate.fullName, value: x.votes }))));
}
export async function init() { await render(); $('#resultsElectionSelect').addEventListener('change', render); }
