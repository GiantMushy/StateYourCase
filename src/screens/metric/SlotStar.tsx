// Marks a metric slot. Unity numbered the two slots "1" and "2", which players read as 1st and 2nd
// place, but both metrics are worth the same points; the same star on each says so. Drawn like
// that digit art (white face, dark outline, darker 3D lip down and to the left), in art pixels
// shown at half the digits' 0.6 scale, as SVG so it stays sharp at any size.
import { Rect, type V2 } from '../../ui/Rect'

const R = 96
/** Inner/outer radius: a chubby star, like the rounded digits. */
const INNER = 0.5
/** Rounding of the face's points. */
const ROUND = 6
/** Outline width outside the face, and the 3D lip's offset: bolder than the digits' (8.5, [-5, 8]), as the star is shown at half their scale. */
const OUTLINE = 14
const LIP: V2 = [-8, 13]
/** Leans like the italic digits. */
const TILT = -10
const ART_SCALE = 0.3
/** Half the art's size: the star plus outline, lip and a pixel of slack. */
const HALF = R + OUTLINE + Math.max(-LIP[0], LIP[1]) + 1

/** The star's corners (outer radius `R - ROUND`, so stroking by `ROUND` rounds it back out to `R`). */
function starPath() {
  const r = R - ROUND
  // A star's points reach further up (r) than down (r·cos 36°): shift it to sit visually centred.
  const dy = (r - r * Math.cos(Math.PI / 5)) / 2
  const points = Array.from({ length: 10 }, (_, i) => {
    const a = ((-90 + TILT + i * 36) * Math.PI) / 180
    const radius = i % 2 ? r * INNER : r
    return `${(radius * Math.cos(a)).toFixed(2)},${(radius * Math.sin(a) + dy).toFixed(2)}`
  })
  return `M${points.join('L')}Z`
}
const PATH = starPath()

export function SlotStar({ pos }: { pos: V2 }) {
  const edge = { strokeWidth: 2 * (ROUND + OUTLINE), strokeLinejoin: 'round' } as const
  return (
    <Rect pos={pos} size={[2 * HALF * ART_SCALE, 2 * HALF * ART_SCALE]}>
      <svg viewBox={`${-HALF} ${-HALF} ${2 * HALF} ${2 * HALF}`} width="100%" height="100%" style={{ display: 'block' }}>
        <path d={PATH} transform={`translate(${LIP[0]} ${LIP[1]})`} fill="#282828" stroke="#282828" {...edge} />
        <path d={PATH} fill="#424242" stroke="#424242" {...edge} />
        <path d={PATH} fill="#F5F5F5" stroke="#F5F5F5" strokeWidth={2 * ROUND} strokeLinejoin="round" />
      </svg>
    </Rect>
  )
}
