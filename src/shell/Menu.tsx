// Slide-out side menu (Unity MenuController): tab button in the top-right corner, four
// accordion dropdowns (New Game confirm, Language, Game Setup, Rulebook), the Sound switch and two
// external links. Game Setup and Sound are not in Unity. Game Setup holds the game-rule toggles
// (Morfís holds four of them off) and two counts, locked while a game is running; its list scrolls
// when the screen is too short for it. Sound is a row of its own, never locked: a speaker whose
// sound waves give way to an X when the sound is off.
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { sfx } from '../audio'
import { COUNT_RANGE, isOn, MORFIS_OFF, useGame, type CountKey, type SettingKey } from '../game/store'
import { useT, type StringKey } from '../i18n'
import { isIOS } from '../platform'
import { lerpStep, tween, easeInCubic, easeOutCubic, useFrame } from '../ui/anim'
import { Img } from '../ui/Img'
import { Rect, STRETCH } from '../ui/Rect'
import { PHONE_CANVAS, useStage } from '../ui/Stage'
import { Text } from '../ui/Text'
import { TintButton } from '../ui/TintButton'
import { Rulebook } from './Rulebook'

const MENU_WIDTH = 717.07
/** Most of the way in about 0.2 s, in step with the screen transitions (Unity: 5, about 0.46 s). */
const SLIDE_SPEED = 12
const BUTTON_SLIDE = 30
const OPEN_DURATION = 0.5
const CLOSE_DURATION = 0.3
const SELECTOR_SPEED = 5
/** Size of the tab's menu icon. */
const MENU_ICON = 99.9
/**
 * The tab: Unity's 3096×1392 at scale 0.3 (ppu 0.3, baked in to avoid scaled 9-slice seams), its
 * right edge `TAB_X` right of the panel's left edge, and its top `TAB_ABOVE` above the screen's.
 */
const TAB_SIZE = { width: 928.93, height: 417.53 }
const TAB_X = 775.34
const TAB_ABOVE = 222
/** How far the closed menu's tab reaches in from the right edge of the safe area (units). */
export const MENU_TAB_REACH = TAB_SIZE.width - TAB_X
/**
 * iOS's top inset reaches well below the status bar icons, so there the tab rises into that gap
 * by about its icon's height (never above Unity's spot). Android's inset is just the status bar.
 * `insetTop`: the top inset in units.
 */
const tabLift = (insetTop: number) => (isIOS ? Math.min(MENU_ICON, insetTop) : 0)
/** How far below the safe area's top the tab reaches (units; `insetTop` as for `tabLift`). */
export const menuTabBottom = (insetTop: number) => TAB_SIZE.height - TAB_ABOVE - tabLift(insetTop)

const FEEDBACK_URL = 'https://giantmushy.github.io/AngryPuffinGamesSite/'
const PRIVACY_URL =
  'https://doc-hosting.flycricket.io/state-your-case-privacy-policy/32dfcf16-2c06-4560-8818-8cb83c3af5cc/privacy'

type DropdownId = 'newGame' | 'language' | 'settings' | 'rulebook'
/** Open heights; the rulebook's instead reaches the bottom of the screen, and the settings' as far as there is room (see `Menu`). */
const HEIGHTS = { newGame: 292.75, language: 371.8 }
/** The column above the rulebook: the "Menu" title and five rows. */
const TITLE_HEIGHT = 262.48
const ROW_HEIGHT = 175
const ROWS = 5

/** Morfís first: the four below it are the ones it holds off. */
const TOGGLES: { key: SettingKey; label: StringKey }[] = [
  { key: 'morfis', label: 'Setting_morfis' },
  { key: 'metrics', label: 'Setting_metrics' },
  { key: 'corruptions', label: 'Setting_corruptions' },
  { key: 'teamVoting', label: 'Setting_team_voting' },
  { key: 'topicRotation', label: 'Setting_topic_rotation' },
  { key: 'dmShuffle', label: 'Setting_dm_shuffle' },
]
const COUNTS: CountKey[] = ['rounds', 'timerMinutes']
const SETTING_ROW = [583.53, 100] as const
const SETTING_GAP = 18
const SETTINGS_PAD_TOP = 30
const SETTINGS_NOTE_HEIGHT = 90
/** Space under the list for the raise tab. */
const RAISE_SPACE = 50
const SETTINGS_HEIGHT =
  SETTINGS_PAD_TOP + (TOGGLES.length + COUNTS.length) * (SETTING_ROW[1] + SETTING_GAP) + SETTINGS_NOTE_HEIGHT + RAISE_SPACE
