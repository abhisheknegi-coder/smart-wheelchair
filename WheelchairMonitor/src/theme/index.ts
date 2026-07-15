/**
 * Theme constants for the Wheelchair Monitor app
 * 
 * Design philosophy: Safety-critical medical app
 * - Dark mode default (varied lighting conditions)
 * - High contrast, functional
 * - Clear color language for status
 */

export const colors = {
  // Background surfaces
  background: {
    primary: '#0A0A0F',      // Main app background
    secondary: '#12121A',    // Card backgrounds
    tertiary: '#1A1A24',     // Elevated surfaces
    overlay: 'rgba(0, 0, 0, 0.85)',
  },

  // Status colors - clear visual language
  status: {
    safe: '#00D26A',         // Green: connected, normal, safe
    warning: '#FFB800',      // Amber: battery <40%, slope >10°
    critical: '#FF3B3B',     // Red: battery <15%, fall, estop, obstacle <50cm
    offline: '#6B7280',      // Gray: disconnected
  },

  // Text
  text: {
    primary: '#FFFFFF',
    secondary: '#9CA3AF',
    muted: '#6B7280',
    inverse: '#0A0A0F',
  },

  // Accent
  accent: {
    primary: '#3B82F6',      // Blue: interactive elements
    secondary: '#8B5CF6',    // Purple: secondary actions
  },

  // Emergency stop button
  emergency: {
    background: '#DC2626',
    backgroundPressed: '#991B1B',
    border: '#EF4444',
    text: '#FFFFFF',
  },

  // Battery indicator
  battery: {
    full: '#00D26A',
    warning: '#FFB800',
    critical: '#FF3B3B',
    empty: '#6B7280',
  },
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
} as const;

export const borderRadius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  full: 9999,
} as const;

export const typography = {
  // Large metric displays
  metric: {
    fontSize: 48,
    fontWeight: '700' as const,
    lineHeight: 56,
  },
  metricUnit: {
    fontSize: 16,
    fontWeight: '500' as const,
    lineHeight: 20,
  },
  
  // Headings
  h1: {
    fontSize: 28,
    fontWeight: '700' as const,
    lineHeight: 34,
  },
  h2: {
    fontSize: 22,
    fontWeight: '600' as const,
    lineHeight: 28,
  },
  h3: {
    fontSize: 18,
    fontWeight: '600' as const,
    lineHeight: 24,
  },
  
  // Body
  body: {
    fontSize: 16,
    fontWeight: '400' as const,
    lineHeight: 22,
  },
  bodyBold: {
    fontSize: 16,
    fontWeight: '600' as const,
    lineHeight: 22,
  },
  
  // Small
  caption: {
    fontSize: 12,
    fontWeight: '500' as const,
    lineHeight: 16,
  },
  label: {
    fontSize: 14,
    fontWeight: '500' as const,
    lineHeight: 18,
  },
} as const;

// Shadow for elevated components
export const shadows = {
  sm: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 2,
  },
  md: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  lg: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 16,
    elevation: 8,
  },
} as const;
