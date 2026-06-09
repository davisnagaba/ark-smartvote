import { generateUniqueToken } from './tokenGenerator.js';

export async function parseVoterExcel(file, electionId, existingTokens = new Set()) {
  if (!window.XLSX) throw new Error('SheetJS library failed to load. Check your internet connection.');
  const data = await file.arrayBuffer();
  const workbook = window.XLSX.read(data, { type: 'array' });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const rows = window.XLSX.utils.sheet_to_json(sheet, { defval: '' });
  if (!rows.length) throw new Error('The spreadsheet is empty.');

  return rows.map(row => {
    const lower = Object.fromEntries(Object.entries(row).map(([k, v]) => [String(k).trim().toLowerCase(), v]));
    const fullName = lower.fullname || lower['full name'] || lower.name || lower.student || '';
    if (!fullName) return null;
    return {
      fullName: String(fullName).trim(),
      class: String(lower.class || lower.form || '').trim(),
      stream: String(lower.stream || '').trim(),
      gender: String(lower.gender || '').trim(),
      token: generateUniqueToken(existingTokens),
      hasVoted: false,
      votedAt: '',
      electionId
    };
  }).filter(Boolean);
}

export function exportWorkbook(filename, sheets) {
  if (!window.XLSX) throw new Error('SheetJS library failed to load.');
  const wb = window.XLSX.utils.book_new();
  Object.entries(sheets).forEach(([name, rows]) => {
    const ws = window.XLSX.utils.json_to_sheet(rows);
    window.XLSX.utils.book_append_sheet(wb, ws, name.slice(0, 31));
  });
  window.XLSX.writeFile(wb, filename);
}
