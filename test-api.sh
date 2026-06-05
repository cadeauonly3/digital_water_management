#!/bin/bash
# Simple test script to verify PostgreSQL and Backend setup
# Run this after setting up the backend

echo "🧪 Water Monitor API Test Suite"
echo "================================="
echo ""

API_URL="http://localhost:3000/api"
DEMO_CUSTOMER="WC-0001"

# Color codes
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Helper function to print test results
test_endpoint() {
    local method=$1
    local endpoint=$2
    local data=$3
    local description=$4

    echo -n "Testing: $description... "
    
    if [ "$method" = "GET" ]; then
        response=$(curl -s -X GET "$API_URL$endpoint")
    else
        response=$(curl -s -X $method "$API_URL$endpoint" \
            -H "Content-Type: application/json" \
            -d "$data")
    fi

    # Check if response contains error
    if echo "$response" | grep -q "error"; then
        echo -e "${RED}FAILED${NC}"
        echo "  Response: $response"
        return 1
    else
        echo -e "${GREEN}PASSED${NC}"
        echo "  Response: $(echo $response | head -c 100)..."
        return 0
    fi
}

echo "📋 Prerequisites Check"
echo "========================"

# Check if PostgreSQL is running
echo -n "PostgreSQL connection... "
if command -v psql &> /dev/null; then
    if psql -U postgres -h localhost -c "SELECT 1" &> /dev/null; then
        echo -e "${GREEN}OK${NC}"
    else
        echo -e "${RED}FAILED${NC}"
        echo "  Cannot connect to PostgreSQL. Is it running?"
        exit 1
    fi
else
    echo -e "${YELLOW}SKIP${NC} (psql not found)"
fi

# Check if backend is running
echo -n "Backend API server... "
if curl -s "$API_URL/../health" | grep -q "ok"; then
    echo -e "${GREEN}OK${NC}"
else
    echo -e "${RED}FAILED${NC}"
    echo "  Backend is not running. Start it with: cd backend && npm start"
    exit 1
fi

echo ""
echo "🔍 API Endpoint Tests"
echo "======================"

# Test 1: Health check
test_endpoint "GET" "/../health" "" "Health check endpoint"

# Test 2: Get demo user
test_endpoint "GET" "/users/$DEMO_CUSTOMER" "" "Get user by customer ID (WC-0001)"

# Test 3: Get all users
test_endpoint "GET" "/users" "" "Get all users (admin)"

# Test 4: Get user payments
test_endpoint "GET" "/payments/history/$DEMO_CUSTOMER" "" "Get payment history"

# Test 5: Get user bills
test_endpoint "GET" "/bills/$DEMO_CUSTOMER" "" "Get bills for customer"

# Test 6: Get user notifications
test_endpoint "GET" "/notifications/$DEMO_CUSTOMER" "" "Get notifications"

# Test 7: Get global price per liter
test_endpoint "GET" "/payments/price/global" "" "Get global price per liter"

# Test 8: Get settings
test_endpoint "GET" "/settings" "" "Get all settings"

# Test 9: Get device info
test_endpoint "GET" "/devices/ESP32-001" "" "Get device information"

echo ""
echo "📝 Data Creation Tests"
echo "======================"

# Test 10: Create notification
test_endpoint "POST" "/notifications" \
    '{
        "customerId": "'$DEMO_CUSTOMER'",
        "type": "test_notification",
        "title": "Test Notification",
        "body": "This is a test notification"
    }' \
    "Create new notification"

# Test 11: Update device
test_endpoint "PUT" "/devices/ESP32-001" \
    '{
        "online": true,
        "wifiRssi": -50
    }' \
    "Update device status"

# Test 12: Update settings
test_endpoint "PUT" "/settings/pricePerLiter" \
    '{
        "value": "50"
    }' \
    "Update global price per liter"

# Test 13: Update user
test_endpoint "PUT" "/users/$DEMO_CUSTOMER" \
    '{
        "phone": "+256700000001"
    }' \
    "Update user information"

echo ""
echo "📊 Database Query Tests"
echo "======================="

echo "Checking database connectivity..."
QUERY_RESULT=$(psql -U postgres -h localhost -d water_monitor -t -c "SELECT COUNT(*) FROM users;" 2>&1)

if [ $? -eq 0 ]; then
    echo -e "${GREEN}Database connection OK${NC}"
    echo "  Total users in database: $QUERY_RESULT"
else
    echo -e "${RED}Database connection FAILED${NC}"
    echo "  Error: $QUERY_RESULT"
fi

echo ""
echo "✅ Test Summary"
echo "================"
echo ""
echo "If all tests passed, your migration is working correctly!"
echo ""
echo "Next steps:"
echo "1. Test user registration via mobile app"
echo "2. Test payment processing"
echo "3. Verify notifications appear"
echo "4. Test device usage logging"
echo ""
echo "For detailed logs, check the backend console output."
echo ""
