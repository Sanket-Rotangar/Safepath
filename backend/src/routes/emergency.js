const express = require('express');
const { body, validationResult, query } = require('express-validator');
const Emergency = require('../models/Emergency');
const User = require('../models/User');
const asyncHandler = require('../utils/asyncHandler');
const logger = require('../utils/logger');
const { protect } = require('../middleware/auth');
const aiService = require('../services/aiService');

const router = express.Router();

// @desc    Trigger emergency alert (SOS Flow)
// @route   POST /api/v1/emergency/trigger
// @access  Private
router.post('/trigger', protect, [
  body('type').isIn(['panic', 'medical', 'police', 'fire'])
    .withMessage('Invalid emergency type'),
  body('location.latitude').isFloat({ min: -90, max: 90 }).withMessage('Invalid latitude'),
  body('location.longitude').isFloat({ min: -180, max: 180 }).withMessage('Invalid longitude'),
  body('message').optional().isLength({ max: 500 }).withMessage('Message cannot exceed 500 characters')
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      errors: errors.array()
    });
  }

  const { type, location, message } = req.body;
  const { latitude, longitude } = location;

  // Create emergency with critical severity for SOS
  const emergency = await Emergency.create({
    user: req.user.id,
    type,
    severity: 'critical', // SOS emergencies are always critical
    location: {
      coordinates: [longitude, latitude]
    },
    description: message || 'Emergency alert triggered via SOS'
  });

  // Populate user data for notifications
  await emergency.populate('user', 'name phone emergencyContacts');

  // Auto-assign nearby responders
  const nearbyResponders = await User.find({
    role: 'responder',
    isActive: true,
    'location.coordinates': {
      $near: {
        $geometry: { type: 'Point', coordinates: [longitude, latitude] },
        $maxDistance: 10000 // 10km for critical emergencies
      }
    }
  }).limit(3); // Assign up to 3 responders

  // Add responders to emergency
  for (const responder of nearbyResponders) {
    emergency.responders.push({
      user: responder._id,
      assignedAt: new Date(),
      status: 'assigned'
    });
  }

  // Notify emergency contacts
  if (req.user.emergencyContacts && req.user.emergencyContacts.length > 0) {
    for (const contact of req.user.emergencyContacts) {
      if (contact.userId) {
        emergency.guardians.push({
          user: contact.userId,
          notifiedAt: new Date(),
          status: 'notified'
        });
      }
    }
  }

  await emergency.save();

  // Real-time notifications via Socket.IO
  if (req.io) {
    // Notify emergency contacts
    if (req.user.emergencyContacts && req.user.emergencyContacts.length > 0) {
      for (const contact of req.user.emergencyContacts) {
        if (contact.userId) {
          req.io.to(`user_${contact.userId}`).emit('emergency_alert', {
            emergencyId: emergency._id,
            user: {
              name: req.user.name,
              phone: req.user.phone
            },
            type,
            location: { latitude, longitude },
            severity: 'critical',
            message: message || 'Emergency alert triggered via SOS',
            timestamp: emergency.createdAt
          });
        }
      }
    }

    // Notify assigned responders
    for (const responder of nearbyResponders) {
      req.io.to(`user_${responder._id}`).emit('responder_alert', {
        emergencyId: emergency._id,
        type,
        location: { latitude, longitude },
        severity: 'critical',
        userInfo: {
          name: req.user.name,
          phone: req.user.phone
        },
        estimatedDistance: 'nearby',
        timestamp: new Date()
      });
    }
  }

  logger.info(`SOS Emergency created: ${emergency._id} by user ${req.user.email}`);

  res.status(201).json({
    success: true,
    message: 'Emergency alert triggered successfully',
    data: {
      id: emergency._id,
      _id: emergency._id,
      type: emergency.type,
      status: emergency.status,
      severity: emergency.severity,
      location: {
        latitude,
        longitude
      },
      assignedResponders: nearbyResponders.length,
      notifiedContacts: req.user.emergencyContacts ? req.user.emergencyContacts.length : 0,
      createdAt: emergency.createdAt
    }
  });
}));