/** A row that can't be changed now (the game is running, or Morfís holds it off). */
const DIM = 0.45
/** The − and + keys of a count. */
const STEP_KEY = 76
const STEP_GAP = 10
const STEP_MARGIN = 12
/** Thumb flip: hop, spin half a turn (always clockwise) and land with a little overshoot. */
const THUMB_FLIP_MS = 550
/** Fraction of the flip at which the thumb lands; the row backdrop changes on landing. */
const THUMB_LAND = 0.8
/** How long a refused DM Shuffle toggle shows its reason. */
const SETTING_ERROR_SECONDS = 3

/**
 * Animated accordion body: grows open with ease-out, closes with ease-in while scrolling its content
 * up. Tracks the fraction open, so a new height (the window resized) applies without replaying it.
 */
function useDropdown(open: boolean, fullHeight: number) {
  const [state, setState] = useState({ f: 0, closing: false, visible: false })
  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    if (open) {
      setState({ f: 0, closing: false, visible: true })
      return tween(OPEN_DURATION, (t) => setState({ f: easeOutCubic(t), closing: false, visible: true }))
    }
    return tween(
      CLOSE_DURATION,
      (t) => setState({ f: 1 - easeInCubic(t), closing: true, visible: true }),
      () => setState({ f: 0, closing: false, visible: false }),
    )
  }, [open])
  return { h: fullHeight * state.f, innerY: state.closing ? fullHeight * (1 - state.f) : 0, visible: state.visible }
}

/**
 * Row header: text + underline + icon, the whole row is a transparent ColorTint button. The label
 * shrinks to end where its underline does (Unity let long ones, like Icelandic "Leiðbeiningar",
 * run on to the panel's edge, which is just off-screen).
 */
function MenuRow({ label, icon, iconSize = 75, onClick }: {
  label: string
  icon: string
  iconSize?: number
  onClick: () => void
}) {
  return (
    <TintButton flow size={[717.08, ROW_HEIGHT]} onClick={onClick}>
      <Text a={[0, 0, 1, 0]} pos={[0, 50]} size={[0, 100]} fontSize={103.05} auto={[60, 110]} color="#F2F2F2FF" align="Left" margin={[180, 0, 50, 0]}>
        {label}
      </Text>
      <Img a={[0, 0, 1, 0]} pos={[0, 1]} size={[-100, 3]} color="#FFFFFFFF" />
      <Img pos={[-250, -45]} size={[iconSize, iconSize]} sprite={icon} />
    </TintButton>
  )
}

/**
 * Sound on/off (not in Unity): a row like the others whose icon is a speaker (drawn like Unity's
 * volume icon) with its sound waves, which give way to an X while the sound is off (the waves fade
 * out as the X pops on, and back). Never locked. Turning it off is silent; turning it on, the
 * switch is heard.
 */
