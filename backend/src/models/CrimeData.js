const mongoose = require('mongoose');

const crimeDataSchema = new mongoose.Schema({
  location: {
    coordinates: {
      type: [Number], // [longitude, latitude]
      required: true
    },
    district: String,
    area: String,
    landmark: String
  },
  crimeType: {
    type: String,
    enum: [
      'murder', 'attempt_to_murder', 'rape', 'dacoity', 'robbery', 
      'burglary_day', 'burglary_night', 'theft', 'chain_snatching',
      'house_theft', 'servant_theft', 'riots', 'hurt', 'molestation',
      'cyber_crime', 'harassment', 'domestic_violence', 'fraud'
    ],
    required: true
  },
  crimeCount: {
    type: Number,
    default: 1
  },
  severity: {
    type: String,
    enum: ['low', 'medium', 'high', 'very_high'],
    default: 'medium'
  },
  timeOfDay: {
    type: String,
    enum: ['morning', 'afternoon', 'evening', 'night'],
    required: true
  },
  dayOfWeek: {
    type: String,
    enum: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']
  },
  lightingScore: {
    type: Number,
    min: 0,
    max: 10,
    default: 5
  },
  crowdDensity: {
    type: String,
    enum: ['very_low', 'low', 'medium', 'high', 'very_high'],
    default: 'medium'
  },
  historicalIncidents: {
    type: Number,
    default: 0
  },
  reportedDate: {
    type: Date,
    default: Date.now
  },
  detectedDate: Date,
  isVerified: {
    type: Boolean,
    default: false
  },
  verificationScore: {
    type: Number,
    min: 0,
    max: 1,
    default: 0.5
  },
  source: {
    type: String,
    enum: ['official', 'user_report', 'ml_prediction', 'historical_data'],
    default: 'historical_data'
  },
  additionalData: {
    weatherCondition: String,
    visibility: String,
    policePatrolFrequency: Number,
    cctvCoverage: Boolean,
    proximityToPoliceStation: Number, // in kilometers
    proximityToHospital: Number, // in kilometers
    publicTransportAvailable: Boolean
  }
}, {
  timestamps: true
});

// Index for geospatial queries
crimeDataSchema.index({ "location.coordinates": "2dsphere" });
crimeDataSchema.index({ crimeType: 1, reportedDate: -1 });
crimeDataSchema.index({ severity: 1, lightingScore: 1 });

// Calculate risk score
crimeDataSchema.methods.calculateRiskScore = function() {
  let riskScore = 0;
  
  // Base score from crime count and severity
  const severityMultiplier = {
    'low': 1,
    'medium': 1.5,
    'high': 2,
    'very_high': 3
  };
  
  riskScore += this.crimeCount * (severityMultiplier[this.severity] || 1.5);
  
  // Lighting impact (lower lighting = higher risk)
  riskScore += (10 - this.lightingScore) * 0.5;
  
  // Historical incidents impact
  riskScore += this.historicalIncidents * 0.3;
  
  // Time of day impact
  const timeRiskMultiplier = {
    'morning': 0.8,
    'afternoon': 0.9,
    'evening': 1.2,
    'night': 1.5
  };
  
  riskScore *= (timeRiskMultiplier[this.timeOfDay] || 1);
  
  // Normalize to 0-100 scale
  return Math.min(Math.round(riskScore), 100);
};

module.exports = mongoose.model('CrimeData', crimeDataSchema);
