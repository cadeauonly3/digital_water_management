# Smart Water Billing and Control System

## System overview

This platform combines an ESP32 metering device, Firebase cloud backend, and a React Native mobile app for both customers and administrators.

### Core workflow

1. Water passes through the YF-S201 sensor.
2. ESP32 counts pulses and converts them into liters.
3. ESP32 updates Firebase Realtime Database with live usage and heartbeat status.
4. React Native app displays real-time usage, bills, notifications, and valve state.
5. Cloud Functions generate monthly bills, reminders, and valve actions.
6. Verified payments reopen the valve automatically.
7. Unpaid accounts are marked `UNPAID` and the valve is closed.

## Architecture

```text
ESP32 + Flow Sensor + Relay Valve
        |
        | Wi-Fi
        v
Firebase Authentication
Firebase Realtime Database
Firebase Cloud Functions
        |
        v
React Native App
  - Customer experience
  - Admin operations
```

## Firebase data model

```text
users/
  WC-0001/
    name
    phone
    location
    houseNumber
    deviceId
    paymentStatus
    valveStatus
    valveCommand
    pricePerLiter
    totalLiters
    lastNotifiedLiters
    balance
    monthlyBill
    latestTransactionId
    deviceOnline
    lastDeviceSyncAt
    currentMonth
    monthlyUsage/
      2026-05/
        day01/
          liters

devices/
  ESP32-001/
    customerId
    online
    lastSeen
    flowRateLpm
    firmwareVersion
    wifiRssi

payments/
  WC-0001/
    pushId/
      month
      totalLiters
      amountPaid
      transactionId
      method
      status
      paidAt

notifications/
  WC-0001/
    pushId/
      type
      title
      body
      read
      createdAt

bills/
  WC-0001/
    2026-05/
      totalLiters
      totalCost
      highestDay
      lowestDay
      averageLiters
      paymentStatus
      generatedAt

userProfiles/
  authUid/
    customerId
    role

admins/
  authUid: true

deviceAuthUsers/
  authUid/
    customerId
    deviceId

settings/
  pricePerLiter

meta/
  lastCustomerNumber
```

## Mobile app modules

### Customer app

- Welcome, login, and registration flow
- Real-time usage dashboard
- Monthly report screen
- Bill payment screen
- Notifications screen
- PDF receipt generation after payment

### Admin app

- Admin dashboard
- Register customer with generated Water Customer ID
- View all customers
- View unpaid accounts
- Manual valve control
- Price per liter settings

## Cloud Functions

- `generateMonthlyBills`
  - Runs monthly
  - Calculates bill from monthly liters and `pricePerLiter`
  - Stores analytics summary in `bills/`
  - Marks account unpaid when money is due

- `onPaymentStatusChange`
  - Converts payment state into valve commands
  - Sends cut-off warning notifications

- `onTotalLitersChange`
  - Sends a notification every time another 5 liters is reached

- `paymentReminders`
  - Sends monthly payment reminders to unpaid customers

- `onPaymentRecorded`
  - Verifies recorded payment state
  - Clears balance
  - Reopens the valve
  - Sends payment success notification

- `onDeviceHeartbeat`
  - Mirrors device online status into the customer profile

## Billing logic

```text
Monthly Bill = Total Liters x Price Per Liter
```

The stored monthly summary includes:

- Total water usage
- Daily breakdown
- Highest usage day
- Lowest usage day
- Average daily usage
- Cost summary

## Notification logic

- Every 5 liters used: usage alert
- Bill generated: bill ready notification
- Mid-month unpaid account: reminder
- Account unpaid: cut-off warning
- Payment confirmed: payment success

## Valve control logic

- `paymentStatus = PAID` -> `valveCommand = OPEN`
- `paymentStatus = UNPAID` -> `valveCommand = CLOSE`

The ESP32 polls the assigned user record and applies the command to the relay controlling the solenoid valve.

## Security considerations

- Use separate Firebase Authentication accounts for customers, admins, and devices.
- Map device auth users under `deviceAuthUsers/` so each ESP32 only accesses its assigned records.
- Restrict billing and pricing writes to admins and Cloud Functions.
- Replace demo payment simulation with webhook-driven verification in production.
- Rotate device passwords and avoid sharing admin credentials in firmware.
- Consider App Check and Cloud Functions signed requests for stronger production hardening.

## React Native structure

```text
mobile/src/
  components/
  config/firebase.ts
  context/AuthContext.tsx
  navigation/
  screens/auth/
  screens/user/
  screens/admin/
  services/
  types/
  utils/
```
