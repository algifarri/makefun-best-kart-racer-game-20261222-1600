// Comet Cove Grand Prix — static configuration: tracks, racers, items, tuning.
// Original game: every name, colour and layout here was invented for this entry.

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const WORLD_W = 2600;
export const WORLD_H = 1800;
export const ROAD_HALF = 96;          // half the drivable road width, world px
export const TOTAL_LAPS = 3;
export const KART_COUNT = 8;

// Two hand-laid circuits. Control points are a closed loop; track.js smooths
// them into a centreline. `theme` drives the procedural scenery in render.js.
export const TRACKS = [
  {
    id: 'cove',
    name: 'Comet Cove',
    tagline: 'Sunny harbour loop — wide sweepers, one cheeky grass shortcut.',
    theme: {
      ground: '#57a75a', groundDark: '#4c9850', sand: '#eed9a4', water: '#2e9bc6',
      waterDeep: '#1f7fab', road: '#4a4f5a', roadEdge: '#f4f1e6', kerbA: '#e5484d',
      kerbB: '#f7f3e8', tree: '#2e7d46', treeTop: '#3fa35c', rock: '#9aa0a8',
      sky: '#bfe8f7', accent: '#ffb703',
    },
    points: [
      [520, 1380], [430, 1050], [560, 760], [920, 600], [1080, 330],
      [1450, 260], [1780, 430], [2050, 360], [2280, 620], [2140, 950],
      [2280, 1240], [1960, 1480], [1560, 1400], [1280, 1560], [900, 1500],
    ],
    // s-fractions (0..1 of a lap) where rows of item crates sit.
    itemRows: [0.035, 0.30, 0.55, 0.80],
    boostPads: [0.22, 0.47, 0.70, 0.93],
  },
  {
    id: 'dunes',
    name: 'Ember Dunes',
    tagline: 'Dusk desert esses — tighter, dustier, boost pads on the exits.',
    theme: {
      ground: '#d9a05b', groundDark: '#c98f47', sand: '#f2cf9a', water: '#7a4a8c',
      waterDeep: '#5d3870', road: '#55504e', roadEdge: '#ffe9c9', kerbA: '#ff7b39',
      kerbB: '#fff3df', tree: '#7a8c3f', treeTop: '#97ab52', rock: '#b08968',
      sky: '#ffd9a0', accent: '#ff5964',
    },
    points: [
      [480, 1420], [380, 1080], [640, 880], [560, 560], [900, 380],
      [1240, 560], [1520, 330], [1880, 420], [2040, 720], [2320, 900],
      [2160, 1260], [1780, 1500], [1400, 1330], [1080, 1540], [760, 1500],
    ],
    itemRows: [0.08, 0.30, 0.55, 0.80],
    boostPads: [0.18, 0.42, 0.66, 0.90],
  },
];

// The grid: you are Pip in the teal kart; seven rivals with distinct colours,
// names and driving personalities (skill = pace, nerve = cornering bravery).
export const RACERS = [
  { name: 'Pip (you)', short: 'PIP', body: '#12b5a5', trim: '#0b6e63', helmet: '#ffd166', skill: 1.0, nerve: 0.8 },
  { name: 'Bramble', short: 'BRA', body: '#e5484d', trim: '#8f2329', helmet: '#f7f3e8', skill: 1.0, nerve: 0.95 },
  { name: 'Noodle', short: 'NOO', body: '#ffb703', trim: '#b97e02', helmet: '#274156', skill: 0.985, nerve: 0.7 },
  { name: 'Vesper', short: 'VES', body: '#7b5ea7', trim: '#4c3570', helmet: '#ffd6ff', skill: 1.005, nerve: 0.85 },
  { name: 'Tumble', short: 'TUM', body: '#3a86ff', trim: '#1d4f9c', helmet: '#ffffff', skill: 0.97, nerve: 0.6 },
  { name: 'Pickle', short: 'PIC', body: '#57cc4f', trim: '#2f7d2a', helmet: '#fff3b0', skill: 0.99, nerve: 0.75 },
  { name: 'Sable', short: 'SAB', body: '#343a40', trim: '#121417', helmet: '#ff5964', skill: 1.01, nerve: 1.0 },
  { name: 'Mochi', short: 'MOC', body: '#ff8fab', trim: '#c94f78', helmet: '#ffffff', skill: 0.975, nerve: 0.65 },
];

export const DIFFICULTIES = [
  { id: 'rookie', name: 'Rookie', aiPace: 0.90, blurb: 'Friendly rivals, learn the lines.' },
  { id: 'pro', name: 'Pro', aiPace: 0.985, blurb: 'A fair fight for the trophy.' },
  { id: 'legend', name: 'Legend', aiPace: 1.045, blurb: 'Rivals brake late and mean it.' },
];

// Items you pick up from the glowing crates. Weighted by race position in
// state.js: leaders get defence, trailers get comebacks.
export const ITEMS = {
  boost:  { name: 'Comet Boost', glyph: '»', color: '#ffb703', blurb: 'A burst of comet fire. Hold on!' },
  shield: { name: 'Bubble Shield', glyph: '◯', color: '#4cc9f0', blurb: 'Blocks one hit, then pops.' },
  slick:  { name: 'Ink Slick', glyph: '●', color: '#343a40', blurb: 'Dropped behind you. Spins whoever touches it.' },
  orb:    { name: 'Seeker Orb', glyph: '✦', color: '#ff5964', blurb: 'Homes in on the kart ahead and spins it once.' },
};

export const TUNING = {
  maxSpeed: 432,        // world px per second on road
  boostSpeed: 598,
  offroadSpeed: 235,
  accel: 430,
  brake: 620,
  reverseSpeed: 150,
  steerRate: 2.55,      // rad/s at full lock, scaled by speed
  grip: 7.5,            // lateral velocity decay on road
  driftGrip: 2.1,
  driftSteer: 3.4,
  kartRadius: 26,
};
