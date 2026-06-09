import { auth } from './config.js';
import { GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged, signInAnonymously, setPersistence, browserLocalPersistence, inMemoryPersistence } from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js';
import { getValue, setValue } from './database.js';
import { nowISO } from '../utils/helpers.js';

const provider = new GoogleAuthProvider();
provider.setCustomParameters({ prompt: 'select_account' });

export async function signInWithGoogle() {
  await setPersistence(auth, browserLocalPersistence);
  return signInWithPopup(auth, provider);
}

export async function signInVoterDeviceAnonymously() {
  await setPersistence(auth, inMemoryPersistence);
  return signInAnonymously(auth);
}
export async function logout() { return signOut(auth); }
export function watchAuth(callback) { return onAuthStateChanged(auth, callback); }
export function currentUser() { return auth.currentUser; }

export async function getAdminProfile(uid) { return getValue(`admins/${uid}`); }
export async function isAdmin(uid) { return Boolean(await getAdminProfile(uid)); }

export async function bootstrapFirstAdmin(user) {
  const admins = await getValue('admins');
  if (admins) throw new Error('Admin records already exist. Ask a superadmin to add this account.');
  await setValue(`admins/${user.uid}`, { email: user.email, displayName: user.displayName || '', role: 'superadmin', createdAt: nowISO() });
}
