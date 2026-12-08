// Screen transitions (not in Unity, which switched panels instantly). Every navigation moves
// the screens through space: Next slides the current screen out to the left while the new one
// arrives from the right, Back reverses that, a new game drops everything down (the new screen
// falls in from the top) and the next round launches it up (the new screen rises from below).
//
// Screens are split into pieces (titles, cards, buttons…) that each ride their own spring,
// staggered so the motion ripples out from the finger that tapped, and lean into the motion like
// hanging signs that sway once they stop. Pieces only move and turn, never stretch. A new game
// knocks the old screen's pieces off to tip gently as they fall. The backdrop drifts the same way,
// more slowly. A pressed 3D button pops back up as its screen leaves.
//
// The leaving screen is a frozen DOM snapshot: its React tree unmounts at once, as before (mount
// is still Unity's OnEnable). Pieces animate the individual `translate`/`rotate`/`scale`
// properties through the Web Animations API, so they compose with the `transform` Rect uses and
// run on the compositor.
import type { NavKind } from '../game/types'
import { RELEASE } from '../ui/slab'

type Vec = readonly [number, number]
type TitleKind = 'newGame' | 'nextRound'

/** Direction the content travels (CSS axes, y down). */
const TRAVEL: Record<NavKind, Vec> = { forward: [-1, 0], back: [1, 0], newGame: [0, 1], nextRound: [0, -1] }
const isVertical = (kind: NavKind) => TRAVEL[kind][1] !== 0

/**
 * Dev and screen-tour builds only: `?slowmo=5` plays every transition five times slower, to study
 * and tune it (the tour films its animations at real speed and slowed). Read on each use: the tour
 * sets the query after this module has loaded.
 */
const slowmo = () =>
  ((import.meta.env.DEV || import.meta.env.VITE_TOUR) && typeof location !== 'undefined' && Number(new URLSearchParams(location.search).get('slowmo'))) || 1
const ms = (seconds: number) => seconds * 1000 * slowmo()
/** Dev only: a User Timing measure of a transition's setup work (Performance panel, perf scripts). */
const since = (name: string, start: number) => void (import.meta.env.DEV && performance.measure(name, { start }))
export const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

// ---------------------------------------------------------------------------------------------
// Tuning

export interface Spring {
  omega: number
  zeta: number
}
/**
 * Sideways slides: 90% there in 125 ms, a slight overshoot, home within 350 ms. At most ~17% of
 * the way per 60 Hz frame, over about ten frames (omega 44 went 90% of the way in four frames, a
 * third of the screen in one: one late frame on iOS, and the slide was a jump).
 */
const SLIDE: Spring = { omega: 24, zeta: 0.8 }
/** Rising in from below: 90% in 135 ms, home within 380 ms. */
const RISE: Spring = { omega: 20, zeta: 0.72 }
/** Dropped in from above: lands with a bounce, home within ~450 ms. */
const DROP: Spring = { omega: 22, zeta: 0.68 }
/** The title card clearing out of the way of the arriving screen. */
const CLEAR: Spring = { omega: 20, zeta: 0.85 }

/** Units between the leaving and the arriving screen. */
const GAP = 120
/** Sideways: extra delay across the screen's height, rippling out from the tap (s). */
const ROW_STAGGER = 0.035
/** Sideways: the leading side of a row goes first, so its pieces never pass each other (s). */
const EDGE_STAGGER = 0.01
/** Vertical: the leading edge goes first (s). */
const LIFT_STAGGER = 0.09

/** Lean into sideways speed (degrees per unit/s); about 4° at full speed. */
const LEAN = 3.5e-4
/** Pieces wider than this lean less (a wide panel tilting 4° looks like it is falling over). */
const LEAN_WIDTH = 380
/** The lean follows the speed through this pendulum: it lags, sways once past upright and stops (~175 ms). */
const PENDULUM: Spring = { omega: 60, zeta: 0.5 }

/** Next round: the old screen dips, then launches. */
const LAUNCH = { crouch: 0.07, fly: 0.26, depth: 28 }
/** New game: the old screen is knocked up a little, then falls, tipping gently (degrees/s) and drifting apart. */
const FALL = { hop: 900, gravity: 26000, spin: 30, drift: 80 }

/** Title card choreography (s): when it starts arriving, and when it leaves as the new screen arrives. */
export const TITLE: Record<TitleKind, { cardIn: number; hold: number }> = {
  nextRound: { cardIn: 0.26, hold: 0.95 },
  newGame: { cardIn: 0.36, hold: 1 },
}
/** After the card leaves, input returns this much later. */
const TITLE_RELEASE = 0.22
/** Vertical arrivals follow the clearing title card by this much, so they never catch it up (s). */
const BEHIND_CARD = 0.05
/** The piece holding a just-released 3D button waits this long, so its pop back up shows (s). */
const RELEASE_HOLD = 0.05

// ---------------------------------------------------------------------------------------------
// Curves → keyframes

export function spring({ omega: w, zeta: z }: Spring) {
  const wd = w * Math.sqrt(1 - z * z)
  return (t: number) => 1 - Math.exp(-z * w * t) * (Math.cos(wd * t) + ((z * w) / wd) * Math.sin(wd * t))
}
/** Time until the spring stays within 0.2% of its target. */
export const settleTime = ({ omega: w, zeta: z }: Spring) => Math.log(500 / Math.sqrt(1 - z * z)) / (z * w)

