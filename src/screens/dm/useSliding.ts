import { useEffect, useState } from 'react'

/** The objectives slide and the tab highlight: a CSS transition, so the compositor runs it (Unity lerped them). */
const SLIDE_MS = 300
export const SLIDE_TRANSITION = `transform ${SLIDE_MS}ms cubic-bezier(0.33, 1, 0.68, 1)`

/** True from when `target` changes until its slide has ended. */
export function useSliding(target: string): boolean {
  const [settled, setSettled] = useState(target)
  useEffect(() => {
    if (settled === target) return
    const id = setTimeout(() => setSettled(target), SLIDE_MS + 50)
    return () => clearTimeout(id)
  }, [settled, target])
  return settled !== target
}
