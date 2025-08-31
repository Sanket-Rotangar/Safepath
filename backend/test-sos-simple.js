const axios = require('axios');

async function quickTest() {
  const baseURL = 'http://localhost:3000';
  
  const uniqueId = Date.now();
  const userData = {
    name: `Test User ${uniqueId}`,
    email: `test${uniqueId}@example.com`,
    phone: `+9198765${String(uniqueId).slice(-5)}`,
    password: 'testpassword123'
  };
  
  try {
    console.log('Registering user...');
    const registerResponse = await axios.post(`${baseURL}/api/v1/auth/register`, userData);
    console.log('✅ User registered');
    
    const token = registerResponse.data.token;
    
    // Test emergency trigger
    console.log('🚨 Testing Emergency Trigger...');
    const emergencyData = {
      type: 'panic',
      location: { latitude: 28.6139, longitude: 77.2090 },
      message: 'Test SOS emergency'
    };
    
    const emergencyResponse = await axios.post(`${baseURL}/api/v1/emergency/trigger`, emergencyData, {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    
    console.log('✅ Emergency triggered!');
    console.log('ID:', emergencyResponse.data.data.id);
    console.log('Type:', emergencyResponse.data.data.type);
    console.log('Severity:', emergencyResponse.data.data.severity);
    
    // Test guardian locations
    console.log('👥 Testing Guardian Locations...');
    const locationsResponse = await axios.get(`${baseURL}/api/v1/guardians/locations`, {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    
    console.log('✅ Guardian locations working!');
    console.log('Count:', locationsResponse.data.count);
    
    console.log('🎉 SOSFlow backend is working correctly!');
    
  } catch (error) {
    console.error('❌ Error:', error.response?.data || error.message);
  }
}

quickTest();