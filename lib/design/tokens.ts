/**
 * Typed mirror of the CSS tokens in app/globals.css, for JS consumers
 * (Recharts, Motion). Keep in sync with the `:root` / `.dark` blocks there.
 */

export const palette = {
  marfil: '#F2ECE2',
  arena: '#F7F2EA',
  crema: '#FDFBF7',
  espresso: '#221913',
  cafe: '#33251B',
  cafeSoft: '#897A68',
  hairline: '#E6DDD0',
  ember: '#C22A1C',
} as const

export type ThemeTokens = {
  canvas: string
  surfaceAlt: string
  paper: string
  ink: string
  inkSoft: string
  mid: string
  hairline: string
  ember: string
  primary: string
  primaryForeground: string
}

export const light: ThemeTokens = {
  canvas: '#F2ECE2',
  surfaceAlt: '#F7F2EA',
  paper: '#FDFBF7',
  ink: '#221913',
  inkSoft: '#33251B',
  mid: '#6B5D4D',
  hairline: '#E6DDD0',
  ember: '#C22A1C',
  primary: '#33251B',
  primaryForeground: '#F2ECE2',
}

export const dark: ThemeTokens = {
  canvas: '#221913',
  surfaceAlt: '#2B2019',
  paper: '#34281F',
  ink: '#F2ECE2',
  inkSoft: '#D9C5AE',
  mid: '#B3A493',
  hairline: '#43362B',
  ember: '#EF7566',
  primary: '#D9C5AE',
  primaryForeground: '#221913',
}

export const themes = { light, dark } as const

export const radii = { interactive: 18, container: 24, nested: 10, small: 6 } as const

export const typeScale = {
  caption: { size: 12, lineHeight: 1.33, tracking: 0.6 },
  body: { size: 14, lineHeight: 1.43, tracking: 0 },
  bodyLg: { size: 16, lineHeight: 1.5, tracking: 0 },
  subheading: { size: 18, lineHeight: 1.56, tracking: 0 },
  headingSm: { size: 24, lineHeight: 1.33, tracking: -0.6 },
  heading: { size: 30, lineHeight: 1.2, tracking: -0.75 },
  headingLg: { size: 36, lineHeight: 1.11, tracking: -0.9 },
  display: { size: 48, lineHeight: 1.1, tracking: -2.4 },
} as const
