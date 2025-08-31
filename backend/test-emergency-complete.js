const axios = require('axios');

async function createTestUser() {
  const baseURL = 'http://localhost:3000';
  
  console.log('Creating test user for SOSFlow testing...\n');
  
  try {
    // Register a test user
    const userData = {
      name: 'Test User',
      email: 'test@example.com',
      phone: '+919876543210',
      password: 'testpassword123',
      emergencyContacts: [
        {
          name: 'Emergency Contact 1',
          phone: '+919876543211',
          relationship: 'family'
        }
      ]
    };
    
    console.log('Registering test user...');
    const registerResponse = await axios.post(`${baseURL}/api/v1/auth/register`, userData);
    console.log('✓ Test user registered successfully');
    console.log('User ID:', registerResponse.data.data?.user?.id || 'N/A');
    
    // Now test login
    console.log('\nTesting login...');
    const loginResponse = await axios.post(`${baseURL}/api/v1/auth/login`, {
      email: userData.email,
      password: userData.password
    });
    
    console.log('✓ Login successful');
    console.log('Token received:', loginResponse.data.token ? 'Yes' : 'No');
    
    return loginResponse.data.token;
    
  } catch (error) {
    if (error.response && error.response.status === 400 && error.response.data.error === 'User already exists') {
      console.log('ℹ️  Test user already exists, trying to login...');
      
      try {
        const loginResponse = await axios.post(`${baseURL}/api/v1/auth/login`, {
          email: 'test@example.com',
          password: 'testpassword123'
        });
        
        console.log('✓ Login with existing user successful');
        return loginResponse.data.token;
        
      } catch (loginError) {
        console.error('❌ Login failed:', loginError.response?.data || loginError.message);
        return null;
      }
    } else {
      console.error('❌ User creation failed:');
      if (error.response) {
        console.error('Status:', error.response.status);
        console.error('Error:', error.response.data);
      } else {
        console.error('Error:', error.message);
      }
      return null;
    }
  }
}

// Test emergency trigger with proper authentication
async function testWithAuth() {
  const token = await createTestUser();
  
  if (!token) {
    console.log('❌ Could not get authentication token');
    return;
  }
  
  const baseURL = 'http://localhost:3000';
  
  try {
    console.log('\n🚨 Testing Emergency Trigger Endpoint...');
    
    const emergencyData = {
      type: 'panic',
      location: {
        latitude: 28.6139,
        longitude: 77.2090
      },
      message: 'Test emergency from SOS flow - automated test'
    };
    
    const response = await axios.post(
      `${baseURL}/api/v1/emergency/trigger`,
      emergencyData,
      {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      }
    );
    
    console.log('✅ Emergency trigger successful!');
    console.log('Emergency ID:', response.data.data.id);
    console.log('Type:', response.data.data.type);
    console.log('Severity:', response.data.data.severity);
    console.log('Assigned Responders:', response.data.data.assignedResponders);
    console.log('Notified Contacts:', response.data.data.notifiedContacts);
    
    // Test guardian locations
    console.log('\n👥 Testing Guardian Locations...');
    const locationsResponse = await axios.get(
      `${baseURL}/api/v1/guardians/locations`,
      {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      }
    );
    
    console.log('✅ Guardian locations retrieved!');
    console.log('Count:', locationsResponse.data.count);
    console.log('Guardians:', locationsResponse.data.data);
    
  } catch (error) {
    console.error('❌ Test failed:');
    if (error.response) {
      console.error('Status:', error.response.status);
      console.error('Error:', JSON.stringify(error.response.data, null, 2));
    } else {
      console.error('Error:', error.message);
    }
  }
}

testWithAuth().then(() => {
  console.log('\n🏁 SOSFlow backend testing completed!');
});