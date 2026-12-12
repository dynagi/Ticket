/** AURA logo: a chhatri (domed royal pavilion). */
export default function AuraMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} fill="currentColor" aria-hidden="true">
      <rect x="19.2" y="3" width="1.6" height="6" rx="0.8" />
      <path d="M9 19c0-6 5-10 11-10s11 4 11 10z" />
      <rect x="7" y="19" width="26" height="2.5" rx="0.6" />
      <rect x="10" y="21.5" width="2.6" height="10" />
      <rect x="27.4" y="21.5" width="2.6" height="10" />
      <path d="M15.5 31.5v-5.2a4.5 4.5 0 0 1 9 0v5.2h-2.4v-5a2.1 2.1 0 0 0-4.2 0v5z" />
      <rect x="6" y="31.5" width="28" height="2.6" rx="0.6" />
    </svg>
  )
}
