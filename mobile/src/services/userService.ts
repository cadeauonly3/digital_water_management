import type { PaymentStatus, ValveStatus, WaterUser } from '../types';
import { apiRequest } from './apiClient';

function poll<T>(load: () => Promise<T>, callback: (value: T) => void, intervalMs = 5000): () => void {
  let active = true;

  const isAuthError = (error: unknown) => {
    const msg = error instanceof Error ? error.message : '';
    return msg.includes('token') || msg.includes('401') || msg.includes('403') || msg.includes('Unauthorized');
  };

  const tick = async (backoff = 0) => {
    if (!active) return;
    try {
      const value = await load();
      if (active) callback(value);
      if (backoff > 0) { intervalMs = 5000; }
    } catch (error) {
      if (isAuthError(error)) {
        active = false;
        return;
      }
      const next = backoff < 60000 ? (backoff || 5000) * 2 : 60000;
      setTimeout(() => { if (active) void tick(next); }, next);
      return;
    }
    if (active) setTimeout(() => void tick(), intervalMs);
  };

  void tick();
  return () => { active = false; };
}

export interface RegisterUserInput {
  name: string;
  phone: string;
  location: string;
  deviceId?: string;
  houseNumber?: string;
  pricePerLiter: number;
  email: string;
  uid: string;
}

export async function getUserByCustomerId(customerId: string): Promise<WaterUser | null> {
  try {
    return await apiRequest<WaterUser>(`/api/users/${customerId}`);
  } catch (error) {
    if (error instanceof Error && /not found/i.test(error.message)) return null;
    throw error;
  }
}

export async function getUserByUid(uid: string): Promise<WaterUser | null> {
  try {
    return await apiRequest<WaterUser>(`/api/users/uid/${uid}`);
  } catch (error) {
    if (error instanceof Error && /not found/i.test(error.message)) return null;
    throw error;
  }
}

export function subscribeToUser(customerId: string, callback: (user: WaterUser | null) => void): () => void {
  return poll(() => getUserByCustomerId(customerId), callback);
}

export async function getAllUsers(): Promise<WaterUser[]> {
  return apiRequest<WaterUser[]>('/api/users');
}

export async function registerUser(user: RegisterUserInput): Promise<string> {
  const response = await apiRequest<{ customerId: string }>('/api/users/register', {
    method: 'POST',
    body: JSON.stringify(user),
  });

  return response.customerId;
}

export async function getGlobalPrice(): Promise<{ pricePerLiter: number }> {
  return apiRequest<{ pricePerLiter: number }>('/api/payments/price/global');
}

export async function updatePricePerLiter(price: number): Promise<void> {
  await apiRequest('/api/payments/price/global', {
    method: 'PUT',
    body: JSON.stringify({ price }),
  });
}

export async function setValveStatus(customerId: string, valveStatus: ValveStatus): Promise<void> {
  await apiRequest(`/api/users/${customerId}`, {
    method: 'PUT',
    body: JSON.stringify({
      valveStatus,
      valveCommand: valveStatus === 'OPEN' ? 'OPEN' : 'CLOSE',
    }),
  });
}

export async function setPaymentStatus(customerId: string, paymentStatus: PaymentStatus): Promise<void> {
  const valveStatus: ValveStatus = paymentStatus === 'PAID' ? 'OPEN' : 'CLOSED';
  await apiRequest(`/api/users/${customerId}`, {
    method: 'PUT',
    body: JSON.stringify({
      paymentStatus,
      valveStatus,
      valveCommand: valveStatus === 'OPEN' ? 'OPEN' : 'CLOSE',
    }),
  });
}

export async function getUserProfile(customerId: string): Promise<any> {
  return apiRequest<any>(`/api/users/${customerId}`);
}

export async function updateUserProfile(customerId: string, profileData: any): Promise<void> {
  await apiRequest(`/api/users/${customerId}`, {
    method: 'PUT',
    body: JSON.stringify(profileData),
  });
}

export async function changePassword(customerId: string, passwordData: { oldPassword: string; newPassword: string }): Promise<void> {
  await apiRequest(`/api/users/${customerId}/password`, {
    method: 'PUT',
    body: JSON.stringify(passwordData),
  });
}

export async function linkWaterTapToCustomer(customerId: string, tapId: string, tapName?: string, personalPin?: string): Promise<void> {
  await apiRequest(`/api/users/${customerId}/taps`, {
    method: 'POST',
    body: JSON.stringify({ tapId, tapName, personalPin }),
  });
}

export async function unlinkWaterTap(customerId: string, tapId: string): Promise<void> {
  await apiRequest(`/api/users/${customerId}/taps/${encodeURIComponent(tapId)}`, {
    method: 'DELETE',
  });
}

export async function updateWaterTapProfile(
  customerId: string,
  tapId: string,
  updates: { tapName?: string; personalPin?: string }
): Promise<void> {
  await apiRequest(`/api/users/${customerId}/taps/${encodeURIComponent(tapId)}`, {
    method: 'PATCH',
    body: JSON.stringify(updates),
  });
}

export const userService = {
  getUserProfile,
  updateUserProfile,
  changePassword,
  linkWaterTapToCustomer,
  unlinkWaterTap,
  updateWaterTapProfile,
  getUserByCustomerId,
  getUserByUid,
  subscribeToUser,
  getAllUsers,
  registerUser,
  getGlobalPrice,
  updatePricePerLiter,
  setValveStatus,
  setPaymentStatus,
};
