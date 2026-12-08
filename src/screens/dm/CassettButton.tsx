// Timer Play/Stop/Pause key (Unity ToggleButton + animator "Button Cassett"), styled as a
// cassette-deck key set into the timer box. The key is one rigid cap — face, frame and icon —
// so the icon reads as carved into it. Raised, the cap's 3D lip shows below its frame; pressed
// or latched (`selected`), the whole cap sinks 18.5 units until it sits on the deck, with a
// greyed face. Unity also drew a separate grey base under each key and scaled keys up on
// hover; both are dropped so nothing ever pokes outside the cassette box.
//
// Drawn as CSS from Unity's "Sharp" sprites (see ui/slab.ts) so the face and frame can't drift
// apart; the sink is a GPU transform with the same timing as the other 3D buttons.
import { useEffect, useRef, type ReactNode } from 'react'
import { sfx } from '../../audio'
import { Rect, STRETCH, type RectProps } from '../../ui/Rect'
import { CORNER, LIP, LIP_SHADE, PRESS, RING, capTransition, cssColor, faceUnderRing, lipRing, spriteUnit } from '../../ui/slab'
import { useButton } from '../../ui/useButton'

/** How far the cap sinks when pressed (Unity: frame from y 18.5 down to 0). */
const SINK = 18.5
/** The keys' sprites are scaled at 180 PPU × 0.5. */
const UNIT = spriteUnit(180, 0.5)
const DISABLED_FACE = '#6E6E6EFF'

export interface CassettButtonProps extends RectProps {
  /** Scene face colour (Stop's face is slightly lighter than Play/Pause). */
  faceColor: string
  /** Scene (Normal) rect of the "Text (TMP)" icon holder: y position and height. */
  iconHolder: { y: number; h: number }
  icon: ReactNode
  selected: boolean
  disabled: boolean
  onClick: () => void
  /** Stop: a heavier clack. */
  heavy?: boolean
}

export function CassettButton({ faceColor, iconHolder, icon, selected, disabled, onClick, heavy, style, ...rect }: CassettButtonProps) {
  // A deck key clacks as it goes down (not when it already is: latched) and clicks back up when it
  // rises, whether let go or unlatched by another key. The latch and the motor are the screen's.
  const { visual, handlers } = useButton({
    onClick,
    disabled,
    selected,
    minPressMs: PRESS.ms,
    sound: { press: () => !selected && sfx.deck.press(heavy), denied: sfx.denied },
  })
  const down = visual === 'pressed' || visual === 'selected'
  const wasDown = useRef(down)
  useEffect(() => {
    if (wasDown.current && !down) sfx.deck.release()
    wasDown.current = down
  }, [down])
  const off = visual === 'disabled'
  // Selected clip greys the face (RGB 0.764); hovering a raised key brightens it a touch. Disabled,
  // the face is the grey Unity's 15% face showed over the deck, but opaque: see-through, the black
  // strip behind the keys' lower half split each key in two and hid half its icon.
  const face = off ? cssColor(DISABLED_FACE) : cssColor(visual === 'selected' ? '#C3C3C3FF' : faceColor, visual === 'highlighted' ? 1.06 : 1)
  const frame = off ? '#8B8B8BFF' : '#282828FF'
  // Raised, the frame sprite ("Button Border Sharp") ends in a lip; pressed ("… Pressed Sharp") it doesn't.
  const lip = down ? 0 : LIP * UNIT

  return (
    <Rect {...rect} {...handlers} style={{ cursor: disabled ? 'default' : 'pointer', ...style }}>
      <div style={{ position: 'absolute', inset: 0, transform: `translateY(${down ? SINK : 0}px)`, transition: capTransition(down), willChange: 'transform' }}>
        <Rect a={STRETCH} pos={[0, 9.25]} size={[0, -18.51]}>
          {/* Lip: under the frame, one lip lower (see lipRing), its square top below the frame's rounded corners. */}
          {lip > 0 && (
            <div style={{ position: 'absolute', left: 0, right: 0, top: Math.max(lip, CORNER.Sharp * UNIT), bottom: 0, ...lipRing(UNIT, CORNER.Sharp, cssColor(frame, LIP_SHADE)) }} />
          )}
          {/* Face reaching under the frame, then the frame: no seam between them (faceUnderRing). */}
          <div style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: lip }}>
            <div style={{ ...faceUnderRing(UNIT, CORNER.Sharp, face), transition: 'background-color 0.25s ease-out' }} />
            <div
              style={{
                position: 'absolute',
                inset: 0,
                boxSizing: 'border-box',
                border: `${RING * UNIT}px solid ${cssColor(frame)}`,
                borderRadius: CORNER.Sharp * UNIT,
              }}
            />
          </div>
        </Rect>
        <Rect pos={[0, iconHolder.y]} size={[200, iconHolder.h]}>
          {icon}
        </Rect>
      </div>
    </Rect>
  )
}
