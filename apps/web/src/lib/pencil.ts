const cache = new Map<string, CanvasPattern>();

/** A speckled tile in the ink colour, which gives strokes a graphite grain. */
export function pencilGrain(context: CanvasRenderingContext2D, color: string): CanvasPattern | string {
  const cached = cache.get(color);
  if (cached) return cached;
  const tile = document.createElement("canvas");
  tile.width = tile.height = 48;
  const surface = tile.getContext("2d");
  if (!surface) return color;
  surface.fillStyle = color;
  let seed = 7;
  for (let y = 0; y < 48; y += 1) {
    for (let x = 0; x < 48; x += 1) {
      seed = (seed * 16807) % 2147483647;
      surface.globalAlpha = 0.25 + (seed % 100) / 135;
      surface.fillRect(x, y, 1, 1);
    }
  }
  const pattern = context.createPattern(tile, "repeat");
  if (!pattern) return color;
  cache.set(color, pattern);
  return pattern;
}
