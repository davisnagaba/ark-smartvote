import { getArray, listenArray, pushValue, updateValue, removeValue } from '../firebase/database.js';
import { parseVoterExcel } from '../utils/excelImport.js';
import { validateVoter } from '../utils/validators.js';
import { nowISO } from '../utils/helpers.js';

export function listenVoters(electionId, callback) { return listenArray(`voters/${electionId}`, callback); }
export async function getVoters(electionId) { return getArray(`voters/${electionId}`); }
export async function createVoter(electionId, data) { const voter = { ...data, electionId, hasVoted: Boolean(data.hasVoted), votedAt: data.votedAt || '' }; validateVoter(voter); return pushValue(`voters/${electionId}`, voter); }
export async function updateVoter(electionId, id, data) { return updateValue(`voters/${electionId}/${id}`, data); }
export async function deleteVoter(electionId, id) { return removeValue(`voters/${electionId}/${id}`); }

export function voterFingerprint(voter) {
  return [voter.fullName, voter.class, voter.stream, voter.gender].map(v => String(v || '').trim().toLowerCase()).join('|');
}

export async function previewVoterExcel(electionId, file) {
  const existingVoters = await getVoters(electionId);
  const existingTokens = new Set(existingVoters.map(v => v.token));
  const existingFingerprints = new Set(existingVoters.map(voterFingerprint));
  const parsed = await parseVoterExcel(file, electionId, existingTokens);
  const seenInFile = new Set();

  const rows = parsed.map((voter, index) => {
    const errors = [];
    const fp = voterFingerprint(voter);
    if (!voter.fullName) errors.push('Missing full name');
    if (!voter.class) errors.push('Missing class');
    if (existingFingerprints.has(fp)) errors.push('Already exists in register');
    if (seenInFile.has(fp)) errors.push('Duplicate inside file');
    seenInFile.add(fp);
    return { ...voter, rowNumber: index + 2, valid: errors.length === 0, errors };
  });

  return {
    rows,
    detected: rows.length,
    valid: rows.filter(r => r.valid).length,
    duplicates: rows.filter(r => r.errors.some(e => e.includes('Duplicate') || e.includes('Already exists'))).length,
    invalid: rows.filter(r => !r.valid).length
  };
}

export async function importPreviewedVoters(electionId, previewRows) {
  const validRows = previewRows.filter(v => v.valid);
  for (const voter of validRows) {
    const { valid, errors, rowNumber, ...clean } = voter;
    await createVoter(electionId, { ...clean, importedAt: nowISO() });
  }
  return validRows.length;
}

export async function importVotersFromExcel(electionId, file) {
  const preview = await previewVoterExcel(electionId, file);
  return importPreviewedVoters(electionId, preview.rows);
}
