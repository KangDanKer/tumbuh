// Every tuning number and every kind of thing in TUMBUH: the island's size, the blocks and their
// colours, the seeds and the plants they grow into, the items the player carries, the body and its
// reach, the season's length and the number of blooms that ends it.
import {
  blightTendril, clearBurst, emberbloom, flower, glowshroom, grassTuft, pebble, waypost, wildFern,
} from './models.js';

/** The fixed simulation step, in seconds. */
export const STEP = 1 / 60;
/** First-person field of view, in radians. */
export const FOV = Math.PI / 3;
/** The island: a cube of cells `size` wide and deep, `height` tall, with the sea at y = sea. */
export const WORLD = { size: 64, height: 44, sea: 10, base: 14, plot: 16 };
/** The season, in seconds, and the blooms that win the run. */
export const SEASON = 180;
export const GOAL = 6;
/** A watered plant takes this long to reach its next stage. */
export const GROW_TIME = 5.5;
/** Water the can holds, and seconds it takes to refill one unit beside the pond. */
export const WATER_CAP = 6;
export const REFILL_TIME = 0.55;
/** One bloom is one fully grown plant. */
export const BLOOM_NAME = 'Crown Bloom';

export const AIR = 0;
export const GRASS = 1;
export const DIRT = 2;
export const STONE = 3;
export const SOIL = 4;
export const WATER = 5;
export const WOOD = 6;
export const LEAF = 7;
export const MOSS = 8;
export const GLOW = 9;
export const BOULDER = 10;
export const FERN = 11;
export const GLOWSHROOM = 12;
export const BEDROCK = 13;
export const LEAF_DARK = 14;
export const BLIGHT = 15;
export const BLIGHT_TENDRIL = 16;
export const BLIGHT_VEIN = 17;
export const BLIGHT_CROWN = 18;
export const FLOWER_PINK = 19;
export const FLOWER_PALE = 20;
export const GRASS_TUFT = 21;
export const PEBBLE = 22;
export const MOTHER_WOOD = 23;
export const MOTHER_LEAF = 24;
export const SUNFRUIT = 25;
export const WAYPOST = 26;
export const EMBERBLOOM = 27;
export const FLOWER_PALE = 18;
export const GRASS_TUFT = 19;
export const PEBBLE = 20;
export const MOTHER_WOOD = 21;
export const MOTHER_LEAF = 22;
export const SUNFRUIT = 23;
export const WAYPOST = 24;
export const EMBERBLOOM = 25;

