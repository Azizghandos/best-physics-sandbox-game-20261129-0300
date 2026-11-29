// TumbleYard — world constants, materials, tools and the fixed terrain.
// One shared playfield: flat ground with a pit in the middle (the bridge
// challenge), a slope up to a high plateau on the right (the cart challenge),
// and a golden height line on the left (the tower challenge).

export const WORLD_WIDTH = 1280;
export const WORLD_HEIGHT = 800;
export const GRAVITY = 1500; // px / s^2, straight down
export const STEP = 1 / 60; // fixed simulation step
export const AIR_DRAG = 0.999; // verlet velocity damping per step
export const MAX_PARTS = 220; // cap so the scene never chokes the solver
export const SNAP_RADIUS = 16; // weld a new beam end onto a nearby joint
export const GRID_SNAP = 8; // beam ends snap to this grid when Shift is held

// The ground is a list of static segments. Points and circles collide with
// every segment, so the pit, the slope and the plateau are all one shape.
export const GROUND_SEGMENTS = [
  { x1: 0, y1: 720, x2: 760, y2: 720 }, // left flat
  { x1: 920, y1: 720, x2: 1060, y2: 720 }, // right flat
  { x1: 1060, y1: 720, x2: 1230, y2: 612 }, // slope up to the plateau
  { x1: 1230, y1: 612, x2: 1280, y2: 612 }, // plateau
  { x1: 760, y1: 720, x2: 760, y2: 800 }, // pit left wall
  { x1: 760, y1: 800, x2: 920, y2: 800 }, // pit floor
  { x1: 920, y1: 720, x2: 920, y2: 800 }, // pit right wall
];

export const PIT = { x0: 760, x1: 920, floorY: 800 };
export const TOWER_LINE_Y = 296; // a tower top above this line wins the tower star
export const TOWER_ZONE = { x0: 60, x1: 460 };
export const FLAG_X = 1196; // a cart part past this line wins the cart star
export const FLAG_Y = 612;
export const TEST_BALL_SPAWN = { x: 700, y: 600 };

// Materials: how each part looks and how much strain its links take before
// snapping. Wood is the workhorse, metal is strong but heavy, rope only
// pulls, never pushes.
export const MATERIALS = {
  wood: {
    label: 'Wood',
    fill: '#b07a3e',
    edge: '#7d5424',
    grain: '#8a5f2c',
    breakStrain: 0.16,
    stiffness: 1,
    density: 1,
  },
  metal: {
    label: 'Metal',
    fill: '#9aa7b5',
    edge: '#5f6d7d',
    grain: '#7c8a99',
    breakStrain: 0.30,
    stiffness: 1,
    density: 1.6,
  },
  rope: {
    label: 'Rope',
    fill: '#d8c08a',
    edge: '#a68d54',
    grain: '#c2a566',
    breakStrain: 0.34,
    stiffness: 1,
    density: 0.4,
  },
  spring: {
    label: 'Spring',
    fill: '#e2574c',
    edge: '#a03a32',
    grain: '#c94a41',
    breakStrain: 0.60,
    stiffness: 0.22,
    density: 0.7,
  },
};

// The build toolbar. Keys 1-8 pick a tool; the same list drives the DOM
// buttons, so the toolbar the player sees and the tools the code knows are
// never out of sync.
export const TOOLS = [
  { id: 'beam', label: 'Beam', key: '1', hint: 'drag to lay a beam, ends weld to joints' },
  { id: 'box', label: 'Box', key: '2', hint: 'click to drop a crate, drag to size it' },
  { id: 'ball', label: 'Ball', key: '3', hint: 'click to drop a bouncy ball' },
  { id: 'wheel', label: 'Wheel', key: '4', hint: 'click to drop a wheel — build carts with it' },
  { id: 'rope', label: 'Rope', key: '5', hint: 'drag to string a rope between two points' },
  { id: 'spring', label: 'Spring', key: '6', hint: 'drag to hook a spring between two points' },
  { id: 'grab', label: 'Grab', key: '7', hint: 'drag parts around, fling them to test a build' },
  { id: 'erase', label: 'Eraser', key: '8', hint: 'click a part to remove it' },
];

export const CHALLENGES = [
  {
    id: 'tower',
    label: 'Tower',
    goal: 'Build a tower whose top crosses the golden line and holds for 2 seconds.',
  },
  {
    id: 'bridge',
    label: 'Bridge',
    goal: 'Span the pit with beams — brace it with triangles — then drop a test ball: it must roll across to the far side.',
  },
  {
    id: 'cart',
    label: 'Cart',
    goal: 'Build a wheeled cart and get any part of it past the chequered flag.',
  },
];
