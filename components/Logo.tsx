import type { CSSProperties } from 'react';

// Mark Slayang — layang-layang sederhana: badan berlian + silang rangka + ekor.
export function KiteLogo({ size = 22, style, color = 'var(--ac)' }: { size?: number; style?: CSSProperties; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 27" fill="none" style={{ flex: 'none', ...style }}>
      <path d="M12 2 L19 10 L12 20 L5 10 Z" fill={color} fillOpacity={0.18} stroke={color} strokeWidth={1.7} strokeLinejoin="round" />
      <path d="M12 2 V20 M5 10 H19" stroke={color} strokeWidth={1} strokeOpacity={0.55} strokeLinecap="round" />
      <path d="M12 20 C10.6 21.5 13.4 22.4 12 24 C10.6 25.5 13.2 25.6 12.4 26.6" stroke={color} strokeWidth={1.3} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
