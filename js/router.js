import { $, $$, showToast } from './utils/helpers.js';

const routes = {
  dashboard: { page: 'pages/admin/dashboard.html', module: './admin/dashboard.js' },
  elections: { page: 'pages/admin/elections.html', module: './admin/elections.js' },
  positions: { page: 'pages/admin/positions.html', module: './admin/positions.js' },
  candidates: { page: 'pages/admin/candidates.html', module: './admin/candidates.js' },
  voters: { page: 'pages/admin/voters.html', module: './admin/voters.js' },
  results: { page: 'pages/admin/results.html', module: './admin/results.js' },
  reports: { page: 'pages/admin/reports.html', module: './admin/reports.js' },
  devices: { page: 'pages/admin/devices.html', module: './admin/devices.js' },
  settings: { page: 'pages/admin/settings.html', module: './admin/settings.js' },
  help: { page: 'pages/admin/help.html', module: './admin/help.js' }
};

function skeletonFor(routeName) {
  const hero = '<div class="skeleton-hero"></div>';
  const metrics = '<div class="skeleton-grid"><div class="skeleton-card"></div><div class="skeleton-card"></div><div class="skeleton-card"></div><div class="skeleton-card"></div></div>';
  const twoTall = '<div class="skeleton-two"><div class="skeleton-card tall"></div><div class="skeleton-card tall"></div></div>';
  const table = '<div class="skeleton-table"><div class="skeleton-table-row"></div><div class="skeleton-table-row"></div><div class="skeleton-table-row"></div><div class="skeleton-table-row"></div></div>';
  const formList = '<div class="skeleton-two"><div class="skeleton-card tall"></div><div class="skeleton-card tall"></div></div>';
  const cards = '<div class="skeleton-grid"><div class="skeleton-card tall"></div><div class="skeleton-card tall"></div><div class="skeleton-card tall"></div><div class="skeleton-card tall"></div></div>';
  const map = {
    dashboard: hero + metrics + twoTall,
    elections: hero + formList,
    positions: hero + formList,
    candidates: hero + cards,
    voters: hero + '<div class="skeleton-two"><div class="skeleton-card tall"></div><div class="skeleton-card tall"></div></div>',
    devices: hero + metrics + twoTall,
    results: hero + metrics + '<div class="skeleton-card tall"></div>',
    reports: hero + '<div class="skeleton-card"></div><div class="skeleton-card tall"></div>',
    settings: hero + '<div class="skeleton-grid"><div class="skeleton-card tall"></div><div class="skeleton-card tall"></div><div class="skeleton-card tall"></div><div class="skeleton-card tall"></div></div>',
    help: hero + cards
  };
  return `<section class="skeleton-page" aria-label="Loading ${routeName} page">${map[routeName] || hero + table}</section>`;
}

let cleanup = null;
export async function navigate(routeName = 'dashboard') {
  const route = routes[routeName] || routes.dashboard;
  $$('.side-nav a').forEach(a => a.classList.toggle('active', a.dataset.route === routeName));
  if (cleanup) { try { cleanup(); } catch {} cleanup = null; }
  const app = $('#app');
  app.innerHTML = skeletonFor(routeName);
  try {
    const html = await fetch(route.page, { cache: 'no-store' }).then(r => { if (!r.ok) throw new Error(`Missing page ${route.page}`); return r.text(); });
    app.innerHTML = html;
    const hero = app.querySelector('.hero');
    if (hero && !hero.querySelector('[data-refresh-page]')) {
      const refresh = document.createElement('button');
      refresh.className = 'btn icon-btn secondary no-print';
      refresh.dataset.refreshPage = routeName;
      const refreshLabel = routeName === 'dashboard' ? 'Refresh dashboard' : 'Refresh page data';
      refresh.title = refreshLabel;
      refresh.setAttribute('aria-label', refreshLabel);
      refresh.innerHTML = '<i class="fa-solid fa-rotate-right"></i>';
      refresh.addEventListener('click', () => navigate(routeName));
      hero.appendChild(refresh);
    }
    const mod = await import(route.module);
    cleanup = await mod.init?.() || null;
    app.focus();
  } catch (error) {
    console.error(error);
    app.innerHTML = `<section class="card center-card"><h1>Page failed to load</h1><p class="muted">Something went wrong while opening this page. Please refresh and try again.</p><button class="btn primary" onclick="location.reload()"><i class="fa-solid fa-rotate-right"></i><span>Refresh</span></button></section>`;
    showToast('Page failed to load. Please refresh and try again.', 'error');
  }
}

export function startRouter() {
  const load = () => navigate((location.hash || '#/dashboard').replace('#/',''));
  addEventListener('hashchange', load);
  load();
}
