/**
 * App Navigator
 * 
 * Role-based navigation structure:
 * - If no role selected: show RoleSelectScreen
 * - User role: simplified stack (Dashboard, AlertHistory, Settings)
 * - Caregiver role: bottom tabs (Dashboard, Map, Control, Alerts) + Settings
 */

import React from 'react';
import { ActivityIndicator, View, StyleSheet, TouchableOpacity, Text } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';

import { useSettingsStore } from '../stores';
import { colors, typography, spacing } from '../theme';
import {
  RoleSelectScreen,
  AlertHistoryScreen,
  UserDashboardScreen,
  CaregiverDashboardScreen,
  RemoteControlScreen,
} from '../screens';
import { SafeMapScreen } from '../screens/caregiver/SafeMapScreen';
import { SettingsScreen } from '../screens/SettingsScreen';

// Type definitions
export type RootStackParamList = {
  RoleSelect: undefined;
  UserMain: undefined;
  CaregiverMain: undefined;
};

export type UserStackParamList = {
  Dashboard: undefined;
  AlertHistory: undefined;
  Settings: undefined;
};

export type CaregiverTabParamList = {
  Dashboard: undefined;
  Map: { lat?: number; lon?: number } | undefined;
  Control: undefined;
  AlertHistory: undefined;
};

export type CaregiverStackParamList = {
  Tabs: undefined;
  Settings: undefined;
};

const RootStack = createNativeStackNavigator<RootStackParamList>();
const UserStack = createNativeStackNavigator<UserStackParamList>();
const CaregiverStack = createNativeStackNavigator<CaregiverStackParamList>();
const CaregiverTab = createBottomTabNavigator<CaregiverTabParamList>();

// Screen options with back gesture enabled
const screenOptions = {
  headerStyle: {
    backgroundColor: colors.background.secondary,
  },
  headerTintColor: colors.text.primary,
  headerTitleStyle: {
    ...typography.bodyBold,
  },
  contentStyle: {
    backgroundColor: colors.background.primary,
  },
  gestureEnabled: true,  // Enable swipe back gesture
  animation: 'slide_from_right' as const,
};

const tabBarOptions = {
  tabBarStyle: {
    backgroundColor: colors.background.secondary,
    borderTopColor: colors.background.tertiary,
    borderTopWidth: 1,
    height: 60,
    paddingBottom: 8,
    paddingTop: 8,
  },
  tabBarActiveTintColor: colors.accent.primary,
  tabBarInactiveTintColor: colors.text.muted,
  tabBarLabelStyle: {
    ...typography.caption,
    fontSize: 11,
  },
};

// Settings header button component
const SettingsButton: React.FC<{ onPress: () => void }> = ({ onPress }) => (
  <TouchableOpacity onPress={onPress} style={styles.headerButton}>
    <Icon name="cog" size={24} color={colors.text.primary} />
  </TouchableOpacity>
);

/**
 * User Navigation Stack
 * Simplified navigation for wheelchair users with back gesture support
 */
const UserNavigator: React.FC = () => {
  return (
    <UserStack.Navigator screenOptions={screenOptions}>
      <UserStack.Screen
        name="Dashboard"
        component={UserDashboardScreen}
        options={({ navigation }) => ({
          title: 'Wheelchair Monitor',
          headerRight: () => (
            <SettingsButton onPress={() => navigation.navigate('Settings')} />
          ),
        })}
      />
      <UserStack.Screen
        name="AlertHistory"
        component={AlertHistoryScreen}
        options={{ title: 'Alerts' }}
      />
      <UserStack.Screen
        name="Settings"
        component={SettingsScreen}
        options={{ title: 'Settings' }}
      />
    </UserStack.Navigator>
  );
};

/**
 * Caregiver Tab Navigator
 * Full access with bottom tabs
 */
const CaregiverTabNavigator: React.FC = () => {
  return (
    <CaregiverTab.Navigator screenOptions={{ ...tabBarOptions, headerShown: false }}>
      <CaregiverTab.Screen
        name="Dashboard"
        component={CaregiverDashboardScreen}
        options={{
          title: 'Dashboard',
          tabBarIcon: ({ color, size }) => (
            <Icon name="view-dashboard" size={size} color={color} />
          ),
        }}
      />
      <CaregiverTab.Screen
        name="Map"
        component={SafeMapScreen}
        options={{
          title: 'Location',
          tabBarIcon: ({ color, size }) => (
            <Icon name="map-marker" size={size} color={color} />
          ),
        }}
      />
      <CaregiverTab.Screen
        name="Control"
        component={RemoteControlScreen}
        options={{
          title: 'Control',
          tabBarIcon: ({ color, size }) => (
            <Icon name="gamepad-variant" size={size} color={color} />
          ),
        }}
      />
      <CaregiverTab.Screen
        name="AlertHistory"
        component={AlertHistoryScreen}
        options={{
          title: 'Alerts',
          tabBarIcon: ({ color, size }) => (
            <Icon name="bell" size={size} color={color} />
          ),
        }}
      />
    </CaregiverTab.Navigator>
  );
};

/**
 * Caregiver Stack Navigator (wraps tabs + settings)
 */
const CaregiverNavigator: React.FC = () => {
  return (
    <CaregiverStack.Navigator screenOptions={screenOptions}>
      <CaregiverStack.Screen
        name="Tabs"
        component={CaregiverTabNavigator}
        options={({ navigation }) => ({
          title: 'Wheelchair Monitor',
          headerRight: () => (
            <SettingsButton onPress={() => navigation.navigate('Settings')} />
          ),
        })}
      />
      <CaregiverStack.Screen
        name="Settings"
        component={SettingsScreen}
        options={{ title: 'Settings' }}
      />
    </CaregiverStack.Navigator>
  );
};

/**
 * Loading screen while store is hydrating
 */
const LoadingScreen: React.FC = () => (
  <View style={styles.loadingContainer}>
    <ActivityIndicator size="large" color={colors.accent.primary} />
    <Text style={styles.loadingText}>Loading...</Text>
  </View>
);

/**
 * Root Navigator
 * Handles role selection and role-based routing
 */
export const AppNavigator: React.FC = () => {
  const role = useSettingsStore((s) => s.role);
  const hasCompletedOnboarding = useSettingsStore((s) => s.hasCompletedOnboarding);
  const isHydrated = useSettingsStore((s) => s.isHydrated);

  // Wait for store to hydrate from AsyncStorage
  if (!isHydrated) {
    return <LoadingScreen />;
  }

  return (
    <NavigationContainer>
      <RootStack.Navigator
        screenOptions={{
          headerShown: false,
          animation: 'fade',
          gestureEnabled: true,
        }}
      >
        {!hasCompletedOnboarding || !role ? (
          <RootStack.Screen
            name="RoleSelect"
            component={RoleSelectScreen}
          />
        ) : role === 'user' ? (
          <RootStack.Screen
            name="UserMain"
            component={UserNavigator}
          />
        ) : (
          <RootStack.Screen
            name="CaregiverMain"
            component={CaregiverNavigator}
          />
        )}
      </RootStack.Navigator>
    </NavigationContainer>
  );
};

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.background.primary,
  },
  loadingText: {
    ...typography.body,
    color: colors.text.secondary,
    marginTop: spacing.md,
  },
  headerButton: {
    padding: spacing.sm,
    marginRight: spacing.xs,
  },
});
