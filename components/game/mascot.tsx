/** A bauble in a bad disguise. Decorative. */
export function Mascot({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 140" className={className} aria-hidden>
      <path d="M60 4v14" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
      <rect x="47" y="16" width="26" height="17" rx="5" fill="var(--cap, #f6c453)" />
      <circle cx="60" cy="82" r="50" fill="#d3264a" />
      <path d="M12 96q12-11 24 0t24 0 24 0 24 0" fill="none" stroke="#fff6e9" strokeOpacity=".45" strokeWidth="5" strokeLinecap="round" />
      <path d="M26 62c4-12 12-19 22-22" fill="none" stroke="#fff" strokeOpacity=".5" strokeWidth="6" strokeLinecap="round" />
      <path d="M29 53q10-8 22-2M69 51q12-6 22 2" fill="none" stroke="#1c1a24" strokeWidth="6" strokeLinecap="round" />
      <g fill="#fff6e9" stroke="#1c1a24" strokeWidth="5">
        <circle cx="41" cy="72" r="15" />
        <circle cx="79" cy="72" r="15" />
      </g>
      <path d="M56 71q4-4 8 0" fill="none" stroke="#1c1a24" strokeWidth="5" />
      <circle cx="46" cy="73" r="5" fill="#1c1a24" />
      <circle cx="84" cy="73" r="5" fill="#1c1a24" />
      <ellipse cx="60" cy="87" rx="8" ry="10" fill="#ffb084" />
      <path d="M60 99c-7-8-19-7-30 5 12 6 24 5 30-2 6 7 18 8 30 2-11-12-23-13-30-5z" fill="#1c1a24" />
    </svg>
  );
}
