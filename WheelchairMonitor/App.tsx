/**
 * Wheelchair Monitor App
 * 
 * React Native companion app for ESP32-based wheelchair safety system
 * 
 * Entry point - initializes services and renders navigation
 */

import React, { useEffect } from 'react';
import { StatusBar, LogBox } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AppNavigator } from './src/navigation/AppNavigator';
import { MQTTService, NotificationService } from './src/services';
import { colors } from './src/theme';

// Suppress specific warnings that are not relevant
LogBox.ignoreLogs([
  'ViewPropTypes will be removed',
  'ColorPropType will be removed',
]);

const App: React.FC = () => {
  useEffect(() => {
    // Initialize services on app start
    const initializeServices = async () => {
      try {
        // Initialize notifications
        await NotificationService.initialize();
        console.log('[App] Notification service initialized');

        // Connect to MQTT broker
        await MQTTService.connect();
        console.log('[App] MQTT connection initiated');
      } catch (error) {
        console.error('[App] Service initialization error:', error);
      }
    };

    initializeServices();

    // Cleanup on unmount
    return () => {
      MQTTService.disconnect();
    };
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <StatusBar
          barStyle="light-content"
          backgroundColor={colors.background.primary}
        />
        <AppNavigator />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
};

export default App;
