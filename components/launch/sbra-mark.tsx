import { useId } from "react";

/**
 * Modern SBRA mark: a chrome geometric "A" wrapped by a red orbit swoosh,
 * redrawn from the original logo for a dark, metallic presentation.
 */
export function SbraMark({ className }: { className?: string }) {
  // Unique gradient ids per instance: a shared id breaks when the first copy is display:none.
  const id = useId().replace(/:/g, "");
  return (
    <svg className={className} viewBox="0 0 200 200" role="img" aria-label="SBRA">
      <defs>
        <linearGradient id={`sbra-chrome-${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.22" stopColor="#c9d1db" />
          <stop offset="0.45" stopColor="#5d6672" />
          <stop offset="0.52" stopColor="#2a2f36" />
          <stop offset="0.62" stopColor="#aab3be" />
          <stop offset="0.82" stopColor="#f2f5f8" />
          <stop offset="1" stopColor="#6f7884" />
        </linearGradient>
        <linearGradient id={`sbra-edge-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.9" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0.05" />
        </linearGradient>
        <linearGradient id={`sbra-swoosh-${id}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#5a0a0d" stopOpacity="0" />
          <stop offset="0.25" stopColor="#b81a1f" />
          <stop offset="0.6" stopColor="#ff3b41" />
          <stop offset="1" stopColor="#b81a1f" />
        </linearGradient>
        <linearGradient id={`sbra-swoosh-back-${id}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#2f8fdc" stopOpacity="0.15" />
          <stop offset="0.5" stopColor="#2f8fdc" stopOpacity="0.7" />
          <stop offset="1" stopColor="#2f8fdc" stopOpacity="0.1" />
        </linearGradient>
      </defs>

      <g transform="rotate(-14 100 118)">
        {/* back of the orbit, passes behind the A */}
        <path d="M15 118 A85 30 0 0 1 185 118 A85 25 0 0 0 15 118 Z" fill={`url(#sbra-swoosh-back-${id})`} />
      </g>

      {/* the A */}
      <path d="M100 22 L156 168 H128 L100 88 L72 168 H44 Z" fill={`url(#sbra-chrome-${id})`} />
      <path d="M100 22 L156 168 H128 L100 88 L72 168 H44 Z" fill="none" stroke={`url(#sbra-edge-${id})`} strokeWidth="1.2" />

      <g transform="rotate(-14 100 118)">
        {/* front of the orbit, crosses over the legs */}
        <path d="M15 118 A85 36 0 0 0 185 118 A85 27 0 0 1 15 118 Z" fill={`url(#sbra-swoosh-${id})`} />
      </g>
    </svg>
  );
}
