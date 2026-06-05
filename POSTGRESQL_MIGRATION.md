# Firebase to PostgreSQL Migration Guide

## Overview
This project has been migrated from Firebase Realtime Database to PostgreSQL with a Node.js/Express backend API.

## Setup Instructions

### 1. Prerequisites
- Node.js 20+ (or your preferred version)
- PostgreSQL 12+ installed and running
- PostgreSQL client tools (psql)

### 2. Database Setup

#### Option A: Using psql (Recommended)
```bash
# Connect to PostgreSQL
psql -U postgres -h localhost

# Create the database
CREATE DATABASE water_monitor;

# Connect to the new database
\c water_monitor

# Run the schema from file
\i <path-to>/firebase/db_schema.sql
```

#### Option B: Using Node.js migration script
```bash
cd backend
npm install
npm run migrate
```

### 3. Environment Configuration

Create a `.env` file in the `backend/` directory:
```bash
cp backend/.env.example backend/.env
```

Edit `backend/.env` with your PostgreSQL credentials:
```env
DB_USER=postgres
DB_PASSWORD=postgres
DB_HOST=localhost
DB_PORT=5432
DB_NAME=water_monitor
PORT=3000
NODE_ENV=development
```

### 4. Install Backend Dependencies
```bash
cd backend
npm install
```

### 5. Start the Backend Server
```bash
cd backend
npm start
# or for development with auto-reload:
npm run dev
```

The API will be available at `http://localhost:3000/api`

### 6. Update Mobile App Configuration

Update the API URL in your mobile app's environment configuration:

**For development:**
```typescript
// In mobile/src/config/firebase.ts or your env config:
REACT_APP_API_URL=http://localhost:3000/api
```

**For production:**
```typescript
REACT_APP_API_URL=https://your-production-api.com/api
```

## API Endpoints

### Users
- `GET /api/users/:customerId` - Get user details
- `GET /api/users/uid/:uid` - Get user by Firebase UID
- `GET /api/users` - Get all users (admin)
- `POST /api/users/register` - Register new user
- `PUT /api/users/:customerId` - Update user
- `GET /api/users/:customerId/subscribe` - Get user with all related data

### Payments
- `POST /api/payments` - Process a payment
- `GET /api/payments/history/:customerId` - Get payment history
- `GET /api/payments/price/global` - Get global price per liter
- `PUT /api/payments/price/global` - Update global price per liter

### Notifications
- `GET /api/notifications/:customerId` - Get all notifications
- `POST /api/notifications` - Create notification
- `PUT /api/notifications/:customerId/:notificationId/read` - Mark as read
- `PUT /api/notifications/:customerId/read-all` - Mark all as read
- `GET /api/notifications/:customerId/unread-count` - Get unread count

### Bills
- `GET /api/bills/:customerId` - Get user's bills
- `GET /api/bills/:customerId/:month` - Get bill for specific month

### Devices
- `GET /api/devices/:deviceId` - Get device info
- `PUT /api/devices/:deviceId` - Update device status
- `POST /api/devices/:deviceId/usage` - Log device usage

### Settings
- `GET /api/settings` - Get all settings
- `GET /api/settings/:key` - Get specific setting
- `PUT /api/settings/:key` - Update setting

## Database Schema

### Tables
- **settings** - System settings (price per liter, etc.)
- **meta** - Metadata counters (lastCustomerNumber)
- **users** - Customer information and account status
- **devices** - IoT device information
- **monthly_usage** - Daily water usage records
- **bills** - Monthly billing records
- **payments** - Payment transaction records
- **notifications** - User notifications
- **device_auth_users** - Device authentication tokens

### Key Relationships
```
users (customer_id) <-- devices (customer_id)
users (customer_id) <-- monthly_usage (customer_id)
users (customer_id) <-- bills (customer_id)
users (customer_id) <-- payments (customer_id)
users (customer_id) <-- notifications (customer_id)
```

## Real-time Functionality

**Note:** Since PostgreSQL doesn't have real-time push capabilities like Firebase, the mobile app now uses polling:
- **User data:** Polls every 5 seconds
- **Notifications:** Polls every 10 seconds

For truly real-time updates, consider implementing WebSockets using libraries like Socket.io or upgrading to PostgreSQL with pg_notify.

## Migration Checklist

- [ ] PostgreSQL installed and running
- [ ] Database created with schema
- [ ] Backend dependencies installed
- [ ] Environment variables configured
- [ ] Backend server running
- [ ] Mobile app API URL updated
- [ ] Test user registration
- [ ] Test payment processing
- [ ] Test notifications
- [ ] Test device usage logging
- [ ] Scheduled job for monthly bill generation (runs at 5 AM on the 1st of each month)

## Authentication

The backend uses environment variables for basic security. For production:
1. Implement JWT token validation
2. Add rate limiting
3. Implement proper API key management
4. Use HTTPS
5. Add CORS restrictions
6. Implement request signing

## Database Backup

Backup your PostgreSQL database regularly:
```bash
# Backup
pg_dump -U postgres -h localhost water_monitor > backup.sql

# Restore
psql -U postgres -h localhost water_monitor < backup.sql
```

## Troubleshooting

### Connection Issues
- Verify PostgreSQL is running: `psql -U postgres -c "SELECT 1"`
- Check credentials in `.env` file
- Ensure port 5432 is accessible

### API Not Working
- Check backend server logs
- Verify API URL in mobile app config
- Check network connectivity
- Look for CORS errors in browser console

### Missing Tables
- Run the migration script: `npm run migrate`
- Or manually execute: `psql -U postgres -d water_monitor -f firebase/db_schema.sql`

## Next Steps

1. **WebSocket Integration** - Replace polling with real-time WebSocket updates
2. **Authentication** - Implement proper JWT-based authentication
3. **Rate Limiting** - Add rate limiting to prevent abuse
4. **Monitoring** - Set up logging and monitoring
5. **Caching** - Implement Redis caching for frequently accessed data
6. **Testing** - Add comprehensive test suite
7. **Documentation** - Generate API documentation with Swagger/OpenAPI

## Support

For issues or questions, refer to the backend logs and error messages in the API responses.
