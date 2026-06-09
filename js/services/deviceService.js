import { getArray, getValue, setValue, listenArray, pushValue, updateValue, removeValue } from '../firebase/database.js';
import { nowISO } from '../utils/helpers.js';

export function listenDevices(adminId, callback) {
  return listenArray(`settings/devices/${adminId}`, devices => callback(devices.sort((a, b) => String(a.name).localeCompare(String(b.name)))));
}
export async function getDevices(adminId) { return getArray(`settings/devices/${adminId}`); }
export async function getDevice(adminId, id) { return getValue(`settings/devices/${adminId}/${id}`); }

export async function updateDevice(adminId, id, data) { return updateValue(`settings/devices/${adminId}/${id}`, { ...data, updatedAt: nowISO() }); }
export async function deleteDevice(adminId, id) { return removeValue(`settings/devices/${adminId}/${id}`); }
export async function markDeviceSeen(adminId, id) { return updateValue(`settings/devices/${adminId}/${id}`, { lastSeenAt: nowISO() }); }
export function isDeviceConnected(device) {
  if (!device?.lastSeenAt) return false;
  return Date.now() - new Date(device.lastSeenAt).getTime() < 2 * 60 * 1000;
}

export function generateDevicePasscode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 8; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return code;
}

export function listenDevicePasscodes(adminId, callback) {
  return listenArray(`settings/devicePasscodes/${adminId}`, codes => callback(codes.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))));
}

export async function deleteDevicePasscode(adminId, code) {
  return removeValue(`settings/devicePasscodes/${adminId}/${code}`);
}

export function listenDeviceRequests(adminId, callback) {
  return listenArray(`settings/deviceRequests/${adminId}`, requests => callback(requests.sort((a, b) => String(b.requestedAt).localeCompare(String(a.requestedAt)))));
}

export async function requestDeviceVerification(adminId, deviceId, email) {
  const cleanAdminId = String(adminId || '').trim().toUpperCase();
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!/^ASV-[A-Z0-9]{6}$/.test(cleanAdminId)) throw new Error('Enter a valid Admin ID, for example ASV-ABC123.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) throw new Error('Enter a valid email address.');
  const admin = await getValue(`settings/adminLookup/${cleanAdminId}`);
  if (!admin) throw new Error('Admin ID not found. Check the ID or ask the admin again.');
  const request = {
    adminId: cleanAdminId,
    deviceId,
    email: cleanEmail,
    status: 'pending',
    emailStatus: 'not_sent',
    userAgent: navigator.userAgent,
    requestedAt: nowISO(),
    updatedAt: nowISO()
  };
  await setValue(`settings/deviceRequests/${cleanAdminId}/${deviceId}`, request);
  return request;
}

export async function approveDeviceRequest(adminId, deviceId, data = {}) {
  const code = await createDevicePasscode(adminId, { deviceName: data.deviceName, location: data.location, electionId: data.electionId });
  await updateValue(`settings/deviceRequests/${adminId}/${deviceId}`, { status: 'approved', deviceName: data.deviceName || '', location: data.location || '', electionId: data.electionId || '', approvedAt: nowISO(), updatedAt: nowISO() });
  return code;
}

export async function updateDeviceRequest(adminId, deviceId, data = {}) {
  return updateValue(`settings/deviceRequests/${adminId}/${deviceId}`, { ...data, updatedAt: nowISO() });
}

export async function getDeviceRequest(adminId, deviceId) {
  return getValue(`settings/deviceRequests/${adminId}/${deviceId}`);
}

export async function createDevicePasscode(adminId, data = {}) {
  const code = generateDevicePasscode();
  await setValue(`settings/devicePasscodes/${adminId}/${code}`, {
    code,
    adminId,
    status: 'unused',
    electionId: data.electionId || '',
    deviceName: data.deviceName || '',
    location: data.location || '',
    createdAt: nowISO(),
    usedAt: ''
  });
  return code;
}

export async function activateDeviceWithPasscode(adminId, deviceId, code, data = {}) {
  const cleanAdminId = String(adminId || '').trim().toUpperCase();
  const cleanCode = String(code || '').trim().toUpperCase();
  if (!/^ASV-[A-Z0-9]{6}$/.test(cleanAdminId)) throw new Error('Enter a valid Admin ID, for example ASV-ABC123.');
  if (!/^[A-Z0-9]{8}$/.test(cleanCode)) throw new Error('Enter the 8-character device pass code.');

  const passcode = await getValue(`settings/devicePasscodes/${cleanAdminId}/${cleanCode}`);
  if (!passcode) throw new Error('Invalid Admin ID or pass code. Ask the admin for a new code.');
  if (passcode.status !== 'unused') throw new Error('This device pass code has already been used.');

  const device = {
    adminId: cleanAdminId,
    name: passcode.deviceName || data.name || `Voter Device ${deviceId.slice(-6)}`,
    location: passcode.location || data.location || '',
    electionId: passcode.electionId || data.electionId || '',
    status: 'enabled',
    notes: 'Activated using admin-generated Admin ID and pass code',
    createdAt: nowISO(),
    lastSeenAt: nowISO()
  };
  await setValue(`settings/devices/${cleanAdminId}/${deviceId}`, device);
  await updateValue(`settings/devicePasscodes/${cleanAdminId}/${cleanCode}`, { status: 'used', usedAt: nowISO(), deviceId });
  return { id: deviceId, ...device };
}

export function buildVoterDeviceUrl(device) {
  const base = `${location.origin}${location.pathname.replace(/index\.html$/, '').replace(/\/$/, '/') }vote.html`;
  const params = new URLSearchParams();
  if (device.id) params.set('deviceId', device.id);
  if (device.adminId) params.set('adminId', device.adminId);
  if (device.electionId) params.set('electionId', device.electionId);
  return `${base}?${params.toString()}`;
}
