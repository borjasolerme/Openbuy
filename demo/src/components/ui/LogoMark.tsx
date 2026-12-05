import { useId } from 'react';

/**
 * Openbuy's mark: a round mesh gradient with film grain, as on the pitch
 * deck's cover. Lilac and violet underneath, with pink, peach and blue light
 * on top. Decorative: the wordmark next to it carries the name.
 */
export function LogoMark({ size = 16 }: { size?: number }) {
  // Gradient ids are global in the page: make them unique per mark.
  const id = useId().replace(/:/g, '');
  const ref = (name: string) => `url(#${id}${name})`;
  const blob = (name: string, cx: number, cy: number, r: number, color: string) => (
    <radialGradient id={`${id}${name}`} cx={cx} cy={cy} r={r}>
      <stop offset="0" stopColor={color} />
      <stop offset="1" stopColor={color} stopOpacity="0" />
    </radialGradient>
  );
  return (
    <svg aria-hidden width={size} height={size} viewBox="0 0 100 100" style={{ flexShrink: 0, display: 'block' }}>
      <defs>
        <linearGradient id={`${id}base`} x1="0.2" y1="0" x2="0.8" y2="1">
          <stop offset="0" stopColor="#c2b9fb" />
          <stop offset="0.55" stopColor="#9f7dd3" />
          <stop offset="1" stopColor="#8aa1fc" />
        </linearGradient>
        {blob('violet', 0.18, 0.2, 0.55, '#9f84d2')}
        {blob('mist', 0.55, 0.42, 0.4, '#cad3fc')}
        {blob('blue', 0.86, 0.78, 0.5, '#8aa1fc')}
        {blob('peach', 0.18, 0.82, 0.45, '#fdcfc8')}
        {blob('pink', 0.78, 0.18, 0.45, '#f7a7f4')}
        <filter id={`${id}grain`} x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="3" stitchTiles="stitch" result="noise" />
          <feColorMatrix
            in="noise"
            type="matrix"
            values="0.33 0.33 0.33 0 0 0.33 0.33 0.33 0 0 0.33 0.33 0.33 0 0 0 0 0 0 0.5"
            result="mono"
          />
          <feBlend in="mono" in2="SourceGraphic" mode="overlay" result="blend" />
          <feComposite in="blend" in2="SourceGraphic" operator="in" />
        </filter>
        <clipPath id={`${id}clip`}>
          <circle cx="50" cy="50" r="50" />
        </clipPath>
      </defs>
      <g clipPath={ref('clip')}>
        <g filter={ref('grain')}>
          {['base', 'violet', 'mist', 'blue', 'peach', 'pink'].map((name) => (
            <rect key={name} width="100" height="100" fill={ref(name)} />
          ))}
        </g>
      </g>
      <circle cx="50" cy="50" r="49.5" fill="none" stroke="#0a0a0a" strokeOpacity="0.08" strokeWidth="1" />
    </svg>
  );
}
