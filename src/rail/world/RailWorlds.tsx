// Which world is behind the journey: the station for everything up to the coach door, and the
// coach once you are aboard. Only one of them exists at a time.

import { lazy, Suspense, useMemo } from 'react'
import { budgetFor, BudgetProvider } from '../../air/world/budget'
import { useRail } from '../store'

const StationWorld = lazy(() => import('./StationWorld'))
const CoachWorld = lazy(() => import('./CoachWorld'))

export default function RailWorlds({ still, tier, level = 0 }: { still: boolean; tier: 'desktop' | 'tablet' | 'mobile'; level?: number }) {
  const step = useRail((s) => s.step)
  const budget = useMemo(() => budgetFor(tier, level), [tier, level])
  return (
    <BudgetProvider value={budget}>
      <Suspense fallback={null}>
        {step === 'coach' ? <CoachWorld still={still} /> : <StationWorld still={still} desktop={tier === 'desktop'} />}
      </Suspense>
    </BudgetProvider>
  )
}
