const axios = require('axios');

async function testSensorEndpoints() {
  const baseURL = 'http://localhost:3000';
  
  try {
    console.log('🔬 Testing Sensor Endpoints...\n');
    
    // Register test user
    const uniqueId = Date.now();
    const userData = {
      name: `Sensor Test User ${uniqueId}`,
      email: `sensor${uniqueId}@example.com`,
      phone: `+9198765${String(uniqueId).slice(-5)}`,
      password: 'testpassword123'
    };
    
    const registerResponse = await axios.post(`${baseURL}/api/v1/auth/register`, userData);
    const token = registerResponse.data.data.token;
    console.log('✅ Test user registered');
    
    // Test sensor data submission
    const sensorData = {
      readings: [
        {
          timestamp: Date.now() - 2000,
          accelerometer: { x: 0.1, y: 0.2, z: 9.8 },
          gyroscope: { x: 0.01, y: 0.02, z: 0.01 }
        },
        {
          timestamp: Date.now() - 1000,
          accelerometer: { x: 0.15, y: 0.25, z: 9.7 },
          gyroscope: { x: 0.02, y: 0.03, z: 0.02 }
        },
        {
          timestamp: Date.now(),
          accelerometer: { x: 2.5, y: 3.2, z: 8.1 }, // Simulated movement
          gyroscope: { x: 1.2, y: 0.8, z: 0.5 }
        }
      ],
      analysis: {
        isMoving: true,
        movementIntensity: 'medium',
        isPotentialFall: false,
        isShaking: false,
        activityType: 'walking',
        confidence: 0.8
      },
      deviceInfo: {
        timestamp: Date.now(),
        readingCount: 3
      },
      location: {
        latitude: 28.6139,
        longitude: 77.2090,
        accuracy: 5
      }
    };
    
    const sensorResponse = await axios.post(
      `${baseURL}/api/v1/sensors/data`,
      sensorData,
      { headers: { 'Authorization': `Bearer ${token}` } }
    );
    
    console.log('✅ Sensor data submitted');
    console.log('Data ID:', sensorResponse.data.data.id);
    console.log('Alerts generated:', sensorResponse.data.data.alertsGenerated);
    
    // Test fall detection data
    const fallData = {
      ...sensorData,
      readings: [
        {
          timestamp: Date.now(),
          accelerometer: { x: 0.1, y: 0.1, z: 5.2 }, // Sudden drop
          gyroscope: { x: 2.5, y: 1.8, z: 3.1 } // High rotation
        }
      ],
      analysis: {
        isMoving: true,
        movementIntensity: 'high',
        isPotentialFall: true,
        isShaking: true,
        activityType: 'unknown',
        confidence: 0.9
      }
    };
    
    const fallResponse = await axios.post(
      `${baseURL}/api/v1/sensors/data`,
      fallData,
      { headers: { 'Authorization': `Bearer ${token}` } }
    );
    
    console.log('✅ Fall detection data submitted');
    console.log('High risk detected:', fallResponse.data.data.highRiskDetected);
    
    // Test sensor analysis
    const analysisResponse = await axios.get(
      `${baseURL}/api/v1/sensors/analysis`,
      { headers: { 'Authorization': `Bearer ${token}` } }
    );
    
    console.log('✅ Sensor analysis retrieved');
    console.log('Safety score:', analysisResponse.data.data.summary.safetyScore);
    console.log('Total records:', analysisResponse.data.data.summary.totalRecords);
    
    // Test alerts
    const alertsResponse = await axios.get(
      `${baseURL}/api/v1/sensors/alerts`,
      { headers: { 'Authorization': `Bearer ${token}` } }
    );
    
    console.log('✅ Sensor alerts retrieved');
    console.log('Alert count:', alertsResponse.data.data.alerts.length);
    
    console.log('\n🎉 All sensor endpoints working correctly!');
    
  } catch (error) {
    console.error('❌ Error:', error.response?.data || error.message);
  }
}

testSensorEndpoints();