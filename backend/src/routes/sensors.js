const express = require('express');
const { body, validationResult, query } = require('express-validator');
const SensorData = require('../models/SensorData');
const User = require('../models/User');
const Emergency = require('../models/Emergency');
const asyncHandler = require('../utils/asyncHandler');
const logger = require('../utils/logger');
const { protect } = require('../middleware/auth');

const router = express.Router();

// @desc    Submit sensor data
// @route   POST /api/v1/sensors/data
// @access  Private
router.post('/data', protect, [
  body('readings').isArray().withMessage('Readings must be an array'),
  body('analysis').isObject().withMessage('Analysis must be an object'),
  body('deviceInfo').optional().isObject()
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      errors: errors.array()
    });
  }

  const { readings, analysis, deviceInfo, location } = req.body;

  try {
    // Create sensor data record
    const sensorData = await SensorData.create({
      user: req.user.id,
      readings: readings.map(reading => ({
        timestamp: new Date(reading.timestamp),
        accelerometer: reading.accelerometer,
        gyroscope: reading.gyroscope
      })),
      analysis: {
        isMoving: analysis.isMoving || false,
        movementIntensity: analysis.movementIntensity || 'low',
        isPotentialFall: analysis.isPotentialFall || false,
        isShaking: analysis.isShaking || false,
        activityType: analysis.activityType || 'unknown',
        confidence: analysis.confidence || 0
      },
      deviceInfo: deviceInfo || {},
      location: location ? {
        coordinates: [location.longitude, location.latitude],
        address: location.address,
        accuracy: location.accuracy
      } : undefined
    });

    // Check for high-risk alerts
    const hasHighRiskAlert = sensorData.hasHighRiskAlert();

    // If high-risk alert detected, notify guardians/responders
    if (hasHighRiskAlert && req.io) {
      // Get user's emergency contacts
      const user = await User.findById(req.user.id);
      
      // Notify emergency contacts
      if (user.emergencyContacts && user.emergencyContacts.length > 0) {
        for (const contact of user.emergencyContacts) {
          // For now, we'll emit to all connected clients since we don't have userId in contact
          req.io.emit('sensor_alert', {
            type: 'high_risk_detected',
            userId: req.user.id,
            userName: req.user.name,
            analysis: sensorData.analysis,
            alerts: sensorData.alerts,
            location: location || null,
            timestamp: new Date()
          });
        }
      }

      logger.warn(`High-risk sensor alert detected for user ${req.user.email}`, {
        analysis: sensorData.analysis,
        alertCount: sensorData.alerts.length
      });
    }

    res.status(201).json({
      success: true,
      message: 'Sensor data recorded successfully',
      data: {
        id: sensorData._id,
        alertsGenerated: sensorData.alerts.length,
        highRiskDetected: hasHighRiskAlert,
        analysis: sensorData.analysis
      }
    });

  } catch (error) {
    logger.error('Error processing sensor data:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to process sensor data'
    });
  }
}));

// @desc    Get sensor analysis for user
// @route   GET /api/v1/sensors/analysis
// @access  Private
router.get('/analysis', protect, [
  query('hours').optional().isInt({ min: 1, max: 168 }).toInt(), // Max 7 days
  query('limit').optional().isInt({ min: 1, max: 100 }).toInt()
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      errors: errors.array()
    });
  }

  const { hours = 24, limit = 50 } = req.query;

  try {
    // Get recent sensor data
    const recentData = await SensorData.getRecentActivity(req.user.id, hours);
    
    // Calculate aggregated analysis
    const totalRecords = recentData.length;
    let totalMovement = 0;
    let fallAlerts = 0;
    let panicMovements = 0;
    let activityBreakdown = {
      stationary: 0,
      walking: 0,
      running: 0,
      vehicle: 0,
      unknown: 0
    };

    recentData.slice(0, limit).forEach(data => {
      const summary = data.getMovementSummary();
      totalMovement += summary.totalMovement;
      
      // Count alerts
      data.alerts.forEach(alert => {
        if (alert.type === 'fall_detected') fallAlerts++;
        if (alert.type === 'panic_movement') panicMovements++;
      });
      
      // Activity breakdown
      if (data.analysis.activityType) {
        activityBreakdown[data.analysis.activityType]++;
      }
    });

    // Calculate safety score based on sensor data
    let safetyScore = 100;
    if (fallAlerts > 0) safetyScore -= (fallAlerts * 20);
    if (panicMovements > 0) safetyScore -= (panicMovements * 10);
    safetyScore = Math.max(0, safetyScore);

    res.status(200).json({
      success: true,
      data: {
        summary: {
          totalRecords,
          hoursAnalyzed: hours,
          totalMovement: totalMovement / totalRecords || 0,
          safetyScore
        },
        alerts: {
          fallAlerts,
          panicMovements,
          total: fallAlerts + panicMovements
        },
        activityBreakdown,
        recentData: recentData.slice(0, 10).map(data => ({
          id: data._id,
          timestamp: data.createdAt,
          analysis: data.analysis,
          alertCount: data.alerts.length,
          location: data.location
        }))
      }
    });

  } catch (error) {
    logger.error('Error getting sensor analysis:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get sensor analysis'
    });
  }
}));

