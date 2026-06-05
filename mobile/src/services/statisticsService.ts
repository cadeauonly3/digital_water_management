import type { UsageComparison, UsageStat, WaterPredictions } from '../types';
import { apiRequest } from './apiClient';

export async function getDailyStats(): Promise<UsageStat[]> {
  return apiRequest<UsageStat[]>('/api/statistics/daily');
}

export async function getWeeklyStats(): Promise<UsageStat[]> {
  return apiRequest<UsageStat[]>('/api/statistics/weekly');
}

export async function getMonthlyStats(): Promise<UsageStat[]> {
  return apiRequest<UsageStat[]>('/api/statistics/monthly');
}

export async function getYearlyStats(): Promise<UsageStat[]> {
  return apiRequest<UsageStat[]>('/api/statistics/yearly');
}

export async function getUsageComparison(): Promise<UsageComparison> {
  return apiRequest<UsageComparison>('/api/statistics/comparison');
}

export async function getPredictions(): Promise<WaterPredictions> {
  return apiRequest<WaterPredictions>('/api/statistics/predictions');
}
