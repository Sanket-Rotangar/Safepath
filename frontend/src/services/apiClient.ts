import * as SecureStore from 'expo-secure-store';

export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
  errors?: { msg: string; param?: string }[];
}

export class ApiError extends Error {
  constructor(
    message: string,
    public status?: number,
    public errors?: { msg: string; param?: string }[]
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export interface RequestConfig {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';
  headers?: Record<string, string>;
  body?: any;
  requiresAuth?: boolean;
  timeout?: number;
}

class ApiClient {
  private baseUrl: string;
  private defaultTimeout: number;

  constructor(baseUrl: string, timeout: number = 10000) {
    this.baseUrl = baseUrl;
    this.defaultTimeout = timeout;
  }

  private async getAuthToken(): Promise<string | null> {
    try {
      return await SecureStore.getItemAsync('auth_token');
    } catch (error) {
      console.error('Error getting auth token:', error);
      return null;
    }
  }

  private async makeRequest<T>(
    endpoint: string,
    config: RequestConfig = {}
  ): Promise<ApiResponse<T>> {
    const {
      method = 'GET',
      headers = {},
      body,
      requiresAuth = true,
      timeout = this.defaultTimeout,
    } = config;

    const url = `${this.baseUrl}${endpoint}`;

    // Set default headers
    const requestHeaders: Record<string, string> = {
      'Content-Type': 'application/json',
      ...headers,
    };

    // Add auth token if required
    if (requiresAuth) {
      const token = await this.getAuthToken();
      if (token) {
        requestHeaders.Authorization = `Bearer ${token}`;
      }
    }

    // Create AbortController for timeout
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeout);

    try {
      const response = await fetch(url, {
        method,
        headers: requestHeaders,
        body: body ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      const responseData = await response.json();

      if (!response.ok) {
        throw new ApiError(
          responseData.error || responseData.message || `HTTP ${response.status}`,
          response.status,
          responseData.errors
        );
      }

      return responseData;
    } catch (error) {
      clearTimeout(timeoutId);

      if (error instanceof ApiError) {
        throw error;
      }

      if ((error as any).name === 'AbortError') {
        throw new ApiError('Request timeout');
      }

      console.error('API Request Error:', error);
      throw new ApiError(
        error instanceof Error ? error.message : 'Network request failed'
      );
    }
  }

  // Auth methods
  async register(userData: {
    name: string;
    email: string;
    phone: string;
    password: string;
    emergencyContacts?: {
      name: string;
      phone: string;
      relationship: string;
    }[];
  }): Promise<ApiResponse> {
    return this.makeRequest('/api/v1/auth/register', {
      method: 'POST',
      body: userData,
      requiresAuth: false,
    });
  }

  async login(credentials: {
    email: string;
    password: string;
  }): Promise<ApiResponse<{ token: string; user: any }>> {
    return this.makeRequest('/api/v1/auth/login', {
      method: 'POST',
      body: credentials,
      requiresAuth: false,
    });
  }

  async logout(): Promise<ApiResponse> {
    const response = await this.makeRequest('/api/v1/auth/logout', {
      method: 'POST',
    });
    
    // Clear stored token
    try {
      await SecureStore.deleteItemAsync('auth_token');
    } catch (error) {
      console.error('Error removing auth token:', error);
    }

    return response;
  }

  async getProfile(): Promise<ApiResponse> {
    return this.makeRequest('/api/v1/auth/me');
  }

  // Route methods
  async analyzeRoute(routeData: {
    origin: { latitude: number; longitude: number };
    destination: { latitude: number; longitude: number };
    preferences?: {
      avoidHighCrimeAreas?: boolean;
      preferWellLit?: boolean;
      preferMainRoads?: boolean;
    };
  }): Promise<ApiResponse> {
    return this.makeRequest('/api/v1/routes/analyze', {
      method: 'POST',
      body: routeData,
    });
  }

  async getSafeRoute(routeData: {
    origin: { latitude: number; longitude: number };
    destination: { latitude: number; longitude: number };
    travelMode?: 'walking' | 'driving' | 'transit';
  }): Promise<ApiResponse> {
    return this.makeRequest('/api/v1/routes/safe', {
      method: 'POST',
      body: routeData,
    });
  }

  // Crime data methods
  async getCrimeHotspots(location: {
    latitude: number;
    longitude: number;
    radius?: number;
  }): Promise<ApiResponse> {
    const params = new URLSearchParams({
      lat: location.latitude.toString(),
      lng: location.longitude.toString(),
      radius: (location.radius || 5000).toString(),
    });

    return this.makeRequest(`/api/v1/crime/hotspots?${params}`);
  }

  async getCrimeData(filters: {
    location?: { latitude: number; longitude: number; radius?: number };
    crimeType?: string;
    dateRange?: { from: string; to: string };
    limit?: number;
  }): Promise<ApiResponse> {
    return this.makeRequest('/api/v1/crime/data', {
      method: 'POST',
      body: filters,
    });
  }

  async reportIncident(report: {
    type: string;
    description: string;
    location: { latitude: number; longitude: number; address?: string };
    media?: string[];
    anonymous?: boolean;
  }): Promise<ApiResponse> {
    return this.makeRequest('/api/v1/crime/report', {
      method: 'POST',
      body: report,
    });
  }

  // Emergency methods
  async triggerEmergency(emergency: {
    type: 'panic' | 'medical' | 'police' | 'fire';
    location: { latitude: number; longitude: number };
    message?: string;
  }): Promise<ApiResponse> {
    return this.makeRequest('/api/v1/emergency/trigger', {
      method: 'POST',
      body: emergency,
    });
  }

  async updateEmergencyStatus(emergencyId: string, status: string): Promise<ApiResponse> {
    return this.makeRequest(`/api/v1/emergency/${emergencyId}/status`, {
      method: 'PATCH',
      body: { status },
    });
  }

  // Guardian methods
  async getGuardianLocations(): Promise<ApiResponse> {
    return this.makeRequest('/api/v1/guardians/locations');
  }

  async addGuardian(guardian: {
    name: string;
    phone: string;
    email?: string;
    relationship: string;
  }): Promise<ApiResponse> {
    return this.makeRequest('/api/v1/guardians', {
      method: 'POST',
      body: guardian,
    });
  }

  // AI methods
  async getRouteAnalysis(routeData: {
    origin: { latitude: number; longitude: number };
    destination: { latitude: number; longitude: number };
    travelMode: 'walking' | 'driving' | 'transit';
  }): Promise<ApiResponse> {
    return this.makeRequest('/api/v1/ai/analyze', {
      method: 'POST',
      body: routeData,
    });
  }

  async getSafetyPredictions(location: {
    latitude: number;
    longitude: number;
    timeOfDay?: string;
  }): Promise<ApiResponse> {
    return this.makeRequest('/api/v1/ai/predict', {
      method: 'POST',
      body: location,
    });
  }

  // Sensor data methods
  async sendSensorData(sensorData: {
    readings: any[];
    analysis: any;
    deviceInfo: any;
  }): Promise<ApiResponse> {
    return this.makeRequest('/api/v1/sensors/data', {
      method: 'POST',
      body: sensorData,
    });
  }

  async getSensorAnalysis(userId?: string): Promise<ApiResponse> {
    const endpoint = userId ? `/api/v1/sensors/analysis/${userId}` : '/api/v1/sensors/analysis';
    return this.makeRequest(endpoint);
  }

  // Utility method to save auth token
  async saveAuthToken(token: string): Promise<void> {
    try {
      await SecureStore.setItemAsync('auth_token', token);
    } catch (error) {
      console.error('Error saving auth token:', error);
    }
  }

  // Utility method to check if auth token exists
  async hasAuthToken(): Promise<boolean> {
    try {
      const token = await SecureStore.getItemAsync('auth_token');
      return !!token;
    } catch (error) {
      console.error('Error checking auth token:', error);
      return false;
    }
  }
}

export default ApiClient;
