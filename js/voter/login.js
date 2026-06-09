import { isFirebaseConfigured } from '../firebase/config.js';
import { signInVoterDeviceAnonymously } from '../firebase/auth.js';
import { getActiveElection, getElection } from '../services/electionService.js';
import { validateTokenForElection } from '../services/voteService.js';
import { getDevice, activateDeviceWithPasscode, markDeviceSeen, requestDeviceVerification, getDeviceRequest } from '../services/deviceService.js';
import { $, showToast, setLoading, uid, hideLaunchScreen } from '../utils/helpers.js';
import { renderBallot } from './ballot.js';
import { renderSuccess } from './success.js';
import { registerServiceWorker } from '../pwa.js';

registerServiceWorker();

const app = $('#voterApp');
const status = $('#deviceStatus');
let activeElection = null;
let approvedDevice = null;
let heartbeatTimer = null;
let approvalTimer = null;

function openVoterHelp() {
  const modal = document.createElement('div');
  modal.className = 'modal-backdrop';
  modal.innerHTML = `<div class="modal voter-help-modal">
    <div class="section-head"><div><h2>How to use Ark SmartVote</h2><p class="muted">Follow these steps to vote safely and correctly.</p></div><button type="button" class="btn icon-btn secondary" data-close-help title="Close"><i class="fa-solid fa-xmark"></i></button></div>
    <div class="help-steps-list">
      <div class="stat-row"><strong>1. Device verification</strong><span>Enter the Admin ID and your email. Wait for the admin to verify this device.</span></div>
      <div class="stat-row"><strong>2. Pass code</strong><span>After verification, a pass code is sent to the email entered on this device.</span></div>
      <div class="stat-row"><strong>3. Enter your token</strong><span>Type the one-time voting token given by the election officer.</span></div>
      <div class="stat-row"><strong>4. Vote</strong><span>Select one candidate per position, submit once, and wait for the success screen.</span></div>
    </div>
  </div>`;
  document.body.append(modal);
  modal.addEventListener('click', e => { if (e.target === modal || e.target.closest('[data-close-help]')) modal.remove(); });
}

$('#voterHelpBtn')?.addEventListener('click', openVoterHelp);

function getVoterDeviceId() {
  const params = new URLSearchParams(location.search);
  let deviceId = params.get('deviceId') || localStorage.getItem('arkSmartVote.voterDeviceId');
  if (!deviceId) {
    deviceId = `device-${uid()}`;
    localStorage.setItem('arkSmartVote.voterDeviceId', deviceId);
  }
  return deviceId;
}

function getSavedAdminId() {
  return new URLSearchParams(location.search).get('adminId') || localStorage.getItem('arkSmartVote.voterDeviceAdminId') || '';
}

function getSavedEmail() {
  return localStorage.getItem('arkSmartVote.voterDeviceEmail') || '';
}

function renderAdminIdScreen(deviceId) {
  hideLaunchScreen();
  clearInterval(approvalTimer);
  status.textContent = 'Device verification required';
  status.className = 'status-pill status-paused';
  app.innerHTML = `<div class="token-panel">
    <span class="pill warning">First-time device setup</span>
    <h1>Link Device to Admin</h1>
    <p class="muted">Enter the Admin ID and email address for receiving the device pass code.</p>
    <form id="adminLinkForm" class="form">
      <label for="deviceAdminIdInput">Admin ID</label>
      <input id="deviceAdminIdInput" class="token-input" maxlength="10" placeholder="ASV-ABC123" value="${getSavedAdminId()}" autocomplete="off" required autofocus>
      <label for="deviceEmailInput">Email address</label>
      <input id="deviceEmailInput" type="email" placeholder="officer@example.com" value="${getSavedEmail()}" autocomplete="email" required>
      <button class="btn primary full"><i class="fa-solid fa-link"></i><span>Link to Admin</span></button>
    </form>
  </div>`;
  $('#adminLinkForm').addEventListener('submit', async e => {
    e.preventDefault();
    const btn = e.submitter;
    const adminId = $('#deviceAdminIdInput').value.trim().toUpperCase();
    const email = $('#deviceEmailInput').value.trim().toLowerCase();
    setLoading(btn, true, 'Sending…');
    try {
      await requestDeviceVerification(adminId, deviceId, email);
      localStorage.setItem('arkSmartVote.voterDeviceAdminId', adminId);
      localStorage.setItem('arkSmartVote.voterDeviceEmail', email);
      showToast('Verification note sent to admin.', 'success');
      renderWaitingScreen(deviceId, adminId, email);
    } catch (err) { showToast(err.message, 'error'); }
    finally { setLoading(btn, false); }
  });
}

function renderWaitingScreen(deviceId, adminId, email) {
  hideLaunchScreen();
  status.textContent = 'Waiting for admin verification';
  status.className = 'status-pill status-paused';
  app.innerHTML = `<div class="token-panel">
    <span class="pill warning">Waiting</span>
    <h1>Waiting for Admin Verification</h1>
    <p class="muted">A verification note has been sent to the admin. Keep this screen open.</p>
    <p><strong>Admin ID:</strong> ${adminId}<br><strong>Email:</strong> ${email}</p>
    <div class="loader" style="margin:1rem auto"></div>
    <button class="btn secondary full" id="changeAdminRequest"><i class="fa-solid fa-pen"></i><span>Change Admin ID or Email</span></button>
  </div>`;
  $('#changeAdminRequest').addEventListener('click', () => renderAdminIdScreen(deviceId));
  clearInterval(approvalTimer);
  const check = async () => {
    const request = await getDeviceRequest(adminId, deviceId);
    if (request?.status === 'approved') {
      clearInterval(approvalTimer);
      renderPasscodeScreen(deviceId, adminId, email, request.emailStatus);
    }
  };
  check().catch(console.warn);
  approvalTimer = setInterval(() => check().catch(console.warn), 5000);
}

