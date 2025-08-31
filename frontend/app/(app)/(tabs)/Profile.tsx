import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { useTheme } from '../../../src/ui';

export default function Profile() {
  const theme = useTheme();

  const handleLogout = () => {
    Alert.alert(
      'Logout',
      'Are you sure you want to logout?',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Logout', style: 'destructive', onPress: () => {
          // Handle logout logic here
          console.log('User logged out');
        }},
      ]
    );
  };

  const ProfileOption = ({ 
    icon, 
    title, 
    subtitle, 
    onPress, 
    showArrow = true,
    color = theme.colors.text.primary
  }: {
    icon: string;
    title: string;
    subtitle?: string;
    onPress?: () => void;
    showArrow?: boolean;
    color?: string;
  }) => (
    <TouchableOpacity 
      style={[styles.optionItem, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}
      onPress={onPress}
    >
      <View style={styles.optionLeft}>
        <View style={[styles.iconContainer, { backgroundColor: color + '15' }]}>
          <Feather name={icon as any} size={20} color={color} />
        </View>
        <View style={styles.optionText}>
          <Text style={[styles.optionTitle, { color: theme.colors.text.primary }]}>{title}</Text>
          {subtitle && (
            <Text style={[styles.optionSubtitle, { color: theme.colors.text.secondary }]}>{subtitle}</Text>
          )}
        </View>
      </View>
      {showArrow && (
        <Feather name="chevron-right" size={20} color={theme.colors.text.secondary} />
      )}
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false}>
        {/* Header */}
        <View style={styles.header}>
          <Text style={[styles.headerTitle, { color: theme.colors.text.primary }]}>Profile</Text>
          <Text style={[styles.headerSubtitle, { color: theme.colors.text.secondary }]}>
            Manage your account and app settings
          </Text>
        </View>

        {/* User Info Section */}
        <View style={styles.section}>
          <View style={[styles.userCard, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
            <View style={[styles.avatar, { backgroundColor: theme.colors.tint + '20' }]}>
              <Feather name="user" size={32} color={theme.colors.tint} />
            </View>
            <View style={styles.userInfo}>
              <Text style={[styles.userName, { color: theme.colors.text.primary }]}>SafePath User</Text>
              <Text style={[styles.userEmail, { color: theme.colors.text.secondary }]}>user@safepath.com</Text>
              <View style={styles.statusBadge}>
                <View style={[styles.statusDot, { backgroundColor: '#10B981' }]} />
                <Text style={[styles.statusText, { color: '#10B981' }]}>Protected</Text>
              </View>
            </View>
          </View>
        </View>

        {/* Safety Settings */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.colors.text.primary }]}>Safety Settings</Text>
          <ProfileOption
            icon="users"
            title="Emergency Contacts"
            subtitle="Manage your emergency contact list"
            onPress={() => console.log('Emergency contacts')}
          />
          <ProfileOption
            icon="bell"
            title="Alert Preferences"
            subtitle="Configure safety alerts and notifications"
            onPress={() => console.log('Alert preferences')}
          />
          <ProfileOption
            icon="map-pin"
            title="Location Services"
            subtitle="Manage location tracking settings"
            onPress={() => console.log('Location services')}
          />
        </View>

        {/* App Settings */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.colors.text.primary }]}>App Settings</Text>
          <ProfileOption
            icon="settings"
            title="General Settings"
            subtitle="App preferences and configurations"
            onPress={() => console.log('General settings')}
          />
          <ProfileOption
            icon="moon"
            title="Appearance"
            subtitle="Dark mode and theme settings"
            onPress={() => console.log('Appearance')}
          />
          <ProfileOption
            icon="smartphone"
            title="Device Sensors"
            subtitle="Manage connected sensors and devices"
            onPress={() => console.log('Device sensors')}
          />
        </View>

        {/* Support */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.colors.text.primary }]}>Support</Text>
          <ProfileOption
            icon="help-circle"
            title="Help & Support"
            subtitle="Get help and contact support"
            onPress={() => console.log('Help & Support')}
          />
          <ProfileOption
            icon="shield"
            title="Privacy Policy"
            subtitle="Review our privacy policy"
            onPress={() => console.log('Privacy policy')}
          />
          <ProfileOption
            icon="info"
            title="About SafePath"
            subtitle="App version and information"
            onPress={() => console.log('About')}
          />
        </View>

        {/* Logout */}
        <View style={styles.section}>
          <ProfileOption
            icon="log-out"
            title="Logout"
            subtitle="Sign out of your account"
            onPress={handleLogout}
            showArrow={false}
            color="#EF4444"
          />
        </View>

        {/* Version Info */}
        <View style={styles.versionInfo}>
          <Text style={[styles.versionText, { color: theme.colors.text.secondary }]}>
            SafePath v1.0.0
          </Text>
          <Text style={[styles.versionText, { color: theme.colors.text.secondary }]}>
            Built with safety in mind
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  header: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 10,
  },
  headerTitle: {
    fontSize: 32,
    fontWeight: 'bold',
    marginBottom: 4,
  },
  headerSubtitle: {
    fontSize: 16,
    lineHeight: 22,
  },
  section: {
    paddingHorizontal: 20,
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 12,
  },
  userCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 20,
    borderRadius: 16,
    borderWidth: 1,
  },
  avatar: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 16,
  },
  userInfo: {
    flex: 1,
  },
  userName: {
    fontSize: 20,
    fontWeight: '600',
    marginBottom: 4,
  },
  userEmail: {
    fontSize: 14,
    marginBottom: 8,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 6,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '500',
  },
  optionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 8,
  },
  optionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  iconContainer: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  optionText: {
    flex: 1,
  },
  optionTitle: {
    fontSize: 16,
    fontWeight: '500',
    marginBottom: 2,
  },
  optionSubtitle: {
    fontSize: 13,
    lineHeight: 18,
  },
  versionInfo: {
    alignItems: 'center',
    paddingVertical: 20,
    paddingBottom: 40,
  },
  versionText: {
    fontSize: 12,
    marginBottom: 2,
  },
});
