import { currentUser } from '../firebase/auth.js';
import { getValue, setValue } from '../firebase/database.js';
import { nowISO } from '../utils/helpers.js';

function makeAdminId() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = 'ASV-';
  for (let i = 0; i < 6; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return code;
}

export async function getOrCreateAdminIdentity() {
  const user = currentUser();
  if (!user || !user.email) throw new Error('Admin Google sign-in is required.');
  const path = `settings/adminIdentities/${user.uid}`;
  let identity = await getValue(path);
  if (!identity?.adminId) {
    identity = {
      uid: user.uid,
      email: user.email,
      displayName: user.displayName || 'Administrator',
      adminId: makeAdminId(),
      createdAt: nowISO()
    };
    await setValue(path, identity);
  }
  await setValue(`settings/adminLookup/${identity.adminId}`, { uid: user.uid, email: user.email, displayName: user.displayName || 'Administrator', updatedAt: nowISO() });
  return identity;
}
