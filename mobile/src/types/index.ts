export type PaymentStatus = 'PAID' | 'UNPAID';
export type ValveStatus = 'OPEN' | 'CLOSED';
export type UserRole = 'admin' | 'user';
export type PaymentMethod = 'mobile_money' | 'card' | 'manual';
export type PaymentRecordStatus = 'PENDING' | 'VERIFIED' | 'FAILED';

export interface DailyUsage {
  liters: number;
}

export interface MonthlyUsage {
  [dayKey: string]: DailyUsage;
}

export interface WaterUser {
  customerId: string;
  name: string;
  phone: string;
  location: string;
  sectorId?: number;
  sectorName?: string;
  districtName?: string;
  provinceName?: string;
  deviceId?: string;
  tapIds?: string[];
  houseNumber?: string;
  paymentStatus: PaymentStatus;
  valveStatus: ValveStatus;
  pricePerLiter: number;
  totalLiters: number;
  lastNotifiedLiters: number;
  balance: number;
  monthlyBill?: number;
  currentMonth?: string;
  monthlyUsage?: Record<string, MonthlyUsage>;
  latestTransactionId?: string;
  deviceOnline?: boolean;
  lastDeviceSyncAt?: number;
  updatedAt?: number;
  email?: string;
  uid?: string;
  tapDetails?: TapDetail[];
}

export interface NotificationItem {
  id: string;
  type: 'usage_alert' | 'bill_ready' | 'payment_reminder' | 'cutoff_warning' | 'payment_success' | 'tap_action' | 'share_request' | 'share_approved' | 'share_declined' | 'share_active' | 'share_stopped';
  title: string;
  body: string;
  read: boolean;
  createdAt: number;
  metadata?: Record<string, unknown>;
}

export interface TapDetail {
  deviceId: string;
  tapName?: string | null;
  allowedLiters?: number | null;
  dispensedLiters?: number;
  dispensedCost?: number;
  currentValveState?: string | null;
}

export interface PaymentRecord {
  id: string;
  customerId: string;
  month: string;
  totalLiters: number;
  amountPaid: number;
  transactionId: string;
  paidAt: number;
  method: PaymentMethod;
  status: PaymentRecordStatus;
}

export interface MonthlyReport {
  month: string;
  totalLiters: number;
  totalCost: number;
  highestDay: { day: string; liters: number };
  lowestDay: { day: string; liters: number };
  averageLiters: number;
  dailyBreakdown: { day: string; liters: number }[];
}

export interface DeviceStatus {
  deviceId: string;
  customerId: string;
  customerName?: string | null;
  tapName?: string | null;
  online: boolean;
  lastSeen: number;
  lastTelemetryAt?: number | null;
  flowRateLpm?: number;
  firmwareVersion?: string;
  wifiRssi?: number;
  sensorPayload?: Record<string, unknown>;
  allowedLiters?: number | null;
  dispensedLiters?: number;
  dispensedCost?: number;
  pricePerJerrycan?: number;
  litersPerJerrycan?: number;
  autoCloseEnabled?: boolean;
  manualClosed?: boolean;
  pinProtected?: boolean;
  currentValveState?: string;
  controlState?: {
    customerId: string | null;
    tapName?: string | null;
    paymentStatus: string | null;
    valveStatus: string | null;
    valveCommand: string | null;
    allowedLiters?: number | null;
    dispensedLiters?: number;
    dispensedCost?: number;
    pricePerJerrycan?: number;
    litersPerJerrycan?: number;
    autoCloseEnabled?: boolean;
    manualClosed?: boolean;
    limitReached?: boolean;
    reason?: string;
  };
  lastNotifiedJerrycans?: number;
  lastCommandAckAt?: number | null;
  latestTelemetry?: DeviceTelemetry | null;
  latestCommand?: DeviceCommand | null;
}

export interface DeviceTelemetry {
  recordedAt: number;
  litersDelta: number;
  flowRateLpm: number;
  valveOpen?: boolean | null;
  wifiRssi?: number | null;
  firmwareVersion?: string | null;
  sensorPayload?: Record<string, unknown>;
  rawPayload?: Record<string, unknown>;
}

export interface DeviceCommand {
  id: number;
  commandType: string;
  commandPayload: Record<string, unknown>;
  status?: string;
  createdAt: number;
  deliveredAt?: number | null;
  acknowledgedAt?: number | null;
}

export interface MonthlySummary {
  month: string;
  totalLiters: number;
  totalCost: number;
  highestDay: { day: string; liters: number };
  lowestDay: { day: string; liters: number };
  averageLiters: number;
  paymentStatus: PaymentStatus;
  generatedAt: number;
}

// Water sharing types
export type ShareStatus = 'pending' | 'active' | 'declined' | 'stopped';

export interface WaterShare {
  id: number;
  fromCustomerId: string;
  toCustomerId: string;
  fromName?: string;
  toName?: string;
  fromDeviceId?: string | null;
  toDeviceId: string;
  toDeviceName: string;
  allocatedLiters: number;
  status: ShareStatus;
  createdAt: number;
}

export interface SharedTap {
  shareId: number;
  fromCustomerId: string;
  fromName: string;
  deviceId: string;
  deviceName: string;
  allocatedLiters: number;
  currentValveState: string;
  dispensedLiters: number;
  dispensedCost: number;
  allowedLiters: number | null;
  online: boolean;
  flowRateLpm: number | null;
  pricePerJerrycan: number;
  litersPerJerrycan: number;
  createdAt: number;
}

// Prepaid water types
export interface WaterBalance {
  balanceLiters: number;
  totalPurchasedLiters: number;
}

export interface WaterPurchase {
  id: number;
  customerId: string;
  liters: number;
  amount: number;
  transactionId: string;
  status: string;
  createdAt: number;
  deviceId?: string;
}

// Statistics types
export interface UsageStat {
  day?: string;
  week?: string;
  month?: string;
  year?: string;
  liters: number;
  totalLiters?: number;
}

export interface UsageComparison {
  daily: { current: number; previous: number; change: number };
  weekly: { current: number; previous: number; change: number };
  monthly: { current: number; previous: number; change: number };
  yearly: { current: number; previous: number; change: number };
}

export interface WaterPredictions {
  predictedNextDay: number;
  predictedNextMonth: number;
  predictedNextYear: number;
  basedOnMonths: number;
}

export interface ShareRequest {
  id: number;
  fromCustomerId: string;
  fromName: string;
  toCustomerId: string;
  toDeviceId: string;
  toDeviceName: string;
  allocatedLiters: number;
  status: ShareStatus;
  createdAt: number;
}

export interface TapInfo {
  deviceId: string;
  deviceName: string;
  ownerName: string;
  ownerCustomerId: string;
  balance: number;
  online: boolean;
  location?: string;
  dispensedLiters?: number;
  currentValveState?: string;
}
