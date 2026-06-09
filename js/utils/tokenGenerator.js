import { normalizeToken } from './helpers.js';

export function generateToken(prefix = 'ARK') {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let body = '';
  for (let i = 0; i < 8; i++) body += chars[Math.floor(Math.random() * chars.length)];
  return `${prefix}-${body.slice(0,4)}-${body.slice(4)}`;
}

export function generateUniqueToken(existing = new Set(), prefix = 'ARK') {
  let t = normalizeToken(generateToken(prefix));
  while (existing.has(t)) t = normalizeToken(generateToken(prefix));
  existing.add(t);
  return t;
}
