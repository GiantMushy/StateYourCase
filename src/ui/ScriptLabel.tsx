// A word in the game's script lettering, for words Unity only had as pre-drawn English art (the
// metric names): Oleo Script Bold, the art's font, with its white face, dark outline and darker
// 3D lip down and to the left. Sized to match that art; shrinks (never stretches) to `maxWidth`.
// SVG text, so the outline sits outside the letters (paint-order) on every browser.
import { useLayoutEffect, useRef, useState } from 'react'
import { Rect, type V2 } from './Rect'

const FONT = 'OleoScript'
/** Outline width and lip offset per unit of font size (the art: 8 and (-3, 8) px at 131.5 px). */
const OUTLINE = 0.061
const LIP: V2 = [-0.023, 0.061]
/** The baseline sits this far below the centre, so a capital-height word is centred like the art. */
const BASELINE = 0.37

export function ScriptLabel({ text, pos, maxWidth, fontSize = 79 }: { text: string; pos: V2; maxWidth: number; fontSize?: number }) {
  const textRef = useRef<SVGTextElement>(null)
  const [fit, setFit] = useState(1)
  const outline = OUTLINE * fontSize
  const [lipX, lipY] = [LIP[0] * fontSize, LIP[1] * fontSize]

  useLayoutEffect(() => {
    let alive = true
    const measure = () => {
      const length = textRef.current?.getComputedTextLength() ?? 0
      if (alive && length > 0) setFit(Math.min(1, (maxWidth - 2 * outline + lipX) / length))
    }
    measure()
    // Again once the font is in: until then the length is the fallback font's.
    document.fonts.load(`${fontSize}px ${FONT}`, text).then(measure, () => {})
    return () => void (alive = false)
  }, [text, maxWidth, fontSize, outline, lipX])

  const height = fontSize * 2
  const letters = { fontFamily: FONT, fontSize, textAnchor: 'middle', strokeWidth: 2 * outline, strokeLinejoin: 'round' } as const
  return (
    <Rect pos={pos} size={[maxWidth, height]}>
      <svg viewBox={`${-maxWidth / 2} ${-height / 2} ${maxWidth} ${height}`} width="100%" height="100%" overflow="visible" style={{ display: 'block' }}>
        <g transform={`scale(${fit})`}>
          <text {...letters} x={lipX} y={BASELINE * fontSize + lipY} fill="#282828" stroke="#282828">
            {text}
          </text>
          <text ref={textRef} {...letters} y={BASELINE * fontSize} fill="#F5F5F5" stroke="#424242" style={{ paintOrder: 'stroke' }}>
            {text}
          </text>
        </g>
      </svg>
    </Rect>
  )
}
