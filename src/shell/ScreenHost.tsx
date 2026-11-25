// Holds the active screen plus the layers its transitions need (see motion.ts): the leaving
// screen's snapshot underneath it and a tap blocker on top while the screens move.
import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'
import { useGame } from '../game/store'
import { enterScreen, registerScreenHost, screenChanged } from './motion'

const LAYER = { position: 'absolute', inset: 0 } as const

export function ScreenHost({ visit, children }: { visit: number; children: ReactNode }) {
  const screenRef = useRef<HTMLDivElement>(null)
  const exitRef = useRef<HTMLDivElement>(null)
  const blockerRef = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => registerScreenHost({ screen: screenRef.current!, exit: exitRef.current!, blocker: blockerRef.current! }), [])

  // Store listeners run synchronously inside `set`, before React re-renders: the old screen is
  // still in the DOM to be snapshotted.
  useEffect(
    () =>
      useGame.subscribe((s, prev) => {
        if (s.screenVisit !== prev.screenVisit) screenChanged(s.navKind)
      }),
    [],
  )

  // Runs after the new screen's own layout effects, before the first paint.
  const shown = useRef(visit)
  useLayoutEffect(() => {
    if (visit === shown.current) return
    shown.current = visit
    enterScreen(useGame.getState().navKind)
  }, [visit])

  return (
    <>
      <div ref={exitRef} style={{ ...LAYER, pointerEvents: 'none' }} />
      <div ref={screenRef} style={LAYER}>
        {children}
      </div>
      <div ref={blockerRef} style={{ ...LAYER, display: 'none' }} />
    </>
  )
}
