// A real <input> styled like a Unity TMP_InputField's text area (Iceland font, italic
// placeholder, #323232 caret, TMP selection colour). Place it inside the "Text Area" rect.
// `onEndEdit` mirrors TMP's onEndEdit: it fires on Enter and on blur (deselect).
import { useMemo, useRef, type CSSProperties, type Ref } from 'react'
import './tmpInput.css'

export interface TmpInputProps {
  value: string
  onChange: (value: string) => void
  /**
   * Called on Enter (`submitted`) and on blur. Returning true after a submit keeps the field
   * focused (Unity's ActivateInputField right after onEndEdit); otherwise Enter deselects it.
   */
  onEndEdit: (value: string, submitted: boolean) => boolean | void
  placeholder: string
  fontSize: number
  /** '#RRGGBB[AA]' */
  color?: string
  placeholderColor: string
  /** TMP_InputField.characterLimit */
  maxLength?: number
  inputRef?: Ref<HTMLInputElement>
  style?: CSSProperties
  /**
   * The text area's width (canvas units): a name wider than that is drawn smaller to fit, so a
   * long one is never cut off (not in Unity, where 12 wide letters ran past the field's end).
   */
  fit?: number
}

let measure: CanvasRenderingContext2D | null = null

/** The font size at which `text` fits `width`, at most `fontSize` (canvas text metrics, as Text's auto-size). */
function fittedSize(text: string, fontSize: number, width: number) {
  measure ??= document.createElement('canvas').getContext('2d')
  if (!measure || !text) return fontSize
  measure.font = `${fontSize}px Iceland, sans-serif`
  const w = measure.measureText(text).width
  return w > width ? Math.floor(((fontSize * width) / w) * 10) / 10 : fontSize
}

const cssColor = (hex: string) => {
  const h = hex.replace('#', '')
  const n = (i: number) => parseInt(h.slice(i, i + 2), 16)
  return `rgba(${n(0)}, ${n(2)}, ${n(4)}, ${h.length >= 8 ? n(6) / 255 : 1})`
}

export function TmpInput({ value, onChange, onEndEdit, placeholder, fontSize, color = '#323232FF', placeholderColor, maxLength, inputRef, style, fit }: TmpInputProps) {
  // Enter already fired onEndEdit; skip the blur that follows it.
  const skipBlur = useRef(false)
  const size = useMemo(() => (fit === undefined ? fontSize : fittedSize(value, fontSize, fit)), [value, fontSize, fit])
  return (
    <input
      ref={inputRef}
      className="tmp-input"
      type="text"
      autoComplete="off"
      autoCorrect="off"
      spellCheck={false}
      enterKeyHint="done"
      value={value}
      maxLength={maxLength}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={(e) => {
        if (e.key !== 'Enter') return
        e.preventDefault()
        if (!onEndEdit(e.currentTarget.value, true)) {
          skipBlur.current = true
          e.currentTarget.blur()
        }
      }}
      onBlur={(e) => {
        if (skipBlur.current) skipBlur.current = false
        else onEndEdit(e.currentTarget.value, false)
      }}
      style={{ fontSize: size, color: cssColor(color), ['--tmp-ph' as string]: cssColor(placeholderColor), ...style }}
    />
  )
}