// @desc    Get sensor alerts
// @route   GET /api/v1/sensors/alerts
// @access  Private
router.get('/alerts', protect, [
  query('acknowledged').optional().isBoolean().toBoolean(),
  query('type').optional().isIn(['fall_detected', 'panic_movement', 'unusual_activity', 'device_drop']),
  query('limit').optional().isInt({ min: 1, max: 100 }).toInt()
], asyncHandler(async (req, res) => {
  const { acknowledged, type, limit = 50 } = req.query;

  try {
    const query = { user: req.user.id };
    
    // Build alerts filter
    const alertsFilter = {};
    if (acknowledged !== undefined) alertsFilter['alerts.acknowledged'] = acknowledged;
    if (type) alertsFilter['alerts.type'] = type;
    
    const sensorData = await SensorData.find({
      ...query,
      ...alertsFilter
    })
    .sort({ createdAt: -1 })
    .limit(limit);

    // Extract and flatten alerts
    const alerts = [];
    sensorData.forEach(data => {
      data.alerts.forEach(alert => {
        if (!acknowledged || alert.acknowledged === acknowledged) {
          if (!type || alert.type === type) {
            alerts.push({
              id: alert._id,
              dataId: data._id,
              type: alert.type,
              confidence: alert.confidence,
              timestamp: alert.timestamp,
              acknowledged: alert.acknowledged,
              emergencyTriggered: alert.emergencyTriggered,
              analysis: data.analysis,
              location: data.location
            });
          }
        }
      });
    });

    res.status(200).json({
      success: true,
      data: {
        alerts,
        total: alerts.length
      }
    });

  } catch (error) {
    logger.error('Error getting sensor alerts:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get sensor alerts'
    });
  }
}));

// @desc    Acknowledge sensor alert
// @route   PATCH /api/v1/sensors/alerts/:dataId/:alertId/acknowledge
// @access  Private
router.patch('/alerts/:dataId/:alertId/acknowledge', protect, asyncHandler(async (req, res) => {
  try {
    const { dataId, alertId } = req.params;

    const sensorData = await SensorData.findOne({
      _id: dataId,
      user: req.user.id
    });

    if (!sensorData) {
      return res.status(404).json({
        success: false,
        error: 'Sensor data not found'
      });
    }

    const alert = sensorData.alerts.id(alertId);
    if (!alert) {
      return res.status(404).json({
        success: false,
        error: 'Alert not found'
      });
    }

    alert.acknowledged = true;
    await sensorData.save();

    logger.info(`Sensor alert acknowledged by user ${req.user.email}`, {
      dataId,
      alertId,
      alertType: alert.type
    });

    res.status(200).json({
      success: true,
      message: 'Alert acknowledged successfully',
      data: { alert }
    });

  } catch (error) {
    logger.error('Error acknowledging sensor alert:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to acknowledge alert'
    });
  }
}));

// @desc    Trigger emergency from sensor alert
// @route   POST /api/v1/sensors/alerts/:dataId/:alertId/emergency
// @access  Private
router.post('/alerts/:dataId/:alertId/emergency', protect, asyncHandler(async (req, res) => {
  try {
    const { dataId, alertId } = req.params;

    const sensorData = await SensorData.findOne({
      _id: dataId,
      user: req.user.id
    });

    if (!sensorData) {
      return res.status(404).json({
        success: false,
        error: 'Sensor data not found'
      });
    }

    const alert = sensorData.alerts.id(alertId);
    if (!alert) {
      return res.status(404).json({
        success: false,
        error: 'Alert not found'
      });
    }

    if (alert.emergencyTriggered) {
      return res.status(400).json({
        success: false,
        error: 'Emergency already triggered for this alert'
      });
    }

    // Create emergency based on sensor alert
    let emergencyType = 'panic';
    if (alert.type === 'fall_detected') emergencyType = 'medical';
    
    const location = sensorData.location;
    let latitude = 0, longitude = 0;
    
    if (location && location.coordinates) {
      [longitude, latitude] = location.coordinates;
    }

    const emergency = await Emergency.create({
      user: req.user.id,
      type: emergencyType,
      severity: 'critical',
      location: {
        coordinates: [longitude, latitude],
        address: location?.address
      },
      description: `Emergency triggered by sensor alert: ${alert.type} (confidence: ${alert.confidence})`
    });

    // Mark alert as emergency triggered
    alert.emergencyTriggered = true;
    await sensorData.save();

    logger.info(`Emergency triggered from sensor alert by user ${req.user.email}`, {
      emergencyId: emergency._id,
      alertType: alert.type,
      confidence: alert.confidence
    });

    res.status(201).json({
      success: true,
      message: 'Emergency triggered successfully',
      data: {
        emergency: {
          id: emergency._id,
          type: emergency.type,
          severity: emergency.severity
        },
        alert: alert
      }
    });

  } catch (error) {
    logger.error('Error triggering emergency from sensor alert:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to trigger emergency'
    });
  }
}));

module.exports = router;