// @desc    Create emergency alert
// @route   POST /api/v1/emergency
// @access  Private
router.post('/', protect, [
  body('type').isIn(['medical', 'accident', 'harassment', 'theft', 'assault', 'fire', 'natural_disaster', 'other', 'panic', 'police'])
    .withMessage('Invalid emergency type'),
  body('latitude').isFloat({ min: -90, max: 90 }).withMessage('Invalid latitude'),
  body('longitude').isFloat({ min: -180, max: 180 }).withMessage('Invalid longitude'),
  body('severity').optional().isIn(['low', 'medium', 'high', 'critical']),
  body('description').optional().isLength({ max: 500 }).withMessage('Description cannot exceed 500 characters')
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      errors: errors.array()
    });
  }

  const { type, latitude, longitude, severity, description, address, landmark } = req.body;

  // Create emergency
  const emergency = await Emergency.create({
    user: req.user.id,
    type,
    severity: severity || 'medium',
    location: {
      coordinates: [longitude, latitude],
      address,
      landmark
    },
    description
  });

  // Populate user data
  await emergency.populate('user', 'name phone emergencyContacts medicalInfo');

  // Notify emergency contacts and nearby responders via Socket.IO
  if (req.io) {
    // Notify user's emergency contacts
    if (req.user.emergencyContacts && req.user.emergencyContacts.length > 0) {
      req.io.emit('emergency_alert', {
        emergencyId: emergency._id,
        user: {
          name: req.user.name,
          phone: req.user.phone
        },
        type,
        location: { latitude, longitude, address },
        severity,
        timestamp: emergency.createdAt
      });
    }

    // Notify nearby responders (within 5km)
    const nearbyResponders = await User.find({
      role: 'responder',
      isActive: true,
      'location.coordinates': {
        $near: {
          $geometry: { type: 'Point', coordinates: [longitude, latitude] },
          $maxDistance: 5000 // 5km in meters
        }
      }
    });

    for (const responder of nearbyResponders) {
      req.io.to(`user_${responder._id}`).emit('responder_alert', {
        emergencyId: emergency._id,
        type,
        location: { latitude, longitude, address },
        severity,
        distance: 'nearby', // Calculate actual distance if needed
        userInfo: {
          name: req.user.name,
          medicalInfo: req.user.medicalInfo
        }
      });
    }
  }

  logger.info(`Emergency created: ${emergency._id} by user ${req.user.email}`);

  res.status(201).json({
    success: true,
    message: 'Emergency alert created successfully',
    data: { emergency }
  });
}));

// @desc    Get user's emergencies
// @route   GET /api/v1/emergency
// @access  Private
router.get('/', protect, [
  query('status').optional().isIn(['active', 'resolved', 'false_alarm', 'cancelled']),
  query('limit').optional().isInt({ min: 1, max: 100 }).toInt(),
  query('page').optional().isInt({ min: 1 }).toInt()
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      errors: errors.array()
    });
  }

  const { status, limit = 20, page = 1 } = req.query;
  const skip = (page - 1) * limit;

  const query = { user: req.user.id };
  if (status) query.status = status;

  const emergencies = await Emergency.find(query)
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit)
    .populate('guardians.user', 'name phone')
    .populate('responders.user', 'name phone role');

  const total = await Emergency.countDocuments(query);

  res.status(200).json({
    success: true,
    data: {
      emergencies,
      pagination: {
        current: page,
        pages: Math.ceil(total / limit),
        total
      }
    }
  });
}));

// @desc    Get emergency details
// @route   GET /api/v1/emergency/:id
// @access  Private
router.get('/:id', protect, asyncHandler(async (req, res) => {
  const emergency = await Emergency.findById(req.params.id)
    .populate('user', 'name phone emergencyContacts medicalInfo')
    .populate('guardians.user', 'name phone')
    .populate('responders.user', 'name phone role')
    .populate('resolvedBy', 'name role');

  if (!emergency) {
    return res.status(404).json({
      success: false,
      error: 'Emergency not found'
    });
  }

  // Check if user has access to this emergency
  const hasAccess = emergency.user._id.toString() === req.user.id ||
                   emergency.guardians.some(g => g.user._id.toString() === req.user.id) ||
                   emergency.responders.some(r => r.user._id.toString() === req.user.id) ||
                   req.user.role === 'admin';

  if (!hasAccess) {
    return res.status(403).json({
      success: false,
      error: 'Not authorized to access this emergency'
    });
  }

  res.status(200).json({
    success: true,
    data: { emergency }
  });
}));

// @desc    Update emergency status
// @route   PUT /api/v1/emergency/:id/status
// @access  Private
router.put('/:id/status', protect, [
  body('status').isIn(['active', 'resolved', 'false_alarm', 'cancelled'])
    .withMessage('Invalid status'),
  body('resolution').optional().isObject()
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      errors: errors.array()
    });
  }

  const { status, resolution } = req.body;

  const emergency = await Emergency.findById(req.params.id);

  if (!emergency) {
    return res.status(404).json({
      success: false,
      error: 'Emergency not found'
    });
  }

  // Check if user can update this emergency
  const canUpdate = emergency.user.toString() === req.user.id ||
                   emergency.responders.some(r => r.user.toString() === req.user.id) ||
                   req.user.role === 'admin';

  if (!canUpdate) {
    return res.status(403).json({
      success: false,
      error: 'Not authorized to update this emergency'
    });
  }

  // Update emergency
  emergency.status = status;
  
  if (status === 'resolved') {
    emergency.resolvedAt = new Date();
    emergency.resolvedBy = req.user.id;
    if (resolution) emergency.resolution = resolution;
  }

  // Add to timeline
  emergency.timeline.push({
    event: `Status changed to ${status}`,
    details: { changedBy: req.user.name, resolution }
  });

  await emergency.save();

  // Notify via Socket.IO
  if (req.io) {
    req.io.emit('emergency_updated', {
      emergencyId: emergency._id,
      status,
      updatedBy: req.user.name,
      timestamp: new Date()
    });
  }

  logger.info(`Emergency ${emergency._id} status updated to ${status} by ${req.user.email}`);

  res.status(200).json({
    success: true,
    message: 'Emergency status updated successfully',
    data: { emergency }
  });
}));

