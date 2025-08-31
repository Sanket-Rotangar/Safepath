import { Accelerometer, Gyroscope } from 'expo-sensors';
import apiClient from './api';
import { sensorDataStorage } from './sensorDataStorage';

export interface SensorReading {
  timestamp: number;
  accelerometer: {
    x: number;
    y: number;
    z: number;
  };
  gyroscope: {
    x: number;
    y: number;
    z: number;
  };
}

export interface SensorAnalysis {
  isMoving: boolean;
  movementIntensity: 'low' | 'medium' | 'high';
  isPotentialFall: boolean;
  isShaking: boolean;
  activityType: 'stationary' | 'walking' | 'running' | 'vehicle' | 'unknown';
}

export class SensorService {
  private accelerometerSubscription: any = null;
  private gyroscopeSubscription: any = null;
  private isMonitoring = false;
  private readings: SensorReading[] = [];
  private callbacks: ((reading: SensorReading, analysis: SensorAnalysis) => void)[] = [];
  private updateInterval = 100; // Update every 100ms
  private maxReadings = 100; // Keep last 100 readings for analysis
  private currentSessionId: string | null = null;
  private userId: string | null = null;
  private lastSensorDataSent = 0;
  private sensorDataCooldown = 30000; // 30 second cooldown between API calls

  // Start monitoring sensors
  async startMonitoring(userId?: string): Promise<{ success: boolean; error?: string }> {
    try {
      // Initialize storage
      await sensorDataStorage.initialize();
      
      // Store user ID for this session
      this.userId = userId || null;
      
      // Start new session
      this.currentSessionId = await sensorDataStorage.startSession(this.userId || undefined);
      
      // Check if sensors are available
      const accelAvailable = await Accelerometer.isAvailableAsync();
      const gyroAvailable = await Gyroscope.isAvailableAsync();

      if (!accelAvailable) {
        return { success: false, error: 'Accelerometer not available' };
      }

      if (!gyroAvailable) {
        return { success: false, error: 'Gyroscope not available' };
      }

      // Set update intervals
      Accelerometer.setUpdateInterval(this.updateInterval);
      Gyroscope.setUpdateInterval(this.updateInterval);

      let lastAccelReading = { x: 0, y: 0, z: 0 };
      let lastGyroReading = { x: 0, y: 0, z: 0 };

      // Subscribe to accelerometer
      this.accelerometerSubscription = Accelerometer.addListener(accelerometerData => {
        lastAccelReading = accelerometerData;
        this.processReading(lastAccelReading, lastGyroReading);
      });

      // Subscribe to gyroscope
      this.gyroscopeSubscription = Gyroscope.addListener(gyroscopeData => {
        lastGyroReading = gyroscopeData;
        this.processReading(lastAccelReading, lastGyroReading);
      });

      this.isMonitoring = true;
      return { success: true };

    } catch (error) {
      console.error('Error starting sensor monitoring:', error);
      return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
    }
  }

  // Stop monitoring sensors
  stopMonitoring(): void {
    if (this.accelerometerSubscription) {
      this.accelerometerSubscription.remove();
      this.accelerometerSubscription = null;
    }

    if (this.gyroscopeSubscription) {
      this.gyroscopeSubscription.remove();
      this.gyroscopeSubscription = null;
    }

    // End current session
    if (this.currentSessionId) {
      sensorDataStorage.endSession(this.currentSessionId);
      this.currentSessionId = null;
    }

    this.isMonitoring = false;
    this.readings = [];
    this.userId = null;
  }

  // Process sensor readings
  private processReading(accel: { x: number; y: number; z: number }, gyro: { x: number; y: number; z: number }): void {
    const reading: SensorReading = {
      timestamp: Date.now(),
      accelerometer: accel,
      gyroscope: gyro
    };

    // Add to readings array
    this.readings.push(reading);

    // Keep only the last maxReadings
    if (this.readings.length > this.maxReadings) {
      this.readings.shift();
    }

    // Analyze the reading
    const analysis = this.analyzeSensorData();

    // Store readings in unified storage
    if (this.currentSessionId && this.readings.length % 10 === 0) {
      // Save every 10 readings to avoid too frequent writes
      const recentReadings = this.readings.slice(-10);
      sensorDataStorage.addReadings(this.currentSessionId, recentReadings, analysis)
        .catch(error => console.error('Failed to store readings:', error));
    }

    // Notify callbacks
    this.callbacks.forEach(callback => {
      try {
        callback(reading, analysis);
      } catch (error) {
        console.error('Error in sensor callback:', error);
      }
    });
  }

