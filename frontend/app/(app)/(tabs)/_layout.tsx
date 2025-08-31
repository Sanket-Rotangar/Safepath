import { Feather } from '@expo/vector-icons';
import { Tabs } from "expo-router";
import React from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';

const CustomTabBarButton = ({ children, onPress }: { children: React.ReactNode; onPress?: (e: any) => void }) => (
  <TouchableOpacity
    style={{
      top: -25,
      justifyContent: 'center',
      alignItems: 'center',
      width: 80,
      height: 80,
      ...styles.shadow,
    }}
    activeOpacity={0.7}
    onPress={onPress}
  >
    {/* Outer ring */}
    <View
      style={{
        width: 80,
        height: 80,
        borderRadius: 40,
        backgroundColor: '#ffffff',
        justifyContent: 'center',
        alignItems: 'center',
       
      }}
    >
      {/* Inner button */}
      <View
        style={{
          width: 72,
          height: 72,
          borderRadius: 36,
          backgroundColor: '#ef4444',
          justifyContent: 'center',
          alignItems: 'center',
        }}
      >
        {children}
      </View>
    </View>
  </TouchableOpacity>
);

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarShowLabel: false,
        tabBarStyle: {
          backgroundColor: '#ffffff',
          borderTopStartRadius: 25,
          borderTopEndRadius: 25,
          height: 60,
          ...styles.shadow,
        },
      }}
    >
      <Tabs.Screen
        name="Dashboard"
        options={{
          tabBarIcon: ({ focused }) => (
            <View style={{ alignItems: 'center', justifyContent: 'center', top: 10 }}>
              <Feather name="map" size={22} color={focused ? '#18181b' : '#71717a'} />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="SafeNavigation"
        options={{
          tabBarIcon: ({ focused }) => (
            <View style={{ alignItems: 'center', justifyContent: 'center', top: 10 }}>
              <Feather name="navigation" size={22} color={focused ? '#18181b' : '#71717a'} />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="SOSFlow"
        options={{
          tabBarIcon: ({ focused }) => (
            <View style={{ justifyContent: 'center', alignItems: 'center' }}>
              <Feather name="shield" size={30} color="#ffffff" />
            </View>
          ),
          tabBarButton: (props) => <CustomTabBarButton {...props} />,
        }}
      />
      <Tabs.Screen
        name="CommunityReporting"
        options={{
          tabBarIcon: ({ focused }) => (
            <View style={{ alignItems: 'center', justifyContent: 'center', top: 10 }}>
              <Feather name="message-square" size={22} color={focused ? '#18181b' : '#71717a'} />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="SensorHub"
        options={{
          tabBarIcon: ({ focused }) => (
            <View style={{ alignItems: 'center', justifyContent: 'center', top: 10 }}>
              <Feather name="activity" size={22} color={focused ? '#18181b' : '#71717a'} />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="Profile"
        options={{
          tabBarIcon: ({ focused }) => (
            <View style={{ alignItems: 'center', justifyContent: 'center', top: 10 }}>
              <Feather name="user" size={22} color={focused ? '#18181b' : '#71717a'} />
            </View>
          ),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  shadow: {
    shadowColor: '#ef4444',
    shadowOffset: {
      width: 0,
      height: 8,
    },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 6,
  },
});
