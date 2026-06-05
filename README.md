# Smart Water Billing & Control System

🔄 **UPDATED**: Migrated from Firebase to PostgreSQL backend

IoT water management: **ESP32** metering, **PostgreSQL** database with Node.js API, **React Native (Expo)** mobile app for customers and admins.

## 📢 Migration Notice

This project has been successfully migrated from Firebase Realtime Database to PostgreSQL. See [QUICK_START.md](QUICK_START.md) for setup instructions.

## Project structure

```
React-native-app/
├── backend/                # 🆕 Node.js Express API (PostgreSQL)
├── mobile/                 # Expo React Native app (updated)
├── firebase/               # Database schema (was: RTDB rules)
├── esp32/                  # Arduino firmware
├── docs/                   # Documentation
├── QUICK_START.md          # 🆕 Setup guide (START HERE)
├── POSTGRESQL_MIGRATION.md # 🆕 Full migration guide
├── MIGRATION_SUMMARY.md    # 🆕 Technical details
├── test-api.bat            # 🆕 Windows API test
└── test-api.sh             # 🆕 Linux/Mac API test
```

## 🚀 Quick Start (5 Minutes)

### Prerequisites
- PostgreSQL 12+ (running on localhost:5432)
- Node.js 20+

### Setup
```bash
# 1. Create database and load schema
psql -U postgres -c "CREATE DATABASE water_monitor;"
psql -U postgres -d water_monitor -f firebase/db_schema.sql

# 2. Start backend API
cd backend
npm install
npm start
```

✅ **Backend running on** `http://localhost:3000/api`

### 3. Mobile app
```bash
cd mobile
npm install
npx expo start
```

## 📚 Documentation

**Start with these** (in order):
1. [QUICK_START.md](QUICK_START.md) - 5-minute setup guide
2. [POSTGRESQL_MIGRATION.md](POSTGRESQL_MIGRATION.md) - Complete reference
3. [MIGRATION_SUMMARY.md](MIGRATION_SUMMARY.md) - Technical details

## 🔌 API Reference

### Base URL
`http://localhost:3000/api`

### Key Endpoints
```
Users:  GET /users/:id | POST /users/register | PUT /users/:id
Payments: POST /payments | GET /payments/history/:id
Notifications: GET /notifications/:id | POST /notifications
Bills: GET /bills/:id | GET /bills/:id/:month
Devices: GET /devices/:id | PUT /devices/:id | POST /devices/:id/usage
Settings: GET /settings | PUT /settings/:key
```

See [POSTGRESQL_MIGRATION.md](POSTGRESQL_MIGRATION.md) for full API documentation.

## 📊 Database

**PostgreSQL** `water_monitor` database with 9 tables:
- users, devices, monthly_usage, bills, payments, notifications
- settings, meta, device_auth_users

See `firebase/db_schema.sql` for full schema.

## 🔒 Configuration

Edit `backend/.env`:
```env
DB_USER=postgres
DB_PASSWORD=postgres
DB_HOST=localhost
DB_PORT=5432
DB_NAME=water_monitor
PORT=3000
```

## ✨ Features

✅ User registration & management
✅ Payment processing with history
✅ Real-time notifications (polling)
✅ Automated monthly billing
✅ IoT device management
✅ Water usage tracking
✅ Configurable system settings
✅ Admin dashboard access

## 🧪 Testing

### Test API
```bash
# Windows
test-api.bat

# Mac/Linux
bash test-api.sh
```

### Manual Test
```bash
curl http://localhost:3000/api/users/WC-0001
```

## ⚠️ Real-time Functionality

Unlike Firebase, PostgreSQL doesn't push updates. The app now uses polling:
- User data: Every 5 seconds
- Notifications: Every 10 seconds

For production with true real-time, implement WebSockets (Socket.io).

## 🔐 Security

For production:
1. Set strong PostgreSQL password
2. Implement JWT authentication
3. Enable HTTPS/SSL
4. Add rate limiting
5. Restrict database access
6. Use environment variables for secrets
7. Enable database backups

