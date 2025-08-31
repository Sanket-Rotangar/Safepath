import * as SecureStore from 'expo-secure-store';
import { AuthService } from '../services/authService';

export const testAuthFlow = async () => {
  console.log('🧪 Starting authentication test...');
  
  const authService = AuthService.getInstance();
  
  try {
    // Test 1: Check if there's an existing token
    const existingToken = await SecureStore.getItemAsync('auth_token');
    console.log('📱 Existing token:', existingToken ? 'EXISTS' : 'NOT_FOUND');
    
    if (existingToken) {
      // Test 2: Try to get profile with existing token
      console.log('🔐 Testing existing token...');
      const profileResult = await authService.getUserProfile();
      console.log('📋 Profile result:', profileResult);
      
      if (profileResult.success) {
        console.log('✅ Existing token is valid');
        return { success: true, message: 'User is already authenticated' };
      } else {
        console.log('❌ Existing token is invalid, clearing...');
        await SecureStore.deleteItemAsync('auth_token');
      }
    }
    
    // Test 3: Try login with test credentials
    console.log('🔑 Testing login...');
    const loginResult = await authService.loginWithBackend({
      email: 'sanket9@example.com', // Use the email that worked in the backend logs
      password: 'test123' // You might need to adjust this
    });
    
    console.log('📋 Login test result:', loginResult);
    
    if (loginResult.success) {
      console.log('✅ Login test successful');
      
      // Test 4: Verify token was saved
      const newToken = await SecureStore.getItemAsync('auth_token');
      console.log('💾 Token after login:', newToken ? 'SAVED' : 'NOT_SAVED');
      
      // Test 5: Try to get profile again
      const newProfileResult = await authService.getUserProfile();
      console.log('📋 Profile after login:', newProfileResult);
      
      return { success: true, message: 'Authentication flow working correctly' };
    } else {
      console.log('❌ Login test failed:', loginResult.error);
      return { success: false, message: 'Login failed: ' + loginResult.error };
    }
    
  } catch (error) {
    console.error('💥 Auth test error:', error);
    return { success: false, message: 'Test failed: ' + error };
  }
};

export const clearAuthData = async () => {
  try {
    await SecureStore.deleteItemAsync('auth_token');
    console.log('🗑️ Auth data cleared');
    return { success: true };
  } catch (error) {
    console.error('Error clearing auth data:', error);
    return { success: false, error };
  }
};
