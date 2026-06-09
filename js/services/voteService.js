import { pathRef, get, query, orderByChild, equalTo, runTransaction, pushValue, getArray, listenArray } from '../firebase/database.js';
import { getElection } from './electionService.js';
import { getPositions } from './positionService.js';
import { getCandidates } from './candidateService.js';
import { assertActiveElection } from '../utils/validators.js';
import { normalizeToken, nowISO, uid } from '../utils/helpers.js';

export function listenVotes(electionId, callback) { return listenArray(`votes/${electionId}`, callback); }
export async function getVotes(electionId) { return getArray(`votes/${electionId}`); }

export async function validateTokenForElection(electionId, rawToken) {
  const token = normalizeToken(rawToken);
  if (!token) throw new Error('Enter your voting token.');
  const election = await getElection(electionId);
  assertActiveElection(election);
  const snap = await get(query(pathRef(`voters/${electionId}`), orderByChild('token'), equalTo(token)));
  const data = snap.val();
  if (!data) throw new Error('Invalid token. Please contact the polling officer.');

  const matches = Object.entries(data).map(([id, voter]) => ({ id, ...voter }));
  const usedMatches = matches.filter(voter => voter.hasVoted === true || voter.hasVoted === 'true');
  const unusedMatches = matches.filter(voter => !(voter.hasVoted === true || voter.hasVoted === 'true'));

  if (matches.length > 1) {
    throw new Error('Token conflict detected. Ask the administrator to regenerate this voter token.');
  }
  if (usedMatches.length) {
    throw new Error('This token has already voted. Double voting is not allowed.');
  }
  const voter = unusedMatches[0];
  return { voterId: voter.id, voter, election };
}

export async function buildBallot(electionId) {
  const [positions, candidates] = await Promise.all([getPositions(electionId), getCandidates(electionId)]);
  return positions.map(position => ({ ...position, candidates: candidates.filter(c => c.positionId === position.id) }));
}

export async function submitAnonymousVote(electionId, voterId, choices) {
  const voterRef = pathRef(`voters/${electionId}/${voterId}`);

  const beforeSnap = await get(voterRef);
  const before = beforeSnap.val();
  if (!before) throw new Error('Invalid token. Please return to the token screen.');
  if (before.hasVoted === true || before.hasVoted === 'true') {
    throw new Error('This token has already voted. Double voting is not allowed.');
  }

  const submissionId = uid();
  const result = await runTransaction(voterRef, current => {
    if (!current) return current;
    if (current.hasVoted === true || current.hasVoted === 'true') return current;
    return { ...current, hasVoted: true, votedAt: nowISO(), lastSubmissionId: submissionId };
  });
  const after = result.snapshot.val();
  if (!result.committed || !after || after.lastSubmissionId !== submissionId) {
    throw new Error('This token has already voted. Double voting is not allowed.');
  }

  const cleanChoices = choices.filter(c => c.candidateId && c.candidateId !== 'SKIP');
  for (const choice of cleanChoices) {
    await pushValue(`votes/${electionId}`, {
      electionId,
      positionId: choice.positionId,
      candidateId: choice.candidateId,
      timestamp: nowISO()
    });
  }
  return true;
}
