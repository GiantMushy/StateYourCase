// Accusation sub-panel of the DM screen (Unity AccusationController), also the body of the
// Accusations screen. Steps: pick the accusing player → pick the accused (only they stay red) →
// a popup shows the accused's corruption so the DM can judge the guess, Correct/Incorrect
// (Unity: two buttons under the list, judged from memory). Clicking the accuser again cancels;
// the popup's ✕ (or a tap beside it) goes back to choosing the accused. Each player may accuse
// once per round (Player.hasAccused disables their button).
// Choosing the accuser swings their gavel; a correct call has the finger poke the accused's
// name; a wrong call shakes the accuser's name as it fades out. The points move as soon as the DM
// answers: the animations are only the show, so leaving the screen mid-poke loses nothing.
import { useEffect, useRef, useState } from 'react'
import { sfx } from '../../audio'
import { CONFIG } from '../../game/config'
import * as M from '../../game/model'
import { useGame } from '../../game/store'
import type { Player } from '../../game/types'
import { useT } from '../../i18n'
import { Popup, PopupButtons, PopupText, usePopupWidth } from '../../ui/Popup'
import { Rect, type RectProps } from '../../ui/Rect'
import { Text } from '../../ui/Text'
import { CARD_W, NoObjectiveCard, ObjectiveCard } from './ObjectiveCard'
import { PlayerAccButton, POKE_MS } from './PlayerAccButton'

/** The scene has eight player buttons (Player1 → Player8); extra players are not listed. */
const MAX_BUTTONS = 8

type Step = { kind: 'Default' } | { kind: 'PlayerSelected'; accuser: number } | { kind: 'TargetSelected'; accuser: number; target: number }

/** `showTitle`: false where the screen's own header already names it (the Accusations screen). */
export function AccusationPanel({ showTitle = true, ...rect }: RectProps & { showTitle?: boolean }) {
  const t = useT()
  const game = useGame((s) => s.game)
  const update = useGame((s) => s.update)
  const [step, setStep] = useState<Step>({ kind: 'Default' })
  /** Gavel swing / finger poke triggers: whose button, and a counter to re-fire. */
  const [strike, setStrike] = useState({ id: -1, n: 0 })
  const [poke, setPoke] = useState({ id: -1, n: 0 })
  const [shake, setShake] = useState({ id: -1, n: 0 })
  const [poking, setPoking] = useState(false)
  const pokeTimer = useRef(0)
  useEffect(() => () => clearTimeout(pokeTimer.current), [])

  const players = M.nonDmPlayers(game).slice(0, MAX_BUTTONS)
  const name = (id: number) => game.players[id]?.name ?? ''

  const onPlayerClicked = (id: number) => {
    if (poking) return
    if (step.kind === 'Default') {
      setStep({ kind: 'PlayerSelected', accuser: id })
      setStrike((s) => ({ id, n: s.n + 1 }))
      // The gavel lands halfway through its swing (PlayerAccButton).
      sfx.gavel(0.26)
    }
    else if (id === step.accuser) setStep({ kind: 'Default' })
    else if (step.kind === 'TargetSelected' && id === step.target) setStep({ kind: 'PlayerSelected', accuser: step.accuser })
    else setStep({ kind: 'TargetSelected', accuser: step.accuser, target: id })
  }

  const resolve = (correct: boolean) => {
    if (step.kind !== 'TargetSelected' || poking) return
    const { accuser, target } = step
    sfx.verdict(correct)
    if (!correct) {
      update((g) => M.resolveIncorrectAccusation(g, accuser))
      setShake((s) => ({ id: accuser, n: s.n + 1 }))
      setStep({ kind: 'Default' })
      return
    }
    update((g) => M.resolveCorrectAccusation(g, accuser, target))
    setPoking(true)
    setPoke((s) => ({ id: target, n: s.n + 1 }))
    // The finger's two pokes (PlayerAccButton).
    sfx.poke(0.33 * POKE_MS / 1000)
    sfx.poke(0.54 * POKE_MS / 1000)
    pokeTimer.current = window.setTimeout(() => {
      setPoking(false)
      setStep({ kind: 'Default' })
    }, POKE_MS)
  }

  const description =
    step.kind === 'Default'
      ? t('First Accusation Directions')
      : step.kind === 'PlayerSelected'
        ? t('AccuserSelected', name(step.accuser))
        : t('TargetSelected', name(step.accuser), name(step.target))

  return (
    <Rect {...rect}>
      {/* VerticalLayoutGroup: spacing 15, upper centre. As tall as its content (the DM screen
          sizes its Objectives box to it). */}
      <div data-panel-content style={{ position: 'absolute', top: 0, left: 0, right: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 15 }}>
        {showTitle && (
          <Text flow size={[750, 120]} fontSize={130} color="#3F3F3FFF">
            {t('Accusation!')}
          </Text>
        )}
        <Text flow size={[750, 261.1]} fontSize={53} color="#3F3F3FFF" ls={-15}>
          {description}
        </Text>

        {players.map((p, index) => {
          const selecting = step.kind !== 'Default'
          const isAccuser = selecting && p.id === step.accuser
          const crossfire =
            step.kind === 'PlayerSelected' ? !isAccuser : step.kind === 'TargetSelected' ? p.id === step.target : false
          // Once a target is chosen, everyone else steps back until it is deselected or resolved.
          const bystander = step.kind === 'TargetSelected' && !isAccuser && !crossfire
          return (
            <PlayerAccButton
              key={p.id}
              flow
              size={[700, 110]}
              name={p.name}
              // Red (possible or chosen target) buttons point; white ones keep the gavel.
              icon={crossfire ? 'point_shadow_0' : 'gavel_icon'}
              crossfire={crossfire}
              // While choosing, every player is a valid target (even ones who already accused).
              disabled={!selecting && p.hasAccused}
              dimmed={bystander}
              onClick={() => onPlayerClicked(p.id)}
              index={index}
              strike={strike.id === p.id ? strike.n : 0}
              poke={poke.id === p.id ? poke.n : 0}
              shake={shake.id === p.id ? shake.n : 0}
            />
          )
        })}
      </div>

      {step.kind === 'TargetSelected' && !poking && (
        <AccusationCheck
          accuser={game.players[step.accuser]}
          target={game.players[step.target]}
          onCancel={() => setStep({ kind: 'PlayerSelected', accuser: step.accuser })}
          onResolve={resolve}
        />
      )}
    </Rect>
  )
}

