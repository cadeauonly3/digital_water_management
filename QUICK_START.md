# Quick Start Guide - PostgreSQL Migration

## Step-by-Step Setup

### Step 1: Create PostgreSQL Database
Open PostgreSQL command line and run:
```sql
CREATE DATABASE water_monitor;
```

### Step 2: Load Database Schema
```bash
# Using psql (if PostgreSQL is in your PATH)
psql -U postgres -d water_monitor -f firebase/db_schema.sql

# Or connect to psql first and run:
# \c water_monitor
# \i firebase/db_schema.sql
```

### Step 3: Setup Backend Server

```bash
# Navigate to backend directory
cd backend

# Install dependencies
npm install

# The .env file is already configured for local development
# (DB_USER=postgres, DB_PASSWORD=postgres, Host=localhost)

# Start the server
npm start
```

Server will run on `http://localhost:3000`

### Step 4: Update Mobile App

In `mobile/` folder, update your API configuration if needed:
- Default: `http://localhost:3000/api`
- For production: Update `REACT_APP_API_URL` environment variable

### Step 5: Test the Setup

Run health check:
```bash
curl http://localhost:3000/health
```

Expected response:
```json
{
  "status": "ok",
  "timestamp": "2024-05-24T..."
}
```

## What Was Migrated?

✅ **Database Schema** - All Firebase data converted to PostgreSQL tables
✅ **User Management** - Registration, authentication linking
✅ **Payment Processing** - Transaction recording and status updates
✅ **Notifications** - System notifications with read status
✅ **Bill Generation** - Automated monthly billing (scheduled job)
✅ **Device Management** - IoT device tracking and usage logging
✅ **Settings Management** - Global system settings

## API Quick Reference

### Get User Data
```bash
curl http://localhost:3000/api/users/WC-0001
```

### Register New User
```bash
curl -X POST http://localhost:3000/api/users/register \
  -H "Content-Type: application/json" \
  -d '{
    "name": "John Doe",
    "phone": "+256700000001",
    "location": "Kampala",
    "email": "john@example.com",
    "uid": "firebase-uid-here",
    "pricePerLiter": 50
  }'
```

### Process Payment
```bash
curl -X POST http://localhost:3000/api/payments \
  -H "Content-Type: application/json" \
  -d '{
    "customerId": "WC-0001",
    "method": "mobile_money",
    "customAmount": 5000
  }'
```

### Get Notifications
```bash
curl http://localhost:3000/api/notifications/WC-0001
```

## Troubleshooting

### PostgreSQL Connection Error
```
Error: connect ECONNREFUSED 127.0.0.1:5432
```
- Make sure PostgreSQL service is running
- Windows: `services.msc` → PostgreSQL → Start
- Mac: `brew services start postgresql`
- Linux: `sudo systemctl start postgresql`

### Database Not Found
```
Error: database "water_monitor" does not exist
```
- Verify database was created: `psql -U postgres -l | grep water_monitor`
- Create it: `psql -U postgres -c "CREATE DATABASE water_monitor;"`

### Permission Denied
```
Error: password authentication failed for user "postgres"
```
- Check `.env` file has correct password
- Verify PostgreSQL user exists and has correct password

### Port 3000 Already in Use
```
Error: listen EADDRINUSE: address already in use :::3000
```
- Change PORT in `.env` file
- Or kill process on port 3000:
  - Windows: `netstat -ano | findstr :3000` then `taskkill /PID <PID>`
  - Mac/Linux: `lsof -i :3000` then `kill -9 <PID>`

## Environment Variables

You can override defaults by editing `backend/.env`:

```env
# Database
DB_USER=postgres          # PostgreSQL username
DB_PASSWORD=postgres      # PostgreSQL password
DB_HOST=localhost         # Database host
DB_PORT=5432              # Database port
DB_NAME=water_monitor     # Database name

# Server
PORT=3000                 # API server port
NODE_ENV=development      # development or production
```

## Next: Run Mobile App

Once backend is running, you can start the mobile app:
```bash
cd mobile
npm start  # or npm run android / npm run ios
```

The app will connect to the backend API running on `http://localhost:3000/api`

## Important Notes

⚠️ **Real-time Updates**: The app now polls for updates instead of using Firebase's real-time database:
- User data: Every 5 seconds
- Notifications: Every 10 seconds

For production, consider implementing WebSockets for true real-time functionality.

✅ **Monthly Bills**: Automatically generated at 5 AM on the 1st of each month via cron job

✅ **Sample Data**: Demo customer WC-0001 is pre-populated in the database
