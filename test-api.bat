@echo off
REM Water Monitor API Test Script for Windows
REM Run this after setting up the backend

echo.
echo ============================================
echo 🧪 Water Monitor API Test Suite (Windows)
echo ============================================
echo.

setlocal enabledelayedexpansion
set API_URL=http://localhost:3000/api
set DEMO_CUSTOMER=WC-0001

echo 📋 Prerequisites Check
echo ========================
echo.

REM Check if curl is available
where curl >nul 2>nul
if %errorlevel% neq 0 (
    echo ❌ curl not found. Please install curl or use Git Bash.
    exit /b 1
)

REM Check if backend is running
echo Checking backend connection...
curl -s "%API_URL%/../health" >nul 2>nul
if %errorlevel% neq 0 (
    echo ❌ Backend is not running
    echo    Start it with: cd backend && npm start
    exit /b 1
) else (
    echo ✅ Backend API server is running
)

echo.
echo 🔍 API Endpoint Tests
echo =====================
echo.

REM Test 1: Health check
echo Test 1: Health check endpoint...
curl -s "%API_URL%/../health"
echo.
echo.

REM Test 2: Get demo user
echo Test 2: Get user by customer ID (WC-0001)...
curl -s "%API_URL%/users/%DEMO_CUSTOMER%"
echo.
echo.

REM Test 3: Get all users
echo Test 3: Get all users...
curl -s "%API_URL%/users"
echo.
echo.

REM Test 4: Get payment history
echo Test 4: Get payment history...
curl -s "%API_URL%/payments/history/%DEMO_CUSTOMER%"
echo.
echo.

REM Test 5: Get bills
echo Test 5: Get bills for customer...
curl -s "%API_URL%/bills/%DEMO_CUSTOMER%"
echo.
echo.

REM Test 6: Get notifications
echo Test 6: Get notifications...
curl -s "%API_URL%/notifications/%DEMO_CUSTOMER%"
echo.
echo.

REM Test 7: Get global price
echo Test 7: Get global price per liter...
curl -s "%API_URL%/payments/price/global"
echo.
echo.

REM Test 8: Get settings
echo Test 8: Get all settings...
curl -s "%API_URL%/settings"
echo.
echo.

REM Test 9: Get device info
echo Test 9: Get device information...
curl -s "%API_URL%/devices/ESP32-001"
echo.
echo.

echo =============================================
echo ✅ API Tests Complete
echo =============================================
echo.
echo If you see valid JSON responses above, 
echo your PostgreSQL migration is working!
echo.
echo To test data creation (optional):
echo.
echo Test POST - Create notification:
echo curl -X POST "%API_URL%/notifications" ^
echo   -H "Content-Type: application/json" ^
echo   -d "{\"customerId\": \"%DEMO_CUSTOMER%\", \"type\": \"test\", \"title\": \"Test\", \"body\": \"Test notification\"}"
echo.
echo Test PUT - Update device status:
echo curl -X PUT "%API_URL%/devices/ESP32-001" ^
echo   -H "Content-Type: application/json" ^
echo   -d "{\"online\": true}"
echo.

pause
