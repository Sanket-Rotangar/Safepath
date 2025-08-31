const mongoose = require('mongoose');

const emergencySchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.ObjectId,
    ref: 'User',
    required: true
  },
  type: {
    type: String,
    enum: ['medical', 'accident', 'harassment', 'theft', 'assault', 'fire', 'natural_disaster', 'other'],
    required: true
  },
  severity: {
    type: String,
    enum: ['low', 'medium', 'high', 'critical'],
    default: 'medium'
  },
  status: {
    type: String,
    enum: ['active', 'resolved', 'false_alarm', 'cancelled'],
    default: 'active'
  },
  location: {
    coordinates: {
      type: [Number], // [longitude, latitude]
      required: true
    },
    address: String,
    landmark: String
  },
  description: {
    type: String,
    maxlength: [500, 'Description cannot exceed 500 characters']
  },
  mediaFiles: [{
    type: String, // URLs to uploaded files
    fileType: {
      type: String,
      enum: ['image', 'video', 'audio']
    }
  }],
  aiAnalysis: {
    threatLevel: {
      type: Number,
      min: 0,
      max: 1
    },
    confidence: {
      type: Number,
      min: 0,
      max: 1
    },
    keyWords: [String],
    audioTranscript: String,
    imageAnalysis: String
  },
  guardians: [{
    user: {
      type: mongoose.Schema.ObjectId,
      ref: 'User'
    },
    notifiedAt: {
      type: Date,
      default: Date.now
    },
    acknowledgedAt: Date,
    status: {
      type: String,
      enum: ['notified', 'acknowledged', 'responding', 'arrived'],
      default: 'notified'
    }
  }],
  responders: [{
    user: {
      type: mongoose.Schema.ObjectId,
      ref: 'User'
    },
    assignedAt: {
      type: Date,
      default: Date.now
    },
    estimatedArrival: Date,
    status: {
      type: String,
      enum: ['assigned', 'en_route', 'arrived', 'completed'],
      default: 'assigned'
    }
  }],
  timeline: [{
    event: String,
    timestamp: {
      type: Date,
      default: Date.now
    },
    details: mongoose.Schema.Types.Mixed
  }],
  resolvedAt: Date,
  resolvedBy: {
    type: mongoose.Schema.ObjectId,
    ref: 'User'
  },
  resolution: {
    outcome: {
      type: String,
      enum: ['helped', 'false_alarm', 'no_response_needed', 'escalated_to_authorities']
    },
    details: String,
    rating: {
      type: Number,
      min: 1,
      max: 5
    }
  }
}, {
  timestamps: true
});

// Index for geospatial queries
emergencySchema.index({ "location.coordinates": "2dsphere" });
emergencySchema.index({ user: 1, status: 1 });
emergencySchema.index({ createdAt: -1 });

// Add to timeline before saving
emergencySchema.pre('save', function(next) {
  if (this.isNew) {
    this.timeline.push({
      event: 'Emergency Created',
      details: {
        type: this.type,
        severity: this.severity
      }
    });
  }
  next();
});

module.exports = mongoose.model('Emergency', emergencySchema);