/** Parse "#rrggbb" into three floats; a block's faces are this colour times their own shade. */
function rgb(hex) {
  const n = Number.parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

/**
 * Each block kind: its name, whether it stops the player, whether it hides the faces behind it,
 * the shape the mesher draws (cube, model or water), its three face colours and whether it glows.
 * A `model` block is a small stack of voxel boxes inside its cell — the wild plants — and is not
 * solid, so the player can walk through ferns and glowshrooms.
 */
export const BLOCKS = [
  { name: 'Air', solid: false, opaque: false, shape: 'none' },
  { name: 'Meadow Turf', solid: true, opaque: true, shape: 'cube', top: rgb('#7fb85b'), side: rgb('#6f9d4c'), bottom: rgb('#7a5a3a') },
  { name: 'Loam', solid: true, opaque: true, shape: 'cube', top: rgb('#7c5a3c'), side: rgb('#705034'), bottom: rgb('#66492f') },
  { name: 'Grey Stone', solid: true, opaque: true, shape: 'cube', top: rgb('#9ba0a6'), side: rgb('#8d9299'), bottom: rgb('#7c8188') },
  { name: 'Soil Plot', solid: true, opaque: true, shape: 'cube', top: rgb('#5d4530'), side: rgb('#4a3828'), bottom: rgb('#3e3022') },
  { name: 'Pond Water', solid: false, opaque: false, shape: 'water', top: rgb('#6cc6dd'), side: rgb('#4593b4'), bottom: rgb('#3a7f9c') },
  { name: 'Amberwood', solid: true, opaque: true, shape: 'cube', top: rgb('#c29465'), side: rgb('#9a6b41'), bottom: rgb('#8a5e38') },
  { name: 'Fern Frond', solid: true, opaque: true, shape: 'cube', top: rgb('#6fb45f'), side: rgb('#63a85d'), bottom: rgb('#558f4f') },
  { name: 'Cushion Moss', solid: true, opaque: true, shape: 'cube', top: rgb('#82b45b'), side: rgb('#6f9d4a'), bottom: rgb('#5f8a3f') },
  { name: 'Glow Pod', solid: true, opaque: true, shape: 'cube', top: rgb('#b5f0e2'), side: rgb('#8fe6cf'), bottom: rgb('#75ccb8') },
  { name: 'Grey Boulder', solid: true, opaque: true, shape: 'cube', top: rgb('#7d9a5e'), side: rgb('#9aa2a9'), bottom: rgb('#858d94') },
  { name: 'Wild Fern', solid: false, opaque: false, shape: 'model', voxels: wildFern(rgb('#4e9a45')) },
  { name: 'Glowshroom', solid: false, opaque: false, shape: 'model', voxels: glowshroom(rgb('#cfe6bd'), rgb('#9fe8f2')) },
  { name: 'Deep Stone', solid: true, opaque: true, shape: 'cube', top: rgb('#6b7078'), side: rgb('#666b73'), bottom: rgb('#5d6269') },
  { name: 'Deep Canopy', solid: true, opaque: true, shape: 'cube', top: rgb('#4d8f47'), side: rgb('#427c3e'), bottom: rgb('#376c34') },
  { name: 'Creeping Blight', solid: true, opaque: true, shape: 'cube', top: rgb('#5d2f8a'), side: rgb('#3a1f5e'), bottom: rgb('#241536'), glow: true },
  { name: 'Blight Vein', solid: true, opaque: true, shape: 'cube', top: rgb('#7a46b8'), side: rgb('#5a3296'), bottom: rgb('#3a2063') },
  { name: 'Blight Crown', solid: true, opaque: true, shape: 'cube', top: rgb('#9a5ed8'), side: rgb('#7a46b8'), bottom: rgb('#5a3296'), glow: true },
  { name: 'Blight Tendril', solid: false, opaque: false, shape: 'model', voxels: blightTendril(rgb('#9a5ed8')) },
  { name: 'Pink Bells', solid: false, opaque: false, shape: 'model', voxels: flower(rgb('#e79ac0'), rgb('#fff0c8')) },
  { name: 'Moon Daisies', solid: false, opaque: false, shape: 'model', voxels: flower(rgb('#cfe2f2'), rgb('#fff6cf')) },
  { name: 'Meadow Tuft', solid: false, opaque: false, shape: 'model', voxels: grassTuft(rgb('#83bd5c')) },
  { name: 'Field Stones', solid: false, opaque: false, shape: 'model', voxels: pebble(rgb('#8d9299'), rgb('#6f9d4a')) },
  { name: 'Heartwood', solid: true, opaque: true, shape: 'cube', top: rgb('#a9793f'), side: rgb('#7d5228'), bottom: rgb('#6a4522') },
  { name: 'Mother Canopy', solid: true, opaque: true, shape: 'cube', top: rgb('#4f9b45'), side: rgb('#3f8239'), bottom: rgb('#347030') },
  { name: 'Sunfruit', solid: true, opaque: true, shape: 'cube', top: rgb('#ffe0a0'), side: rgb('#f2a94e'), bottom: rgb('#d98b39') },
  { name: 'Waypost', solid: false, opaque: false, shape: 'model', voxels: waypost(rgb('#8a5f36'), rgb('#ffe9a8')) },
  { name: 'Emberbloom', solid: false, opaque: false, shape: 'model', voxels: emberbloom(rgb('#ffb86a'), rgb('#ffe6a8')) },
  { name: 'Blight Vein', solid: true, opaque: true, shape: 'cube', top: rgb('#7a46b8'), side: rgb('#5a3296'), bottom: rgb('#3a2063') },
  { name: 'Blight Crown', solid: true, opaque: true, shape: 'cube', top: rgb('#9a5ed8'), side: rgb('#7a46b8'), bottom: rgb('#5a3296'), glow: true },
  { name: 'Clear', solid: false, opaque: false, shape: 'model', voxels: clearBurst(rgb('#9fe8f2'), rgb('#b8e05a')) },
];

/** The five seeds: what a mature plant gives back, and how big and what colour it grows. */
export const SEEDS = {
  fern: { name: 'Fern', grown: 'Fern Frond', color: '#5aa84e', bark: '#3f6b34', bloom: '#c8f08a', height: 1.05, yield: { leaf: 2, fernSeed: 1 } },
  stonebud: { name: 'Stonebud', grown: 'Grey Stone', color: '#a9b0b7', bark: '#6f7378', bloom: '#e2eadf', height: 0.8, yield: { stone: 3, stonebudSeed: 1 } },
  moss: { name: 'Moss', grown: 'Cushion Moss', color: '#7cae54', bark: '#4f7a36', bloom: '#d7f0a0', height: 0.7, yield: { moss: 2, mossSeed: 1 } },
  amberwood: { name: 'Amberwood', grown: 'a climbable tree', color: '#5aa84e', bark: '#9a6b41', bloom: '#ffd27a', height: 1.2, tree: true },
  glowcap: { name: 'Glowcap', grown: 'Glow Pod', color: '#8fe6cf', bark: '#5f8f86', bloom: '#c4f4e4', height: 0.95, yield: { glow: 2, glowcapSeed: 1 } },
};

/** The ten hotbar items: five seeds, then five blocks; keys 1-9 and 0 choose them. */
export const ITEMS = [
  { key: 'fernSeed', name: 'Fern Seed', kind: 'seed', seed: 'fern', color: '#5aa84e' },
  { key: 'stonebudSeed', name: 'Stonebud Seed', kind: 'seed', seed: 'stonebud', color: '#a9b0b7' },
  { key: 'mossSeed', name: 'Moss Seed', kind: 'seed', seed: 'moss', color: '#7cae54' },
  { key: 'amberwoodSeed', name: 'Amberwood Seed', kind: 'seed', seed: 'amberwood', color: '#b98548' },
  { key: 'glowcapSeed', name: 'Glowcap Seed', kind: 'seed', seed: 'glowcap', color: '#8fe6cf' },
  { key: 'dirt', name: 'Loam', kind: 'block', block: DIRT, color: '#7c5a3c' },
  { key: 'stone', name: 'Grey Stone', kind: 'block', block: STONE, color: '#8d9299' },
  { key: 'wood', name: 'Amberwood', kind: 'block', block: WOOD, color: '#9a6b41' },
  { key: 'leaf', name: 'Fern Frond', kind: 'block', block: LEAF, color: '#63a85d' },
  { key: 'glow', name: 'Glow Pod', kind: 'block', block: GLOW, color: '#8fe6cf' },
];

export const ITEM_BY_KEY = Object.fromEntries(ITEMS.map((item) => [item.key, item]));

/** What the player carries at the start: seeds to try every plant, and blocks to build with. */
export const STARTER = {
  fernSeed: 2,
  stonebudSeed: 2,
  mossSeed: 2,
  amberwoodSeed: 2,
  glowcapSeed: 2,
  dirt: 24,
  stone: 10,
  wood: 8,
  leaf: 8,
  glow: 4,
};

/** What each broken block leaves behind, and the chance a leaf carries an amberwood seed. */
export const DROPS = {
  [GRASS]: [['dirt', 1]],
  [DIRT]: [['dirt', 1]],
  [STONE]: [['stone', 1]],
  [SOIL]: [['dirt', 1]],
  [WOOD]: [['wood', 1]],
  [LEAF]: [['leaf', 1]],
  [MOSS]: [['moss', 1], ['mossSeed', 1]],
  [GLOW]: [['glow', 1]],
  [BOULDER]: [['stone', 2], ['stonebudSeed', 1]],
  [LEAF_DARK]: [['leaf', 1]],
  [FERN]: [['leaf', 1], ['fernSeed', 1]],
  [GLOWSHROOM]: [['glow', 1], ['glowcapSeed', 1]],
  [BLIGHT]: [],
  [BLIGHT_TENDRIL]: [],
  [BLIGHT_VEIN]: [],
  [BLIGHT_CROWN]: [],
  [FLOWER_PINK]: [['fernSeed', 1]],
  [FLOWER_PALE]: [['mossSeed', 1]],
  [GRASS_TUFT]: [],
  [PEBBLE]: [['stone', 1]],
  [MOTHER_WOOD]: [['wood', 2]],
  [MOTHER_LEAF]: [['leaf', 2]],
  [SUNFRUIT]: [['glow', 2]],
  [WAYPOST]: [['wood', 2]],
  [EMBERBLOOM]: [['glow', 1]],
};
export const LEAF_SEED_CHANCE = 0.35;

export const PLAYER = { width: 0.62, height: 1.7, eye: 1.58, speed: 5.2, sprint: 7.6, jump: 8.8, gravity: 26, reach: 5.5 };
export const SKY = [0.66, 0.84, 0.91];
export const FOG = [0.66, 0.84, 0.91];
export const BEST_KEY = 'tumbuh-best-blooms';
