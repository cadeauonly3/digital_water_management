import type { PaymentMethod, PaymentRecord } from '../types';
import { apiRequest } from './apiClient';

export async function processPayment(
  customerId: string,
  method: PaymentMethod,
  customAmount?: number
): Promise<PaymentRecord> {
  return apiRequest<PaymentRecord>('/api/payments', {
    method: 'POST',
    body: JSON.stringify({ customerId, method, customAmount }),
  });
}

export async function getPaymentHistory(customerId: string): Promise<PaymentRecord[]> {
  return apiRequest<PaymentRecord[]>(`/api/payments/history/${customerId}`);
}

export async function getGlobalPricePerLiter(): Promise<number> {
  const response = await apiRequest<{ pricePerLiter: number }>('/api/payments/price/global');
  return Number(response.pricePerLiter);
}

export async function setGlobalPricePerLiter(price: number): Promise<void> {
  await apiRequest('/api/payments/price/global', {
    method: 'PUT',
    body: JSON.stringify({ price }),
  });
}
