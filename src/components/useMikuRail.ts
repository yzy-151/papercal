import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { floorHome, makeRail, nearestLap, pointOnRail, projectToRail } from './mikuPerimeter';
import type { Edge, Point } from './mikuPerimeter';
import { animations } from './mikuAnimations';

type Travel = 'drag' | 'walk' | 'sneak' | 'fall';
type Motion = 'walk' | 'run' | 'moonwalk' | 'wallFall' | 'roofFall' | null;

interface Visual {
  edge: Edge;
  motion: Motion;
  travel: Travel | null;
  mirrored: boolean;
  landing: number;
}

export interface Gait {
  phase: number;
  scale: number;
  paint?: (phase: number) => void;
}

interface Drop {
  from: Point;
  to: Point;
  distance: number;
  started: number;
  motion: 'roofFall' | 'wallFall';
}

const initialVisual: Visual = { edge: 'bottom', motion: null, travel: null, mirrored: false, landing: 0 };
const stanceHold = 60;

function approach(current: number, target: number, step: number) {
  return current + Math.max(-step, Math.min(step, target - current));
}

export function useMikuRail(node: RefObject<HTMLDivElement | null>, paused: boolean) {
  const initial = makeRail(window.innerWidth, window.innerHeight, 120);
  const track = useRef({
    rail: initial,
    size: 120,
    distance: floorHome(initial),
    goal: null as number | null,
    kind: 'walk' as Travel,
    velocity: 0,
    heading: 0,
    projectedEdge: 'bottom' as Edge,
    frame: 0,
    now: 0,
    moveAt: 0,
    drop: null as Drop | null,
  });
  const gait = useRef<Gait>({ phase: 0, scale: 1 });
  const visual = useRef(initialVisual);
  const [view, setView] = useState(initialVisual);

  const show = useCallback((next: Visual) => {
    const previous = visual.current;
    if (previous.edge === next.edge && previous.motion === next.motion && previous.travel === next.travel
      && previous.mirrored === next.mirrored && previous.landing === next.landing) return;
    visual.current = next;
    setView(next);
  }, []);

  const center = useCallback(() => {
    const { rail, distance } = track.current;
    return pointOnRail(rail, distance);
  }, []);

  const place = useCallback((target?: Point) => {
    const current = track.current;
    const point = center();
    const offset = current.size / 2;
    const element = node.current;
    if (element) {
      const { x, y } = target ?? point;
      element.style.transform = 'translate3d(' + (x - offset) + 'px,' + (y - offset) + 'px,0)';
      const angle = point.angle + 'deg';
      if (element.style.getPropertyValue('--rail-angle') !== angle) {
        element.style.setProperty('--rail-angle', angle);
      }
    }
    return point;
  }, [center, node]);

  const halt = useCallback(() => {
    const current = track.current;
    window.cancelAnimationFrame(current.frame);
    if (current.drop) current.distance = current.drop.distance;
    current.drop = null;
    current.frame = 0;
    current.goal = null;
    current.velocity = 0;
    current.now = 0;
    const point = place();
    show({ ...visual.current, edge: point.edge, motion: null, travel: null });
  }, [place, show]);

  const advance = useCallback(function tick(time: number) {
    const current = track.current;
    current.frame = 0;
    const drop = current.drop;
    if (time < (drop?.started ?? current.moveAt)) {
      current.frame = window.requestAnimationFrame(tick);
      return;
    }
    if (drop) {
      const elapsed = Math.max(0.008, (time - drop.started) / 1000);
      const deltaY = 86 * elapsed + 900 * elapsed ** 2;
      const fallHeight = drop.to.y - drop.from.y;
      const progress = Math.min(1, deltaY / Math.max(1, fallHeight));
      if (progress < 1) {
        place({ x: drop.from.x + (drop.to.x - drop.from.x) * progress ** 3, y: drop.from.y + deltaY });
        show({ ...visual.current, motion: drop.motion, travel: 'fall' });
        current.frame = window.requestAnimationFrame(tick);
        return;
      }
      current.drop = null;
      current.distance = drop.distance;
      const landed = place();
      show({ ...visual.current, edge: landed.edge, motion: null, travel: null, landing: visual.current.landing + 1 });
      return;
    }
    if (current.goal === null) return;
    const { goal, kind } = current;
    const dt = current.now ? Math.min(0.034, (time - current.now) / 1000) : 1 / 60;
    current.now = time;
    const previous = center();
    const remaining = goal - current.distance;
    const sign = Math.sign(remaining);
    const reversing = kind === 'drag' && current.heading !== 0 && sign !== current.heading;
    const acceleration = kind === 'drag' ? 3400 : 1160;
    const cap = kind === 'drag' ? (reversing ? 305 : 515) : kind === 'sneak' ? 275 : 174;
    const preferred = sign * Math.min(cap, Math.sqrt(2 * acceleration * Math.abs(remaining)), Math.abs(remaining) * 14);
    current.velocity = approach(current.velocity, preferred, acceleration * dt);
    const step = approach(0, current.velocity * dt, 9);
    const arrived = Math.abs(remaining) < 0.6 || step * sign >= Math.abs(remaining);
    current.distance = arrived ? goal : current.distance + step;
    const point = place();
    const moved = Math.hypot(point.x - previous.x, point.y - previous.y);
    const direction = Math.sign(step) || sign;

    if (arrived) {
      current.goal = null;
      current.velocity = 0;
      current.now = 0;
      place();
      show({ ...visual.current, edge: point.edge, motion: null, travel: null });
      return;
    }

    if (current.heading === 0) current.heading = direction;
    const moonwalk = kind === 'drag' && current.heading !== direction;
    const mirrored = (moonwalk ? current.heading : direction) < 0;
    const runThreshold = visual.current.motion === 'run' ? 240 : 325;
    const motion = moonwalk ? 'moonwalk' : Math.abs(current.velocity) >= runThreshold ? 'run' : 'walk';
    const stepLength = animations[motion].stride * gait.current.scale;
    gait.current.phase = (gait.current.phase + moved / stepLength) % 1;
    gait.current.paint?.(gait.current.phase);
    show({ ...visual.current, edge: point.edge, mirrored, motion, travel: kind });
    current.frame = window.requestAnimationFrame(tick);
  }, [center, place, show]);

  const travelTo = useCallback((distance: number, kind: Exclude<Travel, 'fall'> = 'walk') => {
    const current = track.current;
    const target = nearestLap(current.rail, distance, current.distance);
    if (current.drop || (Math.abs(target - current.distance) < 0.6 && !current.frame)) return;
    current.kind = kind;
    current.goal = target;
    if (!current.frame) {
      current.now = 0;
      const continuingDrag = kind === 'drag' && current.heading !== 0;
      current.moveAt = continuingDrag ? 0 : performance.now() + stanceHold;
      if (!continuingDrag) {
        gait.current.phase = 0;
        show({ ...visual.current, motion: null, travel: kind });
      }
      current.frame = window.requestAnimationFrame(advance);
    }
  }, [advance, show]);

  const letGo = useCallback(() => {
    const current = track.current;
    const from = center();
    if (current.frame || current.drop || from.edge === 'bottom') return;
    const { bounds, radius } = current.rail;
    const x = Math.min(bounds.right - radius - 4, Math.max(bounds.left + radius + 4, from.x));
    const distance = projectToRail(current.rail, { x, y: bounds.bottom }, 'bottom').distance;
    current.drop = {
      from, distance, to: pointOnRail(current.rail, distance), started: performance.now() + stanceHold,
      motion: from.edge === 'top' ? 'roofFall' : 'wallFall',
    };
    show({ ...visual.current, motion: null, travel: 'fall' });
    current.frame = window.requestAnimationFrame(advance);
  }, [advance, center, show]);

  const beginGrab = useCallback(() => {
    halt();
    const current = track.current;
    current.heading = 0;
    current.projectedEdge = center().edge;
  }, [center, halt]);

  const aimAt = useCallback((point: Point) => {
    const current = track.current;
    const projected = projectToRail(current.rail, point, current.projectedEdge);
    current.projectedEdge = projected.edge;
    travelTo(projected.distance, 'drag');
  }, [travelTo]);

  useLayoutEffect(() => {
    const resize = (first = false) => {
      const current = track.current;
      const previous = center();
      const size = node.current?.offsetWidth || 120;
      const width = window.innerWidth;
      const height = window.innerHeight;
      const old = current.rail.bounds;
      halt();
      current.rail = makeRail(width, height, size);
      current.size = size;
      gait.current.scale = size / 136;
      const next = current.rail.bounds;
      const coordinate = {
        x: next.left + (previous.x - old.left) / (old.right - old.left) * current.rail.width,
        y: next.top + (previous.y - old.top) / (old.bottom - old.top) * current.rail.height,
      };
      current.distance = first ? floorHome(current.rail) : projectToRail(current.rail, coordinate, previous.edge).distance;
      show({ ...visual.current, edge: place().edge });
    };
    resize(true);
    const onResize = () => resize();
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.cancelAnimationFrame(track.current.frame);
      track.current.frame = 0;
    };
  }, [center, halt, node, place, show]);

  useEffect(() => {
    if (paused) halt();
  }, [halt, paused]);

  return { view, track, gait, center, beginGrab, aimAt, travelTo, letGo };
}
