const axios = require('axios');

async function debugTest() {
  const baseURL = 'http://localhost:3000';
  
  const uniqueId = Date.now();
  const userData = {
    name: `Test User ${uniqueId}`,
    email: `test${uniqueId}@example.com`,
    phone: `+9198765${String(uniqueId).slice(-5)}`,
    password: 'testpassword123'
  };
  
  try {
    console.log('🔍 Debugging SOSFlow Backend...');
    console.log('1. Registering user...');
    
    const registerResponse = await axios.post(`${baseURL}/api/v1/auth/register`, userData);
    console.log('✅ Registration successful');
    
    const token = registerResponse.data.data?.token;
    console.log('Token received:', token ? 'YES' : 'NO');
    console.log('Token structure:', registerResponse.data.data);
    
    if (!token) {
      console.log('❌ No token received from registration');
      return;
    }
    
    // Test auth with the token
    console.log('\\n2. Testing authentication...');
    const authResponse = await axios.get(`${baseURL}/api/v1/auth/me`, {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    console.log('✅ Authentication working');
    console.log('User ID:', authResponse.data.data.user._id);
    
    // Test emergency trigger
    console.log('\\n3. Testing emergency trigger...');
    const emergencyData = {
      type: 'panic',
      location: { latitude: 28.6139, longitude: 77.2090 },
      message: 'Debug test emergency'
    };
    
    const emergencyResponse = await axios.post(`${baseURL}/api/v1/emergency/trigger`, emergencyData, {
      headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' }
    });
    
    console.log('✅ Emergency trigger successful!');
    console.log('Emergency ID:', emergencyResponse.data.data.id);
    console.log('Type:', emergencyResponse.data.data.type);
    console.log('Severity:', emergencyResponse.data.data.severity);
    
    console.log('\\n🎉 SOSFlow backend is working perfectly!');
    
  } catch (error) {
    console.error('❌ Error occurred:');
    console.error('Status:', error.response?.status);
    console.error('Message:', error.response?.data?.error || error.message);
    console.error('Full response:', error.response?.data);
  }
}

debugTest();