  // Analyze sensor data for patterns
  private analyzeSensorData(): SensorAnalysis {
    if (this.readings.length < 5) {
      return {
        isMoving: false,
        movementIntensity: 'low',
        isPotentialFall: false,
        isShaking: false,
        activityType: 'unknown'
      };
    }

    const recentReadings = this.readings.slice(-10); // Last 10 readings
    const latest = recentReadings[recentReadings.length - 1];

    // Calculate acceleration magnitude
    const accelMagnitude = Math.sqrt(
      latest.accelerometer.x ** 2 + 
      latest.accelerometer.y ** 2 + 
      latest.accelerometer.z ** 2
    );

    // Calculate gyroscope magnitude
    const gyroMagnitude = Math.sqrt(
      latest.gyroscope.x ** 2 + 
      latest.gyroscope.y ** 2 + 
      latest.gyroscope.z ** 2
    );

    // Analyze movement patterns
    const isMoving = accelMagnitude > 1.2 || gyroMagnitude > 0.5;
    
    let movementIntensity: 'low' | 'medium' | 'high' = 'low';
    if (accelMagnitude > 2.0 || gyroMagnitude > 1.0) {
      movementIntensity = 'high';
    } else if (accelMagnitude > 1.5 || gyroMagnitude > 0.7) {
      movementIntensity = 'medium';
    }

    // Detect potential fall (sudden change in acceleration)
    const isPotentialFall = this.detectFall(recentReadings);

    // Detect shaking (high frequency movement)
    const isShaking = this.detectShaking(recentReadings);

    // Determine activity type
    const activityType = this.classifyActivity(recentReadings);

    return {
      isMoving,
      movementIntensity,
      isPotentialFall,
      isShaking,
      activityType
    };
  }

  // Detect potential fall
  private detectFall(readings: SensorReading[]): boolean {
    if (readings.length < 5) return false;

    for (let i = 1; i < readings.length; i++) {
      const current = readings[i];
      const previous = readings[i - 1];

      const accelChange = Math.abs(
        Math.sqrt(current.accelerometer.x ** 2 + current.accelerometer.y ** 2 + current.accelerometer.z ** 2) -
        Math.sqrt(previous.accelerometer.x ** 2 + previous.accelerometer.y ** 2 + previous.accelerometer.z ** 2)
      );

      // Sudden acceleration change might indicate a fall
      if (accelChange > 3.0) {
        return true;
      }
    }

    return false;
  }

  // Detect shaking motion
  private detectShaking(readings: SensorReading[]): boolean {
    if (readings.length < 8) return false;

    let directionChanges = 0;
    for (let i = 2; i < readings.length; i++) {
      const current = readings[i].accelerometer.x;
      const previous = readings[i - 1].accelerometer.x;
      const beforePrevious = readings[i - 2].accelerometer.x;

      // Check for direction change
      if ((current > previous && previous < beforePrevious) || 
          (current < previous && previous > beforePrevious)) {
        directionChanges++;
      }
    }

    // If more than half the readings show direction changes, it's likely shaking
    return directionChanges > (readings.length / 2);
  }

  // Classify activity type
  private classifyActivity(readings: SensorReading[]): 'stationary' | 'walking' | 'running' | 'vehicle' | 'unknown' {
    if (readings.length < 5) return 'unknown';

    const avgAccel = readings.reduce((sum, reading) => {
      return sum + Math.sqrt(
        reading.accelerometer.x ** 2 + 
        reading.accelerometer.y ** 2 + 
        reading.accelerometer.z ** 2
      );
    }, 0) / readings.length;

    const avgGyro = readings.reduce((sum, reading) => {
      return sum + Math.sqrt(
        reading.gyroscope.x ** 2 + 
        reading.gyroscope.y ** 2 + 
        reading.gyroscope.z ** 2
      );
    }, 0) / readings.length;

    if (avgAccel < 1.1 && avgGyro < 0.3) {
      return 'stationary';
    } else if (avgAccel < 1.8 && avgGyro < 0.8) {
      return 'walking';
    } else if (avgAccel < 3.0 && avgGyro < 1.5) {
      return 'running';
    } else if (avgAccel > 1.5 && avgGyro > 1.0) {
      return 'vehicle';
    }

    return 'unknown';
  }

