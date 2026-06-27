# IVOMO — Smart Water Billing & Control System

## Stakeholder Documentation

**Prepared:** June 2026  
**Project:** IVOMO (Intelligent Water Operations & Monitoring)  
**Status:** Production Ready

---

## 1. Executive Summary

IVOMO is a complete digital water management platform that connects IoT water meters in the field to a mobile app for customers and a web dashboard for administrators. It replaces manual meter reading and paper billing with real-time monitoring, prepaid water purchasing, automated billing, and water sharing between households.

**Business Value:**
- **Reduce non-revenue water** — Real-time leak detection and valve control
- **Increase collection rates** — Prepaid water model and digital payments
- **Lower operational costs** — Automated billing, remote shutoff, no manual meter reading
- **Improve customer satisfaction** — Self-service app with live usage, instant top-ups
- **Data-driven decisions** — District-level usage reports, payment trends, consumption patterns

---

## 2. System Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                   CUSTOMER MOBILE APP                        │
│              (Expo / React Native — iOS & Android)           │
└─────────────────────────┬───────────────────────────────────┘
                          │ REST API (JWT Auth, 5s polling)
                          ▼
┌─────────────────────────────────────────────────────────────┐
│                   MAIN BACKEND (Express.js)                  │
│                    Port 3000  —  11 API Modules              │
│          ┌───────────────┬───────────────┬────────────────┐ │
│          │  Auth (JWT)   │  Payments     │  Water Sharing │ │
│          │  Users/CRUD   │  Devices/IoT  │  Prepaid Water │ │
│          │  Bills/Cron   │  Statistics   │  Notifications │ │
│          │  Locations    │  Settings     │                │ │
│          └───────────────┴───────────────┴────────────────┘ │
└─────────────────────────┬───────────────────────────────────┘
                          │ node-postgres (pg)
                          ▼
┌─────────────────────────────────────────────────────────────┐
│              POSTGRESQL DATABASE (water_monitor)             │
│              13 Tables  —  20+ Indexes  —  FK Constraints   │
│     users / auth_users / devices / payments / bills /        │
│     notifications / monthly_usage / device_telemetry /       │
│     device_commands / provinces / districts / sectors /      │
│     water_balance / water_shares / water_purchases           │
└─────────────────────────┬───────────────────────────────────┘
                          ▲
┌─────────────────────────────────────────────────────────────┐
│              ADMIN SYSTEM BACKEND (Express.js)               │
│                    Port 4000  —  8 API Modules               │
└─────────────────────────┬───────────────────────────────────┘
                          │ REST API (JWT Auth)
                          ▼
┌─────────────────────────────────────────────────────────────┐
│                ADMIN SYSTEM FRONTEND (React / Vite)          │
│                  Port 5173  —  10 Screens                    │
│      Dashboard / Taps / Users / Payments / Reports /         │
│      Districts / Settings / Profile / Login / Public Reports │
└─────────────────────────────────────────────────────────────┘

                          ▲
                HTTP telemetry (REST)
                          │