export interface Path {
  /** Seconds. */
  duration: number
  /** Offset from the resting place (canvas units) at time t. */
  at: (t: number) => Vec
  /** Rotation (degrees, clockwise) at time t. */
  rot?: (t: number) => number
}

interface Pose {
  x: number
  y: number
  /** Degrees, clockwise. */
  rot: number
}

/**
 * Samples a path at 60 fps (linear in between). The browser parses every keyframe of every piece
 * when a transition starts, so this is kept as coarse as looks smooth: a sample per 60 Hz frame.
 */
export function poses(path: Path): Pose[] {
  const { duration, at, rot } = path
  const n = Math.max(2, Math.ceil(duration * 60))
  const out: Pose[] = []
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * duration
    const [x, y] = at(t)
    out.push({ x, y, rot: rot?.(t) ?? 0 })
  }
  return out
}

/**
 * The lean pendulum's response to a spring's speed (dp/dt, for a 1-unit move), sampled every
 * millisecond. The pendulum is linear, so a piece's lean is this scaled by its distance and lean
 * factor: one simulation per spring serves every piece of every transition.
 */
const leanCache = new Map<Spring, Float32Array>()
function unitLean(s: Spring): Float32Array {
  const hit = leanCache.get(s)
  if (hit) return hit
  const p = spring(s)
  const n = Math.ceil(settleTime(s) * 1000) + 1
  const out = new Float32Array(n)
  const { omega: pw, zeta: pz } = PENDULUM
  const h = 0.0005
  let theta = 0
  let dTheta = 0
  for (let i = 0; i < n; i++) {
    const t = i / 1000
    const v = (p(t + h) - p(Math.max(0, t - h))) / (t < h ? t + h : 2 * h)
    dTheta += (pw * pw * (v - theta) - 2 * pz * pw * dTheta) * 0.001
    theta += dTheta * 0.001
    out[i] = theta
  }
  leanCache.set(s, out)
  return out
}

/**
 * Keyframes for one element of a group. The group turns about its own centre, the element about
 * its own: `pivot` (element centre − group centre, units) adds the difference, so the group moves
 * as one rigid body. `toRest` makes the last frame exactly the resting pose.
 */
export function keyframes(list: Pose[], { pivot = [0, 0], toRest = false, rotate = false }: { pivot?: Vec; toRest?: boolean; rotate?: boolean }): Keyframe[] {
  const [vx, vy] = pivot
  return list.map((p, i) => {
    const last = toRest && i === list.length - 1
    const r = (p.rot * Math.PI) / 180
    const cos = Math.cos(r)
    const sin = Math.sin(r)
    // (R − I)·v: where the element's centre goes when the group turns about its centre.
    const dx = cos * vx - sin * vy - vx
    const dy = sin * vx + cos * vy - vy
    const frame: Keyframe = { offset: list.length > 1 ? i / (list.length - 1) : 0, translate: last ? '0px 0px' : `${p.x + dx}px ${p.y + dy}px` }
    if (rotate) frame.rotate = last ? '0deg' : `${p.rot}deg`
    return frame
  })
}

/**
 * Along `d` by `D` units: arriving from −D·d to rest, or leaving from rest to D·d. `lean`
 * (degrees per unit/s of sideways speed) tilts it into the motion; `tilt` adds a turn that grows
 * with the spring (degrees at the end).
 */
export function slidePath(s: Spring, d: Vec, D: number, arriving: boolean, { lean = 0, tilt = 0 } = {}): Path {
  const p = spring(s)
  const sway = lean && d[0] ? unitLean(s) : null
  const k = lean * d[0] * D
  return {
    duration: settleTime(s),
    at: (t) => {
      const m = arriving ? (p(t) - 1) * D : p(t) * D
      return [d[0] * m, d[1] * m]
    },
    rot: sway || tilt ? (t) => (sway ? k * sway[Math.min(sway.length - 1, Math.round(t * 1000))] : 0) + tilt * p(t) : undefined,
  }
}

/** Dip against the travel direction, then accelerate away `D` units. */
export function launchPath(d: Vec, D: number): Path {
  const { crouch, fly, depth } = LAUNCH
  const dip = (t: number) => (1 - Math.cos((Math.PI * Math.min(t, crouch)) / crouch)) / 2
  return {
    duration: crouch + fly,
    at: (t) => {
      const s = t < crouch ? -depth * dip(t) : -depth + (D + depth) * Math.pow((t - crouch) / fly, 2.4)
      return [d[0] * s, d[1] * s]
    },
  }
}

/** Knocked up, then falls `D` units under gravity, drifting and tipping. */
export function fallPath(D: number, drift: number, spin: number): Path {
  const { hop, gravity } = FALL
  return {
    duration: (hop + Math.sqrt(hop * hop + 2 * gravity * D)) / gravity,
    at: (t) => [drift * t, -hop * t + 0.5 * gravity * t * t],
    rot: (t) => spin * t,
  }
}

// ---------------------------------------------------------------------------------------------
// Pieces and groups