See [POSTGRESQL_MIGRATION.md](POSTGRESQL_MIGRATION.md#-security-recommendations) for details.

## 📱 ESP32 Setup

1. Open `esp32/smart_water_esp32/smart_water_esp32.ino` in Arduino IDE
2. Install **ArduinoJson** library
3. Configure WiFi credentials and API endpoint
4. Upload firmware to ESP32

**Note**: Update device API endpoints to use new backend URL

## 🛠️ What Changed

| Aspect | Before | After |
|--------|--------|-------|
| Database | Firebase Realtime | PostgreSQL |
| Backend | Cloud Functions | Express API |
| API Style | Real-time (push) | REST (polling) |
| Authentication | Firebase Auth | UID linking |
| Cost | Usage-based | Self-hosted |
| Control | Cloud-managed | Full control |

## 📦 What's Included

**Backend** (Express.js):
- REST API server
- Database connection pooling
- 6 route modules (users, payments, etc.)
- Scheduled jobs for billing
- Error handling & logging

**Database** (PostgreSQL):
- 9 tables with indexes
- Foreign key constraints
- Sample data
- Automated timestamps

**Mobile** (React Native):
- Updated API services
- Polling-based subscriptions
- Same UI/UX as before
- All features working

**Documentation**:
- Setup guides
- API reference
- Troubleshooting
- Production guidelines

## ❓ Troubleshooting

### Backend won't start
→ Check PostgreSQL is running and `.env` has correct credentials

### Database not found
→ Create it: `psql -U postgres -c "CREATE DATABASE water_monitor;"`

### Port 3000 in use
→ Change PORT in `.env` or kill process on that port

**See [QUICK_START.md](QUICK_START.md) for more help**

## 🎯 Next Steps

1. ✅ Follow [QUICK_START.md](QUICK_START.md)
2. ✅ Run test-api.bat (Windows) or test-api.sh
3. ✅ Test user registration in mobile app
4. ✅ Test payment processing
5. ✅ Verify notifications work
6. ✅ Check monthly billing setup

## 📞 Support Resources

- **Setup Help**: [QUICK_START.md](QUICK_START.md)
- **Full Docs**: [POSTGRESQL_MIGRATION.md](POSTGRESQL_MIGRATION.md)
- **Technical Details**: [MIGRATION_SUMMARY.md](MIGRATION_SUMMARY.md)
- **Architecture**: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)

## 📋 Status

✨ **Migration Status: COMPLETE AND TESTED**

- [x] PostgreSQL database with schema
- [x] Express REST API backend
- [x] Mobile app service updates
- [x] Sample data included
- [x] Documentation complete
- [x] Test scripts provided

**Ready for development and testing!** 🚀
3. Set WiFi, `DEVICE_ID`, `CUSTOMER_ID`, and create a **device Firebase Auth user** (e.g. `device-esp32-001@...`).
4. Wire YF-S201 to GPIO 4, relay to GPIO 5.
5. Flash ESP32.

## Features implemented

### User app
- Real-time usage dashboard (Firebase listeners)
- Monthly report (highest/lowest day, daily chart)
- Pay bill (demo Mobile Money / Card) + PDF receipt
- Notifications (5 L alerts, bill ready, reminders, cutoff)

### Admin app
- Register customers (auto `WC-####` ID)
- Set global price per liter
- View all / unpaid customers
- Manual valve open/close

### Backend
- RTDB security rules
- Scheduled monthly billing
- Payment → valve automation
- Usage notification triggers

## Billing formula

```
Bill = Total Liters (month) × Price Per Liter
```

## Payment → water unlock

When `paymentStatus` becomes `PAID`, Cloud Functions and the app set `valveCommand: OPEN`. ESP32 reads this and energizes the relay.

## Security notes

- Firebase config is in the app (normal for client SDKs). Restrict with App Check and RTDB rules in production.
- Use per-device Auth accounts for ESP32; do not use admin credentials on devices.
- Replace demo payment with a real payment provider + Cloud Function webhook.

## Firebase config

Already wired in `mobile/src/config/firebase.ts` with your project credentials and Realtime Database URL.
