/** Original Pinboard artwork: the golden sun mark and the first-visit illustration. */

export function SunMark({ size = 26 }: { size?: number }) {
  const rays = Array.from({ length: 8 }, (_, i) => i * 45)
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <g stroke="var(--sun-deep)" strokeWidth="2.6" strokeLinecap="round">
        {rays.map((deg) => (
          <line key={deg} x1="16" y1="3.2" x2="16" y2="7" transform={`rotate(${deg} 16 16)`} />
        ))}
      </g>
      <circle cx="16" cy="16" r="6.6" fill="var(--sun)" stroke="var(--sun-deep)" strokeWidth="1.6" />
      <circle cx="13.9" cy="14.1" r="1.6" fill="#fff6dd" opacity="0.9" />
    </svg>
  )
}

/** A pinned note with the sun rising behind it. */
export function PinnedNoteIllustration() {
  return (
    <svg width="132" height="104" viewBox="0 0 132 104" aria-hidden="true" focusable="false">
      <g opacity="0.95">
        <circle cx="96" cy="30" r="16" fill="var(--sun)" opacity="0.55" />
        <g stroke="var(--sun-deep)" strokeWidth="2.4" strokeLinecap="round" opacity="0.55">
          <line x1="96" y1="5" x2="96" y2="9" />
          <line x1="117" y1="30" x2="121" y2="30" />
          <line x1="111" y1="15" x2="114" y2="12" />
          <line x1="81" y1="15" x2="78" y2="12" />
        </g>
      </g>
      <g transform="rotate(-4 60 60)">
        <rect x="26" y="26" width="70" height="64" rx="10" fill="#fff" />
        <rect x="26" y="26" width="70" height="64" rx="10" fill="none" stroke="#e3dccd" />
        <rect x="37" y="45" width="40" height="6" rx="3" fill="#e5defc" />
        <rect x="37" y="57" width="48" height="5" rx="2.5" fill="#efe9dc" />
        <rect x="37" y="67" width="30" height="5" rx="2.5" fill="#efe9dc" />
        <circle cx="79" cy="78" r="5" fill="#ddedcc" />
        <path d="M76.8 78.1l1.6 1.6 3-3.2" fill="none" stroke="#4e8a2e" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      <g>
        <ellipse cx="58" cy="31" rx="4" ry="1.6" fill="rgba(40,33,55,0.18)" />
        <path d="M58 30 L58 22" stroke="#4930a8" strokeWidth="2" strokeLinecap="round" />
        <circle cx="58" cy="18" r="7" fill="#6a4fd0" />
        <circle cx="55.6" cy="15.8" r="2" fill="#fff" opacity="0.55" />
      </g>
      <g fill="var(--ink-4)" opacity="0.6">
        <circle cx="14" cy="80" r="1.6" />
        <circle cx="20" cy="94" r="1.2" />
        <circle cx="112" cy="86" r="1.6" />
      </g>
    </svg>
  )
}
