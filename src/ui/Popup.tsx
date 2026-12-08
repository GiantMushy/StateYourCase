// A popup card over the screen (not in Unity): the screen dims and ignores taps until it is
// answered; Android's Back cancels. The card is a raised slab like the 3D buttons (white face,
// dark ring, lip below, drawn in CSS: see slab.ts), grows with its content, and rises in as the
// backdrop fades up. `closable` adds a ✕ and lets a tap on the dimmed screen cancel too.
import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { sfx } from '../audio'
import { useBackHandler } from './BackButton'
import { Button3D, type Button3DProps } from './Button3D'
import { Rect } from './Rect'
import { ScreenPopup } from './Screen'
import { CORNER, LIP, LIP_SHADE, RING, cssColor, faceUnderRing, lipRing, spriteUnit } from './slab'
import { EDGE_MARGIN, useStage } from './Stage'
import { Text } from './Text'
import { TintButton } from './TintButton'

/** The card's width at most (narrower screens keep EDGE_MARGIN clear) and its inner padding. */
const MAX_W = 860
const PAD = { top: 56, side: 30, bottom: 44 }
/** Canvas units per sprite px of the "Square" slab outline, as on the DM screen's cards. */
const U = spriteUnit(180, 1)
const EDGE = '#282828FF'
const CLOSE = 96

/** The card's width on this screen, and the width inside its padding. */
export function usePopupWidth() {
  const w = Math.min(MAX_W, useStage().width - 2 * EDGE_MARGIN)
  return { w, inner: w - 2 * PAD.side }
}

export function Popup({ children, onCancel, closable }: { children: ReactNode; onCancel: () => void; closable?: boolean }) {
  // Cancelling (✕, a tap outside, Android's Back) pops it away; its own buttons make their own sounds.
  const cancel = () => {
    sfx.popup(false)
    onCancel()
  }
  useBackHandler(cancel)
  const { w } = usePopupWidth()
  const backdropRef = useRef<HTMLDivElement>(null)
  const cardRef = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    sfx.popup(true)
    backdropRef.current?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180, easing: 'ease-out' })
    cardRef.current?.animate(
      [
        { translate: '0 90px', opacity: 0 },
        { translate: '0 0', opacity: 1 },
      ],
      { duration: 260, easing: 'cubic-bezier(0.34, 1.4, 0.64, 1)' },
    )
  }, [])

  const lip = LIP * U
  return (
    <ScreenPopup>
      <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'auto' }}>
        <div
          ref={backdropRef}
          style={{ position: 'absolute', inset: 0, background: 'rgba(40, 40, 40, 0.45)' }}
          onClick={closable ? cancel : undefined}
        />
        <div ref={cardRef} style={{ position: 'relative', width: w, paddingBottom: lip }}>
          <div style={{ position: 'absolute', left: 0, right: 0, top: Math.max(lip, CORNER.Square * U), bottom: 0, ...lipRing(U, CORNER.Square, cssColor(EDGE, LIP_SHADE)) }} />
          {/* Face reaching under the outline, then the outline: no seam between them (faceUnderRing). */}
          <div style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: lip }}>
            <div style={faceUnderRing(U, CORNER.Square, cssColor('#F5F5F5FF'))} />
            <div style={{ position: 'absolute', inset: 0, boxSizing: 'border-box', border: `${RING * U}px solid ${cssColor(EDGE)}`, borderRadius: CORNER.Square * U }} />
          </div>
          <div
            style={{
              position: 'relative',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 34,
              padding: `${PAD.top}px ${PAD.side}px ${PAD.bottom}px`,
            }}
          >
            {children}
          </div>
          {closable && (
            <TintButton
              a={[1, 1, 1, 1]}
              pos={[-CLOSE / 2 - 14, -CLOSE / 2 - 14]}
              size={[CLOSE, CLOSE]}
              image={{ sprite: 'Circle', color: '#42424222' }}
              onClick={cancel}
              sound={null}
            >
              <Text font="Liberation" fontSize={86} color="#414141FF">
                ×
              </Text>
            </TintButton>
          )}
        </div>
      </div>
    </ScreenPopup>
  )
}

/** A line of text in a popup, as tall as it needs. */
export function PopupText({ children, fontSize = 72 }: { children: ReactNode; fontSize?: number }) {
  const { inner } = usePopupWidth()
  return (
    <Text flow size={[inner - 60, 0]} fontSize={fontSize} color="#414141FF" style={{ height: 'auto' }}>
      {children}
    </Text>
  )
}

/** Two 3D buttons side by side across the card (cancel-like first). */
export function PopupButtons({ buttons }: { buttons: [Button3DProps, Button3DProps] }) {
  const { inner } = usePopupWidth()
  const gap = 30
  const h = 170
  const bw = (inner - gap) / 2
  return (
    <Rect flow size={[inner, h]}>
      {buttons.map((b, i) => (
        <Button3D key={i} {...b} pos={[(i ? 1 : -1) * (gap + bw) / 2, 0]} size={[bw, h]} />
      ))}
    </Rect>
  )
}