/** Client px. */
interface Box {
  left: number
  top: number
  right: number
  bottom: number
}
interface Piece {
  el: Element
  box: Box
}
/** Pieces that overlap move as one rigid body (a card and its button, a chart's bars and lines). */
interface Group {
  members: Piece[]
  box: Box
}

const width = (b: Box) => b.right - b.left
const height = (b: Box) => b.bottom - b.top
const centre = (b: Box): Vec => [(b.left + b.right) / 2, (b.top + b.bottom) / 2]
const union = (a: Box, b: Box): Box => ({ left: Math.min(a.left, b.left), top: Math.min(a.top, b.top), right: Math.max(a.right, b.right), bottom: Math.max(a.bottom, b.bottom) })

const MAX_PIECES = 60

/**
 * Splits a screen into the pieces that move on their own: opens full-screen and layout
 * containers, keeps visual blocks (a container with its own backdrop image, a button) whole.
 */
function collectPieces(root: Element, vertical: boolean, view: Box): Piece[] {
  const screen = root.getBoundingClientRect()
  const visible = (b: DOMRect) => b.width * b.height > 0 && b.right > view.left && b.left < view.right && b.bottom > view.top && b.top < view.bottom
  const covers = (b: DOMRect, of: DOMRect) => b.width * b.height >= of.width * of.height * 0.9
  const open = (el: Element, box: DOMRect, depth: number, strict: boolean) => {
    if (depth > 10 || !el.firstElementChild) return false
    // A zero-size positioning wrapper: its content spills out of it.
    if (box.width < 1 || box.height < 1) return true
    const full = box.width >= screen.width * 0.95 && box.height >= screen.height * 0.85
    const style = getComputedStyle(el)
    // Scroll views clip their content: open them only where that clip is the screen's own.
    if (style.overflowY === 'auto' || style.overflowY === 'scroll') return !vertical || box.height >= screen.height * 0.9
    if (full) return true
    if (strict || box.width < screen.width * 0.75 || box.height < screen.height * 0.35) return false
    // A big card with a backdrop image stays whole; a bare layout group opens.
    return ![...el.children].some((c) => !c.firstElementChild && covers(c.getBoundingClientRect(), box))
  }
  const collect = (strict: boolean) => {
    const out: Piece[] = []
    const walk = (parent: Element, depth: number) => {
      for (const el of parent.children) {
        const box = el.getBoundingClientRect()
        if (open(el, box, depth, strict)) walk(el, depth + 1)
        else if (visible(box)) out.push({ el, box })
      }
    }
    walk(root, 0)
    return out
  }
  const pieces = collect(false)
  return pieces.length <= MAX_PIECES ? pieces : collect(true)
}

/**
 * Joins pieces that overlap (by more than a hairline) into groups; screen-sized pieces stay
 * alone. Hairlines (a chart's axis) also join what they nearly touch.
 */
function groupPieces(pieces: Piece[], screen: Box): Group[] {
  const parent = pieces.map((_, i) => i)
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])))
  const big = (b: Box) => width(b) * height(b) > width(screen) * height(screen) * 0.5
  const reach = (b: Box): Box => {
    const x = width(b) < 6 ? 8 : 0
    const y = height(b) < 6 ? 8 : 0
    return { left: b.left - x, right: b.right + x, top: b.top - y, bottom: b.bottom + y }
  }
  for (let i = 0; i < pieces.length; i++) {
    const a = reach(pieces[i].box)
    if (big(a)) continue
    for (let j = i + 1; j < pieces.length; j++) {
      const b = reach(pieces[j].box)
      if (big(b)) continue
      const w = Math.min(a.right, b.right) - Math.max(a.left, b.left)
      const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
      if (w >= 2 && h >= 2) parent[find(i)] = find(j)
    }
  }
  const groups = new Map<number, Group>()
  pieces.forEach((p, i) => {
    const g = groups.get(find(i))
    if (g) {
      g.members.push(p)
      g.box = union(g.box, p.box)
    } else groups.set(find(i), { members: [p], box: p.box })
  })
  return [...groups.values()]
}

/** Client px per canvas unit for an element on the stage or an overlay layer. */
function unitScale(el: Element) {
  const layer = el.closest('.stage, .stage-layer')
  return (layer && parseFloat(getComputedStyle(layer).zoom)) || 1
}

/** Where screen pieces are visible: the stage's height, the window's width (the stage bleeds while moving). */
function stageView(root: Element): Box {
  const stage = (root.closest('.stage') ?? root).getBoundingClientRect()
  return { left: Math.min(0, stage.left), right: Math.max(window.innerWidth, stage.right), top: stage.top, bottom: stage.bottom }
}
const windowView = (): Box => ({ left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight })

/** Distance (units) along `d` for a box to travel fully out of `view` — at least a whole screen. */
function travel(box: Box, d: Vec, view: Box, scale: number) {
  const span = d[0] ? width(view) : height(view)
  const clear = d[0] < 0 ? box.right - view.left : d[0] > 0 ? view.right - box.left : d[1] < 0 ? box.bottom - view.top : view.bottom - box.top
  return Math.max(span / scale + GAP, clear / scale + GAP / 2)
}