function SoundRow() {
  const t = useT()
  const on = useGame((s) => s.settings.sound)
  const setSetting = useGame((s) => s.setSetting)
  const wavesRef = useRef<HTMLDivElement>(null)
  const xRef = useRef<HTMLDivElement>(null)
  const was = useRef(on)
  useLayoutEffect(() => {
    if (was.current === on) return
    was.current = on
    // What appears pops in past full size and settles; what goes swells a touch and shrinks away.
    const appear: Keyframe[] = [
      { transform: 'scale(0.3)', opacity: 0 },
      { transform: 'scale(1.15)', opacity: 1, offset: 0.6 },
      { transform: 'scale(1)', opacity: 1 },
    ]
    const go: Keyframe[] = [
      { transform: 'scale(1)', opacity: 1 },
      { transform: 'scale(1.1)', opacity: 0.9, offset: 0.3 },
      { transform: 'scale(0.3)', opacity: 0 },
    ]
    const [shown, hidden] = on ? [wavesRef.current, xRef.current] : [xRef.current, wavesRef.current]
    hidden?.animate(go, { duration: 180, easing: 'ease-out' })
    shown?.animate(appear, { duration: 260, delay: 60, easing: 'ease-out', fill: 'backwards' })
  }, [on])
  const flip = () => {
    setSetting('sound', !on)
    if (!on) sfx.toggle(true, 0.12)
  }
  // The waves and the X scale about where they sit, right of the speaker.
  const layer = (shown: boolean) => ({ position: 'absolute', inset: 0, opacity: shown ? 1 : 0, transformOrigin: '76% 50%' }) as const
  return (
    <TintButton flow size={[717.08, ROW_HEIGHT]} onClick={flip} sound={null}>
      <Text a={[0, 0, 1, 0]} pos={[0, 50]} size={[0, 100]} fontSize={103.05} auto={[60, 110]} color="#F2F2F2FF" align="Left" margin={[180, 0, 50, 0]}>
        {t('Menu_sound')}
      </Text>
      <Img a={[0, 0, 1, 0]} pos={[0, 1]} size={[-100, 3]} color="#FFFFFFFF" />
      <Rect pos={[-250, -45]} size={[SPEAKER_ICON, SPEAKER_ICON]}>
        <Img sprite="speaker_body" />
        <div ref={wavesRef} style={layer(on)}>
          <Img sprite="speaker_waves" />
        </div>
        <div ref={xRef} style={layer(!on)}>
          <Img sprite="speaker_x" />
        </div>
      </Rect>
    </TintButton>
  )
}
/** The speaker icon's size (the glyph fills ~3/4 of it, like the book's and the gavel's). */
const SPEAKER_ICON = 95

/** "Raise Dropdown Prefab": underline with a chevron tab that closes the dropdown. */
function RaiseTab({ height, onClick }: { height: number; onClick: () => void }) {
  return (
    <Rect a={[0, 0, 1, 0]} pos={[0, height / 2]} size={[0, height]}>
      <Img a={[0, 0.5, 1, 0.5]} size={[0, 3]} color="#FFFFFFFF" />
      <TintButton size={[100, 50]} image={{ color: '#424242FF' }} onClick={onClick}>
        <Img size={[65, 65]} sprite="Chevron down" />
      </TintButton>
    </Rect>
  )
}

function DropdownBody({ height: full, open, children, innerInset = 50, anchorTop }: {
  height: number
  open: boolean
  children: ReactNode
  innerInset?: number
  anchorTop?: boolean
}) {
  const { h, innerY, visible } = useDropdown(open, full)
  if (!visible) return null
  return (
    <div style={{ position: 'relative', width: 717.08, height: h, overflow: 'hidden', flex: 'none' }}>
      <div
        style={{
          position: 'absolute',
          left: innerInset,
          right: innerInset,
          height: full,
          ...(anchorTop ? { top: -innerY } : { bottom: innerY }),
        }}
      >
        {children}
      </div>
    </div>
  )
}

