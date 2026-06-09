import { getArray, getValue, listenArray, pushValue, updateValue, removeValue } from '../firebase/database.js';
import { validateElection } from '../utils/validators.js';
import { nowISO } from '../utils/helpers.js';

export function listenElections(callback) { return listenArray('elections', arr => callback(arr.sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt))))); }
export async function getElections() { return (await getArray('elections')).sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt))); }
export async function getElection(id) { return getValue(`elections/${id}`); }
export async function createElection(data) {
  const election = { title: data.title, description: data.description || '', status: data.status || 'draft', startDateTime: data.startDateTime || '', showLiveResults: Boolean(data.showLiveResults), createdAt: nowISO() };
  validateElection(election);
  return pushValue('elections', election);
}
export async function updateElection(id, data) { return updateValue(`elections/${id}`, { ...data, updatedAt: nowISO() }); }
export async function setElectionStatus(id, status) { return updateElection(id, { status }); }
export async function archiveElection(id) { return setElectionStatus(id, 'archived'); }
export async function deleteElection(id) { return removeValue(`elections/${id}`); }
export async function getActiveElection() { return (await getElections()).find(e => e.status === 'active') || null; }
