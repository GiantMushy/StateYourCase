// "Any objections?" (not in Unity): after the last group's debate, before voting, the DM takes
// the accusations: the same panel as the DM screen's Accusation tab (still there for objections
// raised mid-debate), with no time limit. Back returns to the finished DM screen, e.g. to mark
// an objective the DM missed; Next starts the voting.
import * as M from '../game/model'
import { useGame } from '../game/store'
import { useT } from '../i18n'
import { BACK_BUTTON_BOTTOM, BackButton } from '../ui/BackButton'
import { Button3D } from '../ui/Button3D'
import { Rect } from '../ui/Rect'
import { Screen } from '../ui/Screen'
import { ScriptLabel } from '../ui/ScriptLabel'
import { EDGE_MARGIN, useStage } from '../ui/Stage'
import { AccusationPanel } from './dm/AccusationPanel'

/** Header lettering size, and its box (the letters' tops sit 0.37 × size above the box centre). */
const HEADER = { fontSize: 150, height: 220, maxWidth: 860 }
/** Above the header: its letters start a little below the back arrow. */
const TOP_PADDING = BACK_BUTTON_BOTTOM + 25 - (HEADER.height / 2 - 0.37 * HEADER.fontSize)
/** The panel without its title: directions, then one 110-tall button per player (spacing 15). */
const PANEL = { directions: 261.1, button: 110, gap: 15, maxButtons: 8 }

export function Accusations() {
  const t = useT()
  const players = useGame((s) => M.nonDmPlayers(s.game).length)
  const setScreen = useGame((s) => s.setScreen)
  const startVotingSequence = useGame((s) => s.startVotingSequence)
  const { width } = useStage()
  const headerWidth = Math.min(HEADER.maxWidth, width - 2 * EDGE_MARGIN)
  const buttons = Math.min(players, PANEL.maxButtons)
  const panelHeight = PANEL.directions + buttons * (PANEL.button + PANEL.gap)

  return (
    <Screen>
      <div className="scroll-y" style={{ position: 'absolute', inset: 0 }}>
        {/* Room at the bottom so the last players can scroll up clear of Next. */}
        <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center', paddingTop: TOP_PADDING, paddingBottom: 450, gap: 40 }}>
          <Rect flow size={[headerWidth, HEADER.height]} style={{ pointerEvents: 'none' }}>
            <ScriptLabel text={t('Objections_title')} pos={[0, 0]} maxWidth={headerWidth} fontSize={HEADER.fontSize} />
          </Rect>
          <AccusationPanel flow size={[800, panelHeight]} showTitle={false} />
          {/* After the header, so the arrow is on top of it. */}
          <BackButton onClick={() => setScreen('DMDisplay', 'back')} />
        </div>
      </div>
      <Button3D pos={[0, -750]} size={[750, 200]} label={t('Next')} onClick={startVotingSequence} />
    </Screen>
  )
}
