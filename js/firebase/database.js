import { db } from './config.js';
import { ref, push, set, update, remove, get, onValue, query, orderByChild, equalTo, runTransaction, serverTimestamp } from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-database.js';
import { objectToArray } from '../utils/helpers.js';

export { ref, push, set, update, remove, get, onValue, query, orderByChild, equalTo, runTransaction, serverTimestamp };
export const pathRef = (path) => ref(db, path);
export async function getValue(path) { return (await get(pathRef(path))).val(); }
export async function setValue(path, value) { return set(pathRef(path), value); }
export async function updateValue(path, value) { return update(pathRef(path), value); }
export async function removeValue(path) { return remove(pathRef(path)); }
export async function pushValue(path, value) { const r = push(pathRef(path)); await set(r, value); return r.key; }
export function listenValue(path, callback) { return onValue(pathRef(path), snap => callback(snap.val(), snap)); }
export function listenArray(path, callback) { return listenValue(path, value => callback(objectToArray(value))); }
export async function getArray(path) { return objectToArray(await getValue(path)); }
