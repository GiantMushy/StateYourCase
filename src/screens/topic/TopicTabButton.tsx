// Versus / Scenario tab (Unity ToggleButton with animator "Button Versus" / "Button Scenario").
// The selected tab is locked down like a cassette-deck key: no hover or press effect while
// toggled (Unity let Highlighted/Pressed play over it; changed on request).
import type { CSSProperties } from 'react'
import { sfx } from '../../audio'
import { Img } from '../../ui/Img'
import { Rect, STRETCH, type RectProps, type V2 } from '../../ui/Rect'
import { Text } from '../../ui/Text'
import { useButton, type ButtonVisual, type StateDurations, buttonTransition } from '../../ui/useButton'

interface TabVariant {
  durations: StateDurations
  bgSprite: string
  /** Border sprite in Normal/Highlighted, and in Pressed/Selected. */
  borderSprite: { up: string; down: string }
  icon: { sprite: string; size: V2; upY: number }
  textX: number
}

export const TAB_VARIANTS = {
  Versus: {
    durations: { normal: 0.1, highlighted: 0.25, pressed: 0.1, selected: 0.1, disabled: 0.25 },
    bgSprite: 'Rectangle 111',
    borderSprite: { up: 'Rectangle 116', down: 'Rectangle 113' },
    icon: { sprite: 'swords_icon', size: [75, 75], upY: -70 },
    textX: -5,
  },
  Scenario: {
    durations: { normal: 0.25, highlighted: 0.25, pressed: 0.25, selected: 0.25, disabled: 0.25 },
    bgSprite: 'Rectangle 108',
    borderSprite: { up: 'Rectangle 109', down: 'Rectangle 110' },
    icon: { sprite: 'theater_icon', size: [100, 100], upY: -80 },
    textX: 0,
  },
} satisfies Record<string, TabVariant>

/** Face centre drop when pressed/selected; icon and label ride with it exactly. */
const FACE_DROP = 6

export interface TopicTabButtonProps extends RectProps {
  variant: TabVariant
  label: string
  toggled: boolean
  onClick: () => void
}

const TAB_SOUND = { click: sfx.tab }

/** The tabs' height (TopicSelection's tab row). */
const TAB_H = 220

export function TopicTabButton({ variant, label, toggled, onClick, style, ...rect }: TopicTabButtonProps) {
  const { visual: raw, handlers } = useButton({ onClick: toggled ? undefined : onClick, sound: toggled ? null : TAB_SOUND })
  const visual: ButtonVisual = toggled ? 'selected' : raw
  const down = visual === 'pressed' || visual === 'selected'
  const d = variant.durations[visual]
  const transition = buttonTransition('transform', d, visual)
  // Down, the face and outline squash onto their bottom edge and the icon and label ride with them:
  // transforms, not sizes (resizing redraws their canvases every frame).
  const squash = (inset: number): CSSProperties => ({ transformOrigin: 'bottom', transform: `scaleY(${down ? 1 - 12 / (TAB_H - inset) : 1})`, transition: `${transition}, ${buttonTransition('opacity', d, visual)}` })
  const ride: CSSProperties = { position: 'absolute', inset: 0, transform: `translateY(${down ? FACE_DROP : 0}px)`, transition, pointerEvents: 'none' }

  return (
    <Rect
      {...rect}
      {...handlers}
      scale={visual === 'highlighted' ? 1.04 : 1}
      style={{ cursor: toggled ? 'default' : 'pointer', transition: buttonTransition('transform', d, visual), willChange: 'transform', ...style }}
    >
      <Img
        a={STRETCH}
        size={[-10, -10]}
        sprite={variant.bgSprite}
        color="#424242FF"
        opacity={visual === 'selected' ? 0.9 : 1}
        sliced
        ppu={0.7}
        spritePpu={180}
        style={squash(10)}
      />
      <Img
        a={STRETCH}
        sprite={down ? variant.borderSprite.down : variant.borderSprite.up}
        color="#282828FF"
        sliced
        ppu={0.7}
        spritePpu={180}
        style={squash(0)}
      />
      <div style={ride}>
        <Img
          a={[0.5, 1, 0.5, 1]}
          pos={[0, variant.icon.upY]}
          size={variant.icon.size}
          sprite={variant.icon.sprite}
        />
        <Text a={[0, 0, 1, 0]} pos={[variant.textX, 75]} size={[0, 70]} fontSize={90} color="#F5F5F5FF">
          {label}
        </Text>
      </div>
    </Rect>
  )
}
