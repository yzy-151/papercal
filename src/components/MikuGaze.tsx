import { useId } from 'react';
import type { RefObject } from 'react';
import { cellSize } from './mikuAnimations';

// Trace the inside of the two eyelids in the first cell of the standing atlas.
const eyeShapes = [
  { shape: 'M79 77.5 C81.6 76.8 86.7 76.6 89.1 77.4 C90.3 78.9 90.4 81.1 88.7 82.1 C85 84.2 81.6 83.1 79 77.5Z',
    x: 84.6, y: 80.3, size: .83 },
  { shape: 'M98.2 77.9 C98.8 73.9 102.2 71.1 106.7 69.5 L111.5 67.6 C112.6 69.5 111.7 73.9 110.1 75.3 C106.5 76.2 103.1 76.1 100 77.5Z',
    x: 105.6, y: 73.0, size: 1 },
];

export function MikuGaze({ eyes }: { eyes: RefObject<SVGSVGElement | null> }) {
  const id = useId();
  const iris = id + '-iris';
  const white = id + '-white';
  return (
    <svg ref={eyes} className="miku-gaze" viewBox={`0 0 ${cellSize} ${cellSize}`} aria-hidden="true">
      <defs>
        <linearGradient id={iris} x2=".2" y2="1">
          <stop stopColor="#113940" />
          <stop offset=".52" stopColor="#167782" />
          <stop offset="1" stopColor="#49d0c2" />
        </linearGradient>
        <linearGradient id={white} x2="0" y2="1">
          <stop stopColor="#d4d8d9" />
          <stop offset=".67" stopColor="#fffbf8" />
        </linearGradient>
        {eyeShapes.map(({ shape }, index) => (
          <clipPath id={id + '-eye-' + index} key={index}><path d={shape} /></clipPath>
        ))}
      </defs>
      <g className="miku-eye-layer">
        {eyeShapes.map(({ shape, x, y, size }, index) => (
          <g key={index} clipPath={`url(#${id}-eye-${index})`}>
            <path d={shape} fill={`url(#${white})`} />
            <g className="miku-iris">
              <g transform={`translate(${x} ${y}) scale(${size}) rotate(-13)`}>
                <ellipse rx="3.9" ry="5.1" fill={`url(#${iris})`} stroke="#195560" strokeWidth=".55" />
                <ellipse cx="-.35" cy="-.7" rx="1.62" ry="3.2" fill="#14323a" />
                <ellipse cx="1.28" cy="-2.15" rx=".82" ry="1.55" fill="#fffbf7" />
                <circle cx="-1.27" cy="2.75" r=".57" fill="#a6eee1" />
              </g>
            </g>
          </g>
        ))}
      </g>
    </svg>
  );
}
