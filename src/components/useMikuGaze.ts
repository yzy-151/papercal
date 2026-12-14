import { useLayoutEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { animationDuration } from './mikuAnimations';
import type { Point } from './mikuPerimeter';

type Attention = 'asleep' | 'awake' | 'drowsy';
const dozeDelay = 850;

export function useMikuGaze(anchor: RefObject<HTMLDivElement | null>, enabled: boolean, keepAwake = false) {
  const eyes = useRef<SVGSVGElement>(null);
  const pointer = useRef<Point | null>(null);
  const watching = useRef(false);
  const [attention, setAttention] = useState<Attention>('asleep');

  useLayoutEffect(() => {
    let frame = 0;
    let timer = 0;
    let bounds = enabled ? anchor.current?.getBoundingClientRect() : undefined;
    if (!enabled) {
      watching.current = false;
      setAttention('asleep');
      eyes.current?.style.removeProperty('--miku-gaze-x');
      eyes.current?.style.removeProperty('--miku-gaze-y');
    }

    function update() {
      frame = 0;
      if (!bounds?.width) return;
      const point = pointer.current;
      const x = point ? point.x - (bounds.left + bounds.width * .5) : 0;
      const y = point ? point.y - (bounds.top + bounds.height * .4) : 0;
      const distance = Math.hypot(x, y);
      // Keep the wake area a little smaller than the sleep area to avoid flicker at the boundary.
      const withinReach = point !== null && distance <= bounds.width * (watching.current ? 1.02 : .86);
      const stayAwake = withinReach || keepAwake;
      if (stayAwake && !watching.current) {
        window.clearTimeout(timer);
        timer = 0;
        setAttention('awake');
      } else if (!stayAwake && watching.current) {
        timer = window.setTimeout(() => {
          setAttention('drowsy');
          timer = window.setTimeout(() => setAttention('asleep'), animationDuration('drowse'));
        }, dozeDelay);
      }
      watching.current = stayAwake;
      if (withinReach) {
        const range = Math.max(distance, bounds.width * .24);
        eyes.current?.style.setProperty('--miku-gaze-x', (x / range * 3.4).toFixed(2) + 'px');
        eyes.current?.style.setProperty('--miku-gaze-y', (y / range * 2.05).toFixed(2) + 'px');
      }
    }

    function schedule() {
      if (enabled && !frame) frame = window.requestAnimationFrame(update);
    }

    function move(event: PointerEvent) {
      if (event.pointerType !== 'mouse') return;
      pointer.current = { x: event.clientX, y: event.clientY };
      schedule();
    }

    function leave() {
      pointer.current = null;
      schedule();
    }

    function onPointerOut(event: PointerEvent) {
      if (event.pointerType === 'mouse' && !event.relatedTarget) leave();
    }

    function resize() {
      bounds = anchor.current?.getBoundingClientRect();
      schedule();
    }

    window.addEventListener('pointermove', move, { passive: true });
    window.addEventListener('pointerout', onPointerOut);
    window.addEventListener('blur', leave);
    if (enabled) window.addEventListener('resize', resize);
    schedule();

    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerout', onPointerOut);
      window.removeEventListener('blur', leave);
      window.removeEventListener('resize', resize);
    };
  }, [anchor, enabled, keepAwake]);

  return { attention, eyes };
}
