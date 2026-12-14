import { useEffect, useLayoutEffect, useRef } from 'react';
import type { RefObject } from 'react';
import { animations, atlasColumns, loadAtlas, loadedAtlas, preloadAtlases } from './mikuAnimations';
import type { MikuCel, PetAnimation } from './mikuAnimations';
import { MikuGaze } from './MikuGaze';
import type { Gait } from './useMikuRail';

interface Props {
  animation: PetAnimation;
  replay: number;
  paused: boolean;
  gait: RefObject<Gait>;
  eyes: RefObject<SVGSVGElement | null>;
}

export function MikuSprite({ animation, replay, paused, gait, eyes }: Props) {
  const sprite = useRef<HTMLDivElement>(null);
  const texture = useRef<HTMLDivElement>(null);

  useEffect(() => {
    preloadAtlases();
  }, []);

  useLayoutEffect(() => {
    const stage = sprite.current;
    const atlas = texture.current;
    if (!stage || !atlas || paused) return;

    let canceled = false;
    let timer = 0;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const { atlases, beats, duration, loop, still, stride } = animations[animation];
    let lastCel: MikuCel | undefined;
    let start = 0;

    function draw(cel: MikuCel) {
      const { url, frame } = cel;
      if (!stage || !atlas) return;
      const sameImage = lastCel?.url === url && lastCel.frame === frame;
      if (sameImage && lastCel?.trackEyes === cel.trackEyes) return;
      const image = loadedAtlas(url);
      if (!image) return;
      if (!sameImage && (atlas.firstElementChild !== image || stage.dataset.frame !== String(frame))) {
        const x = (frame % atlasColumns) * -25;
        const y = Math.floor(frame / atlasColumns) * -50;
        image.style.transform = 'translate(' + x + '%,' + y + '%)';
        if (atlas.firstElementChild !== image) atlas.replaceChildren(image);
      }
      lastCel = cel;
      stage.dataset.frame = String(frame);
      stage.dataset.clip = animation;
      stage.toggleAttribute('data-track-eyes', Boolean(cel.trackEyes));
      stage.dataset.celPosition = cel === beats[0] ? 'first' : cel === beats[beats.length - 1] ? 'last' : 'middle';
    }

    function playTimed() {
      const elapsed = performance.now() - start;
      const phase = loop ? elapsed % duration : elapsed;
      const beat = beats.find((beat) => phase < beat.end) ?? beats[beats.length - 1];
      draw(beat);
      if (beats.length > 1 && beat.end > phase && (loop || beat !== beats[beats.length - 1])) {
        timer = window.setTimeout(playTimed, Math.max(2, beat.end - phase));
      }
    }

    function playStride(phase: number) {
      const time = phase * duration;
      draw(beats.find((beat) => time < beat.end) ?? beats[0]);
    }

    function play() {
      if (canceled || !atlases.every(loadedAtlas)) return;
      window.clearTimeout(timer);
      gait.current.paint = undefined;
      if (motion.matches || (animation === 'alert' && stage?.hasAttribute('data-track-eyes'))) {
        draw(still);
        return;
      }
      start = performance.now();
      if (stride) {
        gait.current.paint = playStride;
        playStride(gait.current.phase);
      } else playTimed();
    }

    if (atlases.every(loadedAtlas)) play();
    else void Promise.all(atlases.map(loadAtlas)).then(play).catch((error: unknown) => {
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

  return (
    <div ref={sprite} className="miku-edge-sprite" aria-hidden="true">
      <div ref={texture} />
      <MikuGaze eyes={eyes} />
    </div>
  );
}
