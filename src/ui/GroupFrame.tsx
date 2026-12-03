// The framed boxes on Assign Groups, Assign Positions and Topic Selection: Unity's dark outline
// ("Button Border Pressed Square"), filled light teal so the backdrop art no longer shows through
// (Unity's were see-through). Also the dashed "new group" box at the bottom of Assign Groups.
import { Img } from './Img'
import { STRETCH } from './Rect'

export const FRAME_COLOR = '#282828FF'
export const GROUP_FILL = '#B9EEECFF'

const SPRITE_PPU = 180
/** The outline sprite's line and corner radius, in sprite pixels. */
const LINE_PX = 16
const CORNER_PX = 78
/** Sprite pixels → canvas units at a pixelsPerUnitMultiplier. */
const units = (px: number, ppu: number) => (px * 100) / (SPRITE_PPU * ppu)
/** Dash plus gap along the dashed outline (units), and the "+" (units across). */
const DASH_PERIOD = 46
const PLUS = 64

/**
 * Fill and outline as leaf layers behind the frame's children. The fill is the outline's solid
 * twin ("Button Background Square", same corners), inset by half the line so its edge always sits
 * under the outline: two sliced canvases snap to device pixels separately, and a flush fill could
 * peek out past the outline as a light hairline.
 */
export function FrameLayers({ ppu = 1, outline = FRAME_COLOR, fill = GROUP_FILL }: { ppu?: number; outline?: string; fill?: string }) {
  return (
    <>
      <FrameFill ppu={ppu} fill={fill} />
      <Img sprite="Button Border Pressed Square" color={outline} sliced ppu={ppu} spritePpu={SPRITE_PPU} />
    </>
  )
}

/** Just the fill, for a frame that draws its outline itself (Topic Selection's topic box). */
export function FrameFill({ ppu = 1, fill = GROUP_FILL }: { ppu?: number; fill?: string }) {
  const inset = units(LINE_PX, ppu)
  return <Img a={STRETCH} size={[-inset, -inset]} sprite="Button Background Square" color={fill} sliced ppu={ppu} spritePpu={SPRITE_PPU} />
}

/**
 * The same frame drawn as a dashed outline with nothing inside but a "+": a drop target that
 * becomes a group. `fill` shows while a card hovers over it. Dashes are spread evenly round the
 * whole outline (an SVG rect with a whole number of dash periods). `size` is the box's, in units.
 */
export function DashedFrame({ size: [w, h], ppu = 1, fill }: { size: readonly [number, number]; ppu?: number; fill?: string }) {
  const line = units(LINE_PX, ppu)
  const r = units(CORNER_PX, ppu) - line / 2
  const iw = w - line
  const ih = h - line
  const perimeter = 2 * (iw + ih) - (8 - 2 * Math.PI) * r
  const n = Math.max(4, Math.round(perimeter / DASH_PERIOD))
  return (
    <>
      {fill && <Img a={STRETCH} size={[-line, -line]} sprite="Button Background Square" color={fill} sliced ppu={ppu} spritePpu={SPRITE_PPU} />}
      <svg width={w} height={h} style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible', pointerEvents: 'none' }}>
        <rect
          x={line / 2}
          y={line / 2}
          width={iw}
          height={ih}
          rx={r}
          fill="none"
          stroke="#282828"
          strokeWidth={line}
          strokeLinecap="round"
          pathLength={n * DASH_PERIOD}
          strokeDasharray={`${DASH_PERIOD * 0.55} ${DASH_PERIOD * 0.45}`}
        />
        <path
          d={`M${w / 2 - PLUS / 2} ${h / 2}H${w / 2 + PLUS / 2}M${w / 2} ${h / 2 - PLUS / 2}V${h / 2 + PLUS / 2}`}
          stroke="#282828"
          strokeWidth={line * 2}
          strokeLinecap="round"
        />
      </svg>
    </>
  )
}
