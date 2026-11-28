// The little burst of life every action throws into the air: soil and green specks for planting,
// falling blue drops for watering, motes drifting up out of a plant that grows, gold sparks for a
// harvest, dark purple flakes where the blight takes the ground. Particles are plain numbers here;
// the renderer turns them into small squares that always face the eye.

const rgb = (hex) => {
  const n = Number.parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

const PALETTE = {
  plant: { colors: ['#7c5a3c', '#8fd06a', '#5aa84e'], count: 16, speed: 2.2, up: 2.4, life: 0.7, size: 0.075, gravity: 7 },
  water: { colors: ['#8ad9ec', '#62b9d8', '#cdf1fb'], count: 20, speed: 1.4, up: 3.2, life: 0.85, size: 0.06, gravity: 11 },
  grow: { colors: ['#a9e07e', '#d7f0a0', '#6fb45f'], count: 14, speed: 0.7, up: 1.5, life: 1.15, size: 0.065, gravity: -0.7 },
  harvest: { colors: ['#ffd27a', '#ffe9a8', '#efbd6a'], count: 22, speed: 2.6, up: 2.8, life: 0.9, size: 0.075, gravity: 6.5 },
  bloom: { colors: ['#c8f08a', '#f0cf8a', '#e79ac0', '#fff0c8'], count: 28, speed: 3, up: 3.4, life: 1.3, size: 0.08, gravity: 4 },
  wilt: { colors: ['#8a4fb0', '#5d3480', '#3a2050'], count: 18, speed: 0.8, up: 1.2, life: 1.4, size: 0.075, gravity: -0.5 },
  blight: { colors: ['#8a4fb0', '#6a3a8f', '#4b2a63'], count: 10, speed: 0.5, up: 0.9, life: 2.1, size: 0.07, gravity: -0.35 },
  break: { colors: ['#9aa2a9', '#7d9a5e', '#c29465'], count: 14, speed: 2, up: 2.6, life: 0.65, size: 0.07, gravity: 9 },
  place: { colors: ['#d9cbb0', '#b8a888'], count: 8, speed: 1.1, up: 1.1, life: 0.5, size: 0.05, gravity: 5 },
};

const LIMIT = 520;

export function createParticles() {
  const list = [];
  let seed = 1234567;
  const rand = () => {
    seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };

  /** Throw one burst of a named kind out of a point in the world. */
  function burst(kind, x, y, z) {
    const spec = PALETTE[kind];
    if (!spec) return;
    const colors = spec.colors.map(rgb);
    for (let i = 0; i < spec.count && list.length < LIMIT; i += 1) {
      const angle = rand() * Math.PI * 2;
      const spread = rand() * spec.speed;
      const life = spec.life * (0.7 + rand() * 0.6);
      list.push({
        x: x + (rand() - 0.5) * 0.5,
        y: y + rand() * 0.4,
        z: z + (rand() - 0.5) * 0.5,
        vx: Math.cos(angle) * spread,
        vy: spec.up * (0.4 + rand() * 0.8),
        vz: Math.sin(angle) * spread,
        life,
        max: life,
        size: spec.size * (0.65 + rand() * 0.7),
        color: colors[Math.floor(rand() * colors.length)],
        gravity: spec.gravity,
      });
    }
  }

  /** One step of every particle; they sink or lift, fade, and are dropped when spent. */
  function update(dt) {
    for (let i = list.length - 1; i >= 0; i -= 1) {
      const p = list[i];
      p.life -= dt;
      if (p.life <= 0) {
        list.splice(i, 1);
        continue;
      }
      p.vy -= p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vx *= 0.98;
      p.vz *= 0.98;
    }
  }

  function clear() {
    list.length = 0;
  }

  return { burst, update, clear, list };
}
