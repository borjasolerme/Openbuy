import { ImageResponse } from 'next/og';
import { SITE } from '@/lib/site';

// The preview shown when a link to openbuy.dev is shared (and the default for
// every page). Generated once, at build time.
export const alt = SITE.title;
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

// The logo orb (components/ui/LogoMark.tsx) as layered CSS gradients.
const ORB = [
  'radial-gradient(circle at 78% 18%, #f7a7f4 0%, rgba(247,167,244,0) 45%)',
  'radial-gradient(circle at 18% 82%, #fdcfc8 0%, rgba(253,207,200,0) 45%)',
  'radial-gradient(circle at 86% 78%, #8aa1fc 0%, rgba(138,161,252,0) 50%)',
  'radial-gradient(circle at 55% 42%, #cad3fc 0%, rgba(202,211,252,0) 40%)',
  'radial-gradient(circle at 18% 20%, #9f84d2 0%, rgba(159,132,210,0) 55%)',
  'linear-gradient(160deg, #c2b9fb 0%, #9f7dd3 55%, #8aa1fc 100%)',
].join(', ');

export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '72px 80px',
          backgroundColor: '#f8f8f6',
          color: '#0a0a0a',
          fontFamily: 'sans-serif',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
          <div style={{ width: 56, height: 56, borderRadius: 9999, backgroundImage: ORB }} />
          <div style={{ fontSize: 40, fontWeight: 600, letterSpacing: -1 }}>{SITE.name}</div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
          <div style={{ fontSize: 76, fontWeight: 600, letterSpacing: -2.5, lineHeight: 1.05, maxWidth: 980 }}>
            Decide which AI agents can pay you
          </div>
          <div style={{ fontSize: 32, color: '#5f6368', lineHeight: 1.35, maxWidth: 980 }}>
            Verify the agent, apply your limits, ask the buyer, sign a receipt. An open-source SDK for stores and SaaS.
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 26, color: '#7d8187' }}>
          <div>openbuy.dev</div>
          <div>Open source, MIT license</div>
        </div>
      </div>
    ),
    size,
  );
}
