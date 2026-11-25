import { createContext, useContext, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Rect, STRETCH } from './Rect'

/** The screen's popup slot: its last child, so whatever renders there sits above the whole screen. */
const PopupSlot = createContext<HTMLElement | null>(null)

/** A full-canvas screen panel (children of Unity "ScreenStates"). */
export function Screen({ children }: { children: ReactNode }) {
  const [slot, setSlot] = useState<HTMLDivElement | null>(null)
  return (
    <Rect a={STRETCH}>
      <PopupSlot.Provider value={slot}>{children}</PopupSlot.Provider>
      {/* No box of its own (screen transitions skip it); popups position against the screen. */}
      <div ref={setSlot} style={{ display: 'contents' }} />
    </Rect>
  )
}

/** Renders above everything on its screen, wherever in the screen it is declared (e.g. inside a scroll view). */
export function ScreenPopup({ children }: { children: ReactNode }) {
  const slot = useContext(PopupSlot)
  return slot ? createPortal(children, slot) : null
}
