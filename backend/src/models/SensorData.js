const mongoose = require('mongoose');

const sensorReadingSchema = new mongoose.Schema({
  timestamp: {
    type: Date,
    required: true
  },
  accelerometer: {
    x: {
      type: Number,
      required: true
    },
    y: {
      type: Number,
      required: true
    },
    z: {
      type: Number,
      required: true
    }
  },
  gyroscope: {
    x: {
      type: Number,
      required: true
    },
    y: {
      type: Number,
      required: true
    },
    z: {
      type: Number,
      required: true
    }
  }
});

const sensorDataSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.ObjectId,
    ref: 'User',
    required: true
  },
  readings: [sensorReadingSchema],
  analysis: {
    isMoving: {
      type: Boolean,
      default: false
    },
    movementIntensity: {
      type: String,
      enum: ['low', 'medium', 'high'],
      default: 'low'
    },
    isPotentialFall: {
      type: Boolean,
      default: false
    },
    isShaking: {
      type: Boolean,
      default: false
    },
    activityType: {
      type: String,
      enum: ['stationary', 'walking', 'running', 'vehicle', 'unknown'],
      default: 'unknown'
    },
    confidence: {
      type: Number,
      min: 0,
      max: 1,
      default: 0
    }
  },
  deviceInfo: {
    timestamp: {
      type: Date,
      default: Date.now
    },
    readingCount: {
      type: Number,
      default: 0
    },
    deviceModel: String,
    osVersion: String,
    appVersion: String
  },
  location: {
    coordinates: {
      type: [Number], // [longitude, latitude]
    },
    address: String,
    accuracy: Number
  },
  alerts: [{
    type: {
      type: String,
      enum: ['fall_detected', 'panic_movement', 'unusual_activity', 'device_drop'],
      required: true
    },
    confidence: {
      type: Number,
      min: 0,
      max: 1,
      default: 0
    },
    timestamp: {
      type: Date,
      default: Date.now
    },
    acknowledged: {
      type: Boolean,
      default: false
    },
    emergencyTriggered: {
      type: Boolean,
      default: false
    }
  }],
  processed: {
    type: Boolean,
    default: false
  },
  mlAnalysis: {
    riskScore: {
      type: Number,
      min: 0,
      max: 1,
      default: 0
    },
    anomalyDetected: {
      type: Boolean,
      default: false
    },
    predictedActivity: String,
    confidence: {
      type: Number,
      min: 0,
      max: 1,
      default: 0
    }
  }
}, {
  timestamps: true
});

// Indexes for efficient querying
sensorDataSchema.index({ user: 1, createdAt: -1 });
sensorDataSchema.index({ 'analysis.isPotentialFall': 1 });
sensorDataSchema.index({ 'analysis.activityType': 1 });
sensorDataSchema.index({ 'location.coordinates': '2dsphere' });
sensorDataSchema.index({ processed: 1 });

// Pre-save middleware to analyze sensor data
sensorDataSchema.pre('save', async function(next) {
  if (this.isNew && this.readings && this.readings.length > 0) {
    // Auto-detect potential alerts
    const analysis = this.analysis;
    
    // Fall detection alert
    if (analysis.isPotentialFall && analysis.confidence > 0.7) {
      this.alerts.push({
        type: 'fall_detected',
        confidence: analysis.confidence || 0.8,
        timestamp: new Date()
      });
    }
    
    // Unusual high movement alert
    if (analysis.movementIntensity === 'high' && analysis.isShaking) {
      this.alerts.push({
        type: 'panic_movement',
        confidence: 0.6,
        timestamp: new Date()
      });
    }
    
    // Device drop detection (sudden stop after movement)
    if (analysis.activityType === 'stationary' && this.readings.length > 5) {
      const lastReading = this.readings[this.readings.length - 1];
      const accelMagnitude = Math.sqrt(
        lastReading.accelerometer.x ** 2 + 
        lastReading.accelerometer.y ** 2 + 
        lastReading.accelerometer.z ** 2
      );
      
      if (accelMagnitude < 0.5) { // Very low acceleration might indicate device drop
        this.alerts.push({
          type: 'device_drop',
          confidence: 0.4,
          timestamp: new Date()
        });
      }
    }
  }
  
  next();
});

// Instance methods
sensorDataSchema.methods.getLatestReading = function() {
  if (this.readings && this.readings.length > 0) {
    return this.readings[this.readings.length - 1];
  }
  return null;
};

sensorDataSchema.methods.hasHighRiskAlert = function() {
  return this.alerts.some(alert => 
    ['fall_detected', 'panic_movement'].includes(alert.type) && 
    alert.confidence > 0.7 && 
    !alert.acknowledged
  );
};

sensorDataSchema.methods.getMovementSummary = function() {
  if (!this.readings || this.readings.length === 0) {
    return { totalMovement: 0, averageIntensity: 0, duration: 0 };
  }
  
  let totalMovement = 0;
  
  for (const reading of this.readings) {
    const accelMagnitude = Math.sqrt(
      reading.accelerometer.x ** 2 + 
      reading.accelerometer.y ** 2 + 
      reading.accelerometer.z ** 2
    );
    totalMovement += accelMagnitude;
  }
  
  const averageIntensity = totalMovement / this.readings.length;
  const duration = this.readings.length * 100; // Assuming 100ms intervals
  
  return {
    totalMovement,
    averageIntensity,
    duration
  };
};

// Static methods
sensorDataSchema.statics.getRecentActivity = function(userId, hours = 24) {
  const since = new Date();
  since.setHours(since.getHours() - hours);
  
  return this.find({
    user: userId,
    createdAt: { $gte: since }
  }).sort({ createdAt: -1 });
};

sensorDataSchema.statics.getUnprocessedData = function() {
  return this.find({ processed: false }).populate('user', 'name email phone');
};

sensorDataSchema.statics.getFallAlerts = function(userId) {
  return this.find({
    user: userId,
    'alerts.type': 'fall_detected',
    'alerts.acknowledged': false
  }).sort({ createdAt: -1 });
};

module.exports = mongoose.model('SensorData', sensorDataSchema);