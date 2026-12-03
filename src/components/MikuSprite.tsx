import { useEffect, useLayoutEffect, useRef } from 'react';
import type { RefObject } from 'react';
import { animations, atlasColumns, loadAtlas, loadedAtlas, preloadAtlases } from './mikuAnimations';
import type { PetAnimation } from './mikuAnimations';
import type { Gait } from './useMikuRail';

interface Props {
  animation: PetAnimation;
  replay: number;
  paused: boolean;
  gait: RefObject<Gait>;
}

export function MikuSprite({ animation, replay, paused, gait }: Props) {
  const sprite = useRef<HTMLDivElement>(null);

  useEffect(() => {
    preloadAtlases();
  }, []);

  useLayoutEffect(() => {
    const stage = sprite.current;
    if (!stage || paused) return;

    let canceled = false;
    let timer = 0;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const { url, beats, duration, loop, still, stride } = animations[animation];
    let image: HTMLImageElement | undefined;
    let lastFrame = -1;
    let start = 0;

    function draw(frame: number) {
      if (!stage || !image || frame === lastFrame) return;
      lastFrame = frame;
      const x = (frame % atlasColumns) * -25;
      const y = Math.floor(frame / atlasColumns) * -50;
      image.style.transform = 'translate3d(' + x + '%,' + y + '%,0)';
      if (stage.firstElementChild !== image) stage.replaceChildren(image);
      stage.dataset.frame = String(frame);
      stage.dataset.clip = animation;
    }

    function playTimed() {
      const elapsed = performance.now() - start;
      const phase = loop ? elapsed % duration : elapsed;
      const beat = beats.find((beat) => phase < beat.end) ?? beats[beats.length - 1];
      draw(beat.frame);
      if (beats.length > 1 && beat.end > phase && (loop || beat !== beats[beats.length - 1])) {
        timer = window.setTimeout(playTimed, Math.max(2, beat.end - phase));
      }
    }

    function playStride(phase: number) {
      const time = phase * duration;
      draw((beats.find((beat) => time < beat.end) ?? beats[0]).frame);
    }

    function play() {
      window.clearTimeout(timer);
      gait.current.paint = undefined;
      if (!image) return;
      if (motion.matches) {
        draw(still);
        return;
      }
      start = performance.now();
      if (stride) {
        gait.current.paint = playStride;
        playStride(gait.current.phase);
      } else playTimed();
    }

    function present(decoded: HTMLImageElement) {
      if (canceled) return;
      image = decoded;
      play();
    }
    const cached = loadedAtlas(url);
    if (cached) present(cached);
    else void loadAtlas(url).then(present).catch((error: unknown) => {
      if (!canceled) console.error('Unable to load Miku animation', animation, error);
    });
    motion.addEventListener('change', play);

    return () => {
      canceled = true;
      window.clearTimeout(timer);
      if (gait.current.paint === playStride) gait.current.paint = undefined;
      motion.removeEventListener('change', play);
    };
  }, [animation, replay, paused, gait]);

  return <div ref={sprite} className="miku-edge-sprite" aria-hidden="true" />;
}
