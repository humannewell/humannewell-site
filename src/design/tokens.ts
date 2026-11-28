/**
 * Humannewell design tokens — "Warm Civic Pop".
 *
 * All hexes are machine-sampled from the brand PNGs
 * (`scripts/extract-colorways.py` — exact flat-fill frequencies, not eyeballed):
 *   ground  = the eye's inner-circle tone (saturated rich section ground,
 *             never cream)
 *   ink     = the light-variant background tone (readable on ground,
 *             7.7:1–15:1 WCAG)
 *   heart   = heart fill from the knockout/transparent variants
 *   accent  = the eye's center dot (also the icon_accent tile bg)
 *   paper   = light-variant background tone (inset-card surface)
 */

export type ColorwayName =
  | 'original'
  | 'ocean'
  | 'violet'
  | 'emerald'
  | 'sunset'
  | 'bubblegum'
  | 'teal';

export interface Colorway {
  /** self-referential name (=== its key in `colorways`) */
  name: ColorwayName;
  /** saturated mid-tone section ground (from the mark's inner-circle fill) */
  ground: string;
  /** readable text on that ground (from the dark-variant's paper bg) */
  ink: string;
  /** heart fill hex */
  heart: string;
  /** ring/dot accent hex */
  accent: string;
  /** light inset-card tone for this ground */
  paper: string;
}

export const colorways: Record<ColorwayName, Colorway> = {
  original: {
    name: 'original',
    ground: '#14565C',
    ink: '#FAF5EA',
    heart: '#E5583E',
    accent: '#F4B742',
    paper: '#FAF5EA',
  },
  ocean: {
    name: 'ocean',
    ground: '#0B2A5C',
    ink: '#EEF5FF',
    heart: '#2A7DE1',
    accent: '#FFD23F',
    paper: '#EEF5FF',
  },
  violet: {
    name: 'violet',
    ground: '#2A1048',
    ink: '#F6F0FF',
    heart: '#9157FF',
    accent: '#D4F21A',
    paper: '#F6F0FF',
  },
  emerald: {
    name: 'emerald',
    ground: '#04261C',
    ink: '#E8FBF2',
    heart: '#14B87A',
    accent: '#FFB020',
    paper: '#E8FBF2',
  },
  sunset: {
    name: 'sunset',
    ground: '#3A1204',
    ink: '#FFF1E2',
    heart: '#FF7A1A',
    accent: '#22D3EE',
    paper: '#FFF1E2',
  },
  bubblegum: {
    name: 'bubblegum',
    ground: '#3A0A2A',
    ink: '#FFE9F4',
    heart: '#FF4FA3',
    accent: '#22D3EE',
    paper: '#FFE9F4',
  },
  teal: {
    name: 'teal',
    ground: '#08323A',
    ink: '#E6FBFA',
    heart: '#1FA8A8',
    accent: '#FF8A3D',
    paper: '#E6FBFA',
  },
};

/** Section rotation order for the page flow. */
export const rotation: ColorwayName[] = [
  'original',
  'emerald',
  'ocean',
  'sunset',
  'teal',
  'bubblegum',
  'violet',
];

export const fonts = {
  display: 'Bricolage Grotesque Variable',
  body: 'Hanken Grotesk Variable',
} as const;
