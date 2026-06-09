import { getArray, listenArray, pushValue, updateValue, removeValue } from '../firebase/database.js';
import { validatePosition } from '../utils/validators.js';

export function listenPositions(electionId, callback) { return listenArray(`positions/${electionId}`, arr => callback(arr.sort((a,b)=>(a.order||0)-(b.order||0)))); }
export async function getPositions(electionId) { return (await getArray(`positions/${electionId}`)).sort((a,b)=>(a.order||0)-(b.order||0)); }
export async function createPosition(electionId, data) {
  const position = { title: data.title, description: data.description || '', order: Number(data.order || 0), electionId };
  validatePosition(position); return pushValue(`positions/${electionId}`, position);
}
export async function updatePosition(electionId, id, data) { return updateValue(`positions/${electionId}/${id}`, data); }
export async function deletePosition(electionId, id) { return removeValue(`positions/${electionId}/${id}`); }
