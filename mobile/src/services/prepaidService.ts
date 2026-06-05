import type { WaterBalance, WaterPurchase } from '../types';
import { apiRequest } from './apiClient';

export async function getWaterBalance(): Promise<WaterBalance> {
  return apiRequest<WaterBalance>('/api/prepaid/balance');
}

export async function purchaseWater(liters: number, amount?: number): Promise<{ transactionId: string; liters: number; message: string }> {
  return apiRequest('/api/prepaid/purchase', {
    method: 'POST',
    body: JSON.stringify({ liters, amount }),
  });
}

export async function getPurchaseHistory(): Promise<WaterPurchase[]> {
  return apiRequest<WaterPurchase[]>('/api/prepaid/purchases');
}

export async function getPrepaidPrice(): Promise<{ pricePerLiter: number }> {
  return apiRequest<{ pricePerLiter: number }>('/api/prepaid/price');
}
