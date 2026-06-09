export function required(value, label = 'Field') {
  if (value === undefined || value === null || String(value).trim() === '') throw new Error(`${label} is required.`);
  return String(value).trim();
}

export function validateElection(data) {
  required(data.title, 'Election title');
  if (!['draft','active','paused','ended','archived'].includes(data.status)) throw new Error('Invalid election status.');
  return true;
}

export function validateCandidate(data) {
  required(data.fullName, 'Candidate name'); required(data.positionId, 'Position'); required(data.electionId, 'Election'); return true;
}

export function validatePosition(data) {
  required(data.title, 'Position title'); required(data.electionId, 'Election'); return true;
}

export function validateVoter(data) {
  required(data.fullName, 'Voter full name'); required(data.token, 'Token'); required(data.electionId, 'Election'); return true;
}

export function assertActiveElection(election) {
  if (!election) throw new Error('No active election found.');
  if (election.status !== 'active') throw new Error('This election is not active.');
  if (election.startDateTime && new Date(election.startDateTime) > new Date()) throw new Error('Voting has not started yet.');
}
