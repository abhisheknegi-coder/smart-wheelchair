/**
 * MQTT Connection Store
 * 
 * Tracks MQTT connection state and device online status
 */

import { create } from 'zustand';
import { MQTT_HEARTBEAT_TIMEOUT_MS } from '../constants/mqtt';
import type { ConnectionStatus } from '../types';

interface MQTTState {
  connectionStatus: ConnectionStatus;
  deviceOnline: boolean;
  lastHeartbeat: number | null;
  reconnectAttempts: number;
}

interface MQTTActions {
  setConnectionStatus: (status: ConnectionStatus) => void;
  setDeviceOnline: (online: boolean) => void;
  updateHeartbeat: () => void;
  incrementReconnectAttempts: () => void;
  resetReconnectAttempts: () => void;
  checkDeviceStatus: () => void;
}

export type MQTTStore = MQTTState & MQTTActions;

export const useMQTTStore = create<MQTTStore>((set, get) => ({
  // Initial state
  connectionStatus: 'disconnected',
  deviceOnline: false,
  lastHeartbeat: null,
  reconnectAttempts: 0,

  // Actions
  setConnectionStatus: (status) => {
    set({ connectionStatus: status });
    if (status === 'connected') {
      get().resetReconnectAttempts();
    }
  },

  setDeviceOnline: (online) => set({ deviceOnline: online }),

  updateHeartbeat: () => {
    set({ 
      lastHeartbeat: Date.now(),
      deviceOnline: true,
    });
  },

  incrementReconnectAttempts: () => {
    set((state) => ({ reconnectAttempts: state.reconnectAttempts + 1 }));
  },

  resetReconnectAttempts: () => set({ reconnectAttempts: 0 }),

  checkDeviceStatus: () => {
    const { lastHeartbeat } = get();
    if (lastHeartbeat === null) {
      set({ deviceOnline: false });
      return;
    }
    
    const timeSinceHeartbeat = Date.now() - lastHeartbeat;
    if (timeSinceHeartbeat > MQTT_HEARTBEAT_TIMEOUT_MS) {
      set({ deviceOnline: false });
    }
  },
}));
