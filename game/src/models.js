// The voxel models TUMBUH's plants are made of. Nothing here is a flat card: every plant, rock and
// flower is a stack of solid boxes inside its cell (0..1 across, y up, and a big plant may stand
// taller than its own cell), which the mesher draws as real cubes with their hidden faces dropped.
// A grown seed is a little tree: a trunk of stacked brown blocks under a canopy of layered green
// blocks that is wide at the bottom and narrow at the top, and each stage — sprout, sapling, mature —
// is a different silhouette rather than a scaled copy.

const clamp = (n) => Math.max(0, Math.min(1, n));

/** A colour, lightened (f > 1) or shaded (f < 1) without leaving the 0..1 range. */
export function shade(color, f) {
  return [clamp(color[0] * f), clamp(color[1] * f), clamp(color[2] * f)];
}

/** One box of a model: two opposite corners, a colour and how much it glows. */
const box = (x0, y0, z0, x1, y1, z1, c, glow = 1) => ({ x0, y0, z0, x1, y1, z1, c, glow });

/** A fixed roll from two small integers, so a shape looks the same on every rebuild. */
function roll(i, j) {
  let h = (Math.imul(i + 31, 374761393) ^ Math.imul(j + 17, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** A chunky cube of leaves, `s` wide, centred on (cx, cz) at height y. */
function leafBlock(out, cx, cz, y, s, c, glow = 1) {
  out.push(box(cx - s / 2, y, cz - s / 2, cx + s / 2, y + s * 0.72, cz + s / 2, c, glow));
}

/**
 * A canopy course: a square ring of leaf cubes `half` out from the trunk, ragged at the rim and a
 * shade darker there, so the layers read as clumps rather than as one slab.
 */
function canopyCourse(out, cx, cz, y, half, size, leaf, dark, glow = 1) {
  const steps = Math.max(1, Math.round((half * 2) / size));
  for (let i = 0; i <= steps; i += 1) {
    for (let j = 0; j <= steps; j += 1) {
      const ox = cx - half + i * size;
      const oz = cz - half + j * size;
      const edge = i === 0 || j === 0 || i === steps || j === steps;
      if (edge && roll(i + y * 10, j) < 0.28) continue;
      const corner = (i === 0 || i === steps) && (j === 0 || j === steps);
      if (corner && half > size) continue;
      const tone = roll(i + 3, j + Math.round(y * 7));
      const c = edge || tone < 0.34 ? shade(dark, 0.96 + tone * 0.1) : shade(leaf, 0.94 + tone * 0.14);
      leafBlock(out, ox, oz, y, size, c, glow);
    }
  }
}

/** A ring of `count` solid leaf blocks around a stalk at height `y`, each reaching `reach` out. */
function leafRing(out, cx, cz, y, reach, half, count, c, lift = 0.1) {
  for (let i = 0; i < count; i += 1) {
    const angle = (i / count) * Math.PI * 2 + 0.4;
    const dx = Math.cos(angle);
    const dz = Math.sin(angle);
    const x0 = cx + dx * (reach * 0.5) - half;
    const x1 = cx + dx * (reach * 0.5) + half;
    const z0 = cz + dz * (reach * 0.5) - half;
    const z1 = cz + dz * (reach * 0.5) + half;
    out.push(box(Math.min(x0, x1), y, Math.min(z0, z1), Math.max(x0, x1), y + lift, Math.max(z0, z1), c));
    if (reach > 0.3) {
      out.push(box(
        Math.min(x0, x1) + dx * 0.1, y + 0.02, Math.min(z0, z1) + dz * 0.1,
        Math.max(x0, x1) + dx * 0.1, y + lift * 0.8, Math.max(z0, z1) + dz * 0.1,
        shade(c, 1.12),
      ));
    }
  }
}

/** A wild fern: a thick dark stem and three rings of solid fronds that roll outward as they rise. */
export function wildFern(leaf) {
  const stem = shade(leaf, 0.55);
  const frond = leaf;
  const tip = shade(leaf, 1.24);
  const out = [box(0.43, 0, 0.43, 0.57, 0.78, 0.57, stem)];
  const tiers = [[0.12, 0.4], [0.3, 0.33], [0.48, 0.25], [0.62, 0.16]];
  for (const [y, reach] of tiers) {
    leafRing(out, 0.5, 0.5, y, reach, 0.1, 4, frond, 0.1);
  }
  out.push(box(0.44, 0.78, 0.44, 0.56, 0.92, 0.56, tip));
  return out;
}

/** A glowshroom: a fat pale stalk under a domed cap of glowing blocks with a raised middle. */
export function glowshroom(stalkColor, capColor) {
  const stalk = shade(stalkColor, 0.9);
  const cap = capColor;
  const lip = shade(capColor, 0.8);
  const out = [box(0.42, 0, 0.42, 0.58, 0.4, 0.58, stalk)];
  // The lip hangs over the stalk, so the cap reads as a dome and not a disc.
  for (const [dx, dz] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
    out.push(box(0.5 + dx * 0.3 - 0.14, 0.34, 0.5 + dz * 0.3 - 0.14, 0.5 + dx * 0.3 + 0.14, 0.46, 0.5 + dz * 0.3 + 0.14, lip, 1.05));
  }
  canopyCourse(out, 0.5, 0.5, 0.44, 0.32, 0.2, cap, lip, 1.15);
  canopyCourse(out, 0.5, 0.5, 0.56, 0.2, 0.16, shade(capColor, 1.1), lip, 1.2);
  out.push(box(0.42, 0.56, 0.42, 0.58, 0.7, 0.58, shade(capColor, 1.22), 1.35));
  return out;
}

/** A tuft of meadow grass: a handful of thin upright blades of different heights. */
export function grassTuft(color) {
  const out = [];
  const blades = [
    [0.2, 0.22, 0.46], [0.34, 0.28, 0.6], [0.48, 0.2, 0.5], [0.62, 0.3, 0.66],
    [0.74, 0.24, 0.44], [0.42, 0.5, 0.34], [0.6, 0.56, 0.38],
  ];
  for (const [bx, bz, h] of blades) {
    const c = shade(color, 0.86 + (bx + bz) * 0.3);
    out.push(box(bx, 0, bz, bx + 0.075, h, bz + 0.075, c));
    if (h > 0.5) out.push(box(bx, h, bz, bx + 0.075, h + 0.09, bz + 0.075, shade(color, 1.2)));
  }
  return out;
}

/** A meadow flower: a stem, two solid leaves, four chunky petals and a glowing heart. */
export function flower(petalColor, heartColor) {
  const stem = shade(petalColor, 0.5);
  const out = [
    box(0.46, 0, 0.46, 0.54, 0.44, 0.54, stem),
    box(0.54, 0.12, 0.44, 0.74, 0.2, 0.56, stem),
    box(0.26, 0.22, 0.44, 0.46, 0.3, 0.56, stem),
  ];
  const petal = petalColor;
  for (const [dx, dz] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
    out.push(box(0.5 + dx * 0.16 - 0.1, 0.44, 0.5 + dz * 0.16 - 0.1, 0.5 + dx * 0.16 + 0.1, 0.58, 0.5 + dz * 0.16 + 0.1, petal));
  }
  out.push(box(0.42, 0.48, 0.42, 0.58, 0.62, 0.58, shade(petalColor, 1.14)));
  out.push(box(0.46, 0.62, 0.46, 0.54, 0.7, 0.54, heartColor, 1.3));
  return out;
}

/** A low glowing bloom that lifts its light off the ground on a short stalk. */
export function emberbloom(petalColor, heartColor) {
  const out = [
    box(0.44, 0, 0.44, 0.56, 0.3, 0.56, shade(petalColor, 0.62)),
    box(0.44, 0.28, 0.44, 0.56, 0.44, 0.56, shade(petalColor, 1.1)),
  ];
  for (let i = 0; i < 6; i += 1) {
    const angle = (i / 6) * Math.PI * 2;
    const dx = Math.cos(angle) * 0.22;
    const dz = Math.sin(angle) * 0.22;
    out.push(box(0.5 + dx - 0.11, 0.3, 0.5 + dz - 0.11, 0.5 + dx + 0.11, 0.42, 0.5 + dz + 0.11, i % 2 ? petalColor : shade(petalColor, 0.9), 1.12));
  }
  out.push(box(0.41, 0.42, 0.41, 0.59, 0.58, 0.59, heartColor, 1.35));
  return out;
}

/** A field stone: three solid chunks of grey rock, one of them mossy on top. */
export function pebble(rockColor, mossColor) {
  return [
    box(0.16, 0, 0.24, 0.5, 0.26, 0.56, rockColor),
    box(0.24, 0.24, 0.3, 0.44, 0.34, 0.5, shade(rockColor, 1.1)),
    box(0.5, 0, 0.4, 0.78, 0.2, 0.66, shade(rockColor, 0.9)),
    box(0.32, 0.24, 0.34, 0.46, 0.3, 0.48, mossColor),
  ];
}

/** The waypost beside the pond: a post, a plank with an arrow head, and a little roof. */
export function waypost(woodColor, arrowColor) {
  const wood = woodColor;
  return [
    box(0.44, 0, 0.44, 0.56, 1.3, 0.56, shade(wood, 0.88)),
    box(0.12, 0.72, 0.45, 0.5, 0.94, 0.55, shade(wood, 1.14)),
    box(0.5, 0.72, 0.45, 0.76, 0.94, 0.55, shade(wood, 1.14)),
    box(0.76, 0.78, 0.45, 0.88, 0.88, 0.55, shade(wood, 1.14)),
    box(0.76, 0.75, 0.45, 0.84, 0.91, 0.55, arrowColor, 1.25),
    box(0.84, 0.79, 0.46, 0.99, 0.87, 0.54, arrowColor, 1.3),
    box(0.44, 1.3, 0.42, 0.56, 1.36, 0.58, shade(wood, 0.7)),
  ];
}

/** A creeping blight tendril: twisted dark stalks with pale thorns, spilling out of its cell. */
export function blightTendril(color) {
  const dark = shade(color, 0.66);
  const pale = shade(color, 1.35);
  const out = [];
  for (let i = 0; i < 3; i += 1) {
    let x = 0.28 + i * 0.22;
    let z = 0.3 + roll(i, 4) * 0.4;
    for (let seg = 0; seg < 4; seg += 1) {
      const y = seg * 0.16;
      const lean = (roll(i, seg) - 0.5) * 0.18;
      out.push(box(x - 0.06 + lean, y, z - 0.06, x + 0.06 + lean, y + 0.15, z + 0.06, seg % 2 ? dark : shade(color, 0.85)));
      x += lean;
      z += (roll(seg, i + 9) - 0.5) * 0.12;
    }
    out.push(box(x - 0.05, 0.62, z - 0.05, x + 0.05, 0.76, z + 0.05, pale, 1.15));
  }
  return out;
}

/**
 * A planted seed at one of its three stages. `palette` carries the plant's own colours: the leaf
 * green, the bloom colour, the bark of a woody trunk, and whether this seed grows into a tree.
 *
 * Stage 0 is a sprout: one short stalk and two fat seed leaves. Stage 1 is a sapling: a stacked
 * trunk with two rings of leaves. Stage 2 is mature — a tree gets a tall brown trunk under four
 * courses of canopy that narrow as they rise, and the soft plants get a tall stalk, three rings of
 * leaves and a solid bloom head with a glowing fruit at its heart.
 */
export function growthModel(stage, palette) {
  const leaf = palette.leaf;
  const bloom = palette.bloom;
  const bark = palette.bark;
  const out = [];
  if (stage === 0) {
    out.push(box(0.44, 0, 0.44, 0.56, 0.3, 0.56, shade(bark, 0.95)));
    out.push(box(0.14, 0.24, 0.42, 0.44, 0.36, 0.58, leaf));
    out.push(box(0.56, 0.24, 0.42, 0.86, 0.36, 0.58, shade(leaf, 1.08)));
    out.push(box(0.42, 0.3, 0.42, 0.58, 0.46, 0.58, shade(leaf, 1.2)));
    return out;
  }
  if (stage === 1) {
    for (let i = 0; i < 3; i += 1) {
      out.push(box(0.42, i * 0.28 + 0.01, 0.42, 0.58, i * 0.28 + 0.27, 0.58, shade(bark, i % 2 ? 1.06 : 0.94)));
    }
    leafRing(out, 0.5, 0.5, 0.56, 0.36, 0.11, 4, leaf, 0.12);
    leafRing(out, 0.5, 0.5, 0.72, 0.28, 0.1, 4, shade(leaf, 1.08), 0.12);
    out.push(box(0.4, 0.84, 0.4, 0.6, 1.02, 0.6, shade(leaf, 1.18)));
    out.push(box(0.44, 1.02, 0.44, 0.56, 1.12, 0.56, shade(bloom, 1.1), 1.15));
    return out;
  }
  if (palette.tree) {
    // The trunk: stacked brown blocks with a hairline seam so every block reads on its own.
    for (let i = 0; i < 8; i += 1) {
      const w = i < 5 ? 0.12 : 0.1;
      out.push(box(0.5 - w, i * 0.29 + 0.01, 0.5 - w, 0.5 + w, i * 0.29 + 0.27, 0.5 + w, shade(bark, i % 2 ? 1.08 : 0.9)));
    }
    // Two low branches that carry leaves out past the trunk.
    for (const [dx, dz, by] of [[1, 0, 1.5], [-1, 0, 1.75], [0, 1, 1.62], [0, -1, 1.85]]) {
      out.push(box(0.5 + dx * 0.1 - 0.06, by, 0.5 + dz * 0.1 - 0.06, 0.5 + dx * 0.48, by + 0.1, 0.5 + dz * 0.48 + 0.06, shade(bark, 0.96)));
    }
    canopyCourse(out, 0.5, 0.5, 1.48, 1.05, 0.4, leaf, shade(leaf, 0.72));
    canopyCourse(out, 0.5, 0.5, 1.92, 0.86, 0.34, leaf, shade(leaf, 0.7));
    canopyCourse(out, 0.5, 0.5, 2.34, 0.62, 0.28, leaf, shade(leaf, 0.7));
    canopyCourse(out, 0.5, 0.5, 2.72, 0.34, 0.22, leaf, shade(leaf, 0.72));
    out.push(box(0.4, 2.96, 0.4, 0.6, 3.14, 0.6, shade(leaf, 1.16)));
    // Sunfruit hanging under the canopy: solid, glowing and easy to see from the path.
    for (const [fx, fy, fz] of [[0.1, 1.62, 0.86], [0.9, 1.78, 0.2], [0.24, 2.1, 0.16]]) {
      out.push(box(fx - 0.1, fy, fz - 0.1, fx + 0.1, fy + 0.2, fz + 0.1, bloom, 1.3));
    }
    return out;
  }
  // A soft plant gone to seed: a tall stalk, three rings of broad leaves, and a crown of petals.
  for (let i = 0; i < 5; i += 1) {
    out.push(box(0.45, i * 0.28 + 0.01, 0.45, 0.55, i * 0.28 + 0.26, 0.55, shade(leaf, 0.66)));
  }
  leafRing(out, 0.5, 0.5, 0.34, 0.44, 0.12, 4, shade(leaf, 0.92), 0.14);
  leafRing(out, 0.5, 0.5, 0.66, 0.38, 0.11, 4, leaf, 0.14);
  leafRing(out, 0.5, 0.5, 0.96, 0.3, 0.1, 4, shade(leaf, 1.1), 0.14);
  leafRing(out, 0.5, 0.5, 1.22, 0.2, 0.09, 4, shade(leaf, 1.18), 0.1);
  const petal = shade(bloom, 1.02);
  for (const [dx, dz] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
    out.push(box(0.5 + dx * 0.2 - 0.12, 1.36, 0.5 + dz * 0.2 - 0.12, 0.5 + dx * 0.2 + 0.12, 1.52, 0.5 + dz * 0.2 + 0.12, petal, 1.08));
  }
  out.push(box(0.4, 1.4, 0.4, 0.6, 1.54, 0.6, shade(bloom, 0.92)));
  out.push(box(0.43, 1.54, 0.43, 0.57, 1.7, 0.57, shade(bloom, 1.24), 1.35));
  return out;
}
