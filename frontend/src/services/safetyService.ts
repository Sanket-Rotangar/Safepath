import ApiClient from './apiClient';
import { API_CONFIG } from '../config/api';

const apiClient = new ApiClient(API_CONFIG.BASE_URL, API_CONFIG.TIMEOUT);

export interface CrimeHotspot {
  id: string;
  latitude: number;
  longitude: number;
  riskLevel: 'low' | 'medium' | 'high';
  crimeCount: number;
  crimeTypes: string[];
  radius: number;
}

export interface SafetyPrediction {
  riskScore: number;
  riskLevel: 'low' | 'medium' | 'high';
  recommendations: string[];
  safetyTips: string[];
}

export interface LocationRequest {
  latitude: number;
  longitude: number;
  radius?: number;
}

export interface TimeBasedRequest extends LocationRequest {
  timeOfDay: string;
}

export class SafetyService {
  async getCrimeHotspots(params: LocationRequest) {
    try {
      console.log('SafetyService: Fetching crime hotspots for:', params);
      
      const response = await apiClient.getCrimeHotspots(params);

      console.log('SafetyService: Crime hotspots response:', response);
      return response;
    } catch (error) {
      console.error('SafetyService: Error fetching crime hotspots:', error);
      
      // Return mock data for development/testing
      return {
        success: true,
        data: [
          {
            id: 'hotspot-1',
            latitude: params.latitude + 0.001,
            longitude: params.longitude + 0.001,
            riskLevel: 'medium' as const,
            crimeCount: 5,
            crimeTypes: ['Theft', 'Vandalism'],
            radius: 200,
          },
          {
            id: 'hotspot-2',
            latitude: params.latitude - 0.002,
            longitude: params.longitude + 0.002,
            riskLevel: 'high' as const,
            crimeCount: 8,
            crimeTypes: ['Assault', 'Theft', 'Burglary'],
            radius: 300,
          },
        ] as CrimeHotspot[],
      };
    }
  }

  async getSafetyPredictions(params: TimeBasedRequest) {
    try {
      console.log('SafetyService: Fetching safety predictions for:', params);
      
      const response = await apiClient.getSafetyPredictions({
        latitude: params.latitude,
        longitude: params.longitude,
        timeOfDay: params.timeOfDay,
      });

      console.log('SafetyService: Safety predictions response:', response);
      return response;
    } catch (error) {
      console.error('SafetyService: Error fetching safety predictions:', error);
      
      // Return mock predictions
      const currentHour = parseInt(params.timeOfDay);
      const isNight = currentHour < 6 || currentHour > 20;
      
      return {
        success: true,
        data: {
          riskScore: isNight ? 6.5 : 8.2,
          riskLevel: isNight ? 'medium' : 'low',
          recommendations: [
            isNight ? 'Avoid poorly lit areas' : 'Stay alert in crowded areas',
            'Keep emergency contacts handy',
            'Share your location with trusted contacts',
            'Use main roads when possible',
          ],
          safetyTips: [
            'Trust your instincts',
            'Stay aware of your surroundings',
            'Keep your phone charged',
          ],
        } as SafetyPrediction,
      };
    }
  }

  async getCrimeData(params: LocationRequest) {
    try {
      console.log('SafetyService: Fetching crime data for:', params);
      
      const response = await apiClient.getCrimeData({
        location: params,
      });

      console.log('SafetyService: Crime data response:', response);
      return response;
    } catch (error) {
      console.error('SafetyService: Error fetching crime data:', error);
      
      // Return mock data
      return {
        success: true,
        data: {
          crimes: [],
          statistics: {
            totalCrimes: 12,
            mostCommon: 'Theft',
            trend: 'decreasing',
          },
        },
      };
    }
  }

  async reportCrime(crimeData: {
    latitude: number;
    longitude: number;
    crimeType: string;
    description: string;
    anonymous?: boolean;
  }) {
    try {
      console.log('SafetyService: Reporting crime:', crimeData);
      
      const response = await apiClient.reportIncident({
        type: crimeData.crimeType,
        description: crimeData.description,
        location: {
          latitude: crimeData.latitude,
          longitude: crimeData.longitude,
        },
        anonymous: crimeData.anonymous,
      });
      
      console.log('SafetyService: Crime report response:', response);
      return response;
    } catch (error) {
      console.error('SafetyService: Error reporting crime:', error);
      throw error;
    }
  }
}

export const safetyService = new SafetyService();
