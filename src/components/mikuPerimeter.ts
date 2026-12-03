export type Edge = 'top' | 'right' | 'bottom' | 'left';
export type Point = { x: number; y: number };

export interface Rail {
  bounds: { left: number; right: number; top: number; bottom: number };
  width: number;
  height: number;
  length: number;
  radius: number;
}

const edges: Edge[] = ['top', 'right', 'bottom', 'left'];

export function makeRail(width: number, height: number, size: number): Rail {
  const left = size / 2 + 4;
  const top = size / 2 + 31;
  const right = Math.max(left + 1, width - size / 2 - 4);
  const bottom = Math.max(top + 1, height - size / 2 - 3);
  const w = right - left;
  const h = bottom - top;
  return { bounds: { left, top, right, bottom }, width: w, height: h,
    length: 2 * (w + h), radius: Math.min(20, w / 4, h / 4) };
}

function wrap(distance: number, period: number) {
  return ((distance % period) + period) % period;
}

export function nearestLap(rail: Rail, distance: number, from: number) {
  return from + wrap(distance - from + rail.length / 2, rail.length) - rail.length / 2;
}

export function pointOnRail(rail: Rail, distance: number): Point & { edge: Edge; angle: number } {
  const { left, right, top, bottom } = rail.bounds;
  const { width: w, height: h, length, radius } = rail;
  const distanceOnLap = wrap(distance, length);
  const starts = [0, w, w + h, 2 * w + h, length];
  const corners = [{ x: left, y: top }, { x: right, y: top }, { x: right, y: bottom }, { x: left, y: bottom }];
  const directions = [{ x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }, { x: 0, y: -1 }];
  const index = distanceOnLap < w ? 0 : distanceOnLap < w + h ? 1 : distanceOnLap < 2 * w + h ? 2 : 3;
  const start = starts[index];
  const end = starts[index + 1];
  const edge = edges[index];
  const direction = directions[index];
  const offset = distanceOnLap - start;
  const vertexDistance = offset <= radius ? offset : distanceOnLap - end;
  if (Math.abs(vertexDistance) <= radius) {
    const vertex = offset <= radius ? index : (index + 1) % 4;
    const corner = corners[vertex];
    const before = directions[(vertex + 3) % 4];
    const after = directions[vertex];
    const t = (vertexDistance + radius) / (2 * radius);
    return {
      x: corner.x + radius * (after.x * t ** 2 - before.x * (1 - t) ** 2),
      y: corner.y + radius * (after.y * t ** 2 - before.y * (1 - t) ** 2),
      edge,
      angle: 90 + vertex * 90 + Math.atan2(t, 1 - t) * 180 / Math.PI,
    };
  }
  return {
    x: corners[index].x + offset * direction.x,
    y: corners[index].y + offset * direction.y,
    edge, angle: 180 + index * 90,
  };
}

export function projectToRail(rail: Rail, point: Point, previous?: Edge) {
  const { left, right, top, bottom } = rail.bounds;
  const x = Math.min(right, Math.max(left, point.x));
  const y = Math.min(bottom, Math.max(top, point.y));
  const { width: w, height: h } = rail;
  const candidates = [
    { edge: edges[0], distance: x - left, x, y: top },
    { edge: edges[1], distance: w + y - top, x: right, y },
    { edge: edges[2], distance: w + h + right - x, x, y: bottom },
    { edge: edges[3], distance: 2 * w + h + bottom - y, x: left, y },
  ];
  const score = (candidate: typeof candidates[number]) =>
    Math.hypot(candidate.x - point.x, candidate.y - point.y) - (candidate.edge === previous ? 8 : 0);
  return candidates.reduce((best, candidate) => score(candidate) < score(best) ? candidate : best);
}

export function floorHome(rail: Rail) {
  return rail.width + rail.height + rail.radius + 8;
}

export function bottomNear(rail: Rail, side: 'left' | 'right', offset: number) {
  const inset = Math.min(rail.width / 2, offset);
  return rail.width + rail.height + (side === 'right' ? inset : rail.width - inset);
}

export function verticalEdge(edge: Edge): edge is 'left' | 'right' {
  return edge === 'left' || edge === 'right';
}
