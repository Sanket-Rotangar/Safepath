const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Name is required'],
    trim: true,
    maxlength: [50, 'Name cannot exceed 50 characters']
  },
  email: {
    type: String,
    required: [true, 'Email is required'],
    unique: true,
    lowercase: true,
    match: [
      /^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/,
      'Please provide a valid email'
    ]
  },
  phone: {
    type: String,
    required: [true, 'Phone number is required'],
    unique: true,
    match: [/^\+?[1-9]\d{1,14}$/, 'Please provide a valid phone number']
  },
  password: {
    type: String,
    required: [true, 'Password is required'],
    minlength: [8, 'Password must be at least 8 characters'],
    select: false
  },
  profilePicture: {
    type: String,
    default: null
  },
  emergencyContacts: [{
    name: String,
    phone: String,
    relationship: String,
    priority: {
      type: Number,
      default: 1
    }
  }],
  medicalInfo: {
    bloodGroup: String,
    allergies: [String],
    medications: [String],
    medicalConditions: [String],
    emergencyMedicalInfo: String
  },
  preferences: {
    routeType: {
      type: String,
      enum: ['safest', 'fastest', 'balanced'],
      default: 'balanced'
    },
    notifications: {
      push: { type: Boolean, default: true },
      sms: { type: Boolean, default: true },
      email: { type: Boolean, default: false }
    },
    privacy: {
      shareLocation: { type: Boolean, default: true },
      anonymousReporting: { type: Boolean, default: false }
    }
  },
  location: {
    coordinates: {
      type: [Number], // [longitude, latitude]
    },
    address: String,
    lastUpdated: {
      type: Date,
      default: Date.now
    }
  },
  deviceTokens: [String], // For push notifications
  isActive: {
    type: Boolean,
    default: true
  },
  isVerified: {
    type: Boolean,
    default: false
  },
  role: {
    type: String,
    enum: ['user', 'responder', 'admin'],
    default: 'user'
  },
  safetyScore: {
    type: Number,
    default: 100,
    min: 0,
    max: 100
  },
  totalTrips: {
    type: Number,
    default: 0
  },
  safeTrips: {
    type: Number,
    default: 0
  }
}, {
  timestamps: true
});

// Index for geospatial queries
userSchema.index({ "location.coordinates": "2dsphere" });

// Hash password before saving
userSchema.pre('save', async function(next) {
  if (!this.isModified('password')) return next();
  
  const salt = await bcrypt.genSalt(parseInt(process.env.BCRYPT_SALT_ROUNDS) || 12);
  this.password = await bcrypt.hash(this.password, salt);
  next();
});

// Compare password method
userSchema.methods.comparePassword = async function(candidatePassword) {
  return await bcrypt.compare(candidatePassword, this.password);
};

// Generate JWT token
userSchema.methods.getSignedJwtToken = function() {
  return jwt.sign(
    { id: this._id },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRE }
  );
};

// Update location method
userSchema.methods.updateLocation = function(longitude, latitude, address) {
  this.location.coordinates = [longitude, latitude];
  this.location.address = address;
  this.location.lastUpdated = new Date();
  return this.save();
};

module.exports = mongoose.model('User', userSchema);