  // Add callback for sensor data
  addCallback(callback: (reading: SensorReading, analysis: SensorAnalysis) => void): void {
    this.callbacks.push(callback);
  }

  // Remove callback
  removeCallback(callback: (reading: SensorReading, analysis: SensorAnalysis) => void): void {
    const index = this.callbacks.indexOf(callback);
    if (index > -1) {
      this.callbacks.splice(index, 1);
    }
  }

  // Get current readings
  getCurrentReadings(): SensorReading[] {
    return [...this.readings];
  }

  // Get monitoring status
  getMonitoringStatus(): boolean {
    return this.isMonitoring;
  }

  // Send sensor data to backend
  async sendSensorData(readings: SensorReading[], analysis: SensorAnalysis): Promise<{ success: boolean; error?: string }> {
    try {
      // Check cooldown to prevent rate limiting
      const now = Date.now();
      const timeSinceLastSent = now - this.lastSensorDataSent;
      
      if (timeSinceLastSent < this.sensorDataCooldown) {
        // Skip sending unless it's a critical event
        const isCritical = analysis.isPotentialFall || (analysis.isShaking && analysis.movementIntensity === 'high');
        if (!isCritical) {
          return { success: true }; // Return success but don't actually send
        }
      }
      
      this.lastSensorDataSent = now;
      
      const response = await apiClient.sendSensorData({
        readings,
        analysis,
        deviceInfo: {
          timestamp: now,
          readingCount: readings.length
        }
      });

      return { success: response.success };
    } catch (error: any) {
      console.error('Error sending sensor data:', error);
      return { success: false, error: error.message };
    }
  }

  // Configure monitoring settings
  setUpdateInterval(intervalMs: number): void {
    this.updateInterval = Math.max(50, Math.min(1000, intervalMs)); // Between 50ms and 1000ms
  }

  setMaxReadings(count: number): void {
    this.maxReadings = Math.max(10, Math.min(1000, count)); // Between 10 and 1000 readings
  }

  // Get stored sessions
  async getStoredSessions(limit?: number) {
    return await sensorDataStorage.getRecentSessions(limit);
  }

  // Get session by ID
  async getSession(sessionId: string) {
    return await sensorDataStorage.getSession(sessionId);
  }

  // Get storage statistics
  async getStorageStats() {
    return await sensorDataStorage.getStorageStats();
  }

  // Export all sensor data
  async exportData(): Promise<string> {
    return await sensorDataStorage.exportData();
  }

  // Import sensor data
  async importData(filePath: string): Promise<void> {
    return await sensorDataStorage.importData(filePath);
  }

  // Clear all stored data
  async clearAllData(): Promise<void> {
    return await sensorDataStorage.clearAllData();
  }

  // Cleanup old sessions
  async cleanupOldData(maxSessions: number = 100): Promise<void> {
    return await sensorDataStorage.cleanupOldSessions(maxSessions);
  }

  // Acknowledge an alert
  async acknowledgeAlert(sessionId: string, alertId: string): Promise<void> {
    return await sensorDataStorage.acknowledgeAlert(sessionId, alertId);
  }

  // Sync unsynced data with backend
  async syncWithBackend(): Promise<{ success: boolean; synced: number; failed: number }> {
    try {
      const unsyncedSessions = await sensorDataStorage.getUnsyncedSessions();
      let synced = 0;
      let failed = 0;

      for (const session of unsyncedSessions) {
        try {
          // Prepare data for backend
          const syncData = {
            readings: session.readings,
            analysis: session.analysis[session.analysis.length - 1] || {
              isMoving: false,
              movementIntensity: 'low' as const,
              isPotentialFall: false,
              isShaking: false,
              activityType: 'unknown' as const
            },
            deviceInfo: session.metadata.deviceInfo,
            location: session.metadata.location
          };

          const result = await this.sendSensorData(
            syncData.readings,
            syncData.analysis
          );

          if (result.success) {
            await sensorDataStorage.markSessionSynced(session.sessionId);
            synced++;
          } else {
            failed++;
          }
        } catch (error) {
          console.error(`Failed to sync session ${session.sessionId}:`, error);
          failed++;
        }
      }

      return { success: true, synced, failed };
    } catch (error) {
      console.error('Error syncing with backend:', error);
      return { success: false, synced: 0, failed: 0 };
    }
  }
}

export const sensorService = new SensorService();