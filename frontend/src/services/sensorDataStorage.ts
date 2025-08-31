import * as FileSystem from 'expo-file-system';
import { SensorReading, SensorAnalysis } from './sensorService';

export interface StoredSensorData {
  id: string;
  userId?: string;
  sessionId: string;
  startTime: number;
  endTime?: number;
  readings: SensorReading[];
  analysis: SensorAnalysis[];
  metadata: {
    deviceInfo: {
      model?: string;
      os?: string;
      appVersion?: string;
    };
    location?: {
      latitude: number;
      longitude: number;
      accuracy?: number;
    };
    batteryLevel?: number;
    networkStatus?: 'online' | 'offline';
  };
  alerts: {
    id: string;
    type: 'fall_detected' | 'panic_movement' | 'unusual_activity' | 'device_drop';
    timestamp: number;
    confidence: number;
    acknowledged: boolean;
    emergencyTriggered: boolean;
  }[];
  status: 'active' | 'completed' | 'interrupted';
  syncStatus: 'pending' | 'synced' | 'failed';
  createdAt: number;
  updatedAt: number;
}

export interface SensorDataFile {
  version: string;
  createdAt: number;
  updatedAt: number;
  totalSessions: number;
  totalReadings: number;
  sessions: StoredSensorData[];
  metadata: {
    deviceId: string;
    lastSync: number;
    fileSize: number;
  };
}

export class SensorDataStorage {
  private static instance: SensorDataStorage;
  private readonly fileName = 'sensor_data.json';
  private readonly filePath: string;
  private dataCache: SensorDataFile | null = null;
  private writeQueue: Promise<void> = Promise.resolve();
  
  private constructor() {
    this.filePath = `${FileSystem.documentDirectory}${this.fileName}`;
  }

  static getInstance(): SensorDataStorage {
    if (!SensorDataStorage.instance) {
      SensorDataStorage.instance = new SensorDataStorage();
    }
    return SensorDataStorage.instance;
  }

  // Initialize or load existing data file
  async initialize(): Promise<void> {
    try {
      const fileExists = await FileSystem.getInfoAsync(this.filePath);
      
      if (fileExists.exists) {
        await this.loadDataFile();
      } else {
        await this.createDataFile();
      }
    } catch (error) {
      console.error('Error initializing sensor data storage:', error);
      await this.createDataFile();
    }
  }

  // Create new data file
  private async createDataFile(): Promise<void> {
    const newDataFile: SensorDataFile = {
      version: '1.0.0',
      createdAt: Date.now(),
      updatedAt: Date.now(),
      totalSessions: 0,
      totalReadings: 0,
      sessions: [],
      metadata: {
        deviceId: await this.generateDeviceId(),
        lastSync: 0,
        fileSize: 0
      }
    };

    await this.writeDataFile(newDataFile);
    this.dataCache = newDataFile;
  }

  // Load existing data file
  private async loadDataFile(): Promise<void> {
    try {
      const fileContent = await FileSystem.readAsStringAsync(this.filePath);
      this.dataCache = JSON.parse(fileContent);
      
      // Validate and migrate if needed
      if (!this.dataCache?.version) {
        await this.migrateDataFile();
      }
    } catch (error) {
      console.error('Error loading data file:', error);
      await this.createDataFile();
    }
  }

  // Write data file to storage
  private async writeDataFile(data: SensorDataFile): Promise<void> {
    this.writeQueue = this.writeQueue.then(async () => {
      try {
        data.updatedAt = Date.now();
        data.metadata.fileSize = JSON.stringify(data).length;
        
        await FileSystem.writeAsStringAsync(this.filePath, JSON.stringify(data));
        this.dataCache = data;
      } catch (error) {
        console.error('Error writing data file:', error);
        throw error;
      }
    });
    
    return this.writeQueue;
  }

