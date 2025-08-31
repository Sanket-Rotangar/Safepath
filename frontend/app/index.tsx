import { Redirect } from 'expo-router';
import { useEffect, useState, useCallback } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { AuthService } from '../src/services/authService';

export default function Index() {
  const [isLoading, setIsLoading] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const authService = AuthService.getInstance();

  const checkAuthStatus = useCallback(async () => {
    try {
      console.log('🔍 Checking authentication status...');
      
      // Check if there's a stored auth token
      const token = await SecureStore.getItemAsync('auth_token');
      console.log('📱 Token found:', token ? 'YES' : 'NO');
      
      if (token) {
        console.log('🔐 Verifying token with backend...');
        
        // Verify the token with the backend
        const profileResult = await authService.getUserProfile();
        console.log('📋 Profile result:', profileResult);
        
        if (profileResult.success && profileResult.user) {
          console.log('✅ Authentication verified successfully');
          setIsAuthenticated(true);
        } else {
          console.log('❌ Token verification failed:', profileResult.error);
          
          // Only clear token if it's actually invalid (not network error)
          if (profileResult.error && !profileResult.error.includes('Network') && !profileResult.error.includes('timeout')) {
            await SecureStore.deleteItemAsync('auth_token');
            console.log('🗑️ Cleared invalid token');
          } else {
            console.log('🌐 Network error - keeping token for retry');
            // If it's a network error, assume user is authenticated offline
            setIsAuthenticated(true);
            return;
          }
          
          setIsAuthenticated(false);
        }
      } else {
        console.log('❌ No token found');
        setIsAuthenticated(false);
      }
    } catch (error) {
      console.error('💥 Error checking auth status:', error);
      
      // Clear potentially corrupted token
      try {
        await SecureStore.deleteItemAsync('auth_token');
      } catch (clearError) {
        console.error('Error clearing token:', clearError);
      }
      
      setIsAuthenticated(false);
    } finally {
      setIsLoading(false);
    }
  }, [authService]);

  useEffect(() => {
    checkAuthStatus();
  }, [checkAuthStatus]);

  // Show loading while checking auth state
  if (isLoading) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator size="large" color="#007AFF" />
        <Text style={{ marginTop: 16, fontSize: 16, color: '#666' }}>
          Loading authentication...
        </Text>
      </View>
    )
  }

  // Redirect based on authentication state
  if (isAuthenticated) {
    console.log('User is authenticated, redirecting to dashboard');
    return <Redirect href="/(app)/(tabs)/Dashboard" />;
  }

  console.log('User is not authenticated, redirecting to login');
  return <Redirect href="/(auth)/login" />;
}
