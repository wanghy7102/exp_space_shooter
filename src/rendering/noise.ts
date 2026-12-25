/** Hash integer lattice coordinates to deterministic grayscale samples. */
export function sample(x: number, y: number): number {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Blend four neighboring height samples with smoothstep interpolation. */
export function noise(x: number, y: number): number {
  const i = Math.floor(x),
    j = Math.floor(y);
  const u = x - i,
    v = y - j;
  const a = u * u * (3 - 2 * u),
    b = v * v * (3 - 2 * v);
  const top = sample(i, j) * (1 - a) + sample(i + 1, j) * a;
  const bottom = sample(i, j + 1) * (1 - a) + sample(i + 1, j + 1) * a;
  return top * (1 - b) + bottom * b;
}