  // Generate unique device ID
  private async generateDeviceId(): Promise<string> {
    return `device_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  // Migrate old data format if needed
  private async migrateDataFile(): Promise<void> {
    if (!this.dataCache) return;
    
    // Add migration logic here for future versions
    this.dataCache.version = '1.0.0';
    await this.writeDataFile(this.dataCache);
  }

  // Start new sensor session
  async startSession(userId?: string): Promise<string> {
    await this.initialize();
    
    const sessionId = `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    
    const newSession: StoredSensorData = {
      id: sessionId,
      userId,
      sessionId,
      startTime: Date.now(),
      readings: [],
      analysis: [],
      metadata: {
        deviceInfo: await this.getDeviceInfo(),
        batteryLevel: await this.getBatteryLevel(),
        networkStatus: 'online' // Will be updated based on actual status
      },
      alerts: [],
      status: 'active',
      syncStatus: 'pending',
      createdAt: Date.now(),
      updatedAt: Date.now()
    };

    if (this.dataCache) {
      this.dataCache.sessions.push(newSession);
      this.dataCache.totalSessions++;
      await this.writeDataFile(this.dataCache);
    }

    return sessionId;
  }

  // Add readings to current session
  async addReadings(sessionId: string, readings: SensorReading[], analysis?: SensorAnalysis): Promise<void> {
    await this.initialize();
    
    if (!this.dataCache) return;

    const session = this.dataCache.sessions.find(s => s.sessionId === sessionId);
    if (!session) {
      console.error('Session not found:', sessionId);
      return;
    }

    // Add readings
    session.readings.push(...readings);
    session.updatedAt = Date.now();
    
    // Add analysis if provided
    if (analysis) {
      session.analysis.push(analysis);
      
      // Check for alerts
      await this.checkForAlerts(session, analysis);
    }

    // Update totals
    this.dataCache.totalReadings += readings.length;
    
    // Limit session size to prevent memory issues
    if (session.readings.length > 1000) {
      session.readings = session.readings.slice(-1000);
    }

    await this.writeDataFile(this.dataCache);
  }

  // Check for alerts and add to session
  private async checkForAlerts(session: StoredSensorData, analysis: SensorAnalysis): Promise<void> {
    const alerts: typeof session.alerts = [];

    if (analysis.isPotentialFall) {
      alerts.push({
        id: `alert_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
        type: 'fall_detected',
        timestamp: Date.now(),
        confidence: 0.8,
        acknowledged: false,
        emergencyTriggered: false
      });
    }

    if (analysis.isShaking && analysis.movementIntensity === 'high') {
      alerts.push({
        id: `alert_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
        type: 'panic_movement',
        timestamp: Date.now(),
        confidence: 0.7,
        acknowledged: false,
        emergencyTriggered: false
      });
    }

    if (alerts.length > 0) {
      session.alerts.push(...alerts);
    }
  }

  // End current session
  async endSession(sessionId: string): Promise<void> {
    await this.initialize();
    
    if (!this.dataCache) return;

    const session = this.dataCache.sessions.find(s => s.sessionId === sessionId);
    if (session) {
      session.endTime = Date.now();
      session.status = 'completed';
      session.updatedAt = Date.now();
      
      await this.writeDataFile(this.dataCache);
    }
  }

  // Get all sessions
  async getAllSessions(): Promise<StoredSensorData[]> {
    await this.initialize();
    return this.dataCache?.sessions || [];
  }

  // Get recent sessions
  async getRecentSessions(limit: number = 10): Promise<StoredSensorData[]> {
    const sessions = await this.getAllSessions();
    return sessions
      .sort((a, b) => b.startTime - a.startTime)
      .slice(0, limit);
  }

  // Get session by ID
  async getSession(sessionId: string): Promise<StoredSensorData | null> {
    const sessions = await this.getAllSessions();
    return sessions.find(s => s.sessionId === sessionId) || null;
  }

  // Get unsynced sessions
  async getUnsyncedSessions(): Promise<StoredSensorData[]> {
    const sessions = await this.getAllSessions();
    return sessions.filter(s => s.syncStatus === 'pending' || s.syncStatus === 'failed');
  }

  // Mark session as synced
  async markSessionSynced(sessionId: string): Promise<void> {
    await this.initialize();
    
    if (!this.dataCache) return;

    const session = this.dataCache.sessions.find(s => s.sessionId === sessionId);
    if (session) {
      session.syncStatus = 'synced';
      session.updatedAt = Date.now();
      this.dataCache.metadata.lastSync = Date.now();
      
      await this.writeDataFile(this.dataCache);
    }
  }

