if (localStorage.getItem('arkSmartVote.darkMode') === 'true') document.body.classList.add('dark');
import { isFirebaseConfigured } from './firebase/config.js';
import { signInWithGoogle, logout, watchAuth, getAdminProfile } from './firebase/auth.js';
import { $, initials, showToast, escapeHtml, hideLaunchScreen } from './utils/helpers.js';
import { startRouter } from './router.js';
import { listenNotifications, markAllNotificationsRead } from './services/notificationService.js';
import { renderGlobalControls } from './admin/globalControls.js';
import { registerServiceWorker } from './pwa.js';

registerServiceWorker();

let routerStarted = false;
let notificationsCache = [];
let notificationsUnsubscribe = null;

function renderSignedOut(message = '') {
  hideLaunchScreen();
  document.body.classList.remove('is-authenticated');
  document.body.classList.add('is-signed-out');
  $('#app').innerHTML = `<section class="card admin-guard"><span class="pill">Admin Security</span><h1>Sign in required</h1><p class="muted">Administrators must use Google Sign-In and be listed under the <code>admins</code> node in Firebase Realtime Database.</p>${message ? `<p class="danger-text">${message}</p>` : ''}</section>`;
  const signInBtn = $('#googleSignInBtn');
  signInBtn.classList.remove('hidden', 'loading', 'auth-loading');
  signInBtn.hidden = false;
  signInBtn.disabled = false;
  signInBtn.innerHTML = '<i class="fa-brands fa-google"></i><span>Sign in</span>';
  $('#signOutBtn').classList.add('hidden');
  $('#signOutBtn').hidden = true;
  $('#topAdminPill')?.classList.add('hidden');
  $('#notificationBell')?.classList.add('hidden');
  if (notificationsUnsubscribe) { notificationsUnsubscribe(); notificationsUnsubscribe = null; }
}

function renderNotifications() {
  const badge = $('#notificationBadge');
  const unread = notificationsCache.filter(n => n.status === 'new').length;
  if (!badge) return;
  badge.textContent = String(unread);
  badge.classList.toggle('hidden', unread === 0);
}

function openNotificationsPanel() {
  const modal = document.createElement('div');
  modal.className = 'modal-backdrop';
  const rows = notificationsCache.map(n => `<div class="notification-row ${n.status === 'new' ? 'new' : ''}">
    <div><strong>${escapeHtml(n.title || 'Notification')}</strong><p>${escapeHtml(n.message || '')}</p><small>${n.createdAt ? new Date(n.createdAt).toLocaleString() : ''}</small></div>
    <span class="pill ${n.status === 'new' ? 'danger' : ''}">${escapeHtml(n.status || 'read')}</span>
  </div>`).join('') || '<div class="empty-state">No voter notifications yet.</div>';
  modal.innerHTML = `<div class="modal"><div class="section-head"><div><h2>Voter Notifications</h2><p class="muted">Problems reported from voter devices.</p></div><button class="btn icon-btn secondary" data-close title="Close"><i class="fa-solid fa-xmark"></i></button></div>${rows}<div class="action-row"><button class="btn primary" id="markNotificationsRead"><i class="fa-solid fa-check-double"></i><span>Mark all read</span></button></div></div>`;
  document.body.append(modal);
  modal.addEventListener('click', e => { if (e.target === modal || e.target.closest('[data-close]')) modal.remove(); });
  $('#markNotificationsRead', modal)?.addEventListener('click', async () => { await markAllNotificationsRead(notificationsCache); modal.remove(); });
}

function startNotifications() {
  $('#notificationBell')?.classList.remove('hidden');
  if (notificationsUnsubscribe) return;
  notificationsUnsubscribe = listenNotifications(items => { notificationsCache = items; renderNotifications(); });
}

function renderUser(user, profile) {
  hideLaunchScreen();
  document.body.classList.add('is-authenticated');
  document.body.classList.remove('is-signed-out');
  const name = profile?.displayName || user.displayName || 'Administrator';
  const email = user.email || profile?.email || '';
  const avatarHtml = user.photoURL ? `<img src="${user.photoURL}" alt="">` : initials(name || email);
  if ($('#userName')) $('#userName').textContent = name;
  if ($('#userEmail')) $('#userEmail').textContent = email;
  if ($('#userAvatar')) $('#userAvatar').innerHTML = avatarHtml;
  $('#topAdminName').textContent = name;
  if ($('#topAdminEmail')) $('#topAdminEmail').textContent = email;
  $('#topAdminAvatar').innerHTML = avatarHtml;
  if ($('#hoverAdminName')) $('#hoverAdminName').textContent = name;
  if ($('#hoverAdminEmail')) $('#hoverAdminEmail').textContent = email;
  if ($('#hoverAdminAvatar')) $('#hoverAdminAvatar').innerHTML = avatarHtml;
  $('#topAdminPill').classList.remove('hidden');
  const signInBtn = $('#googleSignInBtn');
  signInBtn.classList.add('hidden');
  signInBtn.hidden = true;
  signInBtn.disabled = true;
  const signOutBtn = $('#signOutBtn');
  signOutBtn.classList.remove('hidden');
  signOutBtn.hidden = false;
  startNotifications();
}

$('#googleSignInBtn').addEventListener('click', async () => {
  const btn = $('#googleSignInBtn');
  btn.classList.add('loading', 'auth-loading');
  btn.disabled = true;
  btn.innerHTML = '<span class="button-spinner"></span><span>Signing in…</span>';
  try { await signInWithGoogle(); }
  catch (e) { showToast(e.message, 'error'); btn.classList.remove('loading', 'auth-loading'); btn.disabled = false; btn.innerHTML = '<i class="fa-brands fa-google"></i><span>Sign in</span>'; }
});
$('#signOutBtn').addEventListener('click', () => logout());
$('#notificationBell')?.addEventListener('click', openNotificationsPanel);

document.addEventListener('keydown', event => {
  if (event.key === 'F1') {
    event.preventDefault();
    location.hash = '#/help';
  }
});

if (!isFirebaseConfigured()) {
  hideLaunchScreen();
  $('#app').innerHTML = `<section class="card admin-guard"><span class="pill danger">Setup incomplete</span><h1>Ark SmartVote is not ready yet</h1><p class="muted">The system is not connected to its online election services. Please contact the school ICT administrator or election system manager for support.</p></section>`;
} else {
  watchAuth(async user => {
    if (!user) return renderSignedOut();

    if (user.isAnonymous || !user.email) {
      await logout();
      return renderSignedOut('A voter device anonymous session was detected and cleared. Click “Sign in” to continue with your Google admin account.');
    }

    try {
      const profile = await getAdminProfile(user.uid);
      if (!profile) return renderSignedOut(`Your Google account (${user.email}) is signed in, but it has not been approved as an Ark SmartVote administrator. Please contact the school ICT administrator or election system manager.`);
      renderUser(user, profile);
      renderGlobalControls().catch(console.warn);
      setInterval(() => renderGlobalControls().catch(console.warn), 20000);
      if (!routerStarted) { routerStarted = true; startRouter(); }
    } catch (error) { renderSignedOut(error.message); }
  });
}
