// Privacy hand-off between players (Unity PlayerMutexController): "Hand the Phone to" +
// the next player's (or group's) name, and an "I am X" / "We are X" button that continues
// to the screen queued by the store's `startMutex`. When DM Shuffle picks a new moderator the
// header goes on "the next DM" (not in Unity), in the art's lettering.
import { useGame } from '../game/store'
import { useLang, useT } from '../i18n'
import { Button3D } from '../ui/Button3D'
import { Img } from '../ui/Img'
import { Rect } from '../ui/Rect'
import { Screen } from '../ui/Screen'
import { ScriptLabel } from '../ui/ScriptLabel'
import { Text } from '../ui/Text'

/** "the next DM": a line under the header art, in its lettering and about its size. */
const NEXT_DM = { y: 265, fontSize: 118, maxWidth: 860 }

export function PlayerMutex() {
  const t = useT()
  const lang = useLang()
  const mutex = useGame((s) => s.mutex)
  const exitMutex = useGame((s) => s.exitMutex)

  const name = mutex?.name ?? ''
  const prefix = mutex?.prefix === 'We are ' ? t('WeArePrefix') : t('IAmPrefix')

  return (
    <Screen>
      {/* HeaderDisplayController: one child per language. */}
      <Rect pos={[0, 555]} size={[1223.6, 455]} scale={0.8}>
        {lang === 'is' ? (
          <Img pos={[5.35, 0]} size={[1092.82, 455]} sprite="Réttu símann til" preserve />
        ) : (
          <Img size={[920, 455]} sprite="Hand the Phone to" preserve />
        )}
      </Rect>
      {/* A long name shrinks to fit (Unity split it across three lines, up into the header). */}
      {mutex?.nextDm && <ScriptLabel text={t('Mutex_next_dm')} pos={[0, NEXT_DM.y]} maxWidth={NEXT_DM.maxWidth} fontSize={NEXT_DM.fontSize} />}
      <Text size={[800, 300]} auto={[60, 200]} color="#414141FF">
        {name}
      </Text>
      <Button3D pos={[0, -750]} size={[750, 200]} label={prefix + name} onClick={exitMutex} />
    </Screen>
  )
}