/** Opposite direction: where an arriving piece starts. */
const back = (d: Vec): Vec => [-d[0], -d[1]]

let lastTap: { x: number; y: number; time: number } | null = null
if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', (e) => void (lastTap = { x: e.clientX, y: e.clientY, time: performance.now() }), true)
}

/** Start delay per group (s). */
function staggers(boxes: Box[], kind: NavKind, area: Box): number[] {
  const [dx, dy] = TRAVEL[kind]
  const w = width(area)
  const h = height(area)
  const tap = lastTap && performance.now() - lastTap.time < 3000 ? lastTap : null
  // Without a tap (Android Back), Back ripples from the arrow at the top, Next from the bottom.
  const origin = tap ? clamp((tap.y - area.top) / h, 0, 1) : dx > 0 ? 0 : 1
  return boxes.map((box) => {
    const [cx, cy] = centre(box)
    const fx = clamp(cx - area.left, 0, w) / w
    const fy = clamp(cy - area.top, 0, h) / h
    if (dy) return LIFT_STAGGER * (dy < 0 ? fy : 1 - fy)
    return ROW_STAGGER * Math.abs(fy - origin) + EDGE_STAGGER * (dx < 0 ? fx : 1 - fx)
  })
}

function leanFor(box: Box, scale: number, screen: Box) {
  if (width(box) >= width(screen) * 0.8) return 0
  return LEAN * Math.min(1, LEAN_WIDTH / (width(box) / scale))
}

/** Plays a path on every member of a group, as one rigid body. */
function playGroup(group: Group, path: Path, delay: number, arriving: boolean, scale: number, target: (el: Element) => Element = (el) => el) {
  const list = poses(path)
  const rotate = !!path.rot
  const [gx, gy] = centre(group.box)
  const timing: KeyframeAnimationOptions = { duration: ms(path.duration), delay: ms(delay), fill: arriving ? 'backwards' : 'forwards' }
  return group.members.map(({ el, box }) => {
    const [cx, cy] = centre(box)
    const pivot: Vec = [(cx - gx) / scale, (cy - gy) / scale]
    return target(el).animate(keyframes(list, { pivot, toRest: arriving, rotate }), timing)
  })
}

// ---------------------------------------------------------------------------------------------
// Snapshot of the leaving screen

/**
 * A deep copy of `root` that looks the same: canvas pixels, scroll offsets and CSS animation
 * clocks. 3D buttons pressed in it (the tap that navigated) are let go: their caps rise again.
 */
function snapshot(root: HTMLElement) {
  const copy = root.cloneNode(true) as HTMLElement
  const src = [root, ...root.querySelectorAll('*')]
  const dst = [copy, ...copy.querySelectorAll('*')]
  const map = new Map<Element, Element>(src.map((el, i) => [el, dst[i]]))
  src.forEach((el, i) => {
    if (!(el instanceof HTMLCanvasElement) || !el.width || !el.height) return
    const c = dst[i] as HTMLCanvasElement
    c.width = el.width
    c.height = el.height
    c.getContext('2d')?.drawImage(el, 0, 0)
  })
  const scrolled = src.flatMap((el, i) => (el.scrollTop || el.scrollLeft ? [[i, el.scrollTop, el.scrollLeft] as const] : []))
  const clocks = root
    .getAnimations({ subtree: true })
    .flatMap((a) => (a instanceof CSSAnimation && a.effect instanceof KeyframeEffect && a.effect.target ? [[src.indexOf(a.effect.target), a.animationName, a.currentTime] as const] : []))
  // Caps that are down (or still on their way up) and not latched down: [index, current transform].
  const caps = src.flatMap((el, i) => {
    if (!(el instanceof HTMLElement) || !el.hasAttribute('data-cap') || el.dataset.cap === 'latched') return []
    const now = getComputedStyle(el).transform
    return now && now !== 'none' && now !== 'matrix(1, 0, 0, 1, 0, 0)' ? [[i, now] as const] : []
  })
  /** Elements of `root` that hold a button popping back up. */
  const released = new Set<Element>()
  for (const [i] of caps) for (let el: Element | null = src[i]; el && el !== root; el = el.parentElement) released.add(el)
  copy.inert = true
  copy.setAttribute('aria-hidden', 'true')
  Object.assign(copy.style, { pointerEvents: 'none', opacity: '', visibility: '' })
  return {
    copy,
    map,
    released,
    attach(parent: HTMLElement) {
      parent.append(copy)
      for (const [i, now] of caps) {
        const cap = dst[i] as HTMLElement
        cap.style.transition = 'none'
        cap.animate([{ transform: now }, { transform: 'none' }], { duration: RELEASE.ms * slowmo(), easing: RELEASE.easing, fill: 'forwards' })
      }
      for (const [i, top, left] of scrolled) Object.assign(dst[i], { scrollTop: top, scrollLeft: left })
      for (const [i, name, time] of clocks) {
        for (const a of dst[i]?.getAnimations() ?? []) if (a instanceof CSSAnimation && a.animationName === name) a.currentTime = time
      }
    },
  }
}

// ---------------------------------------------------------------------------------------------
// Host wiring (shell/ScreenHost.tsx registers the layers, Background the backdrop)

