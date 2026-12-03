import quiet from '../assets/miku/animations/quiet-v5.webp';
import music from '../assets/miku/animations/music.webp';
import wiggle from '../assets/miku/animations/wiggle.webp';
import walk from '../assets/miku/animations/walk.webp';
import run from '../assets/miku/animations/run.webp';
import backslide from '../assets/miku/animations/backslide.webp';
import floor from '../assets/miku/animations/floor-v5.webp';
import bedtime from '../assets/miku/animations/bedtime-v5.webp';
import wall from '../assets/miku/animations/wall-v4.webp';
import rope from '../assets/miku/animations/roof-v4.webp';
import wallExpressions from '../assets/miku/animations/wall-expressions.webp';
import ropeExpressions from '../assets/miku/animations/rope-expressions.webp';
import roofCatch from '../assets/miku/animations/roof-catch.webp';
import peek from '../assets/miku/animations/entrance-v5.webp';
import subject from '../assets/miku/animations/subject-three.webp';
import army from '../assets/miku/animations/army-drill.webp';
import shy from '../assets/miku/animations/shy.webp';
import nervous from '../assets/miku/animations/nervous.webp';
import happy from '../assets/miku/animations/happy.webp';
import cry from '../assets/miku/animations/cry.webp';
import sweat from '../assets/miku/animations/sweat.webp';
import dizzy from '../assets/miku/animations/dizzy.webp';

export const cellSize = 192;
export const atlasColumns = 4;

const allFrames = [0, 1, 2, 3, 4, 5, 6, 7];
const reactionFrames = [0, 1, 2, 3, 4, 5, 6, 7];

function clip(url: string, frames: number[], hold: number | number[] = 120, loop = false, still = frames[0], stride = 0) {
  let duration = 0;
  const beats = frames.map((frame, index) => {
    duration += typeof hold === 'number' ? hold : hold[index];
    return { frame, end: duration };
  });
  return { url, beats, duration, loop, still, stride };
}

export const animations = {
  rest: clip(quiet, [0, 1, 0, 1, 0, 4, 2, 4, 0], [2120, 820, 2100, 690, 1700, 65, 104, 68, 400], true, 0),
  attentive: clip(quiet, [0, 4, 2, 4, 3, 0], [45, 65, 90, 65, 265, 60], false, 0),
  bedtime: clip(bedtime, allFrames, [125, 240, 1600, 300, 2100, 850, 330, 220], false, 0),
  land: clip(floor, [3, 4, 0], [230, 170, 200]),
  music: clip(music, [0, 1, 2, 1, 4, 5, 6, 5], [170, 175, 360, 150, 170, 175, 360, 150], true, 2),
  dance: clip(floor, [0, 1, 2, 1, 2, 0], [140, 450, 490, 450, 490, 180], false, 0),
  subjectThree: clip(subject, [0, 1, 2, 3, 4, 5, 6, 1, 2, 3, 4, 5, 6, 7],
    [215, 125, 240, 120, 125, 240, 115, 125, 240, 120, 125, 240, 145, 375], false, 2),
  armyDrill: clip(army, allFrames, [310, 225, 220, 115, 325, 260, 175, 450], false, 2),
  wiggle: clip(wiggle, [0, 1, 2, 1, 4, 5, 6, 5], [150, 130, 260, 130, 150, 130, 260, 130], true, 2),
  walk: clip(walk, allFrames, [145, 120, 95, 110, 145, 120, 95, 110], true, 1, 106),
  run: clip(run, allFrames, [85, 50, 55, 82, 85, 50, 55, 82], true, 3, 152),
  moonwalk: clip(backslide, allFrames, [140, 120, 100, 55, 140, 120, 100, 55], true, 1, 113),
  peek: clip(peek, [0, 1, 0], [130, 280, 100], false, 0),
  enter: clip(peek, [0, 2, 4, 6, 7], [140, 150, 135, 110, 85], false, 7),
  walkAway: clip(walk, [0, 1, 2, 3, 4, 5, 6, 7], [105, 95, 95, 105, 105, 95, 95, 105], true, 0),
  wallHold: clip(wallExpressions, [0, 4, 0], [4900, 180, 1100], true, 0),
  wallPoke: clip(wallExpressions, [0, 1, 2, 3, 0], [80, 180, 310, 410, 130], false, 3),
  scout: clip(wallExpressions, [0, 4, 1, 4, 0], [180, 680, 330, 780, 240], false, 0),
  wallTired: clip(wallExpressions, [0, 4, 5, 6, 7], [170, 555, 780, 980, 1200], false, 7),
  wallFall: clip(wall, [6, 7], [155, 470], false, 7),
  hang: clip(ropeExpressions, [0, 7, 0], [6120, 160, 900], true, 0),
  roofCatch: clip(roofCatch, allFrames, [85, 108, 115, 138, 140, 127, 128, 169], false, 7),
  ropePoke: clip(ropeExpressions, [0, 1, 2, 3, 0], [80, 210, 340, 370, 130], false, 3),
  ropeTired: clip(ropeExpressions, [0, 4, 5, 6, 7], [160, 670, 710, 900, 1160], false, 7),
  roofFall: clip(rope, [6, 7], [155, 560], false, 7),
  shy: clip(shy, reactionFrames, [100, 95, 115, 165, 330, 155, 115, 130], false, 4),
  nervous: clip(nervous, [0, 1, 2, 3, 4, 3, 5, 6, 7], [85, 100, 160, 65, 75, 60, 205, 110, 145], false, 3),
  happy: clip(happy, reactionFrames, [95, 110, 70, 235, 95, 75, 110, 220], false, 3),
  cry: clip(cry, reactionFrames, [125, 120, 140, 210, 260, 150, 150, 180], false, 4),
  sweat: clip(sweat, reactionFrames, [110, 105, 115, 220, 185, 135, 150, 145], false, 3),
  dizzy: clip(dizzy, reactionFrames, [100, 95, 130, 115, 160, 120, 140, 220], false, 4),
};

export type PetAnimation = keyof typeof animations;
export const pokeAnimations = ['shy', 'nervous', 'happy', 'cry', 'sweat', 'dizzy'] as const;

export function animationDuration(name: PetAnimation) {
  return animations[name].duration;
}

const decoded = new Map<string, Promise<HTMLImageElement>>();
const loaded = new Map<string, HTMLImageElement>();

export function loadedAtlas(url: string) {
  return loaded.get(url);
}

export function loadAtlas(url: string) {
  const cached = decoded.get(url);
  if (cached) return cached;

  const image = new Image();
  image.className = 'miku-edge-texture';
  image.alt = '';
  image.draggable = false;
  image.src = url;
  const ready = image.decode().then(() => {
    loaded.set(url, image);
    return image;
  }).catch((error: unknown) => {
    decoded.delete(url);
    throw error;
  });
  decoded.set(url, ready);
  return ready;
}

export function preloadAtlases() {
  const urls = new Set(Object.values(animations).map((animation) => animation.url));
  void Promise.allSettled(Array.from(urls, loadAtlas));
}
