// The menu's rulebook as translated text and icons. Unity showed one English-only image
// ("Frame 8"); its four icons are cropped from the original art (rulebook_*.png) and keep the
// size they had there, as do the text sizes and spacing.
import { useGame } from '../game/store'
import { useT, type StringKey } from '../i18n'
import { Img } from '../ui/Img'
import { Text } from '../ui/Text'

/** Canvas units per pixel of the original 1180-wide art, shown across the 717-wide menu. */
const ART_SCALE = 717.08 / 1180
const COLUMN = 637
const TEXT = { size: [COLUMN, 0], fontSize: 58, color: '#F5F5F5FF' } as const
/** Titles stay on one line: they may use the panel's full width and shrink to fit it. */
const TITLE = { size: [687, 0], auto: [80, 110], nowrap: true, color: '#F5F5F5FF' } as const

type Block =
  | { kind: 'title'; key: StringKey }
  | { kind: 'text'; key: StringKey }
  | { kind: 'icon'; sprite: string; size: [number, number] }

const PAGE: Block[] = [
  { kind: 'title', key: 'Rules_play_title' },
  { kind: 'text', key: 'Rules_play_goal' },
  { kind: 'icon', sprite: 'rulebook_play', size: [292, 283] },
  { kind: 'text', key: 'Rules_play_round' },
  { kind: 'text', key: 'Rules_play_moderator' },
  { kind: 'icon', sprite: 'rulebook_moderator', size: [321, 320] },
  { kind: 'title', key: 'Rules_corruption_title' },
  { kind: 'text', key: 'Rules_corruption_secret' },
  { kind: 'icon', sprite: 'rulebook_corruption', size: [277, 309] },
  { kind: 'text', key: 'Rules_corruption_complete' },
  { kind: 'text', key: 'Rules_corruption_accuse' },
  { kind: 'title', key: 'Rules_win_title' },
  // The round count is a menu setting.
  { kind: 'text', key: 'Rules_win_end' },
  { kind: 'icon', sprite: 'rulebook_win', size: [336, 336] },
]

/** Space above a block, by what precedes it (canvas units). */
function gapBefore(block: Block, prev: Block | undefined) {
  if (!prev) return 60
  if (block.kind === 'title') return 120
  if (prev.kind === 'title') return 40
  if (block.kind === 'icon') return 40
  return prev.kind === 'icon' ? 50 : 56
}

export function Rulebook() {
  const t = useT()
  const rounds = useGame((s) => s.settings.rounds)
  const say = (key: StringKey) =>
    key !== 'Rules_win_end' ? t(key) : rounds === 1 ? t('Rules_win_end_one') : t('Rules_win_end', rounds)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
      {PAGE.map((block, i) => {
        const marginTop = gapBefore(block, PAGE[i - 1])
        if (block.kind === 'icon') {
          const [w, h] = block.size
          return <Img key={i} flow size={[w * ART_SCALE, h * ART_SCALE]} sprite={block.sprite} style={{ marginTop }} />
        }
        const look = block.kind === 'title' ? TITLE : TEXT
        return (
          <Text key={i} flow {...look} style={{ height: 'auto', marginTop }}>
            {say(block.key)}
          </Text>
        )
      })}
    </div>
  )
}
