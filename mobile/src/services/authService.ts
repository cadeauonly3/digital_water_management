import AsyncStorage from '@react-native-async-storage/async-storage';
import type { WaterUser, UserRole } from '../types';
import { apiRequest, setAuthToken } from './apiClient';

const TOKEN_KEY = 'smart_water_auth_token';

export interface SessionUser {
  id: string;
  uid: string;
  email: string;
  role: UserRole;
  customerId: string | null;
}

interface AuthResponse {
  token: string;
  user: SessionUser;
  waterUser?: WaterUser | null;
}

export interface RegisterAuthInput {
  name?: string;
  phone?: string;
  location?: string;
  houseNumber?: string;
  deviceId?: string;
  pricePerLiter?: number;
  sectorId?: number;
  email: string;
  password: string;
  role?: UserRole;
  persistSession?: boolean;
}

export async function restoreSession(): Promise<AuthResponse | null> {
  const token = await AsyncStorage.getItem(TOKEN_KEY);
  if (!token) return null;

  setAuthToken(token);

  try {
    const response = await apiRequest<AuthResponse>('/api/auth/me');
    return { ...response, token };
  } catch {
    await clearSession();
    return null;
  }
}

export async function signInWithBackend(email: string, password: string): Promise<AuthResponse> {
  const response = await apiRequest<AuthResponse>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });

  await AsyncStorage.setItem(TOKEN_KEY, response.token);
  setAuthToken(response.token);
  return response;
}

export async function registerWithBackend(input: RegisterAuthInput): Promise<AuthResponse> {
  const response = await apiRequest<AuthResponse>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(input),
  });

  if (input.persistSession) {
    await AsyncStorage.setItem(TOKEN_KEY, response.token);
    setAuthToken(response.token);
  }

  return response;
}

export async function clearSession(): Promise<void> {
  setAuthToken(null);
  await AsyncStorage.removeItem(TOKEN_KEY);
}