export interface Host {
  /** Holds the live screen. */
  screen: HTMLElement
  /** Holds the leaving screen's snapshot, under the live screen. */
  exit: HTMLElement
  /** Swallows taps while the screens are moving. */
  blocker: HTMLElement
}
let host: Host | null = null
let backdrop: HTMLElement | null = null

export function registerScreenHost(h: Host) {
  host = h
  return () => void (host === h && (host = null))
}
export const registerBackdrop = (el: HTMLElement | null) => void (backdrop = el)

/** The live screen has been snapshotted and hidden, waiting for the next screen to mount. */
let leaving = false
let snap: HTMLElement | null = null
/**
 * The leaving snapshot's canvas: the stage's zoom and place on screen when it was taken. A screen
 * with another `minHeight` (App.tsx) resizes the stage as it mounts, and the snapshot, laid out in
 * the stage, would be laid out again at the new size (a slightly shrunk, shifted old screen on
 * phones whose safe area is wider than the reference, e.g. the iOS app). keepSnapshotPlace() keeps
 * it as it was.
 */
let snapGeom: { copy: HTMLElement; stage: HTMLElement; zoom: number; rect: DOMRect } | null = null

/** After the stage changes under the leaving snapshot: counter-zoom it back to its old size and place. */
function keepSnapshotPlace() {
  const g = snapGeom
  if (!g || g.copy !== snap || !g.copy.isConnected) return
  const zoom = parseFloat(g.stage.style.zoom) || 1
  const rect = g.stage.getBoundingClientRect()
  if (zoom === g.zoom && rect.left === g.rect.left && rect.top === g.rect.top) return
  // A zoomed element's own offsets are zoomed too (by its zoom times the stage's, i.e. the old
  // zoom): in screen pixels divided by the old zoom, they put it back where it was.
  Object.assign(g.copy.style, { zoom: String(g.zoom / zoom), left: `${(g.rect.left - rect.left) / g.zoom}px`, top: `${(g.rect.top - rect.top) / g.zoom}px` })
}
const arriving = new Set<Animation>()
/** An arriving screen waiting a frame for its layout to settle. */
let pendingEnter: (() => void) | null = null

// Input stays blocked until the arriving pieces are nearly home (not until they have settled).
let blockedUntil = 0
let blockTimer = 0
function block(seconds: number) {
  const until = performance.now() + ms(seconds)
  if (!host || until <= blockedUntil) return
  blockedUntil = until
  host.blocker.style.display = ''
  clearTimeout(blockTimer)
  blockTimer = window.setTimeout(() => host && (host.blocker.style.display = 'none'), until - performance.now())
}
/** True while the screens are moving and input is held back (Android Back waits too). */
export const isScreenMoving = () => performance.now() < blockedUntil

// While anything moves, `body[data-screen-moving]` is set (the e2e test waits for it) and, on a
// window wider than the canvas (iPad, desktop), the stage draws into the side bands so pieces slide
// in from the window's edge. Phones skip it: the canvas is already the window's width there, and a
// clip-path over moving layers can cost an extra render pass per frame (a mask on iOS).
const BLEED = 'inset(0px -9999px)'
let active = 0
function bleed(on: boolean) {
  const stage = host?.screen.closest<HTMLElement>('.stage')
  if (!stage) return
  const ours = stage.style.clipPath.includes('9999')
  const pillarboxed = stage.getBoundingClientRect().width < window.innerWidth - 1
  if (on && pillarboxed && !stage.style.clipPath) Object.assign(stage.style, { overflow: 'visible', clipPath: BLEED })
  else if (!on && ours) Object.assign(stage.style, { overflow: '', clipPath: '' })
}
// WebKit (iOS) starts an animation's clock when it is created, not when it is first drawn, and the
// frame that first draws a screen change can take 80-350 ms there (each piece gets its own layer).
// By the first painted frame a 0.2 s slide, or a card's flight on Assign Groups, was nearly over:
// it looked like a cut. Chrome starts the clock at the first drawn frame. So these animations are
// created paused in their first pose and set off once that heavy frame has been drawn. WebKit also
// only gives a piece its own GPU layer once its animation runs, and building and painting those
// layers then held the screen 2-4 frames behind the clock (the cards' flight on Assign Groups
// stalled 200 ms on the frame they set off): so the pieces get `will-change` while they wait, to
// build their layers in the paused frames, and set off a frame after that. The arriving pieces
// are created a frame after the new screen mounts and set off two frames later; a sideways slide's
// leaving pieces (created at the store change, before the new screen mounts) wait for them and set
// off with them, so the two stay in step. The title transitions' leaving pieces and card, and the
// Assign Groups cards, set off three frames after they are created.

const WILL_CHANGE = 'transform, translate, rotate'

/** WebKit: every iOS browser and the iOS app's web view (not Chrome or Android web views). */
const WEBKIT = typeof navigator !== 'undefined' && /AppleWebKit/.test(navigator.userAgent) && !/Chrom(e|ium)|Android|Edg\//.test(navigator.userAgent)
/**
 * On WebKit, every animation set off waits this much more (seconds) in its first pose: the
 * compositor only gets running animations on its next layer-tree commit, one to three frames after
 * their clock starts (iPhone 17 Pro), and a slide lost its first frames to that.
 */
