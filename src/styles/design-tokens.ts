export const colors = {
  background: "#0A0A0F",
  surface: "#1A1A2E",
  surfaceElevated: "#2D2D44",
  accent: "#6C5CE7",
  success: "#00B894",
  error: "#E17055",
  textPrimary: "#F8F9FD",
  textSecondary: "#A0A0B0",
} as const;

export type ColorToken = keyof typeof colors;

export const borderRadius = {
  sm: "6px",
  md: "8px",
  lg: "12px",
} as const;

export type BorderRadiusToken = keyof typeof borderRadius;

export const transition = {
  fast: "150ms",
  normal: "200ms",
  slow: "400ms",
} as const;

export type TransitionToken = keyof typeof transition;

export const tokens = {
  colors,
  borderRadius,
  transition,
} as const;

export type Tokens = typeof tokens;