export function Menu() {
  const t = useT()
  // The menu lives in the window-wide overlay layer: on a pillarboxed canvas (iPad) it is
  // anchored to the window's right edge, not the canvas's. In the native app the panel runs under
  // the system bars, with its tab and contents kept inside the safe area.
  const { viewWidth, safe, height } = useStage()
  const isOpen = useGame((s) => s.menuOpen)
  const setMenuOpen = useGame((s) => s.setMenuOpen)
  const language = useGame((s) => s.language)
  const setLanguage = useGame((s) => s.setLanguage)
  const playTransition = useGame((s) => s.playTransition)
  const newGame = useGame((s) => s.newGame)

  const [dropdown, setDropdown] = useState<DropdownId | null>(null)
  // The panel's swish, however it opens or closes (the tab, a tap outside, Android's Back, New Game).
  const wasOpen = useRef(isOpen)
  useEffect(() => {
    if (wasOpen.current === isOpen) return
    wasOpen.current = isOpen
    sfx.menu(isOpen)
  }, [isOpen])
  const menuRef = useRef<HTMLDivElement>(null)
  const tabRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const selectorRef = useRef<HTMLDivElement>(null)
  const anim = useRef({ x: MENU_WIDTH, tabY: 0, selectorY: 0, written: '' })

  // Closed: anchoredPosition.x = width (off-screen right). Open: localPosition.x = 500 as on the
  // reference phone, which leaves the panel's right edge just off-screen, on any window width:
  // further in, a wider window (iPad) would reveal that edge; further out, a narrower one (tall
  // Android phones) would push the menu's contents off the screen.
  const targetX = isOpen ? 500 - PHONE_CANVAS.width / 2 : MENU_WIDTH
  const dismissWidth = Math.max(1500, viewWidth * 2)
  const selectorTarget = language === 'is' ? -61.61 : 81
  // The rulebook runs from under its row to the bottom of the safe area (`height` is the safe area's
  // height, and the column starts at its top), so its end and raise tab scroll into view there.
  const rulebookHeight = Math.max(0, height - TITLE_HEIGHT - ROWS * ROW_HEIGHT)
  // The settings list takes the same room at most, and scrolls when that's too short for it.
  const settingsHeight = Math.min(SETTINGS_HEIGHT, rulebookHeight)

  // The slide loop runs only while something moves and stops itself once everything has arrived:
  // a frame loop that never stops makes every frame wait on the main thread, so a busy moment
  // there (a screen mounting) would hitch the GPU-driven screen transitions too.
  const [sliding, setSliding] = useState(true)
  useEffect(() => setSliding(true), [targetX, selectorTarget, dropdown])

  useFrame((dt) => {
    const a = anim.current
    a.x = Math.abs(a.x - targetX) < 0.01 ? targetX : lerpStep(a.x, targetX, SLIDE_SPEED, dt)
    const tabTarget = isOpen ? BUTTON_SLIDE : 0
    a.tabY = Math.abs(a.tabY - tabTarget) < 0.01 ? tabTarget : lerpStep(a.tabY, tabTarget, SLIDE_SPEED, dt)
    a.selectorY = Math.abs(a.selectorY - selectorTarget) < 0.5 ? selectorTarget : lerpStep(a.selectorY, selectorTarget, SELECTOR_SPEED, dt)
    // Only touch the DOM while something is still moving.
    const key = `${a.x}|${a.tabY}|${a.selectorY}|${selectorRef.current ? 1 : 0}`
    if (key === a.written) {
      // Settled: React stops the loop (not `return false`, so a restart in the same frame wins).
      if (a.x === targetX && a.tabY === tabTarget && a.selectorY === selectorTarget) setSliding(false)
      return
    }
    a.written = key
    if (menuRef.current) menuRef.current.style.transform = `translateX(${a.x}px)`
    // Fully closed the panel sits just past the canvas edge; with a pillarboxed canvas, zoom
    // rounding can leave a sub-pixel sliver of it visible, so hide it (the tab stays).
    if (panelRef.current) panelRef.current.style.visibility = a.x === MENU_WIDTH ? 'hidden' : ''
    if (tabRef.current) tabRef.current.style.translate = `0 ${a.tabY}px`
    if (selectorRef.current) selectorRef.current.style.translate = `0 ${-a.selectorY}px`
  }, sliding)

  useLayoutEffect(() => {
    if (menuRef.current) menuRef.current.style.transform = `translateX(${anim.current.x}px)`
    if (panelRef.current) panelRef.current.style.visibility = 'hidden'
  }, [])

  // Slide finished closing (lerp settles after ~0.95s) → collapse every dropdown (CloseAllInstant).
  useEffect(() => {
    if (isOpen) return
    const id = setTimeout(() => setDropdown(null), 1000)
    return () => clearTimeout(id)
  }, [isOpen])

  const toggle = (id: DropdownId) => {
    if (id === 'language' && dropdown !== 'language') anim.current.selectorY = selectorTarget
    setDropdown((d) => (d === id ? null : id))
  }

  const confirmNewGame = () => {
    setDropdown(null)
    setMenuOpen(false)
    playTransition(t('Transition_try_again'), 'newGame', newGame)
  }

  const openUrl = (url: string) => {
    setMenuOpen(false)
    window.open(url, '_blank', 'noopener')
  }

  return (
    <Rect a={[1, 0, 1, 1]} pivot={[1, 0.5]} pos={[-safe.right, 0]} size={[MENU_WIDTH, 0]} ref={menuRef} style={{ pointerEvents: 'auto' }}>
      {/* Tap-outside closer; widened so it also covers the side bands of a wide window. */}
      {isOpen && (
        <TintButton a={[0, 0, 0, 1]} pos={[-dismissWidth / 2, 0]} size={[dismissWidth, 0]} onClick={() => setMenuOpen(false)} />
      )}

      <Rect a={[0, 1, 0, 1]} pivot={[1, 1]} pos={[TAB_X, TAB_ABOVE - safe.top + tabLift(safe.top)]} size={[TAB_SIZE.width, TAB_SIZE.height]} ref={tabRef}>
        <TintButton
          a={STRETCH}
          image={{ sprite: 'Button Background Default', color: '#424242FF', sliced: true, ppu: 1, spritePpu: 180 }}
          sound={null}
          onClick={() => setMenuOpen(!isOpen)}
        >
          <Img pos={[-383.4, -129.3]} size={[MENU_ICON, MENU_ICON]} sprite="menu_icon_0" />
          <Img a={STRETCH} sprite="Button Border Pressed Default" color="#282828FF" sliced ppu={1} spritePpu={180} />
        </TintButton>
      </Rect>

      <Rect a={STRETCH} ref={panelRef}>
        <Img color="#424242FF" />
        <Img a={STRETCH} pos={[30.29, 0]} size={[60.57, 0]} sprite="Rectangle 110" color="#282828FF" sliced ppu={0.6} spritePpu={180} />

        <div style={{ position: 'absolute', left: 0, right: 0, top: safe.top, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <Text flow size={[711.98, TITLE_HEIGHT]} fontSize={200} color="#F2F2F2FF" margin={[0, 97.755, 0, 15.196]}>
            {t('Menu_play')}
          </Text>

          <MenuRow label={t('New_game')} icon="restart_icon" onClick={() => toggle('newGame')} />
          <DropdownBody height={HEIGHTS.newGame} open={dropdown === 'newGame'}>
            <Text a={STRETCH} pos={[0, 79.69]} size={[-100, -159.38]} fontSize={75} auto={[50, 75]} color="#FFFFFFFF">
              {t('New_game_confirmation_message')}
            </Text>
            <TintButton pos={[0, -28]} size={[350, 100]} image={{ sprite: 'Button Background Sharp', color: '#FFFFFF0A', sliced: true, ppu: 0.8, spritePpu: 180 }} onClick={confirmNewGame}>
              <Text fontSize={75} auto={[50, 75]} color="#FFFFFFFF">
                {t('New_game_confirmation_answer')}
              </Text>
            </TintButton>
            <RaiseTab height={40} onClick={() => toggle('newGame')} />
          </DropdownBody>

          <MenuRow label={t('Menu_Languages')} icon="book_icon" onClick={() => toggle('language')} />
          <DropdownBody height={HEIGHTS.language} open={dropdown === 'language'}>
            <Rect pos={[0, 0]} size={[589.55, 116.81]} ref={selectorRef}>
              <Img sprite="Button Background Sharp" color="#FFFFFF0A" sliced ppu={1} spritePpu={180} />
              <Img pos={[-209.6, -6.3]} size={[105.28, 95.79]} sprite="point 1_0" preserve />
            </Rect>
            <Rect a={STRETCH} pos={[0, 25]} size={[0, -50]}>
              <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', paddingTop: 50, gap: 30 }}>
                {(['en', 'is'] as const).map((code) => (
                  <TintButton
                    key={code}
                    flow
                    size={[583.53, 112.62]}
                    onClick={() => setLanguage(code)}
                    tints={{ highlighted: 1, pressed: 1, disabled: 1, disabledAlpha: 1 }}
                    sound={{ click: sfx.tab }}
                  >
                    <Text fontSize={100} auto={[50, 100]} color="#F5F5F5FF" align="Left" margin={[149.176, 0, 0, 12.607]}>
                      {t(code === 'en' ? 'Language_EN' : 'Language_IS')}
                    </Text>
                  </TintButton>
                ))}
              </div>
            </Rect>
            <RaiseTab height={50} onClick={() => toggle('language')} />
          </DropdownBody>

          <MenuRow label={t('Menu_game_setup')} icon="settings_icon" iconSize={80} onClick={() => toggle('settings')} />
          <DropdownBody height={settingsHeight} open={dropdown === 'settings'}>
            <div className="scroll-y" style={{ position: 'absolute', inset: 0 }}>
              <div style={{ position: 'relative', height: SETTINGS_HEIGHT }}>
                <SettingsList />
                <RaiseTab height={RAISE_SPACE} onClick={() => toggle('settings')} />
              </div>
            </div>
          </DropdownBody>

          <SoundRow />

          <MenuRow label={t('Menu_rulebook')} icon="gavel_icon" iconSize={90} onClick={() => toggle('rulebook')} />
          <DropdownBody height={rulebookHeight} open={dropdown === 'rulebook'} innerInset={0} anchorTop>
            {/* Scrolled to the end, the raise tab sits a little above the screen's bottom edge. */}
            <div className="scroll-y" style={{ position: 'absolute', inset: 0 }}>
              <Rulebook />
              <div style={{ position: 'relative', height: 50, margin: '100px 0 70px' }}>
                <RaiseTab height={50} onClick={() => toggle('rulebook')} />
              </div>
            </div>
          </DropdownBody>

          {/* Unity's 1102.14 less the Sound row, so the links stay where they were. */}
          <div style={{ position: 'relative', width: 723.89, flex: 'none', height: 1102.14 - ROW_HEIGHT, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', alignItems: 'flex-end', gap: 40 }}>
            <LinkRow label={t('Menu_feedback')} icon="theater_icon" height={187.67} textHeight={152.58} textPos={-1.29} iconPos={[-91, -32.58]} margin={[327.458, 0, 60, 0]} onClick={() => openUrl(FEEDBACK_URL)} />
            <LinkRow label={t('Menu_data_privacy_page')} height={180.84} textHeight={150} textPos={0} margin={[200, 0, 60, 0]} onClick={() => openUrl(PRIVACY_URL)} />
          </div>
        </div>
      </Rect>
    </Rect>
  )
}

function LinkRow({ label, icon, height, textHeight, textPos, iconPos, margin, onClick }: {
  label: string
  icon?: string
  height: number
  textHeight: number
  textPos: number
  iconPos?: readonly [number, number]
  margin: readonly [number, number, number, number]
  onClick: () => void
}) {
  return (
    <TintButton flow size={[717.08, height]} onClick={onClick}>
      <Text a={[0, 0.5, 1, 0.5]} pos={[0, textPos]} size={[0, textHeight]} fontSize={87.65} auto={[50, 90]} color="#F2F2F2FF" align="Right" smallCaps ls={-20} margin={margin}>
        {label}
      </Text>
      <Img a={[0, 0, 1, 0]} pos={[75, 1]} size={[-250, 2]} color="#FFFFFFFF" />
      {icon && iconPos && <Img pos={iconPos} size={[90, 90]} sprite={icon} />}
    </TintButton>
  )
}

/**
 * Settings dropdown: one row per toggle (thumb up/down, label), the two counts (value, label, − +)
 * and a status line below. While Morfís is on, the four rules it holds off show off and greyed.
 */
function SettingsList() {
  const t = useT()
  const settings = useGame((s) => s.settings)
  const locked = useGame((s) => s.settingsLocked)
  const setSetting = useGame((s) => s.setSetting)
  const setCount = useGame((s) => s.setCount)
  const [error, setError] = useState(false)

  useEffect(() => {
    if (!error) return
    const id = setTimeout(() => setError(false), SETTING_ERROR_SECONDS * 1000)
    return () => clearTimeout(id)
  }, [error])

  // The thumb's sound lands with it. Turning Sound off is silent: it is already off.
  const flip = (key: SettingKey) => {
    const on = !settings[key]
    if (setSetting(key, on)) return sfx.toggle(on, (THUMB_FLIP_MS * THUMB_LAND) / 1000)
    sfx.denied()
    if (key === 'dmShuffle') setError(true)
  }
  const count = (key: CountKey, value: number) => setCount(key, value) && sfx.step(value)

  const note = locked
    ? t('Settings_locked')
    : error
      ? t('Settings_dm_shuffle_teams')
      : settings.morfis
        ? t('Settings_morfis_note')
        : ''
  const counts: Record<CountKey, { shown: string; label: string }> = {
    rounds: { shown: String(settings.rounds), label: t(settings.rounds === 1 ? 'Setting_round' : 'Setting_rounds') },
    timerMinutes: { shown: String(settings.timerMinutes), label: t(settings.timerMinutes === 1 ? 'Setting_minute' : 'Setting_minutes') },
  }
  return (
    <Rect a={STRETCH} pos={[0, RAISE_SPACE / 2]} size={[0, -RAISE_SPACE]}>
      <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', paddingTop: SETTINGS_PAD_TOP, gap: SETTING_GAP }}>
        {TOGGLES.map(({ key, label }) => {
          const held = settings.morfis && MORFIS_OFF.includes(key)
          const on = isOn(settings, key)
          const fixed = locked || held
          return (
            <TintButton
              key={key}
              flow
              size={SETTING_ROW}
              disabled={fixed}
              onClick={() => flip(key)}
              sound={{ denied: sfx.denied }}
              style={{ opacity: fixed ? DIM : 1, transition: 'opacity 0.15s linear' }}
            >
              <RowBackdrop on={on} />
              <ThumbToggle on={on} />
              <Text fontSize={85} auto={[50, 85]} color="#F5F5F5FF" align="Left" margin={[110, 0, 30, 6]}>
                {t(label)}
              </Text>
            </TintButton>
          )
        })}
        {COUNTS.map((key) => (
          <CountRow key={key} {...counts[key]} value={settings[key]} range={COUNT_RANGE[key]} locked={locked} onChange={(n) => count(key, n)} />
        ))}
        <Text flow size={[SETTING_ROW[0], SETTINGS_NOTE_HEIGHT]} fontSize={48} auto={[30, 48]} color={error && !locked ? '#FF8A8AFF' : '#BDBDBDFF'}>
          {note}
        </Text>
      </div>
    </Rect>
  )
}

/** A count: its value where a toggle's thumb is, the label, and − / + keys at the end. */
function CountRow({ shown, label, value, range: [min, max], locked, onChange }: {
  shown: string
  label: string
  value: number
  range: readonly [number, number]
  locked: boolean
  onChange: (value: number) => void
}) {
  const keysWidth = STEP_MARGIN + 2 * STEP_KEY + STEP_GAP
  return (
    <Rect flow size={SETTING_ROW} style={{ opacity: locked ? DIM : 1, transition: 'opacity 0.15s linear' }}>
      <Img sprite="Button Background Sharp" color="#FFFFFF0A" sliced ppu={1} spritePpu={180} />
      <Text a={[0, 0.5, 0, 0.5]} pos={[52, 0]} size={[104, SETTING_ROW[1]]} fontSize={70} auto={[40, 70]} nowrap color="#F5F5F5FF">
        {shown}
      </Text>
      <Text fontSize={85} auto={[50, 85]} color="#F5F5F5FF" align="Left" margin={[110, 0, keysWidth + 12, 6]}>
        {label}
      </Text>
      <StepKey x={-(keysWidth - STEP_KEY / 2)} disabled={locked} spent={value <= min} onClick={() => onChange(value - 1)} />
      <StepKey x={-(STEP_MARGIN + STEP_KEY / 2)} plus disabled={locked} spent={value >= max} onClick={() => onChange(value + 1)} />
    </Rect>
  )
}

/** − or +, drawn as bars (font-independent). `spent`: the count is at that end of its range. */
function StepKey({ x, plus, disabled, spent, onClick }: { x: number; plus?: boolean; disabled: boolean; spent: boolean; onClick: () => void }) {
  return (
    <TintButton
      a={[1, 0.5, 1, 0.5]}
      pos={[x, 0]}
      size={[STEP_KEY, STEP_KEY]}
      disabled={disabled || spent}
      image={{ sprite: 'Button Background Sharp', color: '#FFFFFF1E', sliced: true, ppu: 1, spritePpu: 180 }}
      tints={{ highlighted: 0xf5 / 255, pressed: 0xc8 / 255, disabled: 1, disabledAlpha: 1 }}
      onClick={onClick}
      sound={{ denied: sfx.denied }}
      style={{ opacity: spent ? 0.35 : 1, transition: 'opacity 0.15s linear' }}
    >
      <Img size={[34, 7]} color="#F5F5F5FF" />
      {plus && <Img size={[7, 34]} color="#F5F5F5FF" />}
    </TintButton>
  )
}

/**
 * Lighter row background, shown only while the setting is on. It switches as the flipping thumb
 * lands: turning on, it appears with a brief flash; turning off, it fades away.
 */
function RowBackdrop({ on }: { on: boolean }) {
  const prev = useRef(on)
  const baseRef = useRef<HTMLDivElement>(null)
  const flashRef = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    if (prev.current === on) return
    prev.current = on
    const land = THUMB_LAND
    if (on) {
      baseRef.current?.animate([{ opacity: 0 }, { opacity: 0, offset: land }, { opacity: 1, offset: land + 0.05 }, { opacity: 1 }], THUMB_FLIP_MS)
      // The flash outlasts the flip a little so it can fade out softly.
      const total = THUMB_FLIP_MS * 1.6
      const at = (THUMB_FLIP_MS * land) / total
      flashRef.current?.animate([{ opacity: 0 }, { opacity: 0, offset: at }, { opacity: 1, offset: at + 0.04, easing: 'ease-out' }, { opacity: 0 }], total)
    } else {
      baseRef.current?.animate([{ opacity: 1 }, { opacity: 1, offset: land }, { opacity: 0 }], THUMB_FLIP_MS)
    }
  }, [on])

  const sprite = { sprite: 'Button Background Sharp', sliced: true, ppu: 1, spritePpu: 180 } as const
  return (
    <>
      <div ref={baseRef} style={{ position: 'absolute', inset: 0, opacity: on ? 1 : 0 }}>
        <Img {...sprite} color="#FFFFFF0A" />
      </div>
      <div ref={flashRef} style={{ position: 'absolute', inset: 0, opacity: 0 }}>
        <Img {...sprite} color="#FFFFFF28" />
      </div>
    </>
  )
}

/**
 * Thumbs up (on) / thumbs down (off) with a soft drop shadow underneath, like the language
 * pointer. Toggling flips it half a turn while it hops; the shadow stays grounded and shrinks.
 */
function ThumbToggle({ on }: { on: boolean }) {
  // Accumulated angle so every flip spins the same way: 0 = up, 180 = down (mod 360).
  const angle = useRef(on ? 0 : 180)
  const prev = useRef(on)
  const iconRef = useRef<HTMLDivElement>(null)
  const shadowRef = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    if (prev.current === on) return
    prev.current = on
    const from = angle.current
    const to = (angle.current += 180)
    // This render still carried the old angle; settle both layers on the new one.
    for (const el of [iconRef.current, shadowRef.current]) if (el) el.style.transform = `rotate(${to}deg)`
    const opts: KeyframeAnimationOptions = { duration: THUMB_FLIP_MS, easing: 'linear' }
    iconRef.current?.animate(
      [
        { transform: `translateY(0) rotate(${from}deg) scale(1)`, easing: 'cubic-bezier(0.2, 0.7, 0.4, 1)' },
        { transform: `translateY(-38px) rotate(${from + 110}deg) scale(1.3)`, offset: 0.45, easing: 'cubic-bezier(0.6, 0, 0.8, 0.4)' },
        { transform: `translateY(0) rotate(${to + 14}deg) scale(0.92)`, offset: THUMB_LAND, easing: 'ease-out' },
        { transform: `translateY(0) rotate(${to}deg) scale(1)` },
      ],
      opts,
    )
    shadowRef.current?.animate(
      [
        { transform: `rotate(${from}deg) scale(1)`, opacity: 1 },
        { transform: `rotate(${from + 110}deg) scale(0.7)`, opacity: 0.35, offset: 0.45 },
        { transform: `rotate(${to + 14}deg) scale(1)`, opacity: 1, offset: THUMB_LAND },
        { transform: `rotate(${to}deg) scale(1)`, opacity: 1 },
      ],
      opts,
    )
  }, [on])

  const rest = { position: 'absolute', inset: 0, transform: `rotate(${angle.current}deg)` } as const
  return (
    <>
      <Rect a={[0, 0.5, 0, 0.5]} pos={[52, -7]} size={[84, 84]}>
        <div ref={shadowRef} style={rest}>
          <Img sprite="thumb_shadow" />
        </div>
      </Rect>
      <Rect a={[0, 0.5, 0, 0.5]} pos={[52, 0]} size={[84, 84]}>
        <div ref={iconRef} style={rest}>
          <Img sprite="thumb_icon" />
        </div>
      </Rect>
    </>
  )
}
