// Title card between rounds and games (Unity TransitionController's logo, spinning seats and
// caption). Unity faded it in over a teal fill; here it travels with the screens instead
// (motion.ts playTitleTransition): the old screen leaves, the card takes its place, then clears
// out as the new screen follows it in. Blocks input while shown. Rendered in the Stage's
// window-wide overlay; the content sits in a canvas-sized box centred on the safe area.
import { useLayoutEffect, useRef } from 'react'
import { sfx } from '../audio'
import { useGame } from '../game/store'
import { Img } from '../ui/Img'
import { Rect, STRETCH } from '../ui/Rect'
import { useStage } from '../ui/Stage'
import { Text } from '../ui/Text'
import { playTitleTransition, TITLE } from './motion'

export function Transition() {
  const transition = useGame((s) => s.transition)
  const endTransition = useGame((s) => s.endTransition)
  const { width, height, safe } = useStage()
  const logo = useRef<HTMLDivElement>(null)
  const seats = useRef<HTMLDivElement>(null)
  const caption = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    if (!transition) return
    const { kind } = transition
    // Next round: the round about to start (the action that starts it runs as the card leaves).
    sfx.title(kind, TITLE[kind].cardIn, TITLE[kind].hold, useGame.getState().game.currentRound + 1)
    return playTitleTransition(kind, [logo.current!, seats.current!, caption.current!], transition.action, endTransition)
  }, [transition, endTransition])

  if (!transition) return null
  return (
    <div style={{ position: 'absolute', inset: 0, pointerEvents: 'auto' }}>
      <Rect pos={[(safe.left - safe.right) / 2, (safe.bottom - safe.top) / 2]} size={[width, height]}>
        <Rect ref={logo} pos={[0, 400]} size={[332, 265]} scale={2.5}>
          <Img sprite="State your Case" />
        </Rect>
        <Rect ref={seats} pos={[0, -347]} size={[449, 448]} scale={0.7} rot={116.702}>
          <div style={{ position: 'absolute', inset: 0, animation: 'spin 7.2s linear infinite reverse' }}>
            <Img sprite="German Seats" color="#F5F5F528" />
          </div>
        </Rect>
        <Rect ref={caption} a={[0, 0.5, 1, 0.5]} pos={[0, -518]} size={[-200, 145.42]}>
          <Text a={STRETCH} fontSize={90} color="#41414184">
            {transition.text}
          </Text>
        </Rect>
      </Rect>
    </div>
  )
}