/**
 * The DM's check: who accuses whom, the accused's corruption (the same card as on the DM
 * screen, read-only) and what each answer is worth. Correct needs a corruption to have guessed.
 */
function AccusationCheck({ accuser, target, onCancel, onResolve }: {
  accuser: Player
  target: Player
  onCancel: () => void
  onResolve: (correct: boolean) => void
}) {
  const t = useT()
  const corruption = useGame((s) => M.corruptionOf(s.game, target.id))
  const { inner } = usePopupWidth()
  // The card is laid out 800 wide; a narrower popup shows it smaller (zoom keeps its layout).
  const zoom = Math.min(1, inner / CARD_W)
  // A second line under the label: who gains or loses how much.
  const label = { auto: [60, 100] as const, margin: [30, 0, 30, 46] as const }
  const stakes = (text: string) => (
    <Text a={[0, 0.5, 1, 0.5]} pos={[0, -40]} size={[0, 42]} fontSize={42} color="#414141FF">
      {text}
    </Text>
  )

  return (
    <Popup closable onCancel={onCancel}>
      <PopupText fontSize={62}>{t('TargetSelected', accuser.name, target.name)}</PopupText>
      <div style={{ zoom }}>
        {corruption ? <ObjectiveCard player={target} corruption={corruption} readOnly /> : <NoObjectiveCard name={target.name} />}
      </div>
      <PopupButtons
        buttons={[
          {
            label: t('Correct'),
            faceColor: '#60FB8DFF',
            disabled: !corruption,
            text: corruption ? label : undefined,
            textExtra: corruption && stakes(`${accuser.name} +${corruption.points}`),
            onClick: () => onResolve(true),
          },
          {
            label: t('Incorrect'),
            faceColor: '#F26B6BFF',
            text: label,
            textExtra: stakes(`${accuser.name} −${CONFIG.incorrectPenalty}`),
            onClick: () => onResolve(false),
          },
        ]}
      />
    </Popup>
  )
}
