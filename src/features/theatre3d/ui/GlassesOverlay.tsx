import { useTheatre } from '../store/theatreStore'

/** RealD 3D: the frame of the glasses round your view while you wear them in your seat. */
export default function GlassesOverlay() {
  const on = useTheatre((s) => s.mode === 'seated' && s.glassesOn)
  if (!on) return null
  return (
    <svg className="t3-glasses" viewBox="0 0 1000 600" preserveAspectRatio="none" aria-hidden="true">
      <path
        fill="#050508"
        fillOpacity=".9"
        fillRule="evenodd"
        d="M0 0H1000V600H0Z M60 70Q60 40 120 40H440Q485 40 485 85V470Q485 545 410 545H150Q60 545 60 450Z M940 70Q940 40 880 40H560Q515 40 515 85V470Q515 545 590 545H850Q940 545 940 450Z"
      />
      <rect width="1000" height="600" fill="#2a2a44" fillOpacity=".14" />
    </svg>
  )
}
