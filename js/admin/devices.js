import { getElections } from '../services/electionService.js';
import { listenDevices, createDevicePasscode, listenDevicePasscodes, listenDeviceRequests, approveDeviceRequest, updateDevice, deleteDevice, deleteDevicePasscode, updateDeviceRequest, buildVoterDeviceUrl, isDeviceConnected } from '../services/deviceService.js';
import { sendDevicePasscodeEmail } from '../services/emailService.js';
import { getOrCreateAdminIdentity } from '../services/adminIdentityService.js';
import { $, escapeHtml, showToast, setLoading, formatDateTime } from '../utils/helpers.js';

let devicesCache = [];
let passcodesCache = [];
let requestsCache = [];
let electionsCache = [];
let adminIdentity = null;

function electionTitle(id) { return electionsCache.find(e => e.id === id)?.title || 'Any active election'; }

function renderAdminId() {
  $('#adminIdBox').innerHTML = `<p class="muted">Your Admin ID</p><strong class="token" style="font-size:1.8rem">${escapeHtml(adminIdentity.adminId)}</strong><p class="muted small">Give this ID to voter device officers together with a one-time pass code.</p><button type="button" class="btn secondary" id="copyAdminIdBtn"><i class="fa-solid fa-copy"></i><span>Copy Admin ID</span></button>`;
  $('#copyAdminIdBtn').addEventListener('click', async () => {
    await navigator.clipboard.writeText(adminIdentity.adminId);
    showToast('Admin ID copied.', 'success');
  });
}

function renderPasscodes() {
  if ($('#passcodeCount')) $('#passcodeCount').textContent = String(passcodesCache.length);
  const recent = passcodesCache.slice(0, 5);
  $('#passcodesList').innerHTML = recent.map(item => `<div class="entity-card">
    <div><strong class="token">${escapeHtml(item.code || item.id)}</strong> <span class="pill ${item.status === 'unused' ? 'success' : ''}">${escapeHtml(item.status)}</span><br><small>${escapeHtml(item.deviceName || 'Unnamed device')} • ${escapeHtml(electionTitle(item.electionId))} • ${formatDateTime(item.createdAt)}</small></div>
    <div class="row-actions"><button class="btn icon-btn secondary" title="Copy pass code" aria-label="Copy pass code" data-copy-code="${escapeHtml(item.code || item.id)}"><i class="fa-solid fa-copy"></i></button><button class="btn icon-btn danger" title="Delete pass code" aria-label="Delete pass code" data-delete-code="${escapeHtml(item.code || item.id)}"><i class="fa-solid fa-trash"></i></button></div>
  </div>`).join('') || '<div class="empty-state">No pass codes generated yet.</div>';
}

function renderRequests() {
  const pending = requestsCache.filter(r => r.status === 'pending');
  if ($('#pendingDeviceCount')) $('#pendingDeviceCount').textContent = String(pending.length);
  $('#deviceRequestsList').innerHTML = pending.map(req => `<div class="entity-card"><div><strong>Device request</strong> <span class="pill warning">pending</span><br><small>${escapeHtml(req.email || 'No email')} • ${escapeHtml(req.deviceId)} • ${formatDateTime(req.requestedAt)}</small></div><div class="row-actions"><button class="btn primary" data-approve-request="${escapeHtml(req.deviceId)}"><i class="fa-solid fa-check"></i><span>Verify</span></button></div></div>`).join('') || '<div class="empty-state">No pending device verification requests.</div>';
}

function renderDevices() {
  if ($('#approvedDeviceCount')) $('#approvedDeviceCount').textContent = String(devicesCache.length);
  const q = ($('#deviceSearch').value || '').toLowerCase();
  const devices = devicesCache.filter(d => Object.values(d).join(' ').toLowerCase().includes(q));
  $('#devicesList').innerHTML = devices.map(device => {
    const url = buildVoterDeviceUrl(device);
    const connected = isDeviceConnected(device);
    return `<div class="entity-card"><div><div class="device-title-line"><span class="connection-indicator ${connected ? 'connected' : ''}"></span><span class="connection-text ${connected ? 'connected' : ''}">${connected ? 'connected' : 'offline'}</span><strong>${escapeHtml(device.name)}</strong> <span class="pill status-${device.status === 'enabled' ? 'active' : 'paused'}">${escapeHtml(device.status)}</span></div><small>${escapeHtml(device.location || 'No location')} • ${escapeHtml(electionTitle(device.electionId))}</small><br><input readonly value="${escapeHtml(url)}" aria-label="Voter device link for ${escapeHtml(device.name)}"></div><div class="row-actions"><button class="btn icon-btn secondary" title="Copy device link" aria-label="Copy device link" data-copy="${escapeHtml(url)}"><i class="fa-solid fa-link"></i></button><button class="btn icon-btn warning" title="Enable/disable device" aria-label="Enable/disable device" data-toggle="${device.id}" data-status="${device.status === 'enabled' ? 'disabled' : 'enabled'}"><i class="fa-solid fa-power-off"></i></button><button class="btn icon-btn danger" title="Delete device" aria-label="Delete device" data-delete="${device.id}"><i class="fa-solid fa-trash"></i></button></div></div>`;
  }).join('') || '<div class="empty-state">No voter devices activated yet.</div>';
}

