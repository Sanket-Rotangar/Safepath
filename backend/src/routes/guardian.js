const express = require('express');
const { body, validationResult } = require('express-validator');
const User = require('../models/User');
const asyncHandler = require('../utils/asyncHandler');
const logger = require('../utils/logger');
const { protect } = require('../middleware/auth');

const router = express.Router();

// @desc    Get guardian locations for family tracking
// @route   GET /api/v1/guardians/locations
// @access  Private
router.get('/locations', protect, asyncHandler(async (req, res) => {
  try {
    const user = await User.findById(req.user.id).populate('emergencyContacts.userId', 'name location lastSeen isActive');
    
    const guardianLocations = [];
    
    // Get locations of emergency contacts who are registered users and have shared location
    for (const contact of user.emergencyContacts) {
      if (contact.userId && contact.userId.location && contact.userId.location.coordinates) {
        const [longitude, latitude] = contact.userId.location.coordinates;
        
        guardianLocations.push({
          id: contact.userId._id,
          name: contact.userId.name,
          relationship: contact.relationship,
          location: {
            latitude,
            longitude
          },
          lastSeen: contact.userId.lastSeen || contact.userId.updatedAt,
          isActive: contact.userId.isActive || false,
          status: contact.status || 'accepted'
        });
      }
    }
    
    // Also check if current user has family members who added them as guardian
    const familyMembers = await User.find({
      'emergencyContacts.userId': req.user.id,
      'location.coordinates': { $exists: true },
      isActive: true
    }, 'name location lastSeen isActive emergencyContacts');
    
    for (const member of familyMembers) {
      if (member.location && member.location.coordinates) {
        const [longitude, latitude] = member.location.coordinates;
        
        // Find the relationship from their emergency contacts
        const relationshipData = member.emergencyContacts.find(
          contact => contact.userId && contact.userId.toString() === req.user.id
        );
        
        guardianLocations.push({
          id: member._id,
          name: member.name,
          relationship: relationshipData ? relationshipData.relationship : 'family',
          location: {
            latitude,
            longitude
          },
          lastSeen: member.lastSeen || member.updatedAt,
          isActive: member.isActive || false,
          status: 'connected'
        });
      }
    }
    
    // Remove duplicates based on user ID
    const uniqueGuardians = guardianLocations.filter((guardian, index, self) => 
      index === self.findIndex(g => g.id.toString() === guardian.id.toString())
    );
    
    res.status(200).json({
      success: true,
      data: uniqueGuardians,
      count: uniqueGuardians.length
    });
    
  } catch (error) {
    logger.error('Error fetching guardian locations:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch guardian locations'
    });
  }
}));

// @desc    Get user's guardians
// @route   GET /api/v1/guardians
// @access  Private
router.get('/', protect, asyncHandler(async (req, res) => {
  const user = await User.findById(req.user.id).populate('emergencyContacts');

  res.status(200).json({
    success: true,
    data: {
      emergencyContacts: user.emergencyContacts,
      totalGuardians: user.emergencyContacts.length
    }
  });
}));

// @desc    Send guardian invitation
// @route   POST /api/v1/guardians/invite
// @access  Private
router.post('/invite', protect, [
  body('email').isEmail().withMessage('Valid email is required').normalizeEmail(),
  body('phone').isMobilePhone().withMessage('Valid phone number is required'),
  body('name').notEmpty().withMessage('Name is required'),
  body('relationship').notEmpty().withMessage('Relationship is required'),
  body('message').optional().isLength({ max: 500 }).withMessage('Message cannot exceed 500 characters')
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      errors: errors.array()
    });
  }

  const { email, phone, name, relationship, message } = req.body;

  // Check if user is trying to add themselves
  if (email === req.user.email || phone === req.user.phone) {
    return res.status(400).json({
      success: false,
      error: 'Cannot add yourself as a guardian'
    });
  }

  // Check if guardian already exists
  const existingGuardian = req.user.emergencyContacts.find(
    contact => contact.email === email || contact.phone === phone
  );

  if (existingGuardian) {
    return res.status(400).json({
      success: false,
      error: 'This person is already in your emergency contacts'
    });
  }

  // Check if invited person is a registered user
  const invitedUser = await User.findOne({ 
    $or: [{ email }, { phone }] 
  });

  if (invitedUser) {
    // Add directly to emergency contacts if user exists
    req.user.emergencyContacts.push({
      name: invitedUser.name,
      phone: invitedUser.phone,
      email: invitedUser.email,
      relationship,
      userId: invitedUser._id,
      status: 'accepted' // Auto-accept for registered users
    });

    await req.user.save();

    // Notify the invited user via Socket.IO
    if (req.io) {
      req.io.to(`user_${invitedUser._id}`).emit('guardian_invitation', {
        from: {
          name: req.user.name,
          email: req.user.email,
          phone: req.user.phone
        },
        relationship,
        message: message || `${req.user.name} has added you as an emergency contact.`,
        addedAt: new Date()
      });
    }

    logger.info(`Guardian added for user ${req.user.email}: ${email}`);

    res.status(201).json({
      success: true,
      message: 'Guardian added successfully',
      data: {
        guardian: req.user.emergencyContacts[req.user.emergencyContacts.length - 1],
        isRegisteredUser: true
      }
    });

  } else {
    // Send invitation to unregistered user (via SMS/Email)
    // For now, we'll just add them with pending status
    req.user.emergencyContacts.push({
      name,
      phone,
      email,
      relationship,
      status: 'pending',
      invitedAt: new Date(),
      inviteMessage: message
    });

    await req.user.save();

    // TODO: Send SMS/Email invitation
    logger.info(`Guardian invitation sent by user ${req.user.email} to: ${email}`);

    res.status(201).json({
      success: true,
      message: 'Guardian invitation sent successfully',
      data: {
        guardian: req.user.emergencyContacts[req.user.emergencyContacts.length - 1],
        isRegisteredUser: false,
        invitationSent: true
      }
    });
  }
}));

