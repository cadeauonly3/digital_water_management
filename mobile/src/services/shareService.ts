import type { SharedTap, ShareRequest, WaterShare, TapInfo } from '../types';
import { apiRequest } from './apiClient';

export async function getSentShares(): Promise<WaterShare[]> {
  return apiRequest<WaterShare[]>('/api/shares/sent');
}

export async function getReceivedShares(): Promise<WaterShare[]> {
  return apiRequest<WaterShare[]>('/api/shares/received');
}

export async function getShareRequests(): Promise<ShareRequest[]> {
  return apiRequest<ShareRequest[]>('/api/shares/requests');
}

export async function createShare(toDeviceId: string, allocatedLiters?: number, toCustomerId?: string): Promise<{ id: number; status: string; message: string }> {
  return apiRequest('/api/shares', {
    method: 'POST',
    body: JSON.stringify({ toDeviceId, allocatedLiters, toCustomerId }),
  });
}

export async function approveShare(shareId: number): Promise<void> {
  await apiRequest(`/api/shares/${shareId}/approve`, { method: 'POST' });
}

export async function declineShare(shareId: number): Promise<void> {
  await apiRequest(`/api/shares/${shareId}/decline`, { method: 'POST' });
}

export async function stopShare(shareId: number): Promise<void> {
  await apiRequest(`/api/shares/${shareId}/stop`, { method: 'POST' });
}

export async function getSharedTaps(): Promise<SharedTap[]> {
  return apiRequest<SharedTap[]>('/api/shares/shared-taps');
}

export async function getTapInfo(tapId: string): Promise<TapInfo> {
  return apiRequest<TapInfo>(`/api/shares/tap-info/${encodeURIComponent(tapId)}`);
}

export async function updateShareAllowance(shareId: number, allocatedLiters: number): Promise<void> {
  await apiRequest(`/api/shares/${shareId}/allowance`, {
    method: 'PUT',
    body: JSON.stringify({ allocatedLiters }),
  });
}

export async function setSharedTapValve(shareId: number, valveCommand: 'OPEN' | 'CLOSE'): Promise<void> {
  await apiRequest(`/api/shares/${shareId}/valve`, {
    method: 'POST',
    body: JSON.stringify({ valveCommand }),
  });
}
