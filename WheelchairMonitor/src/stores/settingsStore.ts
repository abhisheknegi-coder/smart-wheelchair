/**
 * Settings Store
 * 
 * Persisted user preferences (role selection, max speed, indoor mode)
 */

import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { UserRole } from '../types';

interface SettingsState {
  role: UserRole | null;
  maxSpeed: number;  // 0-255, sent to ESP32 via config topic
  hasCompletedOnboarding: boolean;
  isHydrated: boolean;  // Track if store has loaded from storage
  indoorMode: boolean;  // Indoor mode ignores GPS speed (unreliable indoors)
}

interface SettingsActions {
  setRole: (role: UserRole) => void;
  setMaxSpeed: (speed: number) => void;
  completeOnboarding: () => void;
  resetSettings: () => void;
  setHydrated: () => void;
  setIndoorMode: (enabled: boolean) => void;
}

export type SettingsStore = SettingsState & SettingsActions;

const initialState: SettingsState = {
  role: null,
  maxSpeed: 150,  // Default safe speed
  hasCompletedOnboarding: false,
  isHydrated: false,
  indoorMode: false,
};

export const useSettingsStore = create<SettingsStore>()(
  persist(
    (set) => ({
      ...initialState,

      setRole: (role) => set({ role }),

      setMaxSpeed: (maxSpeed) => {
        // Clamp to valid range
        const clamped = Math.max(0, Math.min(255, maxSpeed));
        set({ maxSpeed: clamped });
      },

      completeOnboarding: () => set({ hasCompletedOnboarding: true }),

      resetSettings: () => set({ ...initialState, isHydrated: true }),
      
      setHydrated: () => set({ isHydrated: true }),
      
      setIndoorMode: (indoorMode) => set({ indoorMode }),
    }),
    {
      name: 'wheelchair-settings',
      storage: createJSONStorage(() => AsyncStorage),
      onRehydrateStorage: () => (state) => {
        // Called after store is rehydrated from storage
        state?.setHydrated();
      },
    }
  )
);
