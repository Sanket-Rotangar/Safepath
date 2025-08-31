import React, { useState, useEffect, useCallback, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert, Switch, ScrollView, ActivityIndicator } from 'react-native';
import { Feather } from '@expo/vector-icons';
import Animated, { FadeIn, useSharedValue, useAnimatedStyle, withRepeat, withTiming } from 'react-native-reanimated';
import { sensorService, SensorReading, SensorAnalysis } from '../../../src/services/sensorService';
import { Button } from '../../../src/ui';

interface SensorHubProps {
  onEmergencyDetected?: (analysis: SensorAnalysis) => void;
  autoTriggerEmergency?: boolean;
}

export default function SensorHub({ onEmergencyDetected, autoTriggerEmergency = false }: SensorHubProps) {
  // Monitor state
  const [isMonitoring, setIsMonitoring] = useState(false);
  const [currentReading, setCurrentReading] = useState<SensorReading | null>(null);
  const [currentAnalysis, setCurrentAnalysis] = useState<SensorAnalysis | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [alerts, setAlerts] = useState<{ type: string; timestamp: number; acknowledged: boolean }[]>([]);
  
  // Data manager state
  const [stats, setStats] = useState<any>(null);
  const [sessions, setSessions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  
  // Settings
  const [settings, setSettings] = useState({
    fallDetection: true,
    shakeDetection: true,
    autoEmergency: false
  });
  
  // Tab state
  const [activeTab, setActiveTab] = useState<'monitor' | 'data'>('monitor');

  // Add throttling for sensor data sending
  const lastSensorDataSent = useRef<number>(0);

  // Animations
  const pulseAnimation = useSharedValue(1);
  const fallAlertAnimation = useSharedValue(0);

  const animatedPulseStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulseAnimation.value }]
  }));

  const animatedFallAlertStyle = useAnimatedStyle(() => ({
    opacity: fallAlertAnimation.value,
    transform: [{ scale: fallAlertAnimation.value }]
  }));

  // Load data on mount
  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      setLoading(true);
      const storageStats = await sensorService.getStorageStats();
      setStats(storageStats);
      const recentSessions = await sensorService.getStoredSessions(10);
      setSessions(recentSessions.map(session => ({
        id: session.id,
        sessionId: session.sessionId,
        startTime: session.startTime,
        readingsCount: session.readings.length,
        alertsCount: session.alerts.length,
        status: session.status,
        syncStatus: session.syncStatus
      })));
    } catch (error) {
      console.error('Error loading data:', error);
    } finally {
      setLoading(false);
    }
  };

  // Toggle monitoring
  const toggleMonitoring = useCallback(async () => {
    if (isMonitoring) {
      sensorService.stopMonitoring();
      setIsMonitoring(false);
      setCurrentReading(null);
      setCurrentAnalysis(null);
      setError(null);
      pulseAnimation.value = 1;
    } else {
      const result = await sensorService.startMonitoring();
      if (result.success) {
        setIsMonitoring(true);
        setError(null);
        pulseAnimation.value = withRepeat(withTiming(1.2, { duration: 1000 }), -1, true);
      } else {
        setError(result.error || 'Failed to start monitoring');
        Alert.alert('Sensor Error', result.error || 'Could not start sensor monitoring');
      }
    }
  }, [isMonitoring, pulseAnimation]);

  // Handle sensor data
  const handleSensorData = useCallback((reading: SensorReading, analysis: SensorAnalysis) => {
    setCurrentReading(reading);
    setCurrentAnalysis(analysis);

    const newAlerts: { type: string; timestamp: number; acknowledged: boolean }[] = [];

    if (settings.fallDetection && analysis.isPotentialFall) {
      newAlerts.push({
        type: 'fall_detected',
        timestamp: Date.now(),
        acknowledged: false
      });

      fallAlertAnimation.value = withTiming(1, { duration: 300 });

      if (settings.autoEmergency || autoTriggerEmergency) {
        onEmergencyDetected?.(analysis);
      }

      Alert.alert(
        'Fall Detected!',
        'A potential fall has been detected. Are you okay?',
        [
          { text: 'I\'m Fine', onPress: () => acknowledgeAlert(newAlerts[0]) },
          { text: 'Get Help', onPress: () => onEmergencyDetected?.(analysis) }
        ]
      );
    }

    if (settings.shakeDetection && analysis.isShaking && analysis.movementIntensity === 'high') {
      newAlerts.push({
        type: 'panic_shake',
        timestamp: Date.now(),
        acknowledged: false
      });

      if (settings.autoEmergency) {
        onEmergencyDetected?.(analysis);
      }
    }

    if (newAlerts.length > 0) {
      setAlerts(prev => [...newAlerts, ...prev].slice(0, 10));
    }

    // Throttle sensor data sending to prevent rate limiting
    // Only send data every 30 seconds, or immediately for high-risk events
    const now = Date.now();
    const timeSinceLastSent = now - lastSensorDataSent.current;
    const isHighRisk = analysis.isPotentialFall || (analysis.isShaking && analysis.movementIntensity === 'high');
    
    if (isHighRisk || timeSinceLastSent >= 30000) { // 30 second throttle
      const readings = sensorService.getCurrentReadings();
      if (readings.length > 0) {
        lastSensorDataSent.current = now;
        sensorService.sendSensorData(readings.slice(-30), analysis).catch(error => {
          console.error('Error sending sensor data:', error);
        });
      }
    }
  }, [settings, onEmergencyDetected, autoTriggerEmergency, fallAlertAnimation]);

  // Acknowledge alert
  const acknowledgeAlert = useCallback((alert: { type: string; timestamp: number }) => {
    setAlerts(prev => prev.map(a => 
      a.timestamp === alert.timestamp ? { ...a, acknowledged: true } : a
    ));
    
    if (alert.type === 'fall_detected') {
      fallAlertAnimation.value = withTiming(0, { duration: 300 });
    }
  }, [fallAlertAnimation]);

  // Sync data
  const handleSync = async () => {
    setSyncing(true);
    try {
      const result = await sensorService.syncWithBackend();
      if (result.success) {
        Alert.alert('Sync Complete', `Successfully synced ${result.synced} sessions.`);
        await loadData();
      } else {
        Alert.alert('Sync Failed', 'Failed to sync with backend');
      }
    } catch (error) {
      Alert.alert('Error', 'An error occurred during sync');
    } finally {
      setSyncing(false);
    }
  };

  // Set up monitoring callback
  useEffect(() => {
    if (isMonitoring) {
      sensorService.addCallback(handleSensorData);
      return () => sensorService.removeCallback(handleSensorData);
    }
  }, [isMonitoring, handleSensorData]);

  const getActivityIcon = (activity: string) => {
    switch (activity) {
      case 'stationary': return 'pause-circle';
      case 'walking': return 'navigation';
      case 'running': return 'zap';
      case 'vehicle': return 'truck';
      default: return 'help-circle';
    }
  };

  const getIntensityColor = (intensity: string) => {
    switch (intensity) {
      case 'low': return '#10b981';
      case 'medium': return '#f59e0b';
      case 'high': return '#ef4444';
      default: return '#6b7280';
    }
  };

  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const formatDate = (timestamp: number): string => {
    return new Date(timestamp).toLocaleDateString() + ' ' + 
           new Date(timestamp).toLocaleTimeString();
  };

  const unacknowledgedAlerts = alerts.filter(alert => !alert.acknowledged);

  return (
    <ScrollView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.titleContainer}>
          <Animated.View style={[styles.statusIndicator, animatedPulseStyle]}>
            <View style={[styles.statusDot, { backgroundColor: isMonitoring ? '#10b981' : '#6b7280' }]} />
          </Animated.View>
          <Text style={styles.title}>Sensor Hub</Text>
        </View>
        <TouchableOpacity onPress={toggleMonitoring} style={styles.toggleButton}>
          <Feather 
            name={isMonitoring ? 'pause' : 'play'} 
            size={20} 
            color={isMonitoring ? '#ef4444' : '#10b981'} 
          />
        </TouchableOpacity>
      </View>

      {/* Tab Navigation */}
      <View style={styles.tabContainer}>
        <TouchableOpacity 
          style={[styles.tab, activeTab === 'monitor' && styles.activeTab]}
          onPress={() => setActiveTab('monitor')}
        >
          <Feather name="activity" size={16} color={activeTab === 'monitor' ? '#fff' : '#6b7280'} />
          <Text style={[styles.tabText, activeTab === 'monitor' && styles.activeTabText]}>Monitor</Text>
        </TouchableOpacity>
        <TouchableOpacity 
          style={[styles.tab, activeTab === 'data' && styles.activeTab]}
          onPress={() => setActiveTab('data')}
        >
          <Feather name="database" size={16} color={activeTab === 'data' ? '#fff' : '#6b7280'} />
          <Text style={[styles.tabText, activeTab === 'data' && styles.activeTabText]}>Data</Text>
        </TouchableOpacity>
      </View>

      {/* Fall Alert Overlay */}
      <Animated.View style={[styles.fallAlertOverlay, animatedFallAlertStyle]} pointerEvents="none">
        <Feather name="alert-triangle" size={48} color="#fff" />
        <Text style={styles.fallAlertText}>FALL DETECTED</Text>
      </Animated.View>

      {/* Monitor Tab */}
      {activeTab === 'monitor' && (
        <View>
          {/* Error Display */}
          {error && (
            <Animated.View entering={FadeIn} style={styles.errorContainer}>
              <Feather name="alert-triangle" size={16} color="#ef4444" />
              <Text style={styles.errorText}>{error}</Text>
            </Animated.View>
          )}

          {/* Alerts */}
          {unacknowledgedAlerts.length > 0 && (
            <Animated.View entering={FadeIn} style={styles.alertsContainer}>
              <Text style={styles.alertsTitle}>Active Alerts ({unacknowledgedAlerts.length})</Text>
              {unacknowledgedAlerts.slice(0, 3).map(alert => (
                <View key={alert.timestamp} style={styles.alertItem}>
                  <View style={styles.alertInfo}>
                    <Feather name="alert-circle" size={16} color="#ef4444" />
                    <Text style={styles.alertType}>
                      {alert.type === 'fall_detected' ? 'Fall Detected' : 'Panic Movement'}
                    </Text>
                  </View>
                  <TouchableOpacity 
                    onPress={() => acknowledgeAlert(alert)}
                    style={styles.acknowledgeButton}
                  >
                    <Text style={styles.acknowledgeText}>OK</Text>
                  </TouchableOpacity>
                </View>
              ))}
            </Animated.View>
          )}

          {/* Sensor Status */}
          {isMonitoring && currentAnalysis && (
            <Animated.View entering={FadeIn} style={styles.statusContainer}>
              <View style={styles.statusGrid}>
                <View style={styles.statusItem}>
                  <Feather 
                    name={getActivityIcon(currentAnalysis.activityType)} 
                    size={20} 
                    color="#18181b" 
                  />
                  <Text style={styles.statusLabel}>Activity</Text>
                  <Text style={styles.statusValue}>
                    {currentAnalysis.activityType.charAt(0).toUpperCase() + currentAnalysis.activityType.slice(1)}
                  </Text>
                </View>

                <View style={styles.statusItem}>
                  <View style={[styles.intensityIndicator, { backgroundColor: getIntensityColor(currentAnalysis.movementIntensity) }]} />
                  <Text style={styles.statusLabel}>Movement</Text>
                  <Text style={styles.statusValue}>
                    {currentAnalysis.movementIntensity.charAt(0).toUpperCase() + currentAnalysis.movementIntensity.slice(1)}
                  </Text>
                </View>

                <View style={styles.statusItem}>
                  <Feather 
                    name={currentAnalysis.isMoving ? 'activity' : 'pause'} 
                    size={20} 
                    color={currentAnalysis.isMoving ? '#10b981' : '#6b7280'} 
                  />
                  <Text style={styles.statusLabel}>Motion</Text>
                  <Text style={styles.statusValue}>
                    {currentAnalysis.isMoving ? 'Active' : 'Still'}
                  </Text>
                </View>
              </View>

              {/* Current Readings */}
              {currentReading && (
                <View style={styles.readingsContainer}>
                  <Text style={styles.readingsTitle}>Current Readings</Text>
                  <View style={styles.readingsGrid}>
                    <View style={styles.readingItem}>
                      <Text style={styles.readingLabel}>Accelerometer</Text>
                      <Text style={styles.readingValue}>X: {currentReading.accelerometer.x.toFixed(2)}</Text>
                      <Text style={styles.readingValue}>Y: {currentReading.accelerometer.y.toFixed(2)}</Text>
                      <Text style={styles.readingValue}>Z: {currentReading.accelerometer.z.toFixed(2)}</Text>
                    </View>
                    <View style={styles.readingItem}>
                      <Text style={styles.readingLabel}>Gyroscope</Text>
                      <Text style={styles.readingValue}>X: {currentReading.gyroscope.x.toFixed(2)}</Text>
                      <Text style={styles.readingValue}>Y: {currentReading.gyroscope.y.toFixed(2)}</Text>
                      <Text style={styles.readingValue}>Z: {currentReading.gyroscope.z.toFixed(2)}</Text>
                    </View>
                  </View>
                </View>
              )}
            </Animated.View>
          )}

          {/* Settings */}
          <View style={styles.settingsContainer}>
            <Text style={styles.settingsTitle}>Detection Settings</Text>
            
            <View style={styles.settingItem}>
              <Text style={styles.settingLabel}>Fall Detection</Text>
              <Switch
                value={settings.fallDetection}
                onValueChange={(value) => setSettings(prev => ({ ...prev, fallDetection: value }))}
                trackColor={{ false: '#d1d5db', true: '#10b981' }}
              />
            </View>

            <View style={styles.settingItem}>
              <Text style={styles.settingLabel}>Shake Detection</Text>
              <Switch
                value={settings.shakeDetection}
                onValueChange={(value) => setSettings(prev => ({ ...prev, shakeDetection: value }))}
                trackColor={{ false: '#d1d5db', true: '#10b981' }}
              />
            </View>

            <View style={styles.settingItem}>
              <Text style={styles.settingLabel}>Auto Emergency</Text>
              <Switch
                value={settings.autoEmergency}
                onValueChange={(value) => setSettings(prev => ({ ...prev, autoEmergency: value }))}
                trackColor={{ false: '#d1d5db', true: '#ef4444' }}
              />
            </View>
          </View>
        </View>
      )}

      {/* Data Tab */}
      {activeTab === 'data' && (
        <View>
          {loading ? (
            <View style={styles.centerContainer}>
              <ActivityIndicator size="large" color="#18181b" />
              <Text style={styles.loadingText}>Loading sensor data...</Text>
            </View>
          ) : (
            <>
              {/* Statistics */}
              {stats && (
                <Animated.View entering={FadeIn} style={styles.statsContainer}>
                  <Text style={styles.sectionTitle}>Storage Statistics</Text>
                  
                  <View style={styles.statsGrid}>
                    <View style={styles.statItem}>
                      <Feather name="database" size={20} color="#18181b" />
                      <Text style={styles.statValue}>{stats.totalSessions}</Text>
                      <Text style={styles.statLabel}>Sessions</Text>
                    </View>

                    <View style={styles.statItem}>
                      <Feather name="activity" size={20} color="#18181b" />
                      <Text style={styles.statValue}>{stats.totalReadings}</Text>
                      <Text style={styles.statLabel}>Readings</Text>
                    </View>

                    <View style={styles.statItem}>
                      <Feather name="hard-drive" size={20} color="#18181b" />
                      <Text style={styles.statValue}>{formatFileSize(stats.fileSize)}</Text>
                      <Text style={styles.statLabel}>File Size</Text>
                    </View>

                    <View style={styles.statItem}>
                      <Feather name="alert-triangle" size={20} color="#ef4444" />
                      <Text style={styles.statValue}>{stats.unacknowledgedAlerts}</Text>
                      <Text style={styles.statLabel}>Alerts</Text>
                    </View>
                  </View>

                  {stats.lastSync > 0 && (
                    <View style={styles.syncInfo}>
                      <Feather name="refresh-cw" size={16} color="#6b7280" />
                      <Text style={styles.syncText}>Last sync: {formatDate(stats.lastSync)}</Text>
                    </View>
                  )}
                </Animated.View>
              )}

              {/* Actions */}
              <View style={styles.actionsContainer}>
                <Text style={styles.sectionTitle}>Data Management</Text>
                
                <TouchableOpacity 
                  style={[styles.actionButton, syncing && styles.disabledButton]} 
                  onPress={handleSync}
                  disabled={syncing}
                >
                  {syncing ? (
                    <ActivityIndicator size="small" color="#fff" />
                  ) : (
                    <Feather name="upload-cloud" size={20} color="#fff" />
                  )}
                  <Text style={styles.actionButtonText}>
                    {syncing ? 'Syncing...' : 'Sync to Backend'}
                  </Text>
                </TouchableOpacity>
              </View>

              {/* Sessions List */}
              {sessions.length > 0 && (
                <Animated.View entering={FadeIn.delay(200)} style={styles.sessionsContainer}>
                  <Text style={styles.sectionTitle}>Recent Sessions ({sessions.length})</Text>
                  
                  {sessions.slice(0, 5).map((session) => (
                    <View key={session.sessionId} style={styles.sessionItem}>
                      <View style={styles.sessionHeader}>
                        <View style={styles.sessionInfo}>
                          <Text style={styles.sessionId}>{session.sessionId.slice(-8)}</Text>
                          <Text style={styles.sessionDate}>{formatDate(session.startTime)}</Text>
                        </View>
                      </View>

                      <View style={styles.sessionDetails}>
                        <View style={styles.sessionStat}>
                          <Feather name="activity" size={14} color="#6b7280" />
                          <Text style={styles.sessionStatText}>{session.readingsCount} readings</Text>
                        </View>
                        
                        {session.alertsCount > 0 && (
                          <View style={styles.sessionStat}>
                            <Feather name="alert-triangle" size={14} color="#ef4444" />
                            <Text style={styles.sessionStatText}>{session.alertsCount} alerts</Text>
                          </View>
                        )}
                      </View>
                    </View>
                  ))}
                </Animated.View>
              )}
            </>
          )}
        </View>
      )}

      {/* Main Action Button */}
      <View style={styles.actionButtonContainer}>
        {!isMonitoring ? (
          <Button 
            title="Start Sensor Monitoring" 
            onPress={toggleMonitoring}
            style={styles.mainActionButton}
          />
        ) : (
          <Button 
            title="Stop Monitoring" 
            onPress={toggleMonitoring}
            variant="ghost"
            style={styles.mainActionButton}
          />
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f4f4f5',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    paddingBottom: 10,
  },
  titleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statusIndicator: {
    marginRight: 10,
  },
  statusDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#18181b',
  },
  toggleButton: {
    padding: 8,
    borderRadius: 8,
    backgroundColor: '#fff',
  },
  tabContainer: {
    flexDirection: 'row',
    margin: 20,
    marginTop: 0,
    backgroundColor: '#e5e7eb',
    borderRadius: 10,
    padding: 4,
  },
  tab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 6,
  },
  activeTab: {
    backgroundColor: '#18181b',
  },
  tabText: {
    marginLeft: 6,
    fontSize: 14,
    color: '#6b7280',
    fontWeight: '500',
  },
  activeTabText: {
    color: '#fff',
  },
  fallAlertOverlay: {
    position: 'absolute',
    top: '40%',
    left: '50%',
    transform: [{ translateX: -60 }, { translateY: -60 }],
    width: 120,
    height: 120,
    backgroundColor: 'rgba(239, 68, 68, 0.9)',
    borderRadius: 60,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1000,
  },
  fallAlertText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 12,
    marginTop: 4,
  },
  errorContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fee2e2',
    padding: 12,
    borderRadius: 8,
    margin: 20,
    marginTop: 0,
  },
  errorText: {
    marginLeft: 8,
    color: '#dc2626',
    fontSize: 14,
  },
  alertsContainer: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    margin: 20,
    marginTop: 0,
    borderLeftWidth: 4,
    borderLeftColor: '#ef4444',
  },
  alertsTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#ef4444',
    marginBottom: 12,
  },
  alertItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#f3f4f6',
  },
  alertInfo: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  alertType: {
    marginLeft: 8,
    fontSize: 14,
    color: '#374151',
  },
  acknowledgeButton: {
    backgroundColor: '#10b981',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 4,
  },
  acknowledgeText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
  },
  statusContainer: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    margin: 20,
    marginTop: 0,
  },
  statusGrid: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: 16,
  },
  statusItem: {
    alignItems: 'center',
    flex: 1,
  },
  intensityIndicator: {
    width: 20,
    height: 20,
    borderRadius: 10,
  },
  statusLabel: {
    fontSize: 12,
    color: '#6b7280',
    marginTop: 4,
  },
  statusValue: {
    fontSize: 14,
    fontWeight: '600',
    color: '#18181b',
    marginTop: 2,
  },
  readingsContainer: {
    borderTopWidth: 1,
    borderTopColor: '#f3f4f6',
    paddingTop: 16,
  },
  readingsTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#374151',
    marginBottom: 12,
  },
  readingsGrid: {
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  readingItem: {
    alignItems: 'center',
  },
  readingLabel: {
    fontSize: 12,
    color: '#6b7280',
    marginBottom: 8,
  },
  readingValue: {
    fontSize: 11,
    color: '#374151',
    marginBottom: 2,
  },
  settingsContainer: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    margin: 20,
    marginTop: 0,
  },
  settingsTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#18181b',
    marginBottom: 16,
  },
  settingItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f3f4f6',
  },
  settingLabel: {
    fontSize: 14,
    color: '#374151',
  },
  centerContainer: {
    padding: 40,
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: '#6b7280',
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#18181b',
    marginBottom: 16,
  },
  statsContainer: {
    backgroundColor: '#fff',
    margin: 20,
    marginTop: 0,
    borderRadius: 12,
    padding: 20,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  statItem: {
    width: '48%',
    alignItems: 'center',
    padding: 16,
    backgroundColor: '#f8fafc',
    borderRadius: 8,
    marginBottom: 12,
  },
  statValue: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#18181b',
    marginTop: 8,
  },
  statLabel: {
    fontSize: 12,
    color: '#6b7280',
    marginTop: 4,
  },
  syncInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 16,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: '#f3f4f6',
  },
  syncText: {
    fontSize: 14,
    color: '#6b7280',
    marginLeft: 8,
  },
  actionsContainer: {
    backgroundColor: '#fff',
    margin: 20,
    marginTop: 0,
    borderRadius: 12,
    padding: 20,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#18181b',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 8,
    width: '100%',
  },
  disabledButton: {
    opacity: 0.6,
  },
  actionButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
    marginLeft: 8,
  },
  sessionsContainer: {
    backgroundColor: '#fff',
    margin: 20,
    marginTop: 0,
    borderRadius: 12,
    padding: 20,
  },
  sessionItem: {
    borderBottomWidth: 1,
    borderBottomColor: '#f3f4f6',
    paddingVertical: 16,
  },
  sessionHeader: {
    marginBottom: 8,
  },
  sessionInfo: {},
  sessionId: {
    fontSize: 16,
    fontWeight: '600',
    color: '#18181b',
  },
  sessionDate: {
    fontSize: 14,
    color: '#6b7280',
    marginTop: 2,
  },
  sessionDetails: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  sessionStat: {
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 16,
    marginBottom: 4,
  },
  sessionStatText: {
    fontSize: 12,
    color: '#6b7280',
    marginLeft: 4,
  },
  actionButtonContainer: {
    padding: 20,
  },
  mainActionButton: {
    width: '100%',
  },
});