export const LEAD_IN = WEBKIT ? 0.05 : 0

/**
 * Pauses `anims` in their first pose, gives their elements GPU layers (`will-change`, until they
 * end), and sets them off `frames` animation frames from now (plus LEAD_IN), or when the returned
 * function is called (`frames` 0), or once frames stop coming for half a second (a background tab,
 * or nothing called it); `then` runs as they set off.
 */
export function setOff(anims: Animation[], frames: number, then?: () => void): () => void {
  for (const a of anims) a.pause()
  const els = new Set(anims.flatMap((a) => (a.effect instanceof KeyframeEffect && a.effect.target instanceof HTMLElement ? [a.effect.target] : [])))
  const before = new Map([...els].map((el) => [el, el.style.willChange]))
  for (const el of els) el.style.willChange = WILL_CHANGE
  void Promise.all(anims.map((a) => a.finished.catch(() => {}))).then(() => {
    for (const [el, was] of before) el.style.willChange = was
  })
  let gone = false
  const go = () => {
    if (gone) return
    gone = true
    clearTimeout(timer)
    // Cancelled (an undone navigation) or finished (snapped home) ones stay as they are.
    for (const a of anims) {
      if (a.playState !== 'paused') continue
      if (LEAD_IN && a.effect) a.effect.updateTiming({ delay: (Number(a.effect.getTiming().delay) || 0) + ms(LEAD_IN) })
      a.play()
    }
    then?.()
  }
  // Only when frames stop: slow ones (300 ms on iOS) still count down the wait.
  let timer = window.setTimeout(go, 500)
  const wait = (n: number) =>
    requestAnimationFrame(() => {
      clearTimeout(timer)
      timer = window.setTimeout(go, 500)
      if (n > 1) wait(n - 1)
      else go()
    })
  if (frames) wait(frames)
  return go
}

/** A sideways slide's leaving pieces, waiting to set off with the arriving ones (see setOff). */
let leavingWaits: (() => void) | null = null
function releaseLeaving() {
  const go = leavingWaits
  leavingWaits = null
  go?.()
}

function track(anims: Animation[], onDone?: () => void) {
  if (active++ === 0) document.body.setAttribute('data-screen-moving', '')
  bleed(true)
  const longest = Math.max(0, ...anims.map((a) => Number(a.effect?.getComputedTiming().endTime ?? 0)))
  const done = Promise.all(anims.map((a) => a.finished.catch(() => {})))
  // The slack covers the frames they wait paused (setOff) and a slow first frame.
  void Promise.race([done, new Promise((r) => setTimeout(r, longest + 1200))]).then(() => {
    onDone?.()
    if (--active > 0) return
    document.body.removeAttribute('data-screen-moving')
    bleed(false)
  })
}

/**
 * Freezes the current screen into a snapshot and sends its pieces off. Returns an undo for a
 * navigation that is called off before the next screen mounts.
 */
export function leaveScreen(kind: NavKind): () => void {
  const h = host
  if (!h) return () => {}
  const t0 = performance.now()
  leaving = true
  // A screen still arriving is snapped home first.
  pendingEnter?.()
  for (const a of arriving) a.finish()
  const root = h.screen
  const d = TRAVEL[kind]
  const vertical = isVertical(kind)
  const reduced = reducedMotion()
  const view = stageView(root)
  const scale = unitScale(root)
  const screen = root.getBoundingClientRect()
  const groups = reduced ? [] : groupPieces(collectPieces(root, vertical, view), screen)
  const shot = snapshot(root)
  snap?.remove()
  const copy = shot.copy
  snap = copy
  shot.attach(h.exit)
  // Fixed at the stage's current size in units (not inset 0), so a stage resize can't re-lay it out.
  const stage = root.closest<HTMLElement>('.stage')
  if (stage) {
    Object.assign(copy.style, { right: 'auto', bottom: 'auto', width: stage.style.width, height: stage.style.height })
    snapGeom = { copy, stage, zoom: parseFloat(stage.style.zoom) || 1, rect: stage.getBoundingClientRect() }
  }
  // Opacity, not visibility: the next screen mounts in here, and a visibility it inherits would
  // start every `transition: all` in it when shown (main-thread animations during the slide).
  root.style.opacity = '0'

  let anims: Animation[]
  if (reduced) {
    anims = [copy.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms(0.16), fill: 'forwards' })]
  } else {
    const delays = staggers(
      groups.map((g) => g.box),
      kind,
      screen,
    )
    const [mid] = centre(screen)
    const target = (el: Element) => shot.map.get(el)!
    anims = groups.flatMap((g, i) => {
      const D = travel(g.box, d, view, scale)
      // The button that was just let go of pops back up before its piece leaves.
      const delay = delays[i] + (g.members.some(({ el }) => shot.released.has(el)) ? RELEASE_HOLD : 0)
      if (kind === 'nextRound') return playGroup(g, launchPath(d, D), delay, false, scale, target)
      if (kind === 'newGame') {
        // Pieces drift apart from the middle and tip away from it as they fall; wide ones tip less.
        const side = clamp((centre(g.box)[0] - mid) / (width(screen) / 2), -1, 1)
        const turn = Math.min(1, LEAN_WIDTH / (width(g.box) / scale))
        const spin = (side || 0.3) * FALL.spin * turn
        const drift = side * FALL.drift
        const reach = Math.max(width(g.box), height(g.box)) / scale / 2
        const fall = fallPath((view.bottom - g.box.top) / scale + reach, drift, spin)
        return playGroup(g, fall, delay, false, scale, target)
      }
      return playGroup(g, slidePath(SLIDE, d, D, false, { lean: leanFor(g.box, scale, screen) }), delay, false, scale, target)
    })
    // Set off with the arriving pieces (see setOff).
    releaseLeaving()
    const go = setOff(anims, vertical ? 3 : 0, () => block((vertical ? 0.25 : 0.15) + LEAD_IN))
    if (!vertical) leavingWaits = go
  }
  track(anims, () => {
    copy.remove()
    if (snap === copy) snap = null
    if (snapGeom?.copy === copy) snapGeom = null
  })
  block(vertical ? 0.25 : 0.15)
  since('motion: leave', t0)

  return () => {
    for (const a of anims) a.cancel()
    copy.remove()
    root.style.opacity = ''
    leaving = false
  }
}