  // Acknowledge alert
  async acknowledgeAlert(sessionId: string, alertId: string): Promise<void> {
    await this.initialize();
    
    if (!this.dataCache) return;

    const session = this.dataCache.sessions.find(s => s.sessionId === sessionId);
    if (session) {
      const alert = session.alerts.find(a => a.id === alertId);
      if (alert) {
        alert.acknowledged = true;
        session.updatedAt = Date.now();
        await this.writeDataFile(this.dataCache);
      }
    }
  }

  // Get storage statistics
  async getStorageStats(): Promise<{
    totalSessions: number;
    totalReadings: number;
    fileSize: number;
    lastSync: number;
    activeSessions: number;
    unacknowledgedAlerts: number;
  }> {
    await this.initialize();
    
    if (!this.dataCache) {
      return {
        totalSessions: 0,
        totalReadings: 0,
        fileSize: 0,
        lastSync: 0,
        activeSessions: 0,
        unacknowledgedAlerts: 0
      };
    }

    const activeSessions = this.dataCache.sessions.filter(s => s.status === 'active').length;
    const unacknowledgedAlerts = this.dataCache.sessions.reduce((count, session) => {
      return count + session.alerts.filter(alert => !alert.acknowledged).length;
    }, 0);

    return {
      totalSessions: this.dataCache.totalSessions,
      totalReadings: this.dataCache.totalReadings,
      fileSize: this.dataCache.metadata.fileSize,
      lastSync: this.dataCache.metadata.lastSync,
      activeSessions,
      unacknowledgedAlerts
    };
  }

  // Export data to external file
  async exportData(): Promise<string> {
    await this.initialize();
    
    const exportData = {
      exportedAt: Date.now(),
      version: this.dataCache?.version || '1.0.0',
      data: this.dataCache
    };

    const exportPath = `${FileSystem.documentDirectory}sensor_export_${Date.now()}.json`;
    await FileSystem.writeAsStringAsync(exportPath, JSON.stringify(exportData, null, 2));
    
    return exportPath;
  }

  // Import data from external file
  async importData(filePath: string): Promise<void> {
    try {
      const fileContent = await FileSystem.readAsStringAsync(filePath);
      const importData = JSON.parse(fileContent);
      
      if (importData.data && importData.data.sessions) {
        await this.initialize();
        
        if (this.dataCache) {
          // Merge sessions, avoiding duplicates
          const existingIds = new Set(this.dataCache.sessions.map(s => s.sessionId));
          const newSessions = importData.data.sessions.filter((s: StoredSensorData) => 
            !existingIds.has(s.sessionId)
          );
          
          this.dataCache.sessions.push(...newSessions);
          this.dataCache.totalSessions += newSessions.length;
          this.dataCache.totalReadings += newSessions.reduce((sum: number, session: StoredSensorData) => 
            sum + session.readings.length, 0
          );
          
          await this.writeDataFile(this.dataCache);
        }
      }
    } catch (error) {
      console.error('Error importing data:', error);
      throw error;
    }
  }

  // Clear all data
  async clearAllData(): Promise<void> {
    try {
      await FileSystem.deleteAsync(this.filePath);
      this.dataCache = null;
      await this.initialize();
    } catch (error) {
      console.error('Error clearing data:', error);
      throw error;
    }
  }

  // Clean up old sessions (keep only recent ones)
  async cleanupOldSessions(maxSessions: number = 100): Promise<void> {
    await this.initialize();
    
    if (!this.dataCache || this.dataCache.sessions.length <= maxSessions) return;

    // Sort by creation time and keep most recent
    this.dataCache.sessions.sort((a, b) => b.startTime - a.startTime);
    const removedSessions = this.dataCache.sessions.splice(maxSessions);
    
    // Update totals
    const removedReadings = removedSessions.reduce((sum, session) => sum + session.readings.length, 0);
    this.dataCache.totalSessions = this.dataCache.sessions.length;
    this.dataCache.totalReadings -= removedReadings;
    
    await this.writeDataFile(this.dataCache);
  }

  // Get device info
  private async getDeviceInfo(): Promise<{ model?: string; os?: string; appVersion?: string }> {
    // This would be implemented with actual device info APIs
    return {
      model: 'Unknown',
      os: 'Unknown',
      appVersion: '1.0.0'
    };
  }

  // Get battery level
  private async getBatteryLevel(): Promise<number> {
    // This would be implemented with actual battery API
    return 100;
  }
}

// Export singleton instance
export const sensorDataStorage = SensorDataStorage.getInstance();