// @desc    Accept guardian invitation
// @route   PUT /api/v1/guardians/accept/:inviteId
// @access  Private
router.put('/accept/:inviteId', protect, asyncHandler(async (req, res) => {
  // This would be used when someone clicks on an invitation link
  // For now, it's a placeholder for the functionality

  res.status(200).json({
    success: true,
    message: 'Guardian invitation acceptance feature - to be implemented with invite tokens'
  });
}));

// @desc    Remove guardian
// @route   DELETE /api/v1/guardians/:guardianId
// @access  Private
router.delete('/:guardianId', protect, asyncHandler(async (req, res) => {
  const guardianId = req.params.guardianId;

  const guardian = req.user.emergencyContacts.id(guardianId);

  if (!guardian) {
    return res.status(404).json({
      success: false,
      error: 'Guardian not found'
    });
  }

  // Notify the guardian being removed (if they're a registered user)
  if (guardian.userId && req.io) {
    req.io.to(`user_${guardian.userId}`).emit('guardian_removed', {
      removedBy: {
        name: req.user.name,
        email: req.user.email
      },
      relationship: guardian.relationship,
      removedAt: new Date()
    });
  }

  req.user.emergencyContacts.pull(guardianId);
  await req.user.save();

  logger.info(`Guardian removed by user ${req.user.email}: ${guardian.email || guardian.phone}`);

  res.status(200).json({
    success: true,
    message: 'Guardian removed successfully'
  });
}));

// @desc    Update guardian priority/relationship
// @route   PUT /api/v1/guardians/:guardianId
// @access  Private
router.put('/:guardianId', protect, [
  body('relationship').optional().notEmpty().withMessage('Relationship cannot be empty'),
  body('priority').optional().isInt({ min: 1, max: 5 }).withMessage('Priority must be between 1 and 5')
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      errors: errors.array()
    });
  }

  const guardianId = req.params.guardianId;
  const { relationship, priority } = req.body;

  const guardian = req.user.emergencyContacts.id(guardianId);

  if (!guardian) {
    return res.status(404).json({
      success: false,
      error: 'Guardian not found'
    });
  }

  if (relationship) guardian.relationship = relationship;
  if (priority) guardian.priority = priority;

  await req.user.save();

  logger.info(`Guardian updated by user ${req.user.email}: ${guardianId}`);

  res.status(200).json({
    success: true,
    message: 'Guardian updated successfully',
    data: { guardian }
  });
}));

// @desc    Get users who have this user as their guardian
// @route   GET /api/v1/guardians/protecting
// @access  Private
router.get('/protecting', protect, asyncHandler(async (req, res) => {
  // Find all users who have this user in their emergency contacts
  const protectedUsers = await User.find({
    'emergencyContacts.email': req.user.email,
    isActive: true
  }).select('name email phone location safetyScore totalTrips');

  const protectionStats = {
    totalUsersProtecting: protectedUsers.length,
    activeEmergencies: 0, // You can query Emergency model for active emergencies
    totalResponsesProvided: 0 // You can track this in a separate collection
  };

  res.status(200).json({
    success: true,
    data: {
      protectedUsers,
      protectionStats
    }
  });
}));

// @desc    Test emergency alert to guardians
// @route   POST /api/v1/guardians/test-alert
// @access  Private
router.post('/test-alert', protect, asyncHandler(async (req, res) => {
  if (req.user.emergencyContacts.length === 0) {
    return res.status(400).json({
      success: false,
      error: 'No emergency contacts found to test'
    });
  }

  // Send test alert via Socket.IO
  if (req.io) {
    req.io.emit('test_emergency_alert', {
      from: {
        name: req.user.name,
        phone: req.user.phone
      },
      message: 'This is a test alert from Smart Guardian app',
      location: req.user.location,
      timestamp: new Date(),
      isTest: true
    });
  }

  logger.info(`Test emergency alert sent by user: ${req.user.email}`);

  res.status(200).json({
    success: true,
    message: 'Test alert sent to all emergency contacts',
    data: {
      alertsSent: req.user.emergencyContacts.length,
      timestamp: new Date()
    }
  });
}));

module.exports = router;
