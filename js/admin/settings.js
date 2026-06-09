import { $, initials } from '../utils/helpers.js';
import { currentUser, logout } from '../firebase/auth.js';

function updateModeLabel(enabled) {
  const label = $('#themeModeLabel');
  if (label) label.textContent = enabled ? 'Dark mode' : 'Light mode';
}

function renderProfile() {
  const user = currentUser();
  if (!user) return;
  $('#settingsProfileName').textContent = user.displayName || 'Administrator';
  $('#settingsProfileEmail').textContent = user.email || '';
  $('#settingsProfileAvatar').innerHTML = user.photoURL ? `<img src="${user.photoURL}" alt="">` : initials(user.displayName || user.email);
}

export async function init() {
  renderProfile();
  $('#settingsSignOutBtn')?.addEventListener('click', () => logout());
  const toggle = $('#darkModeToggle');
  toggle.checked = localStorage.getItem('arkSmartVote.darkMode') === 'true';
  document.body.classList.toggle('dark', toggle.checked);
  updateModeLabel(toggle.checked);
  toggle.addEventListener('change', () => {
    localStorage.setItem('arkSmartVote.darkMode', String(toggle.checked));
    document.body.classList.toggle('dark', toggle.checked);
    updateModeLabel(toggle.checked);
  });
  return null;
}
