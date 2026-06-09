import { fillElectionSelect, metric } from './common.js';
import { listenVoters, previewVoterExcel, importPreviewedVoters, createVoter, updateVoter } from '../services/voterService.js';
import { listenArray, pushValue, updateValue, removeValue } from '../firebase/database.js';
import { $, escapeHtml, showToast, setLoading } from '../utils/helpers.js';
import { exportWorkbook } from '../utils/excelImport.js';
import { generateUniqueToken } from '../utils/tokenGenerator.js';

let votersCache = [];
let previewCache = null;
let selectedId = '';
let classesCache = [];
let streamsCache = [];
let currentPage = 1;
let renderTimer = null;
let filterTimer = null;
const PAGE_SIZE = 100;

function uniqueSorted(values) {
  return [...new Set(values.filter(Boolean).map(v => String(v).trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
}
function settingNames(cache) { return uniqueSorted(cache.map(item => item.name)); }
function scheduleRender(resetPage = false) {
  if (resetPage) currentPage = 1;
  clearTimeout(renderTimer);
  renderTimer = setTimeout(() => requestAnimationFrame(renderTable), 60);
}

function renderSettingLists() {
  const render = (items, targetId, type) => {
    const target = $(targetId);
    if (!target) return;
    target.innerHTML = items.map(item => `<div class="stat-row"><span>${escapeHtml(item.name)}</span><span class="row-actions"><button class="btn icon-btn secondary" title="Edit ${type}" data-edit-${type}="${item.id}"><i class="fa-solid fa-pen"></i></button><button class="btn icon-btn danger" title="Delete ${type}" data-delete-${type}="${item.id}"><i class="fa-solid fa-trash"></i></button></span></div>`).join('') || `<div class="empty-state">No ${type}s yet. Create ${type} names manually.</div>`;
  };
  render(classesCache, '#classesList', 'class');
  render(streamsCache, '#streamsList', 'stream');
}

async function addSetting(type, name) {
  const clean = String(name || '').trim();
  if (!clean) return showToast(`Enter a ${type} name.`, 'error');
  const cache = type === 'class' ? classesCache : streamsCache;
  if (cache.some(item => item.name.toLowerCase() === clean.toLowerCase())) return showToast(`${clean} already exists.`, 'error');
  await pushValue(`settings/voter${type === 'class' ? 'Classes' : 'Streams'}`, { name: clean, createdAt: new Date().toISOString() });
  showToast(`${type === 'class' ? 'Class' : 'Stream'} added.`, 'success');
}
async function editSetting(type, id) {
  const cache = type === 'class' ? classesCache : streamsCache;
  const item = cache.find(x => x.id === id);
  if (!item) return;
  const next = prompt(`Edit ${type} name`, item.name);
  if (next === null) return;
  const clean = next.trim();
  if (!clean) return showToast('Name cannot be empty.', 'error');
  await updateValue(`settings/voter${type === 'class' ? 'Classes' : 'Streams'}/${id}`, { name: clean, updatedAt: new Date().toISOString() });
  const field = type === 'class' ? 'class' : 'stream';
  if (confirm(`Update existing voters using "${item.name}" to "${clean}" too?`)) {
    await Promise.all(votersCache.filter(v => (v[field] || '') === item.name).map(v => updateVoter(selectedId, v.id, { [field]: clean })));
  }
  showToast(`${type === 'class' ? 'Class' : 'Stream'} updated.`, 'success');
}
async function deleteSetting(type, id) {
  const cache = type === 'class' ? classesCache : streamsCache;
  const item = cache.find(x => x.id === id);
  if (!item) return;
  if (!confirm(`Delete ${type} "${item.name}"? Existing voters will keep their current value.`)) return;
  await removeValue(`settings/voter${type === 'class' ? 'Classes' : 'Streams'}/${id}`);
  showToast(`${type === 'class' ? 'Class' : 'Stream'} deleted.`, 'success');
}

function populateFilters() {
  const classSelect = $('#classFilter');
  const streamSelect = $('#streamFilter');
  if (!classSelect || !streamSelect) return;
  const currentClass = classSelect.value;
  const currentStream = streamSelect.value;
  const classes = uniqueSorted([...settingNames(classesCache), ...votersCache.map(v => v.class)]);
  const streams = uniqueSorted([...settingNames(streamsCache), ...votersCache.map(v => v.stream)]);
  classSelect.innerHTML = '<option value="">All classes</option>' + classes.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
  streamSelect.innerHTML = '<option value="">All streams</option>' + streams.map(s => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`).join('');
  classSelect.value = classes.includes(currentClass) ? currentClass : '';
  streamSelect.value = streams.includes(currentStream) ? currentStream : '';
}

function getFilteredVoters() {
  const q = ($('#voterSearch').value || '').toLowerCase();
  const classFilter = $('#classFilter')?.value || '';
  const streamFilter = $('#streamFilter')?.value || '';
  return votersCache
    .filter(v => !classFilter || (v.class || '') === classFilter)
    .filter(v => !streamFilter || (v.stream || '') === streamFilter)
    .filter(v => !q || Object.values(v).join(' ').toLowerCase().includes(q))
    .sort((a, b) => `${a.class || ''}-${a.stream || ''}-${a.fullName || ''}`.localeCompare(`${b.class || ''}-${b.stream || ''}-${b.fullName || ''}`));
}

function renderTable() {
  const rows = getFilteredVoters();
  const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  currentPage = Math.min(Math.max(currentPage, 1), pageCount);
  const start = (currentPage - 1) * PAGE_SIZE;
  const visible = rows.slice(start, start + PAGE_SIZE);
  let lastGroup = '';
  const body = visible.map(v => {
    const group = `${v.class || 'No class'} • ${v.stream || 'No stream'}`;
    const groupRow = group !== lastGroup ? `<tr class="group-row"><td colspan="7"><i class="fa-solid fa-layer-group"></i> ${escapeHtml(group)}</td></tr>` : '';
    lastGroup = group;
    return `${groupRow}<tr><td>${escapeHtml(v.fullName)}</td><td>${escapeHtml(v.class || '')}</td><td>${escapeHtml(v.stream || '')}</td><td>${escapeHtml(v.gender || '')}</td><td class="token">${escapeHtml(v.token)}</td><td>${v.hasVoted ? 'Voted' : 'Not voted'}</td><td><button class="btn icon-btn secondary" title="Regenerate this voter token" aria-label="Regenerate this voter token" data-regenerate-one="${v.id}"><i class="fa-solid fa-key"></i></button></td></tr>`;
  }).join('');
  $('#votersTable').innerHTML = `<thead><tr><th>Name</th><th>Class</th><th>Stream</th><th>Gender</th><th>Token</th><th>Status</th><th>Action</th></tr></thead><tbody>${body || '<tr><td colspan="7">No voters found.</td></tr>'}</tbody>`;
  if ($('#voterCountHint')) $('#voterCountHint').textContent = `Total: ${rows.length} voter${rows.length === 1 ? '' : 's'}`;
  $('#voterPagination').innerHTML = `<span class="muted small">Showing ${visible.length ? start + 1 : 0}-${Math.min(start + PAGE_SIZE, rows.length)} of ${rows.length} voters</span><div class="action-row"><button class="btn icon-btn secondary" id="prevVotersPage" ${currentPage === 1 ? 'disabled' : ''} title="Previous page"><i class="fa-solid fa-chevron-left"></i></button><span class="pill">Page ${currentPage}/${pageCount}</span><button class="btn icon-btn secondary" id="nextVotersPage" ${currentPage === pageCount ? 'disabled' : ''} title="Next page"><i class="fa-solid fa-chevron-right"></i></button></div>`;
}

function renderPreview(preview) {
  $('#importPreviewCard').classList.remove('hidden');
  $('#previewSummary').textContent = `${preview.detected} detected • ${preview.valid} valid • ${preview.duplicates} duplicates • ${preview.invalid} invalid`;
  $('#previewMetrics').innerHTML = metric('Detected', preview.detected) + metric('Valid', preview.valid) + metric('Duplicates', preview.duplicates) + metric('Invalid', preview.invalid);
  $('#previewTable').innerHTML = `<thead><tr><th>Row</th><th>Name</th><th>Class</th><th>Stream</th><th>Gender</th><th>Generated Token</th><th>Status</th></tr></thead><tbody>${preview.rows.slice(0, 300).map(v => `<tr><td>${v.rowNumber}</td><td>${escapeHtml(v.fullName)}</td><td>${escapeHtml(v.class || '')}</td><td>${escapeHtml(v.stream || '')}</td><td>${escapeHtml(v.gender || '')}</td><td class="token">${escapeHtml(v.token)}</td><td class="${v.valid ? 'success-text' : 'danger-text'}">${v.valid ? 'Valid' : escapeHtml(v.errors.join(', '))}</td></tr>`).join('')}</tbody>`;
}

function openImportResultPopup(preview, onUpload) {
  const modal = document.createElement('div');
  modal.className = 'modal-backdrop';
  modal.innerHTML = `<div class="modal"><div class="section-head"><div><h2>Voter Upload Validation</h2><p class="muted">Review the detected voter data before uploading valid records.</p></div><button class="btn icon-btn secondary" data-close title="Cancel"><i class="fa-solid fa-xmark"></i></button></div><div class="metrics">${metric('Detected', preview.detected)}${metric('Valid', preview.valid)}${metric('Duplicates', preview.duplicates)}${metric('Invalid', preview.invalid)}</div><div class="action-row"><button class="btn success" id="popupUploadValid" ${preview.valid ? '' : 'disabled'}><i class="fa-solid fa-upload"></i><span>Upload Valid</span></button><button class="btn secondary" data-close><i class="fa-solid fa-ban"></i><span>Cancel</span></button></div></div>`;
  document.body.append(modal);
  modal.addEventListener('click', e => { if (e.target === modal || e.target.closest('[data-close]')) modal.remove(); });
  modal.querySelector('#popupUploadValid')?.addEventListener('click', async e => { await onUpload(e.currentTarget); modal.remove(); });
}
function downloadTemplate() { exportWorkbook('ark-smartvote-voter-template.xlsx', { Voters: [{ fullName: 'Student Name', class: '', stream: '', gender: 'Female' }] }); }
function selectOptions(values, placeholder) { return `<option value="">${escapeHtml(placeholder)}</option>` + uniqueSorted(values).map(v => `<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`).join(''); }

function openVoterModal() {
  const modal = document.createElement('div');
  const classNames = settingNames(classesCache);
  const streamNames = settingNames(streamsCache);
  modal.className = 'modal-backdrop';
  modal.innerHTML = `<div class="modal"><div class="section-head"><div><h2>Add Voter</h2><p class="muted">Add one voter manually or switch to Excel upload.</p></div><button type="button" class="btn icon-btn secondary" title="Close" aria-label="Close" data-close><i class="fa-solid fa-xmark"></i></button></div><form class="form" id="singleVoterForm"><div class="field"><label>Full name</label><input name="fullName" required></div><div class="form-grid"><div class="field"><label>Class</label><select name="class" required ${classNames.length ? '' : 'disabled'}>${selectOptions(classNames, classNames.length ? 'Select class' : 'Create classes first')}</select><small>Create class names on the voters page first.</small></div><div class="field"><label>Stream</label><select name="stream" ${streamNames.length ? '' : 'disabled'}>${selectOptions(streamNames, streamNames.length ? 'Select stream' : 'Create streams first')}</select><small>Create stream names on the voters page first.</small></div></div><div class="field"><label>Gender</label><select name="gender"><option value="">Select gender</option><option>Female</option><option>Male</option></select></div><button class="btn primary" ${classNames.length ? '' : 'disabled'}><i class="fa-solid fa-user-plus"></i><span>Add Voter & Generate Token</span></button></form><hr><button type="button" class="btn secondary full" id="showExcelUploadBtn"><i class="fa-solid fa-file-excel"></i><span>Upload Excel File</span></button><div id="excelUploadPanel" class="hidden"><div class="file-drop drop-zone" id="voterDropZone"><i class="fa-solid fa-cloud-arrow-up"></i><strong>Drag and drop Excel file here</strong><span class="muted">or browse for .xlsx, .xls, or .csv</span><input type="file" id="voterExcelFile" accept=".xlsx,.xls,.csv"><div id="selectedExcelFile" class="selected-file hidden"></div><div class="progress upload-progress hidden" id="excelUploadProgress"><span></span></div></div><div class="action-row"><button type="button" class="btn primary" id="previewVotersBtn"><i class="fa-solid fa-upload"></i><span>Upload & Validate</span></button></div></div></div>`;
  document.body.append(modal);
  modal.addEventListener('click', e => { if (e.target === modal || e.target.closest('[data-close]')) modal.remove(); });
  $('#singleVoterForm', modal).addEventListener('submit', async e => { e.preventDefault(); const btn = e.submitter; setLoading(btn, true, 'Saving…'); const existing = new Set(votersCache.map(v => v.token)); try { await createVoter(selectedId, { ...Object.fromEntries(new FormData(e.target)), token: generateUniqueToken(existing), hasVoted: false, votedAt: '' }); showToast('Single voter added and token generated.', 'success'); modal.remove(); } catch (err) { showToast(err.message, 'error'); } finally { setLoading(btn, false); } });
  $('#showExcelUploadBtn', modal).addEventListener('click', () => { $('#excelUploadPanel', modal).classList.toggle('hidden'); $('#excelUploadPanel', modal).scrollIntoView({ behavior: 'smooth', block: 'nearest' }); });
  const fileInput = $('#voterExcelFile', modal); const dropZone = $('#voterDropZone', modal);
  const showSelectedFile = () => { const box = $('#selectedExcelFile', modal); const file = fileInput.files[0]; box.classList.toggle('hidden', !file); if (file) box.innerHTML = `<i class="fa-solid fa-file-excel"></i><span>${escapeHtml(file.name)}</span>`; };
  fileInput.addEventListener('change', showSelectedFile);
  ['dragenter', 'dragover'].forEach(evt => dropZone.addEventListener(evt, e => { e.preventDefault(); dropZone.classList.add('drag-over'); }));
  ['dragleave', 'drop'].forEach(evt => dropZone.addEventListener(evt, e => { e.preventDefault(); dropZone.classList.remove('drag-over'); }));
  dropZone.addEventListener('drop', e => { if (e.dataTransfer.files.length) { fileInput.files = e.dataTransfer.files; showSelectedFile(); } });
  $('#previewVotersBtn', modal).addEventListener('click', async e => {
    const file = fileInput.files[0];
    const btn = e.currentTarget;
    const progress = $('#excelUploadProgress', modal);
    const bar = progress.querySelector('span');
    if (!file) return showToast('Choose an Excel file first.', 'error');
    setLoading(btn, true, 'Processing…');
    progress.classList.remove('hidden');
    bar.style.width = '15%';
    try {
      setTimeout(() => { bar.style.width = '55%'; }, 120);
      previewCache = await previewVoterExcel(selectedId, file);
      bar.style.width = '100%';
      renderPreview(previewCache);
      openImportResultPopup(previewCache, async uploadBtn => {
        setLoading(uploadBtn, true, 'Uploading…');
        const count = await importPreviewedVoters(selectedId, previewCache.rows);
        previewCache = null;
        modal.remove();
        showToast(`${count} valid voters uploaded with tokens.`, 'success');
      });
      showToast('File validated successfully.', 'success');
    } catch (err) { showToast(err.message, 'error'); }
    finally { setLoading(btn, false); setTimeout(() => progress.classList.add('hidden'), 900); }
  });
}

async function regenerateUnusedTokens() {
  const unused = votersCache.filter(v => !v.hasVoted);
  if (!unused.length) return showToast('No unused voter tokens to regenerate.', 'error');
  if (!confirm(`Regenerate tokens for ${unused.length} voters who have not voted yet?`)) return;
  const existing = new Set(votersCache.filter(v => v.hasVoted).map(v => v.token));
  for (const voter of unused) await updateVoter(selectedId, voter.id, { token: generateUniqueToken(existing), votedAt: '', lastSubmissionId: '' });
  showToast(`${unused.length} unused tokens regenerated.`, 'success');
}
async function regenerateSingleToken(voterId) {
  const voter = votersCache.find(v => v.id === voterId); if (!voter) return;
  const voted = voter.hasVoted === true || voter.hasVoted === 'true';
  if (!confirm(voted ? `${voter.fullName} has already voted. Regenerating will reset this voter to Not voted. Continue only if this is a correction/testing case?` : `Regenerate token for ${voter.fullName}?`)) return;
  const token = generateUniqueToken(new Set(votersCache.filter(v => v.id !== voterId).map(v => v.token)));
  await updateVoter(selectedId, voterId, { token, hasVoted: false, votedAt: '', lastSubmissionId: '' });
  showToast(`New token generated for ${voter.fullName}.`, 'success');
}

export async function init() {
  ({ selectedId } = await fillElectionSelect($('#voterElectionSelect')));
  const offVoters = selectedId ? listenVoters(selectedId, voters => { votersCache = voters; populateFilters(); scheduleRender(); }) : () => {};
  const offClasses = listenArray('settings/voterClasses', items => { classesCache = items.sort((a, b) => String(a.name).localeCompare(String(b.name))); renderSettingLists(); populateFilters(); scheduleRender(); });
  const offStreams = listenArray('settings/voterStreams', items => { streamsCache = items.sort((a, b) => String(a.name).localeCompare(String(b.name))); renderSettingLists(); populateFilters(); scheduleRender(); });
  $('#voterSearch').addEventListener('input', () => { clearTimeout(filterTimer); filterTimer = setTimeout(() => scheduleRender(true), 180); });
  $('#classFilter').addEventListener('change', () => scheduleRender(true));
  $('#streamFilter').addEventListener('change', () => scheduleRender(true));
  $('#voterPagination').addEventListener('click', e => { if (e.target.closest('#prevVotersPage')) { currentPage--; scheduleRender(); } if (e.target.closest('#nextVotersPage')) { currentPage++; scheduleRender(); } });
  $('#openRegisteredVotersBtn')?.addEventListener('click', () => $('#registeredVotersModal').classList.remove('hidden'));
  $('#registeredVotersModal')?.addEventListener('click', e => {
    if (e.target.id === 'registeredVotersModal' || e.target.closest('[data-close-voters-modal]')) $('#registeredVotersModal').classList.add('hidden');
  });
  $('#addSingleVoterBtn').addEventListener('click', openVoterModal);
  document.querySelectorAll('[data-open-voter-modal]').forEach(el => el.addEventListener('click', openVoterModal));
  document.querySelectorAll('[data-download-template]').forEach(el => el.addEventListener('click', () => { try { downloadTemplate(); } catch (e) { showToast(e.message, 'error'); } }));
  $('#votersTable').addEventListener('click', async e => { const btn = e.target.closest('[data-regenerate-one]'); if (btn) await regenerateSingleToken(btn.dataset.regenerateOne); });
  $('#refreshVotersBtn').addEventListener('click', () => { scheduleRender(); showToast('Voter list refreshed.', 'success'); });
  $('#regenerateAllTokensBtn').addEventListener('click', regenerateUnusedTokens);
  $('#downloadTemplateBtn').addEventListener('click', () => { try { downloadTemplate(); } catch (e) { showToast(e.message, 'error'); } });
  $('#exportTokensBtn').addEventListener('click', () => { try { exportWorkbook('ark-smartvote-tokens.xlsx', { Tokens: votersCache.map(v => ({ fullName: v.fullName, class: v.class, stream: v.stream, gender: v.gender, token: v.token, status: v.hasVoted ? 'Voted' : 'Not voted' })) }); } catch (e) { showToast(e.message, 'error'); } });
  return () => { offVoters?.(); offClasses?.(); offStreams?.(); clearTimeout(renderTimer); clearTimeout(filterTimer); };
}
