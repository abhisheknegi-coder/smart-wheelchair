/**
 * Notification Service
 * 
 * Handles local push notifications using @notifee/react-native
 * Works even when app is backgrounded
 */

import notifee, {
  AndroidImportance,
  AndroidCategory,
  AndroidVisibility,
  EventType,
} from '@notifee/react-native';
import { Vibration } from 'react-native';
import type { FallAlertPayload, SOSAlertPayload } from '../types';

// Vibration patterns
const VIBRATION_FALL = [0, 500, 200, 200, 200, 500]; // long-short-short-long
const VIBRATION_SOS = [0, 300, 100, 300, 100, 300, 100, 500]; // urgent SOS pattern

class NotificationServiceClass {
  private channelId: string | null = null;

  /**
   * Initialize notification channels (must call on app start)
   */
  async initialize(): Promise<void> {
    // Request permissions
    await notifee.requestPermission();

    // Create high-priority channel for critical alerts
    this.channelId = await notifee.createChannel({
      id: 'wheelchair-alerts',
      name: 'Wheelchair Alerts',
      importance: AndroidImportance.HIGH,
      sound: 'default',
      vibration: true,
      lights: true,
      lightColor: '#FF3B3B',
    });

    // Set up foreground event handler
    notifee.onForegroundEvent(({ type, detail }) => {
      if (type === EventType.PRESS) {
        console.log('[Notification] User pressed notification:', detail.notification?.id);
        // Navigation handled by app based on notification data
      }
    });

    console.log('[Notification] Service initialized');
  }

  /**
   * Show fall detection alert - CRITICAL priority
   */
  async showFallAlert(data: FallAlertPayload): Promise<void> {
    // Trigger vibration
    Vibration.vibrate(VIBRATION_FALL);

    const timestamp = new Date(data.timestamp * 1000).toLocaleTimeString();
    const coords = `${data.location.lat.toFixed(6)}, ${data.location.lon.toFixed(6)}`;

    await notifee.displayNotification({
      id: 'fall-alert',
      title: 'FALL DETECTED',
      body: `Location: ${coords}\nTime: ${timestamp}`,
      android: {
        channelId: this.channelId!,
        category: AndroidCategory.ALARM,
        visibility: AndroidVisibility.PUBLIC,
        importance: AndroidImportance.HIGH,
        pressAction: { id: 'default' },
        color: '#FF3B3B',
        smallIcon: 'ic_notification', // Must add to android/app/src/main/res
        largeIcon: 'ic_launcher',
        fullScreenAction: { id: 'default' },
        lights: ['#FF3B3B', 500, 500],
        vibrationPattern: VIBRATION_FALL,
      },
      data: {
        type: 'fall',
        lat: String(data.location.lat),
        lon: String(data.location.lon),
      },
    });
  }

  /**
   * Show low battery warning
   */
  async showBatteryWarning(percent: number, voltage: number): Promise<void> {
    await notifee.displayNotification({
      id: 'battery-warning',
      title: 'Low Battery Warning',
      body: `ESP32 battery at ${percent}% (${voltage.toFixed(2)}V)`,
      android: {
        channelId: this.channelId!,
        category: AndroidCategory.STATUS,
        importance: AndroidImportance.DEFAULT,
        pressAction: { id: 'default' },
        color: '#FFB800',
        smallIcon: 'ic_notification',
      },
      data: { type: 'battery' },
    });
  }

  /**
   * Show emergency stop alert
   */
  async showEmergencyAlert(source: string): Promise<void> {
    Vibration.vibrate([0, 300, 100, 300]);

    await notifee.displayNotification({
      id: 'emergency-stop',
      title: 'Emergency Stop Activated',
      body: `Source: ${source}`,
      android: {
        channelId: this.channelId!,
        category: AndroidCategory.ALARM,
        importance: AndroidImportance.HIGH,
        pressAction: { id: 'default' },
        color: '#FF3B3B',
        smallIcon: 'ic_notification',
      },
      data: { type: 'emergency' },
    });
  }

  /**
   * Show SOS alert from wheelchair user (joystick double-click)
   */
  async showSOSAlert(data: SOSAlertPayload): Promise<void> {
    Vibration.vibrate(VIBRATION_SOS);

    const timestamp = new Date(data.timestamp * 1000).toLocaleTimeString();
    const coords = `${data.location.lat.toFixed(6)}, ${data.location.lon.toFixed(6)}`;

    await notifee.displayNotification({
      id: 'sos-alert',
      title: 'SOS - HELP REQUESTED',
      body: `Wheelchair user needs assistance!\nLocation: ${coords}\nTime: ${timestamp}`,
      android: {
        channelId: this.channelId!,
        category: AndroidCategory.ALARM,
        visibility: AndroidVisibility.PUBLIC,
        importance: AndroidImportance.HIGH,
        pressAction: { id: 'default' },
        color: '#FF6600',
        smallIcon: 'ic_notification',
        largeIcon: 'ic_launcher',
        fullScreenAction: { id: 'default' },
        lights: ['#FF6600', 300, 300],
        vibrationPattern: VIBRATION_SOS,
      },
      data: {
        type: 'sos',
        lat: String(data.location.lat),
        lon: String(data.location.lon),
      },
    });
  }

  /**
   * Show device offline warning
   */
  async showDeviceOffline(): Promise<void> {
    await notifee.displayNotification({
      id: 'device-offline',
      title: 'Wheelchair Offline',
      body: 'Lost connection to wheelchair device',
      android: {
        channelId: this.channelId!,
        category: AndroidCategory.STATUS,
        importance: AndroidImportance.DEFAULT,
        pressAction: { id: 'default' },
        color: '#6B7280',
        smallIcon: 'ic_notification',
      },
      data: { type: 'offline' },
    });
  }

  /**
   * Cancel a specific notification
   */
  async cancel(id: string): Promise<void> {
    await notifee.cancelNotification(id);
  }

  /**
   * Cancel all notifications
   */
  async cancelAll(): Promise<void> {
    await notifee.cancelAllNotifications();
  }
}

export const NotificationService = new NotificationServiceClass();