function renderPasscodeScreen(deviceId, adminId, email, emailStatus = '') {
  hideLaunchScreen();
  status.textContent = 'Pass code required';
  status.className = 'status-pill status-paused';
  const emailText = emailStatus === 'sent'
    ? `A pass code has been sent to ${email}.`
    : `The admin has verified this device. Check ${email} for the pass code or contact the admin if it has not arrived.`;
  app.innerHTML = `<div class="token-panel">
    <span class="pill success">Device verified</span>
    <h1>Enter Device Pass Code</h1>
    <p class="muted">${emailText}</p>
    <form id="devicePasscodeForm" class="form">
      <label for="devicePasscodeInput">Device pass code</label>
      <input id="devicePasscodeInput" class="token-input" maxlength="8" placeholder="ABCDEFGH" autocomplete="off" required autofocus>
      <button class="btn success full"><i class="fa-solid fa-unlock-keyhole"></i><span>Activate Device</span></button>
    </form>
  </div>`;
  $('#devicePasscodeForm').addEventListener('submit', async e => {
    e.preventDefault();
    const btn = e.submitter;
    setLoading(btn, true, 'Activating…');
    try {
      approvedDevice = await activateDeviceWithPasscode(adminId, deviceId, $('#devicePasscodeInput').value);
      await markDeviceSeen(adminId, deviceId);
      localStorage.setItem('arkSmartVote.voterDeviceId', deviceId);
      localStorage.setItem('arkSmartVote.voterDeviceAdminId', adminId);
      showToast('Device activated successfully.', 'success');
      await continueToElection();
    } catch (err) { showToast(err.message, 'error'); setLoading(btn, false); }
  });
}

async function showPasscodeActivation(deviceId) {
  const adminId = getSavedAdminId();
  const email = getSavedEmail();
  if (adminId && email) {
    const request = await getDeviceRequest(adminId, deviceId);
    if (request?.status === 'approved') return renderPasscodeScreen(deviceId, adminId, email, request.emailStatus);
    if (request?.status === 'pending') return renderWaitingScreen(deviceId, adminId, email);
  }
  renderAdminIdScreen(deviceId);
}

async function verifyVoterDevice() {
  const deviceId = getVoterDeviceId();
  const adminId = getSavedAdminId();
  if (adminId) {
    const device = await getDevice(adminId, deviceId);
    if (device?.status === 'enabled') {
      await markDeviceSeen(adminId, deviceId);
      return { id: deviceId, adminId, ...device, lastSeenAt: new Date().toISOString() };
    }
    if (device && device.status !== 'enabled') throw new Error('This voter device has been disabled by the administrator.');
  }
  await showPasscodeActivation(deviceId);
  return null;
}

async function renderLogin() {
  hideLaunchScreen();
  app.innerHTML = await fetch('pages/voter/login.html', { cache: 'no-store' }).then(r => r.text());
  $('#tokenForm').addEventListener('submit', async e => {
    e.preventDefault();
    const btn = e.submitter;
    setLoading(btn, true, 'Validating…');
    try {
      if (!activeElection) throw new Error('No active election is available.');
      const { voterId } = await validateTokenForElection(activeElection.id, $('#tokenInput').value);
      await renderBallot(app, { electionId: activeElection.id, voterId }, () => renderSuccess(app, renderLogin), renderLogin);
    } catch (err) { showToast(err.message, 'error'); setLoading(btn, false); }
  });
}

function startHeartbeat() {
  if (!approvedDevice?.id || !approvedDevice?.adminId || heartbeatTimer) return;
  heartbeatTimer = setInterval(() => markDeviceSeen(approvedDevice.adminId, approvedDevice.id).catch(console.warn), 45000);
}

async function continueToElection() {
  startHeartbeat();
  const params = new URLSearchParams(location.search);
  const assignedElectionId = params.get('electionId') || approvedDevice.electionId;
  activeElection = assignedElectionId ? { id: assignedElectionId, ...(await getElection(assignedElectionId)) } : await getActiveElection();
  if (!activeElection || activeElection.status !== 'active') {
    hideLaunchScreen();
    status.textContent = 'No active election';
    status.className = 'status-pill status-ended';
    app.innerHTML = '<div class="token-panel"><h1>No active election</h1><p class="muted">Please ask the election officer to activate an election for this voter device.</p></div>';
    return;
  }
  status.textContent = `${activeElection.title} • ${approvedDevice.name || 'Verified voter device'}`;
  status.className = 'status-pill status-active';
  await renderLogin();
}

async function init() {
  if (!isFirebaseConfigured()) { hideLaunchScreen(); app.innerHTML = '<h1>Ark SmartVote is not ready yet</h1><p class="muted">This voter device is not connected to the election system. Please contact the polling officer or school ICT administrator.</p>'; return; }
  try {
    await signInVoterDeviceAnonymously();
    approvedDevice = await verifyVoterDevice();
    if (!approvedDevice) return;
    await continueToElection();
  } catch (error) {
    hideLaunchScreen();
    status.textContent = 'Voter device blocked';
    status.className = 'status-pill status-ended';
    app.innerHTML = `<div class="token-panel"><h1>Cannot open voter device</h1><p class="danger-text">${error.message}</p><button class="btn primary" onclick="location.reload()"><i class="fa-solid fa-rotate-right"></i><span>Retry</span></button></div>`;
  }
}

init();