/** A screen change seen by the store subscription: snapshot the old screen unless that's done. */
export function screenChanged(kind: NavKind) {
  if (leaving) return
  leaveScreen(kind)
  kickBackground(kind)
}

/**
 * The new screen has just been committed: bring its pieces in. They are measured on the next
 * animation frame (still before the first paint), once the screen's own effects have settled
 * its layout; until then it is transparent.
 */
export function enterScreen(kind: NavKind) {
  const h = host
  if (!h) return
  leaving = false
  pendingEnter?.()
  // The new screen may have resized the stage (its own `minHeight`): the old one stays as it was.
  keepSnapshotPlace()
  const root = h.screen
  bleed(true)
  if (reducedMotion()) {
    releaseLeaving()
    root.style.opacity = ''
    track([root.animate([{ opacity: 0 }, { opacity: 1 }], { duration: ms(0.22), easing: 'ease-out' })])
    block(0.12)
    return
  }
  root.style.opacity = '0'
  block(0.3)
  const start = () => {
    const t0 = performance.now()
    cancel()
    root.style.opacity = ''
    const d = TRAVEL[kind]
    const vertical = isVertical(kind)
    const view = stageView(root)
    const scale = unitScale(root)
    const screen = root.getBoundingClientRect()
    const groups = groupPieces(collectPieces(root, vertical, view), screen)
    const delays = staggers(
      groups.map((g) => g.box),
      kind,
      screen,
    ).map((t) => (vertical ? t + BEHIND_CARD : t))
    const anims = groups.flatMap((g, i) => {
      const D = travel(g.box, back(d), view, scale)
      const path = vertical ? slidePath(kind === 'newGame' ? DROP : RISE, d, D, true) : slidePath(SLIDE, d, D, true, { lean: leanFor(g.box, scale, screen) })
      return playGroup(g, path, delays[i], true, scale)
    })
    for (const a of anims) {
      arriving.add(a)
      const forget = () => arriving.delete(a)
      a.addEventListener('finish', forget)
      a.addEventListener('cancel', forget)
    }
    track(anims)
    // Set off once this frame (the heavy one) has been drawn, with the leaving pieces; input waits
    // until they are nearly home.
    const settle = Math.max(0, ...delays) + (vertical ? 0.18 : 0.13)
    block(settle)
    setOff(anims, 2, () => {
      releaseLeaving()
      block(settle + LEAD_IN)
    })
    since('motion: enter', t0)
  }
  // Without frames (a background tab) the screen just appears.
  const frame = requestAnimationFrame(start)
  const fallback = window.setTimeout(() => {
    cancel()
    releaseLeaving()
    root.style.opacity = ''
  }, 300)
  const cancel = () => {
    cancelAnimationFrame(frame)
    clearTimeout(fallback)
    pendingEnter = null
  }
  // Called by a navigation that comes before the frame: show the screen at rest.
  pendingEnter = () => {
    cancel()
    releaseLeaving()
    root.style.opacity = ''
  }
}

// ---------------------------------------------------------------------------------------------
// Cards flying to a new layout (Assign Groups' Shuffle / All Solo; Unity's jumped there)

/** Each card's flight: about 90% there in 200 ms, a small overshoot, home within ~0.55 s. */
const FLY: Spring = { omega: 16, zeta: 0.72 }
/** Cards set off one after another, top to bottom (s). */
export const FLY_STAGGER = 0.035

/**
 * Sends each element from where it was (`from`: offset from its new place, canvas units) to its
 * new place on a spring, in the order given. The layout has already changed: this only moves them.
 */
