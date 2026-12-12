const FEATURES = [
  {
    label: '3D Venue Preview',
    icon: (
      <path d="M12 3l8 4.5v9L12 21l-8-4.5v-9zM12 12l8-4.5M12 12v9M12 12L4 7.5" strokeLinejoin="round" />
    ),
  },
  {
    label: 'Secure Payments',
    icon: (
      <>
        <rect x="5" y="10.5" width="14" height="10" rx="2" />
        <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" />
      </>
    ),
  },
  {
    label: 'Personalized Experience',
    icon: <path d="M12 3.5l2.3 5.2 5.7.5-4.3 3.8 1.3 5.5L12 15.6l-5 2.9 1.3-5.5L4 9.2l5.7-.5z" strokeLinejoin="round" />,
  },
]

export default function FeatureIndicators() {
  return (
    <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-ivory/70">
      {FEATURES.map((f) => (
        <li key={f.label} className="flex items-center gap-2">
          <svg viewBox="0 0 24 24" className="h-4 w-4 text-gold" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
            {f.icon}
          </svg>
          {f.label}
        </li>
      ))}
    </ul>
  )
}
