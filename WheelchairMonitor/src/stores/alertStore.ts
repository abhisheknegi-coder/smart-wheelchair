/**
 * Alert Store
 * 
 * Stores alert history and manages alert state
 */

import { create } from 'zustand';
import type { Alert, AlertType } from '../types';

interface AlertState {
  alerts: Alert[];
  activeModal: Alert | null;  // Currently showing modal
}

interface AlertActions {
  addAlert: (type: AlertType, data: Record<string, unknown>) => Alert;
  acknowledgeAlert: (id: string) => void;
  showModal: (alert: Alert) => void;
  dismissModal: () => void;
  clearAlerts: () => void;
  getUnacknowledgedCount: () => number;
}

export type AlertStore = AlertState & AlertActions;

const generateId = () => `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

export const useAlertStore = create<AlertStore>((set, get) => ({
  alerts: [],
  activeModal: null,

  addAlert: (type, data) => {
    const alert: Alert = {
      id: generateId(),
      type,
      timestamp: Date.now(),
      data,
      acknowledged: false,
    };
    
    set((state) => ({
      alerts: [alert, ...state.alerts].slice(0, 100), // Keep last 100 alerts
    }));
    
    return alert;
  },

  acknowledgeAlert: (id) => {
    set((state) => ({
      alerts: state.alerts.map((alert) =>
        alert.id === id ? { ...alert, acknowledged: true } : alert
      ),
    }));
  },

  showModal: (alert) => set({ activeModal: alert }),

  dismissModal: () => set({ activeModal: null }),

  clearAlerts: () => set({ alerts: [] }),

  getUnacknowledgedCount: () => {
    return get().alerts.filter((a) => !a.acknowledged).length;
  },
}));
