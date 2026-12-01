/**
 * Chart tokens validated against the app's dark chart surface (#11151D):
 * categorical blue/orange/aqua pass lightness, chroma, CVD, and contrast checks.
 */
export const CHART = {
  surface: '#11151D',
  blue: '#3987E5',
  orange: '#D95926',
  aqua: '#199E70',
  grid: '#232A36',
  axis: '#30394A',
  text: '#9AA4B5',
  textStrong: '#C7CEDA',
  muted: '#5A6476',
} as const

export const SERIES = {
  home: CHART.blue,
  away: CHART.orange,
  inSample: CHART.blue,
  validation: CHART.aqua,
  test: CHART.orange,
} as const

export const STATUS = {
  good: '#0CA30C',
  warning: '#FAB219',
  critical: '#D03B3B',
} as const
