import { listenArray, pushValue, updateValue } from '../firebase/database.js';
import { nowISO } from '../utils/helpers.js';

export function listenNotifications(callback) {
  return listenArray('settings/notifications', items => {
    callback(items.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))));
  });
}

export async function createVoterProblemNotification(data) {
  return pushValue('settings/notifications', {
    type: 'voter_problem',
    title: 'Voter needs help',
    message: String(data.message || '').trim(),
    electionId: data.electionId || '',
    voterDeviceId: data.voterDeviceId || '',
    status: 'new',
    createdAt: nowISO()
  });
}

export async function markNotificationRead(id) {
  return updateValue(`settings/notifications/${id}`, { status: 'read', readAt: nowISO() });
}

export async function markAllNotificationsRead(notifications = []) {
  await Promise.all(notifications.filter(n => n.status === 'new').map(n => markNotificationRead(n.id)));
}
