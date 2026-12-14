import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent, RefObject } from 'react';
import { ChevronDown, MessageCircle, Play } from 'lucide-react';
import { CALENDAR_ASSISTANT_NAME } from '../utils/llm';
import { MikuSprite } from './MikuSprite';
import { animationDuration, pokeAnimations } from './mikuAnimations';
import type { PetAnimation } from './mikuAnimations';
import { bottomNear, floorHome, nearestLap, verticalEdge } from './mikuPerimeter';
import type { Edge, Point } from './mikuPerimeter';
import { useMikuRail } from './useMikuRail';
import { useMikuGaze } from './useMikuGaze';
import './MikuEdgePet.css';

const resting: Record<Edge, PetAnimation> = { bottom: 'rest', top: 'hang', right: 'wallHold', left: 'wallHold' };
const arrowEdge: Record<string, Edge> = { ArrowUp: 'top', ArrowRight: 'right', ArrowDown: 'bottom', ArrowLeft: 'left' };
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const shows = [
  { animation: 'subjectThree', label: '科目三' },
  { animation: 'armyDrill', label: '军体拳' },
  { animation: 'music', label: '听歌摇摆' },
  { animation: 'wiggle', label: '扭腰' },
] as const;
type Show = typeof shows[number]['animation'];

interface Props {
  avatarRef: RefObject<HTMLButtonElement | null>;
  chatOpen: boolean;
  paused: boolean;
  exiting: boolean;
  pending: number;
  reaction: number;
  onChat: () => void;
  onTuck: () => void;
  onHidden: () => void;
  onRevealed: () => void;
}

interface Drag {
  id: number;
  start: Point;
  offset: Point;
  moved: boolean;
}

