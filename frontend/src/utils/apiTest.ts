import { API_CONFIG } from '../config/api';

// Simple API connection test
export const testBackendConnection = async () => {
  try {
    console.log('Testing backend connection...');
    console.log('API Base URL:', API_CONFIG.BASE_URL);
    
    // Try to make a simple GET request to health endpoint
    const healthUrl = `${API_CONFIG.BASE_URL}/health`;
    console.log('Testing health endpoint:', healthUrl);
    
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);
    
    const response = await fetch(healthUrl, {
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
      },
    });
    
    clearTimeout(timeoutId);
    
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }
    
    const data = await response.json();
    
    console.log('Health check response:', data);
    return { success: true, data };
  } catch (error: any) {
    console.error('Backend connection test failed:', error);
    
    if (error.name === 'AbortError') {
      return { success: false, error: 'Request timeout' };
    }
    
    return { success: false, error: error.message };
  }
};

// Test crime hotspots API specifically
export const testCrimeAPI = async () => {
  try {
    console.log('Testing crime API...');
    
    const testLocation = {
      latitude: 12.9716,
      longitude: 77.5946,
      radius: 5000
    };
    
    const crimeUrl = `${API_CONFIG.BASE_URL}/api/v1/crime/hotspots?lat=${testLocation.latitude}&lng=${testLocation.longitude}&radius=${testLocation.radius}`;
    console.log('Testing crime endpoint:', crimeUrl);
    
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10000);
    
    const response = await fetch(crimeUrl, {
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
      },
    });
    
    clearTimeout(timeoutId);
    
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }
    
    const data = await response.json();
    console.log('Crime API test result:', data);
    
    return { success: true, data };
  } catch (error: any) {
    console.error('Crime API test failed:', error);
    
    if (error.name === 'AbortError') {
      return { success: false, error: 'Request timeout' };
    }
    
    return { success: false, error: error.message };
  }
};
