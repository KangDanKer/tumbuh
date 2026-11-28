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
function leafRing(makeSolid, out, cx, cz, y, reach, half, count, c, lift = 0.1) {
  for (let i = 0; i < count; i += 1) {
    const angle = (i / count) * Math.PI * 2 + 0.4;
    const dx = Math.cos(angle);
    const dz = Math.sin(angle);
    const x0 = cx + dx * (reach * 0.5) - half;
    const x1 = cx + dx * (reach * 0.5) + half;
    const z0 = cz + dz * (reach * 0.5) - half;
    const z1 = cz + dz * (reach * 0.5) + half;
    const ax = Math.min(x0, x1);
    const bx = Math.max(x0, x1);
    const az = Math.min(z0, z1);
    const bz = Math.max(z0, z1);
    out.push(box(ax, y, az, bx, y + lift, bz, c));
    if (makeSolid && reach > 0.3) {
      out.push(box(
        ax + dx * 0.1, y + 0.02, az + dz * 0.1,
        bx + dx * 0.1, y + lift * 0.85, bz + dz * 0.1,
        shade(c, 1.14),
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

/** A glowshroom: a chunky pale stalk under a solid domed cap, with a raised middle and a glowing lip. */
export function glowshroom(stalkColor, capColor) {
  const stalk = shade(stalkColor, 0.92);
  const cap = capColor;
  const lip = shade(capColor, 0.78);
  const out = [box(0.4, 0, 0.4, 0.6, 0.42, 0.6, stalk)];
  out.push(box(0.36, 0.4, 0.36, 0.64, 0.5, 0.64, shade(stalk, 0.9)));
  for (const [dx, dz] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
    out.push(box(0.5 + dx * 0.32 - 0.16, 0.34, 0.5 + dz * 0.32 - 0.16, 0.5 + dx * 0.32 + 0.16, 0.46, 0.5 + dz * 0.32 + 0.16, lip, 1.06));
  }
  canopyCourse(out, 0.5, 0.5, 0.42, 0.4, 0.16, cap, lip, 1.18);
  canopyCourse(out, 0.5, 0.5, 0.56, 0.26, 0.14, shade(capColor, 1.12), lip, 1.22);
  out.push(box(0.38, 0.6, 0.38, 0.62, 0.82, 0.62, shade(capColor, 1.26), 1.38));
  out.push(box(0.44, 0.8, 0.44, 0.56, 0.98, 0.56, shade(brighten(cap), 1.3), 1.42));
  return out;
}

function brighten(c) {
  return [Math.min(1, c[0] * 1.18), Math.min(1, c[1] * 1.18), Math.min(1, c[2] * 1.18)];
}

/** A tuft of meadow grass: a solid clump of thick upright blades rooted in a little pad. */
export function grassTuft(color) {
  const out = [];
  out.push(box(0.28, 0, 0.28, 0.72, 0.06, 0.72, shade(color, 0.82)));
  const blades = [
    [0.16, 0.2, 0.5], [0.3, 0.3, 0.66], [0.44, 0.34, 0.46], [0.58, 0.32, 0.3], [0.72, 0.26, 0.52],
    [0.22, 0.5, 0.34], [0.5, 0.56, 0.42], [0.66, 0.48, 0.58],
  ];
  for (const [bx, h, bz] of blades) {
    const c = shade(color, 0.88 + (bx + bz) * 0.3);
    out.push(box(bx - 0.045, 0, bz - 0.045, bx + 0.045, h, bz + 0.045, c));
    if (h > 0.44) out.push(box(bx - 0.045, h, bz - 0.045, bx + 0.045, h + 0.1, bz + 0.045, shade(color, 1.22)));
  }
  return out;
}

/** A meadow flower: a solid stem, two thick leaves and a round petal crown with a glowing heart. */
export function flower(petalColor, heartColor) {
  const stem = shade(petalColor, 0.52);
  const petal = petalColor;
  const out = [
    box(0.46, 0, 0.46, 0.54, 0.46, 0.54, stem),
    box(0.56, 0.08, 0.36, 0.74, 0.2, 0.56, stem),
    box(0.26, 0.14, 0.36, 0.44, 0.24, 0.56, stem),
    box(0.5, 0.16, 0.5, 0.58, 0.26, 0.58, shade(petal, 1.12)),
    box(0.42, 0.2, 0.42, 0.58, 0.3, 0.58, shade(petal, 1.12)),
  ];
  for (const [dx, dz] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
    out.push(box(0.5 + dx * 0.18 - 0.12, 0.44, 0.5 + dz * 0.18 - 0.12, 0.5 + dx * 0.18 + 0.12, 0.26 + 0.18 + 0.16, 0.5 + dz * 0.18 + 0.12, petal));
  }
  out.push(box(0.4, 0.5, 0.4, 0.6, 0.78, 0.6, shade(petal, 1.16)));
  out.push(box(0.44, 0.74, 0.44, 0.56, 0.92, 0.56, shade(petal, 1.3)));
  out.push(box(0.46, 0.9, 0.46, 0.54, 1.06, 0.54, heartColor, 1.4));
  return out;
}

/** A low glowing bloom: a solid bell-shaped cup lifted off the ground, with a bright glowing heart. */
export function emberbloom(petalColor, heartColor) {
  const petal = petalColor;
  const out = [
    box(0.4, 0, 0.4, 0.6, 0.08, 0.6, shade(petal, 0.62)),
    box(0.42, 0.08, 0.42, 0.58, 0.26, 0.58, shade(petal, 1.12)),
    box(0.36, 0.24, 0.36, 0.64, 0.42, 0.64, shade(petal, 1.14)),
    box(0.42, 0.42, 0.42, 0.58, 0.58, 0.58, shade(brighten(petal), 1.16)),
  ];
  for (let i = 0; i < 6; i += 1) {
    const angle = (i / 6) * Math.PI * 2;
    const dx = Math.cos(angle) * 0.26;
    const dz = Math.sin(angle) * 0.26;
    out.push(box(0.5 + dx - 0.12, 0.28, 0.5 + dz - 0.12, 0.5 + dx + 0.12, 0.44, 0.5 + dz + 0.12, i % 2 ? petal : shade(petal, 0.9), 1.14));
  }
  out.push(box(0.38, 0.5, 0.38, 0.62, 0.64, 0.62, heartColor, 1.4));
  out.push(box(0.44, 0.62, 0.44, 0.56, 0.74, 0.56, brighten(heartColor), 1.5));
  return out;
}

/** A field stone: a solid, rounded chunk of grey rock with a mossy cap on top. */
export function pebble(rockColor, mossColor) {
  return [
    box(0.12, 0, 0.18, 0.56, 0.3, 0.6, rockColor),
    box(0.2, 0.28, 0.26, 0.52, 0.44, 0.54, shade(rockColor, 1.08)),
    box(0.5, 0, 0.4, 0.82, 0.24, 0.72, shade(rockColor, 0.9)),
    box(0.54, 0.22, 0.18, 0.84, 0.36, 0.5, shade(rockColor, 0.96)),
    box(0.26, 0.4, 0.28, 0.46, 0.46, 0.46, mossColor),
    box(0.2, 0.4, 0.34, 0.42, 0.46, 0.44, shade(mossColor, 0.86)),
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

/** A creeping blight tendril: thick twisted stalks of solid purple with pale thorns spilling outward. */
export function blightTendril(color) {
  const dark = shade(color, 0.64);
  const mid = shade(color, 0.86);
  const pale = shade(color, 1.34);
  const out = [];
  for (let i = 0; i < 3; i += 1) {
    let x = 0.26 + i * 0.22;
    let z = 0.28 + roll(i, 4) * 0.42;
    for (let seg = 0; seg < 5; seg += 1) {
      const y = seg * 0.16;
      const lean = (roll(i, seg) - 0.5) * 0.2;
      out.push(box(x - 0.07 + lean, y, z - 0.07, x + 0.07 + lean, y + 0.16, z + 0.07, seg % 2 ? dark : mid));
      x += lean;
      z += (roll(seg, i + 9) - 0.5) * 0.14;
    }
    out.push(box(x - 0.06, 0.78, z - 0.06, x + 0.06, 0.92, z + 0.06, pale, 1.16));
  }
  return out;
}

/**
 * A planted seed at one of its three stages. `palette` carries the plant's own colours: the leaf
 * green, the bloom colour, the bark of a woody trunk, and whether this seed grows into a tree.
 *
 * Every stage is built from solid voxel boxes, never flat planes. Stage 0 is a small sprout: a
 * fat seed leaf billowing out of a short stalk. Stage 1 is a chunky sapling with a stacked trunk
 * and a round crown of leaves. Stage 2 is mature — a tree gets a tall brown trunk under a wide
 * layered canopy that narrows toward the top, and the soft plants get a broad-bellied bloom stacked
 * from solid leaf, petal and heart blocks.
 */
export function growthModel(stage, palette) {
  const leaf = palette.leaf;
  const bloom = palette.bloom;
  const bark = palette.bark;
  const out = [];
  if (stage === 0) {
    // A short sprout: two puffed seed leaves over a fat stem, all solid boxes.
    out.push(box(0.38, 0.02, 0.38, 0.62, 0.34, 0.62, shade(bark, 0.92)));
    out.push(box(0.16, 0.22, 0.42, 0.46, 0.4, 0.6, shade(leaf, 1.12)));
    out.push(box(0.54, 0.22, 0.42, 0.84, 0.4, 0.6, shade(leaf, 1.02)));
    out.push(box(0.34, 0.34, 0.34, 0.66, 0.46, 0.66, shade(leaf, 1.22)));
    return out;
  }
  if (stage === 1) {
    // A sapling: three stacked trunk blocks and a leafy crown two boxes tall.
    for (let i = 0; i < 3; i += 1) {
      out.push(box(0.42, i * 0.32 + 0.02, 0.42, 0.58, i * 0.32 + 0.3, 0.58, shade(bark, i % 2 ? 1.06 : 0.92)));
    }
    leafRing(true, out, 0.5, 0.5, 0.6, 0.42, 0.13, 5, leaf, 0.16);
    leafRing(true, out, 0.5, 0.5, 0.94, 0.32, 0.11, 5, shade(leaf, 1.08), 0.14);
    out.push(box(0.36, 1.08, 0.36, 0.64, 1.32, 0.64, shade(leaf, 1.2)));
    out.push(box(0.42, 1.3, 0.42, 0.58, 1.5, 0.58, shade(bark, 0.9)));
    return out;
  }
  if (palette.tree) {
    // A tall trunk of stacked brown blocks, narrowing a touch near the crown.
    for (let i = 0; i < 12; i += 1) {
      const w = 0.11 - (i > 8 ? (i - 8) * 0.006 : 0);
      out.push(box(0.5 - w, i * 0.31 + 0.02, 0.5 - w, 0.5 + w, i * 0.31 + 0.28, 0.5 + w, shade(bark, i % 2 ? 1.08 : 0.9)));
    }
    // Two low spurs of wood that carry leaves out past the trunk.
    for (const [dx, dz, h] of [[1.15, 0, 1.5], [-1.15, 0, 1.75], [0, 1.15, 1.62], [0, -1.15, 1.85]]) {
      out.push(box(0.5 + dx * 0.06 - 0.06, h, 0.5 + dz * 0.06 - 0.06, 0.5 + dx * 0.5, h + 0.12, 0.5 + dz * 0.5 + 0.06, shade(bark, 0.94)));
    }
    // Layered canopy courses, wide at the bottom, narrow and taller at the top.
    canopyCourse(out, 0.5, 0.5, 1.42, 2.6, 0.5, leaf, shade(leaf, 0.72));
    canopyCourse(out, 0.5, 0.5, 1.84, 2.2, 0.42, leaf, shade(leaf, 0.7));
    canopyCourse(out, 0.5, 0.5, 2.24, 1.7, 0.36, leaf, shade(leaf, 0.7));
    canopyCourse(out, 0.5, 0.5, 2.62, 1.2, 0.3, leaf, shade(leaf, 0.72));
    canopyCourse(out, 0.5, 0.5, 2.96, 0.7, 0.24, leaf, shade(leaf, 0.74));
    out.push(box(0.28, 3.16, 0.28, 0.72, 3.42, 0.72, shade(leaf, 1.18)));
    // Sunfruit under the canopy: solid glowing cubes on short stalks.
    for (const [fx, fy, fz] of [[0.12, 1.7, 0.86], [0.88, 1.9, 0.12], [0.22, 2.18, 0.12], [0.8, 2.28, 0.88]]) {
      out.push(box(fx - 0.1, fy, fz - 0.1, fx + 0.1, fy + 0.22, fz + 0.1, bloom, 1.32));
    }
    return out;
  }
  // A soft mature plant: a broad stack of leaves, three rings of foliage, and a solid bloom crown.
  for (let i = 0; i < 4; i += 1) {
    out.push(box(0.44, i * 0.34 + 0.02, 0.44, 0.56, i * 0.34 + 0.32, 0.56, shade(leaf, 0.64)));
  }
  leafRing(true, out, 0.5, 0.5, 0.42, 0.5, 0.14, 5, shade(leaf, 0.92), 0.16);
  leafRing(true, out, 0.5, 0.5, 0.78, 0.42, 0.12, 5, leaf, 0.16);
  leafRing(true, out, 0.5, 0.5, 1.12, 0.32, 0.1, 5, shade(leaf, 1.1), 0.12);
  leafRing(true, out, 0.5, 0.5, 1.42, 0.2, 0.08, 5, shade(leaf, 1.18), 0.08);
  const petal = shade(bloom, 1.02);
  for (const [dx, dz] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
    out.push(box(0.5 + dx * 0.22 - 0.12, 1.56, 0.5 + dz * 0.22 - 0.12, 0.5 + dx * 0.22 + 0.12, 1.76, 0.5 + dz * 0.22 + 0.12, petal, 1.08));
  }
  out.push(box(0.34, 1.62, 0.34, 0.66, 1.84, 0.66, shade(bloom, 0.92)));
  out.push(box(0.42, 1.82, 0.42, 0.58, 2.06, 0.58, shade(bloom, 1.24), 1.36));
  return out;
}

/** A small burst of clearing sparkles, for when blight is broken back. */
export function clearBurst(heartColor, highlightColor) {
  const heart = heartColor;
  const out = [];
  for (let i = 0; i < 6; i += 1) {
    const angle = (i / 6) * Math.PI * 2;
    const dx = Math.cos(angle) * 0.22;
    const dz = Math.sin(angle) * 0.22;
    out.push(box(0.5 + dx - 0.1, 0.1, 0.5 + dz - 0.1, 0.5 + dx + 0.1, 0.36, 0.5 + dz + 0.1, heart, 1.28));
  }
  out.push(box(0.42, 0.46, 0.42, 0.58, 0.64, 0.58, highlightColor, 1.4));
  out.push(box(0.46, 0.7, 0.46, 0.54, 0.82, 0.54, shade(highlightColor, 1.18), 1.5));
  return out;
}