export function MikuEdgePet({
  avatarRef, chatOpen, paused, exiting, pending, reaction, onChat, onTuck, onHidden, onRevealed,
}: Props) {
  const anchor = useRef<HTMLDivElement>(null);
  const { view, track, gait, center, beginGrab, aimAt, travelTo, letGo } = useMikuRail(anchor, paused);
  const { edge, motion, travel, mirrored, landing } = view;
  const drag = useRef<Drag | null>(null);
  const pokeTimer = useRef(0);
  const pokeIndex = useRef(0);
  const actionReplay = useRef(0);
  const lastLanding = useRef(0);
  const swallowClick = useRef(false);
  const introPlayed = useRef(false);
  const [dragging, setDragging] = useState(false);
  const [focusVisible, setFocusVisible] = useState(false);
  const [idle, setIdle] = useState<PetAnimation | null>(null);
  const [idleCycle, setIdleCycle] = useState(0);
  const [joint, setJoint] = useState<'left' | 'right'>('right');
  const [intro, setIntro] = useState<'peek' | 'entering' | 'ready'>(() => reducedMotion() ? 'ready' : 'peek');
  const [departure, setDeparture] = useState<'ready' | 'routing' | 'leaving'>('ready');
  const [roofStage, setRoofStage] = useState<'catch' | 'sway' | null>(null);
  const [landed, setLanded] = useState(false);
  const [poke, setPoke] = useState<{ animation: PetAnimation; replay: number; seenReaction: number; keepAwake: boolean } | null>(null);
  const [showMenu, setShowMenu] = useState(false);
  const [nextShow, setNextShow] = useState<Show | null>(null);
  const showTrigger = useRef<HTMLButtonElement>(null);
  const showOptions = useRef<HTMLDivElement>(null);
  const visibility = exiting ? (departure === 'leaving' ? 'leaving' : 'routing') : intro;
  const falling = travel === 'fall';
  const takingStep = travel !== null && !falling && !motion;
  const recovering = landed || lastLanding.current !== landing;
  const celebrating = reaction > 0 && poke?.seenReaction !== reaction;
  const floorPoke = edge === 'bottom' && poke?.keepAwake === true;
  const { attention, eyes } = useMikuGaze(anchor, edge === 'bottom' && visibility === 'ready'
    && !paused && !dragging && !travel && !recovering && (!poke || floorPoke) && !celebrating && !chatOpen && !showMenu, floorPoke);
  const engaged = focusVisible || chatOpen || dragging || travel === 'drag' || travel === 'walk'
    || poke !== null || reaction > 0 || showMenu || nextShow !== null || visibility !== 'ready'
    || roofStage !== null || attention !== 'asleep';

  const quiet = engaged || paused ? null : idle;
  const attachedReaction = edge === 'top' ? 'ropePoke' : edge === 'bottom' ? 'cheer' : 'wallPoke';
  let pose = quiet ?? resting[edge];
  if (pose === 'rest') {
    if (attention === 'awake' || focusVisible || chatOpen || showMenu) pose = 'alert';
    else if (attention === 'drowsy') pose = 'drowse';
  }
  if (recovering) pose = 'land';
  if (poke) pose = poke.animation;
  if (celebrating) pose = attachedReaction;
  if (roofStage === 'catch') pose = 'roofCatch';
  if (takingStep) pose = resting[edge];
  if (motion) pose = motion;
  if (visibility === 'peek') pose = 'peek';
  else if (visibility === 'entering') pose = 'enter';
  else if (visibility === 'leaving') pose = 'walkAway';
  const replay = motion ? 0 : celebrating ? -reaction : poke?.replay ?? 0;
  const onRope = pose === 'hang' || pose === 'ropePoke' || pose === 'ropeTired';
  const onWall = pose === 'wallHold' || pose === 'wallPoke' || pose === 'scout' || pose === 'wallTired' || pose === 'wallFall';
  const alongRail = pose === 'walk' || pose === 'run' || pose === 'moonwalk';
  const { left, right } = track.current.rail.bounds;
  const leftHalf = center().x < (left + right) / 2;
  const mirror = visibility === 'leaving' ? joint === 'right' : onWall ? leftHalf : alongRail && mirrored;

  useEffect(() => {
    if (paused || introPlayed.current || reducedMotion()) return;
    setIntro('peek');
    const peek = window.setTimeout(() => setIntro('entering'), 510);
    const inPlace = window.setTimeout(() => {
      introPlayed.current = true;
      setIntro('ready');
    }, 1130);
    return () => [peek, inPlace].forEach(window.clearTimeout);
  }, [paused]);

  useEffect(() => {
    if (intro === 'ready' && !exiting && !paused) onRevealed();
  }, [exiting, intro, onRevealed, paused]);

  useEffect(() => {
    if (!exiting) return;
    if (paused || reducedMotion()) {
      onHidden();
      return;
    }
    const { rail } = track.current;
    const side = center().x < (rail.bounds.left + rail.bounds.right) / 2 ? 'left' : 'right';
    setJoint(side);
    setShowMenu(false);
    setNextShow(null);
    beginGrab();
    travelTo(bottomNear(rail, side, rail.radius + 3), 'sneak');
    setDeparture('routing');
  }, [beginGrab, center, exiting, onHidden, paused, track, travelTo]);

  useEffect(() => {
    if (!exiting || departure !== 'routing' || travel || edge !== 'bottom' || track.current.goal !== null) return;
    setDeparture('leaving');
  }, [departure, edge, exiting, track, travel]);

  useEffect(() => {
    if (departure !== 'leaving') return;
    const timer = window.setTimeout(onHidden, 870);
    return () => window.clearTimeout(timer);
  }, [departure, onHidden]);

  const roofParked = edge === 'top' && !travel && !dragging && !paused && visibility === 'ready';
  useLayoutEffect(() => {
    if (!roofParked || reducedMotion()) {
      setRoofStage(null);
      return;
    }
    setRoofStage('catch');
    const catchDuration = animationDuration('roofCatch');
    const grip = window.setTimeout(() => setRoofStage('sway'), catchDuration);
    const settle = window.setTimeout(() => setRoofStage(null), catchDuration + 3500);
    return () => [grip, settle].forEach(window.clearTimeout);
  }, [roofParked]);

  useEffect(() => {
    setIdle(null);
    if (engaged || paused || reducedMotion()) return;
    const timers: number[] = [];
    function after(ms: number, action: () => void) {
      timers.push(window.setTimeout(action, ms));
    }
    if (edge === 'bottom') {
      after(24600, () => setIdle('bedtime'));
      after(24600 + animationDuration('bedtime'), () => setIdle(null));
      after(59800, () => setIdle('dance'));
      after(59800 + animationDuration('dance'), () => setIdle(null));
      after(95500, () => setIdleCycle((cycle) => cycle + 1));
    } else if (verticalEdge(edge)) {
      after(16500, () => setIdle('scout'));
      after(16500 + animationDuration('scout'), () => setIdle(null));
      after(28700, () => setIdle('wallTired'));
      after(28700 + animationDuration('wallTired'), letGo);
    } else {
      after(21700, () => setIdle('ropeTired'));
      after(21700 + animationDuration('ropeTired'), letGo);
    }
    return () => timers.forEach(window.clearTimeout);
  }, [edge, engaged, idleCycle, letGo, paused]);

  useEffect(() => {
    if (landing === lastLanding.current) return;
    lastLanding.current = landing;
    setLanded(true);
    const recovery = window.setTimeout(() => setLanded(false), animationDuration('land'));
    return () => window.clearTimeout(recovery);
  }, [landing]);

  useEffect(() => () => {
    window.clearTimeout(pokeTimer.current);
  }, []);

  const playAction = useCallback((animation: PetAnimation, keepAwake = false) => {
    setPoke({ animation, replay: ++actionReplay.current, seenReaction: reaction, keepAwake });
    window.clearTimeout(pokeTimer.current);
    pokeTimer.current = window.setTimeout(() => setPoke(null), animationDuration(animation) + 100);
  }, [reaction]);

  useEffect(() => {
    if (!nextShow || edge !== 'bottom' || motion || recovering || track.current.drop || paused) return;
    playAction(nextShow);
    setNextShow(null);
  }, [edge, motion, nextShow, paused, playAction, recovering, track]);

  useEffect(() => {
    if (!showMenu) return;
    showOptions.current?.querySelector('button')?.focus({ preventScroll: true });
    const dismiss = (event: globalThis.PointerEvent) => {
      const target = event.target as Node;
      if (showOptions.current?.contains(target) || showTrigger.current?.contains(target)) return;
      setShowMenu(false);
    };
    window.addEventListener('pointerdown', dismiss);
    return () => window.removeEventListener('pointerdown', dismiss);
  }, [showMenu]);

  function startDrag(event: PointerEvent<HTMLButtonElement>) {
    if (event.button !== 0 || !event.isPrimary || track.current.drop) return;
    swallowClick.current = false;
    setNextShow(null);
    beginGrab();
    const point = center();
    drag.current = {
      id: event.pointerId,
      start: { x: event.clientX, y: event.clientY },
      offset: { x: point.x - event.clientX, y: point.y - event.clientY },
      moved: false,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function dragAlongEdge(event: PointerEvent<HTMLButtonElement>) {
    const active = drag.current;
    if (!active || active.id !== event.pointerId) return;
    if (!active.moved) {
      if (Math.hypot(event.clientX - active.start.x, event.clientY - active.start.y) < 6) return;
      active.moved = true;
      setDragging(true);
    }
    aimAt({ x: event.clientX + active.offset.x, y: event.clientY + active.offset.y });
  }

  function finishDrag(event: PointerEvent<HTMLButtonElement>) {
    const active = drag.current;
    if (!active || active.id !== event.pointerId) return;
    drag.current = null;
    if (!active.moved) return;
    swallowClick.current = true;
    setDragging(false);
    setIdleCycle((cycle) => cycle + 1);
  }

  function moveWithKeys(event: KeyboardEvent<HTMLButtonElement>) {
    if (chatOpen || track.current.drop || (event.key !== 'Home' && !arrowEdge[event.key])) return;
    event.preventDefault();
    const { rail, distance, goal } = track.current;
    const from = goal ?? distance;
    const w = rail.width;
    const h = rail.height;
    if (event.key === 'Home') {
      travelTo(floorHome(rail));
      return;
    }
    const target = arrowEdge[event.key];
    const sideways = target === 'left' || target === 'right';
    const parallel = sideways !== verticalEdge(edge);
    if (parallel) {
      const positive = edge === 'top' ? target === 'right' : edge === 'bottom' ? target === 'left'
        : edge === 'right' ? target === 'bottom' : target === 'top';
      travelTo(from + (positive ? 50 : -50));
    } else {
      const centers = { top: w / 2, right: w + h / 2, bottom: 1.5 * w + h, left: 2 * w + 1.5 * h };
      const to = nearestLap(rail, centers[target], from);
      travelTo(from + Math.sign(to - from) * Math.min(50, Math.abs(to - from)));
    }
  }

  function playPoke() {
    if (track.current.drop || roofStage === 'catch' || visibility !== 'ready') return;
    beginGrab();
    if (edge === 'bottom') playAction(pokeAnimations[pokeIndex.current++ % pokeAnimations.length], true);
    else playAction(attachedReaction);
  }

  function chooseShow(animation: Show) {
    setShowMenu(false);
    avatarRef.current?.focus({ preventScroll: true });
    if (!track.current.drop) beginGrab();
    setNextShow(animation);
    if (edge !== 'bottom') letGo();
  }

  return (
    <div
      ref={anchor}
      className="miku-edge"
      data-edge={edge}
      data-pose={pose}
      data-motion={motion ?? 'none'}
      data-dragging={dragging}
      data-mirror={mirror}
      data-rail-mirror={mirrored}
      data-locomotion={alongRail}
      data-falling={falling}
      data-rope={onRope}
      data-wall={onWall}
      data-visibility={visibility}
      data-side={joint}
      data-roof-sway={roofStage === 'sway'}
      data-open-side={leftHalf ? 'right' : 'left'}
      inert={visibility !== 'ready'}
    >
      <div className="miku-edge-rope" aria-hidden="true" />
      <div className="miku-edge-ledge" aria-hidden="true" />
      {reaction > 0 && edge !== 'top' && (
        <div className="miku-edge-notes" key={reaction} aria-hidden="true">
          <span>♪</span><span>✦</span><span>♫</span>
        </div>
      )}
      <div className="miku-edge-figure">
        <MikuSprite animation={pose} replay={replay} paused={paused} gait={gait} eyes={eyes} />
      </div>
      {pending > 0 && !chatOpen && edge === 'bottom' && visibility === 'ready' && !motion && (
        <span className="miku-edge-count" aria-hidden="true">{pending > 99 ? '99+' : pending}</span>
      )}
      <button
        ref={avatarRef}
        type="button"
        className="miku-edge-hit app-no-drag"
        aria-label="戳一下初音"
        title="单击戳一下，双击聊天，右击选表演。沿四条边拖动，反向拖动触发太空步"
        onFocus={(event) => setFocusVisible(event.currentTarget.matches(':focus-visible'))}
        onBlur={() => setFocusVisible(false)}
        onPointerDown={startDrag}
        onPointerMove={dragAlongEdge}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        onLostPointerCapture={finishDrag}
        onKeyDown={moveWithKeys}
        onClick={(event) => {
          if (swallowClick.current && event.detail > 0) {
            swallowClick.current = false;
            return;
          }
          playPoke();
        }}
        onDoubleClick={() => !chatOpen && onChat()}
        onContextMenu={(event) => {
          event.preventDefault();
          if (!falling) setShowMenu(true);
        }}
      />
      <button
        type="button"
        className="miku-edge-chat app-no-drag"
        aria-label={`和 ${CALENDAR_ASSISTANT_NAME} 聊天`}
        aria-expanded={chatOpen}
        aria-controls={chatOpen ? 'miku-chat' : undefined}
        title={`和 ${CALENDAR_ASSISTANT_NAME} 聊天`}
        onClick={onChat}
      >
        <MessageCircle size={14} aria-hidden="true" />
      </button>
      <button type="button" className="miku-edge-tuck app-no-drag" aria-label="收起初音桌宠" title="收起桌宠" onClick={onTuck}>
        <ChevronDown size={13} aria-hidden="true" />
      </button>
      <button
        ref={showTrigger}
        type="button"
        className="miku-edge-show app-no-drag"
        aria-label="初音表演"
        aria-expanded={showMenu}
        aria-controls={showMenu ? 'miku-show-options' : undefined}
        title="初音表演"
        onClick={() => setShowMenu((open) => !open)}
      >
        <Play size={13} aria-hidden="true" />
      </button>
      {showMenu && (
        <div
          id="miku-show-options"
          ref={showOptions}
          className="miku-show-options glass-modal app-no-drag"
          role="group"
          aria-label="选择表演"
          onKeyDown={(event) => {
            if (event.key !== 'Escape') return;
            event.stopPropagation();
            setShowMenu(false);
            showTrigger.current?.focus();
          }}
        >
          {shows.map(({ animation, label }) => (
            <button key={animation} type="button" onClick={() => chooseShow(animation)}>{label}</button>
          ))}
        </div>
      )}
    </div>
  );
}

