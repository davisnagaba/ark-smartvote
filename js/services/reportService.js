import { getPositions } from './positionService.js';
import { getCandidates } from './candidateService.js';
import { getVotes } from './voteService.js';
import { getVoters } from './voterService.js';
import { groupBy } from '../utils/helpers.js';

export async function buildElectionReport(electionId) {
  const [positions, candidates, votes, voters] = await Promise.all([getPositions(electionId), getCandidates(electionId), getVotes(electionId), getVoters(electionId)]);
  const results = positions.map(position => {
    const positionCandidates = candidates.filter(c => c.positionId === position.id);
    const rows = positionCandidates.map(candidate => ({
      candidate,
      votes: votes.filter(v => v.positionId === position.id && v.candidateId === candidate.id).length
    })).sort((a,b)=>b.votes-a.votes);
    return { position, rows, winner: rows[0] || null, total: rows.reduce((s,r)=>s+r.votes,0) };
  });
  const voted = voters.filter(v => v.hasVoted).length;
  return { positions, candidates, votes, voters, results, turnout: { registered: voters.length, voted, percent: voters.length ? Math.round(voted / voters.length * 100) : 0 }, byClass: groupBy(voters, 'class'), byGender: groupBy(voters, 'gender') };
}