// @desc    Add media to emergency (AI analysis)
// @route   POST /api/v1/emergency/:id/media
// @access  Private
router.post('/:id/media', protect, [
  body('mediaType').isIn(['audio', 'video', 'image']).withMessage('Invalid media type'),
  body('mediaUrl').isURL().withMessage('Invalid media URL'),
  body('transcript').optional().isString()
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      errors: errors.array()
    });
  }

  const { mediaType, mediaUrl, transcript, imageDescription } = req.body;

  const emergency = await Emergency.findById(req.params.id);

  if (!emergency) {
    return res.status(404).json({
      success: false,
      error: 'Emergency not found'
    });
  }

  if (emergency.user.toString() !== req.user.id) {
    return res.status(403).json({
      success: false,
      error: 'Not authorized to add media to this emergency'
    });
  }

  // Add media to emergency
  emergency.mediaFiles.push({
    type: mediaUrl,
    fileType: mediaType
  });

  // Perform AI analysis
  try {
    const aiAnalysis = await aiService.analyzeEmergencyRecording(
      transcript,
      imageDescription,
      {
        location: emergency.location.address,
        time: new Date(),
        emergencyType: emergency.type
      }
    );

    emergency.aiAnalysis = aiAnalysis;

    // Update severity based on AI analysis
    if (aiAnalysis.threatLevel > 0.8) {
      emergency.severity = 'critical';
    } else if (aiAnalysis.threatLevel > 0.6) {
      emergency.severity = 'high';
    }

    // Add to timeline
    emergency.timeline.push({
      event: 'AI Analysis Completed',
      details: {
        threatLevel: aiAnalysis.threatLevel,
        confidence: aiAnalysis.confidence,
        emergencyType: aiAnalysis.emergencyType
      }
    });

    logger.info(`AI analysis completed for emergency ${emergency._id}: threat level ${aiAnalysis.threatLevel}`);

  } catch (error) {
    logger.error('Error performing AI analysis:', error);
  }

  await emergency.save();

  res.status(200).json({
    success: true,
    message: 'Media added and analyzed successfully',
    data: {
      emergency,
      aiAnalysis: emergency.aiAnalysis
    }
  });
}));

// @desc    Assign responder to emergency
// @route   POST /api/v1/emergency/:id/assign
// @access  Private (Responders/Admin only)
router.post('/:id/assign', protect, asyncHandler(async (req, res) => {
  if (req.user.role !== 'responder' && req.user.role !== 'admin') {
    return res.status(403).json({
      success: false,
      error: 'Only responders can assign themselves to emergencies'
    });
  }

  const emergency = await Emergency.findById(req.params.id);

  if (!emergency) {
    return res.status(404).json({
      success: false,
      error: 'Emergency not found'
    });
  }

  if (emergency.status !== 'active') {
    return res.status(400).json({
      success: false,
      error: 'Cannot assign to inactive emergency'
    });
  }

  // Check if already assigned
  const alreadyAssigned = emergency.responders.some(r => r.user.toString() === req.user.id);

  if (alreadyAssigned) {
    return res.status(400).json({
      success: false,
      error: 'Already assigned to this emergency'
    });
  }

  // Add responder
  emergency.responders.push({
    user: req.user.id,
    assignedAt: new Date(),
    status: 'assigned'
  });

  // Add to timeline
  emergency.timeline.push({
    event: 'Responder Assigned',
    details: { responder: req.user.name }
  });

  await emergency.save();

  // Notify via Socket.IO
  if (req.io) {
    req.io.emit('responder_assigned', {
      emergencyId: emergency._id,
      responder: {
        name: req.user.name,
        phone: req.user.phone
      },
      timestamp: new Date()
    });
  }

  logger.info(`Responder ${req.user.email} assigned to emergency ${emergency._id}`);

  res.status(200).json({
    success: true,
    message: 'Successfully assigned to emergency',
    data: { emergency }
  });
}));

module.exports = router;
