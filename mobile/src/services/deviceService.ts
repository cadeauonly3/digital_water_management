import type { DeviceCommand, DeviceStatus, DeviceTelemetry } from '../types';
import { apiRequest } from './apiClient';

export async function getDeviceById(deviceId: string): Promise<DeviceStatus> {
  return apiRequest<DeviceStatus>(`/api/devices/${encodeURIComponent(deviceId)}`);
}

export async function getDeviceTelemetry(deviceId: string, limit = 20): Promise<DeviceTelemetry[]> {
  return apiRequest<DeviceTelemetry[]>(`/api/devices/${encodeURIComponent(deviceId)}/telemetry?limit=${limit}`);
}

export async function getDeviceControl(deviceId: string): Promise<{
  customerId: string | null;
  paymentStatus: string | null;
  valveStatus: string | null;
  valveCommand: string | null;
  pendingCommand: DeviceCommand | null;
}> {
  return apiRequest(`/api/devices/${encodeURIComponent(deviceId)}/control`);
}

export async function sendDeviceCommand(
  deviceId: string,
  commandType: string,
  commandPayload: Record<string, unknown>
): Promise<DeviceCommand> {
  return apiRequest<DeviceCommand>(`/api/devices/${encodeURIComponent(deviceId)}/commands`, {
    method: 'POST',
    body: JSON.stringify({ commandType, commandPayload }),
  });
}

export async function updateDeviceSettings(
  deviceId: string,
  settings: {
    tapName?: string;
    allowedLiters?: number | null;
    autoCloseEnabled?: boolean;
    resetUsage?: boolean;
  }
): Promise<DeviceStatus> {
  return apiRequest<DeviceStatus>(`/api/devices/${encodeURIComponent(deviceId)}/settings`, {
    method: 'PUT',
    body: JSON.stringify(settings),
  });
}