export function flyHome(moves: { el: HTMLElement; from: Vec }[]) {
  if (!moves.length || reducedMotion()) return
  const p = spring(FLY)
  const anims = moves.map(({ el, from: [x, y] }, i) => {
    for (const a of el.getAnimations()) a.cancel()
    const path: Path = { duration: settleTime(FLY), at: (t) => [x * (1 - p(t)), y * (1 - p(t))] }
    return el.animate(keyframes(poses(path), { toRest: true }), { duration: ms(path.duration), delay: ms(i * FLY_STAGGER), fill: 'backwards' })
  })
  // Flying cards are drawn over every group box (the boxes are filled, and a box later on the page
  // would hide a card still on its way to an earlier one) until they land.
  const raised = moves.map(({ el }) => [el, el.style.zIndex] as const)
  for (const [el] of raised) el.style.zIndex = '1'
  void Promise.all(anims.map((a) => a.finished.catch(() => {}))).then(() => {
    for (const [el, was] of raised) el.style.zIndex = was
  })
  // The cards wait where they were until the new layout's first frame has been drawn (see setOff).
  setOff(anims, 3)
  track(anims)
}

// ---------------------------------------------------------------------------------------------
// Backdrop parallax

let backdropAnim: Animation | null = null
/** Nudges the backdrop the way the content travels; it eases back over a few seconds. */
export function kickBackground(kind: NavKind) {
  const el = backdrop
  if (!el || reducedMotion()) return
  const [dx, dy] = TRAVEL[kind]
  const amp = dy ? 240 : 140
  const [x0 = 0, y0 = 0] = (getComputedStyle(el).translate.match(/-?[\d.]+(e-?\d+)?/g) ?? []).map(Number)
  backdropAnim?.cancel()
  // Out to the kick (plus what is left of the last one) quickly, then a long glide home.
  const peak = 0.3
  const duration = 2.4
  const left = 2 / Math.E // what remains of the previous offset at the peak (critically damped)
  backdropAnim = el.animate(
    [
      { translate: `${x0}px ${y0}px`, easing: 'cubic-bezier(0.33, 1, 0.68, 1)' },
      { offset: peak / duration, translate: `${x0 * left + dx * amp}px ${y0 * left + dy * amp}px`, easing: 'cubic-bezier(0.45, 0, 0.55, 1)' },
      { translate: '0px 0px' },
    ],
    { duration: ms(duration) },
  )
}

// ---------------------------------------------------------------------------------------------
// Title card (new game / next round)

/**
 * The old screen leaves (launched up / knocked down), the title card arrives in its place, holds,
 * then clears out as the new screen follows it in. `action` (the state change) runs as the card
 * leaves, like Unity ran it behind the opaque fade. Returns a cleanup that cancels what is left.
 */
export function playTitleTransition(kind: TitleKind, card: HTMLElement[], action: () => void, end: () => void): () => void {
  const timers: number[] = []
  const anims: Animation[] = []
  const d = TRAVEL[kind]
  const reduced = reducedMotion()
  const view = windowView()
  let acted = false

  const undoLeave = leaveScreen(kind)
  kickBackground(kind)

  // Each element of the card is a group of its own, so they arrive one after another.
  const groups = (): Group[] => card.map((el) => ({ members: [{ el, box: el.getBoundingClientRect() }], box: el.getBoundingClientRect() }))
  const scale = card[0] ? unitScale(card[0]) : 1
  const fade = (from: number, to: number) => card.map((el) => el.animate([{ opacity: from }, { opacity: to }], { duration: ms(0.25), fill: 'both' }))

  const { cardIn, hold } = TITLE[kind]
  if (reduced) anims.push(...fade(0, 1))
  else {
    const g = groups()
    const delays = staggers(
      g.map((x) => x.box),
      kind,
      view,
    )
    const cardAnims = g.flatMap((x, i) => playGroup(x, slidePath(kind === 'newGame' ? DROP : RISE, d, travel(x.box, back(d), view, scale), true), cardIn + delays[i], true, scale))
    // In step with the leaving screen (see setOff).
    setOff(cardAnims, 3)
    anims.push(...cardAnims)
  }

  timers.push(
    window.setTimeout(() => {
      acted = true
      if (reduced) anims.push(...fade(1, 0))
      else {
        // The card clears out on a spring a little quicker than the new screen's, just ahead of
        // it, so the two travel like one strip and never cross.
        for (const el of card) for (const a of el.getAnimations()) if (a.effect?.getComputedTiming().fill === 'backwards') a.finish()
        const g = groups()
        const delays = staggers(
          g.map((x) => x.box),
          kind,
          view,
        )
        const clearAnims = g.flatMap((x, i) => {
          // A new game tips the card's pieces slightly as they drop away.
          const tilt = kind === 'newGame' ? (i % 2 ? 1 : -1) * 3 : 0
          return playGroup(x, slidePath(CLEAR, d, travel(x.box, d, view, scale), false, { tilt }), delays[i] * 0.25, false, scale)
        })
        // In step with the new screen, whose pieces are created a frame after it mounts (see setOff).
        setOff(clearAnims, 3)
        anims.push(...clearAnims)
        kickBackground(kind)
      }
      action()
      // The action normally changes screen (enterScreen runs on mount); if it didn't, show the screen again.
      timers.push(window.setTimeout(() => leaving && enterScreen(kind), 0))
      timers.push(window.setTimeout(end, ms(TITLE_RELEASE)))
    }, ms(hold)),
  )

  return () => {
    for (const t of timers) clearTimeout(t)
    for (const a of anims) a.cancel()
    if (!acted) undoLeave()
  }
}