export async function init() {
  adminIdentity = await getOrCreateAdminIdentity();
  renderAdminId();
  electionsCache = await getElections();
  $('#passcodeElectionSelect').innerHTML = '<option value="">Use currently active election</option>' + electionsCache.map(e => `<option value="${e.id}">${escapeHtml(e.title)} (${e.status})</option>`).join('');
  const offDevices = listenDevices(adminIdentity.adminId, devices => { devicesCache = devices.map(d => ({ ...d, adminId: adminIdentity.adminId })); renderDevices(); });
  const offPasscodes = listenDevicePasscodes(adminIdentity.adminId, codes => { passcodesCache = codes; renderPasscodes(); });
  const offRequests = listenDeviceRequests(adminIdentity.adminId, requests => { requestsCache = requests; renderRequests(); });
  $('#deviceSearch').addEventListener('input', renderDevices);
  $('#openApprovedDevicesBtn')?.addEventListener('click', () => $('#approvedDevicesModal').classList.remove('hidden'));
  $('#approvedDevicesModal')?.addEventListener('click', e => {
    if (e.target.id === 'approvedDevicesModal' || e.target.closest('[data-close-devices-modal]')) $('#approvedDevicesModal').classList.add('hidden');
  });
  $('#openPairDeviceBtn')?.addEventListener('click', () => $('#pairDeviceModal').classList.remove('hidden'));
  $('#pairDeviceModal')?.addEventListener('click', e => {
    if (e.target.id === 'pairDeviceModal' || e.target.closest('[data-close-pair-modal]')) $('#pairDeviceModal').classList.add('hidden');
  });

  $('#passcodeForm').addEventListener('submit', async e => {
    e.preventDefault();
    const btn = e.submitter;
    setLoading(btn, true, 'Generating…');
    try {
      const code = await createDevicePasscode(adminIdentity.adminId, Object.fromEntries(new FormData(e.target)));
      const box = $('#latestPasscode');
      box.classList.remove('hidden');
      box.innerHTML = `<p class="muted">Give these to the voter device officer:</p><p><strong>Admin ID:</strong> <span class="token">${escapeHtml(adminIdentity.adminId)}</span></p><strong class="token" style="font-size:2rem">${code}</strong>`;
      showToast('Device pass code generated.', 'success');
    } catch (error) { showToast(error.message, 'error'); }
    finally { setLoading(btn, false); }
  });

  $('#deviceRequestsList').addEventListener('click', async e => {
    const btn = e.target.closest('[data-approve-request]');
    if (!btn) return;
    const deviceId = btn.dataset.approveRequest;
    const deviceName = prompt('Device name', 'Voter Device');
    if (deviceName === null) return;
    const location = prompt('Device location', '');
    if (location === null) return;
    const electionId = $('#passcodeElectionSelect').value;
    try {
      const request = requestsCache.find(r => r.deviceId === deviceId);
      const code = await approveDeviceRequest(adminIdentity.adminId, deviceId, { deviceName, location, electionId });
      let emailSent = false;
      try {
        await sendDevicePasscodeEmail({ toEmail: request?.email, passcode: code, adminId: adminIdentity.adminId, deviceName, location });
        emailSent = true;
        await updateDeviceRequest(adminIdentity.adminId, deviceId, { emailStatus: 'sent', emailSentAt: new Date().toISOString() });
      } catch (emailError) {
        await updateDeviceRequest(adminIdentity.adminId, deviceId, { emailStatus: 'failed', emailError: emailError.message });
        showToast(emailError.message, 'error');
      }
      const box = $('#latestPasscode');
      box.classList.remove('hidden');
      box.innerHTML = `<p class="muted">Device verified. ${emailSent ? `Pass code sent to ${escapeHtml(request?.email || '')}.` : 'Email was not sent; share this pass code manually.'}</p><p><strong>Admin ID:</strong> <span class="token">${escapeHtml(adminIdentity.adminId)}</span></p><strong class="token" style="font-size:2rem">${code}</strong>`;
      showToast(emailSent ? 'Device verified and pass code emailed.' : 'Device verified and pass code generated.', 'success');
    } catch (error) { showToast(error.message, 'error'); }
  });

  $('#passcodesList').addEventListener('click', async e => {
    const copyCode = e.target.closest('[data-copy-code]')?.dataset.copyCode;
    const deleteCode = e.target.closest('[data-delete-code]')?.dataset.deleteCode;
    if (copyCode) {
      await navigator.clipboard.writeText(copyCode);
      showToast('Pass code copied.', 'success');
      return;
    }
    if (deleteCode) {
      if (!confirm(`Delete device pass code ${deleteCode}?`)) return;
      await deleteDevicePasscode(adminIdentity.adminId, deleteCode);
      showToast('Device pass code deleted.', 'success');
    }
  });

  $('#devicesList').addEventListener('click', async e => {
    try {
      const copy = e.target.closest('[data-copy]')?.dataset.copy;
      const toggle = e.target.closest('[data-toggle]');
      const deleteBtn = e.target.closest('[data-delete]');
      if (copy) { await navigator.clipboard.writeText(copy); showToast('Voter device link copied.', 'success'); }
      if (toggle) { await updateDevice(adminIdentity.adminId, toggle.dataset.toggle, { status: toggle.dataset.status }); showToast('Device status updated.', 'success'); }
      if (deleteBtn && confirm('Delete this voter device?')) { await deleteDevice(adminIdentity.adminId, deleteBtn.dataset.delete); showToast('Device deleted.', 'success'); }
    } catch (err) { showToast(err.message, 'error'); }
  });
  return () => { offDevices?.(); offPasscodes?.(); offRequests?.(); };
}
