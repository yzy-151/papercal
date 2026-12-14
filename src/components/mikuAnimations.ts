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
const floorStill = [quiet, 2] as const;
const floorHalf = [quiet, 4] as const;
const floorAwake = [quiet, 0, true] as const;
const ropeStill = [ropeExpressions, 0] as const;
const happyHolds = [95, 110, 70, 235, 95, 75, 110, 220];

export interface MikuCel {
  url: string;
  frame: number;
  trackEyes?: boolean;
}

type Frame = number | readonly [url: string, frame: number, trackEyes?: boolean];

function clip(url: string, frames: Frame[], hold: number | number[] = 120, loop = false, still = frames[0], stride = 0) {
  const cel = (frame: Frame): MikuCel => typeof frame === 'number'
    ? { url, frame }
    : { url: frame[0], frame: frame[1], trackEyes: frame[2] };
  let duration = 0;
  const beats = frames.map((frame, index) => {
    duration += typeof hold === 'number' ? hold : hold[index];
    return { ...cel(frame), end: duration };
  });
  const stillCel = cel(still);
  const atlases = [...new Set([stillCel.url, ...beats.map((beat) => beat.url)])];
  return { atlases, beats, duration, loop, still: stillCel, stride };
}

function floorAction(url: string, frames: Frame[], hold: number[], still = frames[0]) {
  return clip(url, [floorStill, floorHalf, ...frames, floorHalf, floorStill],
    [65, 70, ...hold, 80, 110], false, still);
}

function floorPoke(url: string, frames: number[], hold: number[], still: number) {
  return clip(url, [floorAwake, ...frames, floorAwake], [70, ...hold, 165], false, still);
}

export const animations = {
  rest: clip(quiet, [floorStill]),
  alert: clip(quiet, [floorStill, floorHalf, floorAwake], [55, 80, 80], false, floorAwake),
  drowse: clip(quiet, [floorAwake, floorHalf, floorStill], [45, 105, 95], false, floorStill),
  bedtime: floorAction(bedtime, allFrames, [125, 240, 1600, 300, 2100, 850, 330, 220]),
  land: clip(floor, [3, 4, floorHalf, floorStill], [230, 170, 80, 120]),
  music: floorAction(music, [0, 1, 2, 1, 4, 5, 6, 5], [170, 175, 360, 150, 170, 175, 360, 150], 2),
  dance: clip(quiet, [floorStill, floorHalf, 0, [subject, 1], [subject, 3], [subject, 4], [subject, 7], 0, floorHalf, floorStill],
    [130, 105, 125, 355, 200, 355, 200, 145, 110, 475], false, floorStill),
  subjectThree: floorAction(subject, [0, 1, 2, 3, 4, 5, 6, 1, 2, 3, 4, 5, 6, 7],
    [215, 125, 240, 120, 125, 240, 115, 125, 240, 120, 125, 240, 145, 375], 2),
  armyDrill: floorAction(army, allFrames, [310, 225, 220, 115, 325, 260, 175, 450], 2),
  wiggle: floorAction(wiggle, [0, 1, 2, 1, 4, 5, 6, 5], [150, 130, 260, 130, 150, 130, 260, 130], 2),
  walk: clip(walk, allFrames, [145, 120, 95, 110, 145, 120, 95, 110], true, 1, 106),
  run: clip(run, allFrames, [85, 50, 55, 82, 85, 50, 55, 82], true, 3, 152),
  moonwalk: clip(backslide, allFrames, [140, 120, 100, 55, 140, 120, 100, 55], true, 1, 113),
  peek: clip(peek, [0, 1, 0], [130, 280, 100], false, 0),
  enter: clip(peek, [0, 2, 4, 6, floorHalf, floorStill], [140, 150, 135, 95, 50, 50], false, floorStill),
  walkAway: clip(walk, [floorStill, ...allFrames], [55, 105, 95, 95, 105, 105, 95, 95, 105]),
  wallHold: clip(wallExpressions, [0, 4, 0], [4900, 180, 1100], true, 0),
  wallPoke: clip(wallExpressions, [0, 1, 2, 3, 0], [80, 180, 310, 410, 130], false, 3),
  scout: clip(wallExpressions, [0, 4, 1, 4, 0], [180, 680, 330, 780, 240], false, 0),
  wallTired: clip(wallExpressions, [0, 4, 5, 6, 7], [170, 555, 780, 980, 1200], false, 7),
  wallFall: clip(wall, [6, 7], [155, 470], false, 7),
  hang: clip(ropeExpressions, [ropeStill, 7, ropeStill], [6120, 160, 900], true, ropeStill),
  roofCatch: clip(roofCatch, [floorStill, ...allFrames, ropeStill], [55, 85, 108, 115, 138, 140, 127, 128, 120, 70], false, ropeStill),
  ropePoke: clip(ropeExpressions, [0, 1, 2, 3, 0], [80, 210, 340, 370, 130], false, 3),
  ropeTired: clip(ropeExpressions, [0, 4, 5, 6, 7], [160, 670, 710, 900, 1160], false, 7),
  roofFall: clip(rope, [6, 7], [155, 560], false, 7),
  cheer: floorAction(happy, allFrames, happyHolds, 3),
  // Look down, lift both arms, cover the face, peek, and lower the hands.
  shy: floorPoke(shy, allFrames, [65, 85, 105, 135, 325, 115, 115, 95], 4),
  // Pull the shoulders in and shift between bent knees before releasing the grip.
  nervous: floorPoke(nervous, allFrames, [65, 95, 120, 110, 100, 135, 150, 85], 3),
  // Dip, raise the fists and one knee, then put the foot back down.
  happy: floorPoke(happy, [0, 1, 6, 5, 6, 7], [65, 120, 120, 220, 140, 130], 5),
  // Clench the hands, cry, wipe one eye and lower the arm.
  cry: floorPoke(cry, allFrames, [65, 100, 105, 250, 140, 185, 155, 115], 5),
  // Raise one hand to the forehead and wipe down before letting the arm rest.
  sweat: floorPoke(sweat, allFrames, [80, 110, 110, 135, 240, 150, 130, 110], 4),
  // Open the arms for balance, bend the knees, look up, and find the stance again.
  dizzy: floorPoke(dizzy, [0, 1, 2, 3, 5, 6, 7], [85, 110, 195, 130, 200, 140, 115], 2),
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
  const urls = new Set(Object.values(animations).flatMap((animation) => animation.atlases));
  void Promise.allSettled(Array.from(urls, loadAtlas));
}