┌─────────────────────────────────────────────────────────────┐
│              ESP32 IOT WATER METERS (Field Devices)          │
│              YF-S201 Flow Sensor  +  Relay Valve Control     │
└─────────────────────────────────────────────────────────────┘
```

### Data Flow

1. **ESP32 meters** measure water flow and report telemetry (liters, flow rate, valve state) to the backend via REST
2. **Backend** stores telemetry, calculates usage, generates bills (cron: 1st of month), and manages valve commands
3. **Mobile app** polls backend every 5 seconds for live data — customers see usage, pay bills, buy prepaid water, share water, and control valves
4. **Admin dashboard** provides full system oversight — user management, device registration, payment verification, reports by province/district/sector

---

## 3. Key Features

### 3.1 Customer Mobile App (iOS & Android)

| Feature | Description | Benefit |
|---------|-------------|---------|
| **Live Dashboard** | Real-time water usage with circular gauge, current bill, valve status | Customers always know their consumption |
| **Digital Payments** | Pay bills and buy prepaid water in-app | No cash handling, instant collection |
| **Prepaid Water** | Purchase water balance in advance; auto-cutoff when balance depletes | Eliminates bad debt |
| **Water Sharing** | Share prepaid water balance with other taps (set allowance, control valve, stop sharing) | Families share one water account |
| **Tap Management** | Link/unlink taps, set PIN locks, configure auto-close limits | Customer self-service reduces admin work |
| **Valve Control** | Open/close tap valve remotely | Prevent leaks, enforce usage limits |
| **Usage Analytics** | Daily/weekly/monthly/yearly charts, predictions, comparisons | Data-driven conservation |
| **Notifications** | Low balance, bill due, valve status changes, share requests | Proactive communication |
| **Bilingual** | English + Kinyarwanda (Rwanda) | Accessible to all users |
| **PDF Receipts** | Download and share payment receipts | Record keeping |

### 3.2 Admin Web Dashboard

| Feature | Description | Benefit |
|---------|-------------|---------|
| **Dashboard** | KPIs: total customers, active devices, monthly revenue, usage trends | At-a-glance system health |
| **User Management** | Search, view details, delete users (with auto-unassign of taps) | Full customer lifecycle management |
| **Device Management** | Register/unregister/assign/unassign IoT meters, remote valve control, PIN management | Field device administration |
| **Payment Tracking** | View all payments, filter by month/customer, verify transactions | Financial oversight |
| **Usage Reports** | Daily/monthly/annual reports, filterable by province/district/sector | Regulatory reporting |
| **District Hierarchy** | Manage Rwanda's 5 provinces, 30 districts, 416 sectors | Geographic analytics |
| **Pricing Settings** | Configure global price per liter, update system settings | Dynamic pricing |
| **Admin Profiles** | Password change, profile management | Access control |

---

## 4. Technology Stack

### 4.1 Mobile App

| Layer | Technology | Purpose |
|-------|-----------|---------|
| Framework | Expo SDK 54 (React Native 0.81) | Cross-platform iOS & Android |
| Language | TypeScript 5.9 | Type safety |
| Navigation | React Navigation 7 (Stack + Bottom Tabs) | Screen routing |
| State | React Context (AuthContext) | Authentication state |
| i18n | i18next + react-i18next | English + Kinyarwanda |
| Storage | AsyncStorage | Session persistence |
| Charts | Native chart rendering | Usage analytics |
| Payments | Expo Print + Sharing | PDF receipt generation |

### 4.2 Admin System

| Layer | Technology | Purpose |
|-------|-----------|---------|
| Frontend | React 19 + Vite 6 | Fast development |
| Styling | Tailwind CSS 3 + Bootstrap 5 | Responsive UI |
| Charts | Recharts | Dashboard charts |
| Backend | Express.js 4.18 | REST API |
| Auth | JWT + bcryptjs | Secure authentication |
| Database Driver | pg (node-postgres) | PostgreSQL connectivity |

### 4.3 Backend & Infrastructure

| Layer | Technology | Purpose |
|-------|-----------|---------|
| API Server | Express.js | REST API |
| Database | PostgreSQL | Relational data store |
| Auth | JSON Web Tokens | Authentication |
| Password | bcryptjs (10 rounds) | Password hashing |
| Scheduling | node-cron | Monthly bill generation |
| IoT Firmware | Arduino (ESP32) | Flow sensor + valve |

### 4.4 DevOps

- **EAS Build** — Expo Application Services for mobile app builds
- **Environment** — `.env` configuration for database/production settings
- **Migration** — SQL schema scripts with migration runner

---

## 5. Database Schema

### Core Tables

```
users              (PK: customer_id)  — Water customers with usage, payment, and valve status
auth_users         (PK: id)           — System authentication (admin/user roles)
devices            (PK: device_id)    — IoT meters with telemetry, PIN, and valve state
device_telemetry   (PK: id)           — Historical sensor readings from ESP32
device_commands    (PK: id)           — Queued valve control commands
monthly_usage      (PK: id)           — Daily usage records per customer per month
bills              (PK: id)           — Monthly bills with total cost and payment status
payments           (PK: id)           — Payment transactions with timestamps
notifications      (PK: id)           — System notifications with read status
```

### Administrative Hierarchy

```
provinces          (PK: id, 5 rows)       — Rwanda provinces
location_districts (PK: id, FK province)   — 30 districts
sectors            (PK: id, FK district)   — 416 sectors
```

### Water Sharing & Prepaid

```
water_balance      (PK: id, FK customer)  — Prepaid water balance per user
water_purchases    (PK: id, FK customer)  — Prepaid purchase history
water_shares       (PK: id)               — Water share agreements between users
shared_device_access (PK: id)             — Access control for shared taps
```

---

## 6. API Endpoints Overview

### Customer-Facing API (Port 3000, 45+ endpoints)

| Module | Endpoints |
|--------|-----------|
| Auth | POST login/register, GET me |
| Users | GET/PUT by customerId, GET by UID, POST register, POST/DELETE tap linking |
| Devices | GET by deviceId, telemetry, commands, settings, POST telemetry/usage, verify PIN |
| Payments | POST pay, GET history, GET/PUT global price |
| Bills | GET by customerId, GET by month |
| Notifications | GET, PUT read, POST create, DELETE |
| Prepaid | GET balance, POST purchase, GET history, GET price |
| Shares | GET sent/received/requests, POST create/approve/decline/stop, GET shared-taps/info |
| Statistics | GET daily/weekly/monthly/yearly, GET comparison/predictions |
| Locations | GET provinces/districts/sectors/tree |
| Settings | GET/PUT by key |

### Admin-Facing API (Port 4000, 30+ endpoints)

| Module | Endpoints |
|--------|-----------|
| Auth | POST login, GET me, GET/PUT profile, PUT password |
| Dashboard | GET stats (customers, devices, revenue, usage) |
| Users | GET list/search, GET by customerId, DELETE |
| Devices | GET paginated list, POST register, PUT/DELETE by deviceId, PUT assign/unassign, PUT valve |
| Districts | GET provinces/districts/sectors/tree, GET reports by province/district |
| Payments | GET paginated list, filter by month/customer |
| Reports | GET daily/monthly/annual, filterable by location scope |
| Settings | GET all, PUT price, GET summary |

---

## 7. Security

| Layer | Mechanism |
|-------|-----------|
| **Authentication** | JWT tokens with 256-bit HMAC secrets |
| **Password Storage** | bcryptjs with 10 salt rounds |
| **Role-Based Access** | `admin` vs `user` roles on every protected route |
| **API Auth** | Bearer token in Authorization header |
| **Device Auth** | Per-device tokens in `device_auth_users` table |
| **Token Expiry** | Client-side session management |
| **Separate Secrets** | Different JWT secrets for customer API and admin API |

---

## 8. Deployment & Operations

### Prerequisites
- Node.js 20+
- PostgreSQL 14+
- npm or yarn

### Starting the System

```
# 1. Database migration
cd backend && npm run migrate

