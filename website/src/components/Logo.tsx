import { HEPTAGON, SPOKES } from "./logo-mark";

export default function Logo({ className = "size-6" }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
      <polygon points={HEPTAGON} fill="#326CE5" stroke="#326CE5" strokeWidth="8" strokeLinejoin="round" />
      <g fill="none" stroke="#fff" strokeLinecap="round">
        <circle cx="50" cy="50" r="20" strokeWidth="5.5" />
        <path d={SPOKES} strokeWidth="5" />
      </g>
      <circle cx="50" cy="50" r="6.5" fill="#fff" />
    </svg>
  );
}
