export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

export function escapeHtml(value = '') {
  return String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#039;');
}

export function formatDateTime(value) {
  if (!value) return 'Not set';
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
}

export function nowISO() { return new Date().toISOString(); }
export function uid() { return crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`; }
export function initials(name = '?') { return String(name || '?').split(/\s+/).filter(Boolean).slice(0,2).map(x => x[0].toUpperCase()).join('') || '?'; }
export function normalizeToken(token = '') { return token.trim().toUpperCase().replace(/\s+/g, ''); }

export function showToast(message, type = 'info') {
  const toast = $('#toast');
  if (!toast) return alert(message);
  clearTimeout(showToast.timer);
  toast.className = `toast show ${type}`;
  toast.innerHTML = `<div class="toast-message">${escapeHtml(message)}</div><button class="toast-close" type="button" aria-label="Close alert" title="Close">&times;</button>`;
  const close = toast.querySelector('.toast-close');
  const hide = () => {
    toast.className = 'toast';
    toast.innerHTML = '';
  };
  close?.addEventListener('click', hide, { once: true });
  showToast.timer = setTimeout(hide, 5000);
}

export function setLoading(button, loading, text = 'Please wait…') {
  if (!button) return;
  if (loading) { button.dataset.originalText = button.textContent; button.textContent = text; button.disabled = true; }
  else { button.textContent = button.dataset.originalText || button.textContent; button.disabled = false; }
}

export function downloadFile(filename, content, type = 'text/plain') {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; document.body.append(a); a.click(); a.remove(); URL.revokeObjectURL(url);
}

export function toCSV(rows) {
  const esc = value => {
    const text = String(value ?? '');
    return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  };
  return rows.map(row => row.map(esc).join(',')).join('\n');
}

export function objectToArray(obj = {}) {
  return Object.entries(obj || {}).map(([id, value]) => ({ id, ...value }));
}

export function groupBy(items, key) {
  return items.reduce((acc, item) => { const k = item[key] || 'Not specified'; (acc[k] ||= []).push(item); return acc; }, {});
}

export function hideLaunchScreen() {
  const screen = document.querySelector('#launchScreen');
  if (!screen || screen.classList.contains('is-hidden')) return;
  screen.classList.add('is-hidden');
  setTimeout(() => screen.remove(), 360);
}
