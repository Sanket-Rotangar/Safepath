const axios = require('axios');

// Test the emergency trigger endpoint
async function testEmergencyTrigger() {
  const baseURL = 'http://localhost:3000';
  
  console.log('Testing Emergency Trigger Endpoint...\n');
  
  try {
    // First, try to login to get an auth token
    console.log('1. Testing authentication...');
    const loginResponse = await axios.post(`${baseURL}/api/v1/auth/login`, {
      email: 'test@example.com',
      password: 'testpassword123'
    });
    
    const token = loginResponse.data.token;
    console.log('✓ Authentication successful\n');
    
    // Test emergency trigger
    console.log('2. Testing emergency trigger...');
    const emergencyData = {
      type: 'panic',
      location: {
        latitude: 28.6139,
        longitude: 77.2090
      },
      message: 'Test emergency from SOS flow'
    };
    
    const emergencyResponse = await axios.post(
      `${baseURL}/api/v1/emergency/trigger`,
      emergencyData,
      {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      }
    );
    
    console.log('✓ Emergency trigger successful');
    console.log('Response:', JSON.stringify(emergencyResponse.data, null, 2));
    
  } catch (error) {
    console.error('❌ Test failed:');
    
    if (error.response) {
      console.error('Status:', error.response.status);
      console.error('Error:', error.response.data);
    } else {
      console.error('Error:', error.message);
    }
    
    // If auth fails, provide instructions
    if (error.response && error.response.status === 404 && error.config.url.includes('/auth/login')) {
      console.log('\n📝 Note: Make sure you have:');
      console.log('1. A test user registered in your database');
      console.log('2. The server running on port 3000');
      console.log('3. MongoDB connected');
      console.log('\nYou can register a test user first by calling:');
      console.log('POST /api/v1/auth/register');
    }
  }
}

// Test guardian locations endpoint
async function testGuardianLocations() {
  const baseURL = 'http://localhost:3000';
  
  try {
    console.log('\n3. Testing guardian locations...');
    
    const loginResponse = await axios.post(`${baseURL}/api/v1/auth/login`, {
      email: 'test@example.com',
      password: 'testpassword123'
    });
    
    const token = loginResponse.data.token;
    
    const locationsResponse = await axios.get(
      `${baseURL}/api/v1/guardians/locations`,
      {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      }
    );
    
    console.log('✓ Guardian locations retrieved successfully');
    console.log('Response:', JSON.stringify(locationsResponse.data, null, 2));
    
  } catch (error) {
    console.error('❌ Guardian locations test failed:');
    if (error.response) {
      console.error('Status:', error.response.status);
      console.error('Error:', error.response.data);
    } else {
      console.error('Error:', error.message);
    }
  }
}

// Run tests
async function runTests() {
  await testEmergencyTrigger();
  await testGuardianLocations();
  
  console.log('\n🏁 Test completed!');
  console.log('\nIf tests passed, your SOSFlow backend is ready!');
}

runTests();