// Screen tour for simulator smoke tests (builds made with VITE_TOUR=1, never shipped): opens
// each fixture screen in turn (see fixtures.ts), then holds its last 3D button pressed, logging
// "[tour] <step> <name> shown|pressed" so a script can screenshot each state, and "[tour] done".
// Then the motion steps play the animations (screen transitions, title cards, the Assign Groups
// fly-in, the score reveal): "[tour] <step> <name> ready" 1.5 s before each (time to start a
// screen recorder), then "moving" and "moved" around it. Each step reloads the page, so every screen starts from a fresh app like a
// real visit.
import { useGame } from '../game/store'
import { SAMPLE_FILES, loadSamples } from '../audio/samples'

const STEPS: { name: string; query: string; menu?: boolean }[] = [
  { name: 'title', query: '' },
  { name: 'menu', query: '', menu: true },
  { name: 'packs', query: 'screen=PackSelection' },
  { name: 'names', query: 'screen=StartLocalGame' },
  { name: 'groups', query: 'screen=AssignGroups' },
  { name: 'mutex', query: 'screen=PlayerMutex&mutex=Anna' },
  { name: 'topic', query: 'screen=TopicSelection' },
  { name: 'metrics', query: 'screen=MetricSelection' },
  { name: 'positions', query: 'screen=AssignPositions' },
  { name: 'corruption', query: 'screen=CorruptionDisplay' },
  { name: 'debate', query: 'screen=DMDisplay' },
  { name: 'debate-wide', query: 'screen=DMDisplay&wide=1' },
  { name: 'objections', query: 'screen=Accusations' },
  { name: 'voting', query: 'screen=Voting&groups=4' },
  { name: 'scoreboard', query: 'screen=Scoreboard&round=2' },
  { name: 'metrics-is', query: 'screen=MetricSelection&lang=is' },
]

/** Animations, filmed between "moving" and "moved". Taps go through the real buttons. */
const MOTION: { name: string; query: string; play: () => Promise<void> }[] = [
  // Select → Metric Selection: the tapped button pops back up as the screen slides off left.
  { name: 'move-forward', query: 'screen=TopicSelection', play: () => tapButton('Select').then(() => wait(1600)) },
  // Back arrow: the screens slide right.
  { name: 'move-back', query: 'screen=MetricSelection', play: () => (useGame.getState().setScreen('TopicSelection', 'back'), wait(1600)) },
  // All Solo, then Shuffle: the cards fly to their new places.
  { name: 'shuffle', query: 'screen=AssignGroups', play: () => tapButton('All Solo').then(() => wait(1500)).then(() => tapButton('Shuffle')).then(() => wait(1500)) },
  // Round 1's reveal from its first frame (the scoreboard opens on it): metric callouts, then
  // corruptions and stolen points, each landing with a shake.
  { name: 'reveal', query: 'screen=TopicSelection&results=1', play: () => (useGame.getState().setScreen('Scoreboard'), wait(9000)) },
  // Skip the reveal with a tap, then Next Round: the screen launches up, the title card arrives.
  { name: 'next-round', query: 'screen=Scoreboard&round=2', play: () => tapScreen().then(() => wait(700)).then(() => tapButton('Next Round')).then(() => wait(3200)) },
  // New game: the screen falls away under the title card.
  {
    name: 'new-game',
    query: 'screen=Scoreboard&round=2',
    play: () => {
      const s = useGame.getState()
      return tapScreen()
        .then(() => wait(700))
        .then(() => s.playTransition('Starting New Game!', 'newGame', s.newGame))
        .then(() => wait(3500))
    },
  },
]
// The transitions again at a quarter speed (motion.ts `slowmo`), so a 30 fps recording shows every
// stage of a slide that takes 0.2 s at full speed.
MOTION.push(
  ...MOTION.filter((m) => /^(move-|next-|new-)/.test(m.name)).map((m) => ({
    ...m,
    name: `${m.name}-slow`,
    query: `${m.query}&slowmo=4`,
    play: () => m.play().then(() => wait(m.name.startsWith('move') ? 2400 : 9000)),
  })),
)

const touch = (type: string, x = 0, y = 0) =>
  new PointerEvent(type, { bubbles: true, cancelable: true, button: 0, buttons: type === 'pointerdown' ? 1 : 0, pointerId: 99, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y })

/** Taps the 3D button labelled `label` (down, a short hold, up: a click on release, as a finger). */
async function tapButton(label: string) {
  const button = [...document.querySelectorAll('[data-button3d]')].find((b) => b.textContent?.trim() === label)
  if (!button) return console.log(`[tour] no button "${label}"`)
  button.dispatchEvent(touch('pointerdown'))
  await wait(120)
  button.dispatchEvent(touch('pointerup'))
}

/** A tap on an empty spot (the scoreboard skips its reveal). */
async function tapScreen() {
  window.dispatchEvent(touch('pointerdown', 4, 4))
  await wait(60)
  window.dispatchEvent(touch('pointerup', 4, 4))
}

const KEY = 'tourStep'
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

/** Points this page load at the current step's fixture; call before applyDevFixture(). */
export function startTour() {
  const step = Number(sessionStorage.getItem(KEY) ?? 0)
  const s = STEPS[step]
  const m = MOTION[step - STEPS.length]
  if (!s && !m) {
    console.log('[tour] done')
    return
  }
  const query = (s ?? m).query
  history.replaceState(null, '', `${location.pathname}${query ? `?${query}` : ''}`)
  void (s ? run(step, s) : move(step, m))
}

async function move(step: number, m: (typeof MOTION)[number]) {
  await document.fonts.ready
  for (let t = 0; t < 15000 && !document.querySelector('.stage'); t += 100) await wait(100)
  console.log(`[tour] ${step} ${m.name} ready`)
  await wait(1500)
  console.log(`[tour] ${step} ${m.name} moving`)
  await m.play()
  console.log(`[tour] ${step} ${m.name} moved`)
  await wait(300)
  sessionStorage.setItem(KEY, String(step + 1))
  location.reload()
}

/**
 * Logs "[tour] sfx status <n> recordings <loaded>/<all>": whether the deck's recordings load in
 * this app (iOS serves them with status 0; a loader that wanted `ok` played the synthesized deck).
 */
async function checkRecordings() {
  const status = await fetch(`${import.meta.env.BASE_URL}${SAMPLE_FILES['deck/press-1']}`).then((r) => r.status, () => -1)
  const loaded = await loadSamples(new OfflineAudioContext(1, 1, 32000))
  console.log(`[tour] sfx status ${status} recordings ${loaded.size}/${Object.keys(SAMPLE_FILES).length}`)
}

async function run(step: number, s: (typeof STEPS)[number]) {
  if (step === 0) await checkRecordings()
  await document.fonts.ready
  // The game draws once its sprites have loaded, which can take seconds on a simulator's first boot.
  for (let t = 0; t < 15000 && !document.querySelector('.stage'); t += 100) await wait(100)
  await wait(1800)
  if (s.menu) {
    useGame.getState().setMenuOpen(true)
    await wait(1200)
  }
  console.log(`[tour] ${step} ${s.name} shown`)
  await wait(900)
  const button = [...document.querySelectorAll('[data-button3d]')].pop()
  if (button && !s.menu) {
    button.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerId: 99, pointerType: 'touch', isPrimary: true }))
    await wait(400)
    console.log(`[tour] ${step} ${s.name} pressed`)
    await wait(900)
    button.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true, pointerId: 99, pointerType: 'touch', isPrimary: true }))
  }
  sessionStorage.setItem(KEY, String(step + 1))
  location.reload()
}
