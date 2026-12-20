// Kestrel Cove — Lantern Mail Run: shared constants, course and palette.
// World units are metres. x grows east, z grows south, y is altitude.
// Heading 0 faces north (-z); positive heading turns toward east.
export const GAME_TITLE = 'Kestrel Cove';
export const GAME_SUBTITLE = 'Lantern Mail Run';

export const WORLD = {
  seaLevel: 0,
  runway: { x: 0, z: 0, heading: 0, length: 980, width: 64, elevation: 7 },
  bounds: 9000, // soft turn-back warning beyond this radius
};

export const PLANE = {
  maxSpeed: 92, // m/s, about 179 kt
  stallSpeed: 27,
  rotateSpeed: 34,
  cruiseThrottle: 0.72,
  fuelSeconds: 420,
  missionSeconds: 360,
};

// The mail route: eight lantern rings over the cove, then home to the strip.
// Each ring faces the leg that leads into it; radius is generous early, tighter late.
export const RINGS = [
  { x: -260, y: 300, z: -1500, r: 95, name: 'Harbour Gate' },
  { x: -1050, y: 380, z: -2500, r: 90, name: 'Pine Island' },
  { x: -350, y: 520, z: -3700, r: 85, name: 'Saddle Pass' },
  { x: 850, y: 460, z: -4500, r: 82, name: 'Gull Rock' },
  { x: 1900, y: 560, z: -3600, r: 78, name: 'Lantern Peak' },
  { x: 2150, y: 420, z: -2200, r: 74, name: 'Ferry Crossing' },
  { x: 1300, y: 330, z: -1150, r: 70, name: 'Village Turn' },
  { x: 420, y: 240, z: -700, r: 66, name: 'Final Approach' },
];

export const PALETTE = {
  skyTop: '#2e6fb8',
  skyMid: '#7db8dd',
  skyHorizon: '#f6d9a8',
  sunCore: '#fff3c4',
  sunGlow: 'rgba(255,196,96,0.55)',
  seaDeep: '#14607e',
  seaShallow: '#2e97a8',
  sand: '#e8cf96',
  grass: '#5d9c4e',
  forest: '#35683c',
  rock: '#7a7268',
  snow: '#f4f7f7',
  hud: '#bff3d8',
  hudDim: 'rgba(10,34,38,0.62)',
  gold: '#ffc94d',
  teal: '#37e0c8',
  danger: '#ff5d4d',
};

export const KEYS_HELP = [
  ['W / S or Shift / Ctrl', 'Throttle up / down'],
  ['Arrow keys or mouse', 'Pitch and bank'],
  ['A / D', 'Bank left / right'],
  ['Q / E', 'Rudder'],
  ['B', 'Wheel brake (on ground)'],
  ['C', 'Chase / cockpit camera'],
  ['P or Esc', 'Pause'],
  ['H', 'Help'],
  ['M', 'Mute'],
  ['R', 'Restart run'],
];
