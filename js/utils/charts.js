import { escapeHtml } from './helpers.js';

export function renderBarChart(container, rows, options = {}) {
  const max = Math.max(1, ...rows.map(r => r.value));
  container.innerHTML = rows.map(row => {
    const pct = Math.round((row.value / max) * 100);
    return `<div class="bar-row"><strong>${escapeHtml(row.label)}</strong><div class="bar-track"><div class="bar-fill" style="width:${pct}%"></div></div><span>${row.value}</span></div>`;
  }).join('') || '<div class="empty-state">No chart data yet.</div>';
}

export function renderPie(container, percent) {
  const deg = Math.max(0, Math.min(100, percent)) * 3.6;
  container.innerHTML = `<div class="pie" style="background:conic-gradient(var(--primary) 0deg ${deg}deg,#e2e8f0 ${deg}deg 360deg)"></div><p class="center"><strong>${percent}%</strong> turnout</p>`;
}
