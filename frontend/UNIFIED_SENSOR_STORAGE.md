# Unified Sensor Readings Storage System

## Overview

The unified sensor storage system consolidates all accelerometer and gyroscope readings into a single, well-structured file for efficient data management, analysis, and synchronization.

## File Structure

### Main Storage File: `sensor_data.json`

```json
{
  "version": "1.0.0",
  "createdAt": 1756607000000,
  "updatedAt": 1756607500000,
  "totalSessions": 25,
  "totalReadings": 15000,
  "sessions": [...],
  "metadata": {
    "deviceId": "device_1756607000000_abc123",
    "lastSync": 1756607400000,
    "fileSize": 2048000
  }
}
```

### Session Structure

Each monitoring session contains:
- **Identification**: Unique session ID and user association
- **Readings**: Raw accelerometer and gyroscope data
- **Analysis**: Processed movement patterns and classifications
- **Alerts**: Detected fall/panic events with confidence scores
- **Metadata**: Device info, location, battery status

## Key Features

### 1. **Unified Storage** (`SensorDataStorage`)
- Single JSON file for all sensor data
- Automatic file management and versioning
- Efficient read/write operations with queuing
- Memory-optimized caching system

### 2. **Session Management**
```typescript
// Start new session
const sessionId = await sensorDataStorage.startSession(userId);

// Add readings to session
await sensorDataStorage.addReadings(sessionId, readings, analysis);

// End session
await sensorDataStorage.endSession(sessionId);
```

### 3. **Data Persistence**
- Automatic saving every 10 readings
- Session-based organization
- Configurable storage limits
- Background sync with backend

### 4. **Export/Import System**
```typescript
// Export all data
const exportPath = await sensorService.exportData();

// Import from file
await sensorService.importData(filePath);
```

## Storage Management

### Data Organization
```
sensor_data.json
├── Session 1 (Active monitoring)
│   ├── 1000 readings
│   ├── 50 analysis results
│   ├── 3 alerts (2 acknowledged)
│   └── Device/location metadata
├── Session 2 (Completed)
├── Session 3 (Interrupted)
└── ...
```

### Automatic Cleanup
- **Size Limits**: Max 1000 readings per session
- **Session Limits**: Configurable max sessions (default: 100)
- **Auto-cleanup**: Remove oldest sessions when limit exceeded
- **File Size Monitoring**: Track storage usage

### Sync Status Tracking
- `pending`: Not yet synced to backend
- `synced`: Successfully uploaded
- `failed`: Sync attempt failed

## UI Components

### 1. **SensorMonitor** (Updated)
- Integrated with unified storage
- Real-time data saving
- Session management
- Local data persistence

### 2. **SensorDataManager** (New)
- Storage statistics dashboard
- Export/import functionality  
- Session browser and details
- Data cleanup tools
- Sync management

## API Integration

### Backend Synchronization
```typescript
// Sync all unsynced sessions
const result = await sensorService.syncWithBackend();
// Returns: { success: true, synced: 15, failed: 2 }
```

### Data Flow
```
[Device Sensors] → [Local Storage] → [Analysis] → [Backend API]
       ↓              ↓               ↓            ↓
   [Raw Data] → [Unified File] → [Alerts] → [Emergency Response]
```

## Storage Statistics

The system provides comprehensive statistics:
- **Total Sessions**: Number of monitoring sessions
- **Total Readings**: Cumulative sensor data points
- **File Size**: Storage space usage
- **Active Sessions**: Currently running monitors
- **Unacknowledged Alerts**: Pending user attention
- **Last Sync**: Backend synchronization timestamp

## Benefits

### 1. **Centralized Management**
- Single source of truth for all sensor data
- Consistent data format and structure
- Unified access patterns

### 2. **Performance Optimization**
- Efficient file I/O with write queuing
- Memory-conscious data handling
- Configurable storage limits

### 3. **Data Integrity**
- Atomic file operations
- Version control and migration support
- Backup and restore capabilities

### 4. **User Experience**
- Comprehensive data management UI
- Export for analysis or backup
- Import for data migration
- Visual statistics and insights

## File Locations

- **Main Storage**: `${DocumentDirectory}/sensor_data.json`
- **Exports**: `${DocumentDirectory}/sensor_export_${timestamp}.json`
- **Cache**: In-memory for active session

## Migration and Versioning

The system supports data format migration:
```typescript
// Automatic migration on version mismatch
private async migrateDataFile(): Promise<void> {
  // Handle format changes between versions
  // Preserve existing data integrity
}
```

## Error Handling

- **File Corruption**: Automatic recreation with empty structure
- **Write Failures**: Retry with exponential backoff
- **Storage Full**: Automatic cleanup of oldest data
- **Sync Failures**: Mark sessions for retry

This unified storage system provides a robust, scalable foundation for sensor data management while maintaining simplicity and performance.