# 2. Main backend (port 3000)
cd backend && npm start

# 3. Admin system backend (port 4000)
cd Admin-system/backend && npm start

# 4. Admin system frontend (port 5173)
cd Admin-system/frontend && npm run dev

# 5. Mobile app
cd mobile && npx expo start
```

### Admin Access
- **URL:** `http://localhost:5173`
- **Email:** `admin@admin.com`
- **Password:** `admin123`

### Scheduled Jobs
- **Monthly Bill Generation** — Runs at 5:00 AM on the 1st of every month via `node-cron`

---

## 9. Future Roadmap

| Priority | Feature | Impact |
|----------|---------|--------|
| High | WebSocket real-time updates (replace 5s polling) | Instant data, lower bandwidth |
| High | SMS/WhatsApp notifications | Broader reach |
| High | Mobile money integration (MTN MoMo, Airtel Money) | Real payments in Rwanda |
| Medium | Multi-language expansion (French, Swahili) | Regional scalability |
| Medium | GIS map view of all devices with status | Visual field operations |
| Medium | Role-based admin permissions (viewer, editor, superadmin) | Access control granularity |
| Low | Offline mode for mobile app | Rural connectivity gap |
| Low | AI-based leak detection and demand forecasting | Proactive maintenance |
| Low | Public API for third-party integration | Ecosystem growth |

---

## 10. System Requirements

### Mobile App
- **iOS:** iOS 15.0+ (iPhone 6s and newer)
- **Android:** Android 7.0+ (API 24+)

### Admin Dashboard
- **Browsers:** Chrome 90+, Firefox 88+, Safari 14+, Edge 90+
- **Resolution:** 1024x768 minimum

### Backend Server
- **CPU:** 2 cores minimum
- **RAM:** 4 GB minimum
- **Storage:** 20 GB SSD (scales with telemetry volume)
- **OS:** Ubuntu 22.04 LTS or Windows Server 2019+

---

*Document prepared for stakeholder review. For technical implementation details, refer to the project's source code and inline documentation.*
