# Sensor Feature Setup Guide

## Overview
The sensor monitoring feature uses accelerometer and gyroscope to detect:
- **Fall Detection**: Automatically detects potential falls
- **Movement Analysis**: Tracks activity patterns
- **Panic Detection**: Identifies unusual movements
- **Activity Monitoring**: Provides safety insights

## Installation Steps

### 1. Install Dependencies
```bash
cd frontend
npm install expo-sensors
```

### 2. Permissions Setup
Updated in app.json:
- iOS: `NSMotionUsageDescription`
- Android: `android.permission.BODY_SENSORS`

### 3. Usage
1. Go to "Sensor" tab
2. Tap "Start Sensor Monitoring"
3. Configure detection settings

### 4. Features
- Real-time sensor readings
- Activity classification
- Alert system for falls/panic
- Backend integration for analysis

### 5. API Endpoints
- `POST /api/v1/sensors/data` - Submit readings
- `GET /api/v1/sensors/analysis` - Get analysis
- `GET /api/v1/sensors/alerts` - Retrieve alerts

### 6. Integration with SOS
- Auto-trigger SOS on high-risk events
- Provides context for emergency responders
- Location and movement data for better response