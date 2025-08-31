// Load environment variables
require('dotenv').config();

const axios = require('axios');

const BASE_URL = 'http://localhost:3000';

async function testApiConnection() {
  console.log('🔍 Testing API connection...');
  console.log(`🌐 Base URL: ${BASE_URL}`);
  
  try {
    // Test 1: Basic server health
    console.log('\n1️⃣ Testing server health...');
    const healthResponse = await axios.get(`${BASE_URL}/health`);
    console.log('✅ Server is responsive');
    console.log(`📊 Uptime: ${Math.floor(healthResponse.data.uptime)} seconds`);
    
    // Test 2: Register a test user
    console.log('\n2️⃣ Testing user registration...');
    const timestamp = Date.now();
    const testUser = {
      name: 'Test User',
      email: `test${timestamp}@example.com`,
      phone: `+9187654321${String(timestamp).slice(-2)}`, // Ensure unique phone
      password: 'password123',
      emergencyContacts: [
        {
          name: 'Emergency Contact',
          phone: '+919876543211',
          relationship: 'Friend'
        }
      ]
    };
    
    try {
      const registerResponse = await axios.post(`${BASE_URL}/api/v1/auth/register`, testUser);
      console.log('✅ User registration successful');
      console.log(`📧 User ID: ${registerResponse.data.data.user.id}`);
      
      // Test 3: Login with the test user
      console.log('\n3️⃣ Testing user login...');
      const loginResponse = await axios.post(`${BASE_URL}/api/v1/auth/login`, {
        email: testUser.email,
        password: testUser.password
      });
      console.log('✅ User login successful');
      
      const token = loginResponse.data.data.token;
      console.log(`🔑 Token received: ${token.substring(0, 20)}...`);
      
      // Test 4: Test protected route
      console.log('\n4️⃣ Testing protected route...');
      const profileResponse = await axios.get(`${BASE_URL}/api/v1/auth/me`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      console.log('✅ Protected route access successful');
      console.log(`👤 User: ${profileResponse.data.data.name}`);
      
      // Test 5: Test crime hotspots endpoint
      console.log('\n5️⃣ Testing crime hotspots endpoint...');
      const hotspotsResponse = await axios.get(`${BASE_URL}/api/v1/crime/hotspots`, {
        params: {
          latitude: 12.9716,
          longitude: 77.5946,
          radius: 5
        },
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      console.log('✅ Crime hotspots endpoint working');
      console.log(`📍 Found ${hotspotsResponse.data.data.length} hotspots`);
      
      console.log('\n🎉 All API tests passed!');
      console.log('✅ Backend is fully functional');
      console.log('✅ Database connection is working');
      console.log('✅ Authentication is working');
      console.log('✅ Core features are accessible');
      
    } catch (authError) {
      if (authError.response && authError.response.status === 400 && 
          authError.response.data.error && authError.response.data.error.includes('already exists')) {
        console.log('⚠️  User already exists, testing login only...');
        
        // Try login with existing user
        const loginResponse = await axios.post(`${BASE_URL}/api/v1/auth/login`, {
          email: testUser.email,
          password: testUser.password
        });
        console.log('✅ Login with existing user successful');
      } else {
        throw authError;
      }
    }
    
  } catch (error) {
    console.error('❌ API test failed:', error.message);
    if (error.response) {
      console.error('📄 Response:', error.response.data);
    }
    if (error.code === 'ECONNREFUSED') {
      console.error('🔌 Make sure the backend server is running on port 3000');
      console.error('💡 Run: npm run dev');
    }
  }
}

testApiConnection();