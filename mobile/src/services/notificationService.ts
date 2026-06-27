import type { NotificationItem } from '../types';
import { apiRequest } from './apiClient';

function poll<T>(load: () => Promise<T>, callback: (value: T) => void, intervalMs = 5000): () => void {
  let active = true;

  const tick = async (backoff = 0) => {
    if (!active) return;
    try {
      const value = await load();
      if (active) callback(value);
      if (backoff > 0) { intervalMs = 5000; }
    } catch (error) {
      const next = backoff < 60000 ? (backoff || 5000) * 2 : 60000;
      setTimeout(() => { if (active) void tick(next); }, next);
      return;
    }
    if (active) setTimeout(() => void tick(), intervalMs);
  };

  void tick();
  return () => { active = false; };
}

export function subscribeToNotifications(
  customerId: string,
  callback: (items: NotificationItem[]) => void
): () => void {
  return poll(() => apiRequest<NotificationItem[]>(`/api/notifications/${customerId}`), callback, 10000);
}

export async function markNotificationRead(customerId: string, notificationId: string): Promise<void> {
  await apiRequest(`/api/notifications/${customerId}/${notificationId}/read`, {
    method: 'PUT',
  });
}

export async function markAllRead(customerId: string): Promise<void> {
  await apiRequest(`/api/notifications/${customerId}/read-all`, {
    method: 'PUT',
  });
}

export async function deleteNotification(customerId: string, notificationId: string): Promise<void> {
  await apiRequest(`/api/notifications/${customerId}/${notificationId}`, {
    method: 'DELETE',
  });
}

export async function deleteAllNotifications(customerId: string): Promise<void> {
  await apiRequest(`/api/notifications/${customerId}`, {
    method: 'DELETE',
  });
}

export function getUnreadCount(items: NotificationItem[]): number {
  return items.filter((n) => !n.read).length;
}
