import { NoToneMapping, PCFShadowMap, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three'
import { ANIMALS, ANIMAL_IDS } from '../sim/Animals.ts'
import type { AnimalId } from '../sim/Animals.ts'
import { along } from '../sim/Hop.ts'
import { clamp, lerp, smooth } from '../sim/Noise.ts'
import { Play, STEP } from '../sim/Play.ts'
import { ATLAS, PART_NAMES } from '../sim/Stacks.ts'
import { AnimalView, SHEET, portraits } from './AnimalView.ts'
import { Haptics } from './Haptics.ts'
import { Input } from './Input.ts'
import { LibraryView } from './LibraryView.ts'
import { PAPERS, PAPER_IDS, sheet } from './Papers.ts'
import type { PaperId } from './Papers.ts'
import { DUSK } from './Shapes.ts'
import { Sound, readMuted, saveMuted } from './Sound.ts'
import { Trail } from './Trail.ts'

export interface Options { animal?: AnimalId; paper?: PaperId; /** Starts this many stacks along, and skips the folding. */ stack?: number; stats: boolean }
type State = 'making' | 'folding' | 'playing' | 'paused'
/** Where the camera is, what it looks at, and where that sits on the screen. */
interface Shot { eye: Vector3; at: Vector3; fov: number; /** The middle of the picture, in pixels from the middle of the screen. */ dx: number; dy: number }

const CHOICE = 'paper-zoo:choice'
const BEST = 'paper-zoo:best'
const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt)
/** Seconds for the sheet to fold, and for the screen to blink. */
const FOLD = 2.7
const BLINK = 0.24
/** Seconds before the buttons fade. */
const QUIET = 3
/** Milliseconds on, off, on… */
const FEEL = { hop: [16], land: [12], neat: [14, 60, 34], miss: [40, 40, 60], full: [10, 34] }
const byId = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T

export class Game {
  readonly renderer: WebGLRenderer
  play!: Play
  state: State = 'making'
  sound?: Sound
  library: LibraryView
  animal!: AnimalView
  private scene = new Scene()
  private camera = new PerspectiveCamera(40, 1, 0.05, 40)
  private trail = new Trail()
  private input: Input
  private haptics: Haptics
  private root: HTMLElement
  private id: AnimalId
  private paper: PaperId
  private best = readBest()
  private muted = readMuted()
  private calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  private coarse = matchMedia('(pointer: coarse)').matches || new URLSearchParams(location.search).has('touch')

  /** Seconds since the folding began. */
  private folded = 0
  /** From 0, while you're choosing and nothing moves, to 1. */
  private flow = 0
  /** How far down it is, and how fast that's changing: it springs. */
  private squash = { at: 0, speed: 0 }
  private facing = 0
  private tumble = 0
  private faint = 0
  /** Hops so far, for the hints, and whether this row is the best yet. */
  private hops = 0
  private beaten = false
  private note = { text: '', until: 0 }
  private seen = new Set<string>()

  private from?: Shot
  private moving = 1
  private shot?: Shot
  /** What the camera looks at. */
  private look = new Vector3()
  private free = { x: 0, y: 0, wide: 1, high: 1 }

  private pictured?: PaperId
  private shown = false
  private accumulator = 0
  private last = 0
  private clock = 0
  private quiet = 0
  private width = 1
  private height = 1
  private ratio: number
  private slow = { time: 0, frames: 0 }
  private stats?: HTMLElement
  private lock?: WakeLockSentinel
  private controller = new AbortController()

  constructor(root: HTMLElement, options: Options) {
    this.root = root
    const canvas = root.querySelector('canvas')!, view = byId('view')
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' })
    this.renderer.toneMapping = NoToneMapping
    this.renderer.setClearColor(DUSK, 1)
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = PCFShadowMap
    this.ratio = Math.min(devicePixelRatio, 2)
    if (this.coarse) root.classList.add('touched')

    const kept = readChoice()
    this.id = options.animal ?? kept.animal ?? 'frog'; this.paper = options.paper ?? kept.paper ?? 'green'
    this.library = new LibraryView(this.calm)
    this.library.thud = () => { if (this.state === 'playing' || this.state === 'folding') this.sound?.thud() }
    this.scene.fog = this.library.fog
    this.scene.add(this.library.root, this.trail.mesh)
    this.choices(); this.lay(options.stack)

    const { signal } = this.controller, on = (id: string, act: () => void) => byId(id).addEventListener('click', e => {
      // After a click or a tap, Space hops again instead of pressing the button.
      if (e.detail) byId(id).blur()
      this.wake(); act()
    }, { signal })
    byId('choose').addEventListener('submit', e => { e.preventDefault(); this.wake(); this.start() }, { signal })
    on('pause', () => this.pause()); on('resume', () => this.pause()); on('again', () => this.make()); on('remake', () => this.make()); on('mute', () => this.mute()); on('photo', () => this.photo())
    this.haptics = new Haptics(view)
    for (const id of ['again', 'pause', 'mute', 'photo']) this.haptics.button(byId(id))
    this.input = new Input(view, {
      press: () => { this.wake(); if (this.state === 'playing') this.play.press(); else if (this.state === 'making' && document.activeElement === document.body) this.start() },
      release: () => { if (this.state !== 'playing') return; if (this.play.phase === 'pressed') this.haptics.play(FEEL.hop); this.play.release() },
      cancel: () => this.play.cancel(), pressing: () => this.state === 'playing' && this.play.phase === 'pressed',
      pause: () => this.pause(), mute: () => this.mute(), photo: () => { if (this.state === 'playing' || this.state === 'paused') this.photo() }, again: () => this.make(),
    })
    for (const type of ['pointermove', 'pointerdown', 'keydown'] as const) addEventListener(type, e => {
      this.quiet = 0
      if (e instanceof PointerEvent && e.pointerType === 'touch' && !this.coarse) { this.coarse = true; root.classList.add('touched') }
    }, { signal, passive: true })
    document.addEventListener('visibilitychange', () => {
      this.sound?.setActive(!document.hidden && this.state !== 'paused')
      if (document.hidden) this.input.drop(); else this.stayAwake()
    }, { signal })
    if (options.stats) { this.stats = document.createElement('output'); this.stats.className = 'stats'; root.append(this.stats) }
    byId('mute').setAttribute('aria-pressed', String(this.muted))

    const sizer = new ResizeObserver(() => { this.resize(); if (this.state === 'paused') this.draw(0) })
    sizer.observe(canvas); signal.addEventListener('abort', () => sizer.disconnect())
    this.resize()
    if (options.stack !== undefined) { this.folded = FOLD; this.flow = 1; this.go('playing') }
    this.last = performance.now()
    this.renderer.setAnimationLoop(now => this.frame(now))
  }

  // Choosing

  private choices() {
    const option = (group: 'paper' | 'design', id: string, name: string, checked: boolean, body: HTMLElement) => {
      const label = document.createElement('label'), input = Object.assign(document.createElement('input'), { type: 'radio', name: group, value: id, checked })
      label.append(input, body)
      if (group === 'paper') { input.setAttribute('aria-label', name); label.title = name } else label.append(name)
      input.addEventListener('change', () => { if (group === 'paper') this.paper = id as PaperId; else this.id = id as AnimalId; this.wake(); this.sound?.tap(); this.lay() }, { signal: this.controller.signal })
      this.root.querySelector(`.${group}s div`)!.append(label)
    }
    for (const id of PAPER_IDS) {
      const swatch = document.createElement('span'), paper = PAPERS[id]
      if ('ink' in paper) swatch.style.background = paper.ink
      else {
        // A corner of the real thing.
        const crop = document.createElement('canvas'), size = id === 'news' ? 420 : 190
        crop.width = 96; crop.height = 96
        crop.getContext('2d')!.drawImage(sheet(id), id === 'news' ? 60 : id === 'lined' ? 70 : 10, id === 'news' ? 190 : 110, size, size, 0, 0, 96, 96)
        swatch.style.backgroundImage = `url(${crop.toDataURL()})`
      }
      option('paper', id, paper.name, id === this.paper, swatch)
    }
    for (const id of ANIMAL_IDS) {
      const body = document.createElement('span')
      body.append(Object.assign(new Image(), { alt: '', width: 132, height: 92 }), document.createElement('b'))
      option('design', id, ANIMALS[id].name, id === this.id, body)
    }
  }
  /** Lays a fresh sheet on the atlas, straight and flat, with nothing else out. */
  private lay(row = 0) {
    if (this.animal?.id === this.id) this.animal.setPaper(this.paper)
    else {
      this.animal?.dispose()
      this.animal = new AnimalView(this.id, this.paper)
      this.scene.add(this.animal.root)
    }
    this.play = new Play(ANIMALS[this.id], this.best[this.id], Math.random, row)
    this.library.clear(); this.trail.clear()
    this.folded = 0; this.flow = 0; this.facing = 0; this.tumble = 0; this.squash = { at: 0, speed: 0 }; this.beaten = false
    this.look.copy(this.middle())
    byId('about').textContent = `${ANIMALS[this.id].about}.`
    this.root.querySelectorAll('.designs b').forEach((b, i) => { const best = this.best[ANIMAL_IDS[i]!]; b.textContent = best ? `Best ${best}` : '' })
    this.score()
    try { localStorage.setItem(CHOICE, `${this.id},${this.paper}`) } catch { /* Storage may be disabled. */ }
  }
  private start() {
    if (this.state !== 'making') return
    ;(document.activeElement as HTMLElement | null)?.blur()
    this.sound?.fold(FOLD * 0.8)
    this.go('folding', true)
  }
  /** Back to the atlas for another sheet. The walk back is hidden by a blink. */
  private make() {
    if (this.state !== 'playing' && this.state !== 'paused') return
    this.input.drop(); this.haptics.stop()
    this.sound?.setActive(true); this.sound?.press(undefined); this.sound?.turnOver()
    const blink = this.root.querySelector('.blink')!
    blink.classList.add('on')
    this.go('making')
    setTimeout(() => {
      this.lay(); this.from = undefined; this.moving = 1
      blink.classList.remove('on')
      this.root.querySelector<HTMLElement>('.papers :checked')!.focus({ preventScroll: true }) // For the arrow keys.
    }, BLINK * 1000)
  }

  // Playing

  /** Everything the play has reported since the last frame. */
  private happen() {
    const { play, sound, haptics } = this
    for (const { type, strength } of play.read()) {
      if (type === 'hop') { this.hops++; this.trail.clear(); this.faint = 1; sound?.hop(Math.min(1, strength)); this.squash.speed = -9 }
      if (type === 'land' || type === 'same' || type === 'back') {
        // It gives as it lands.
        this.squash = { at: 0.16, speed: 7 }
        sound?.land(type === 'land' ? strength : 1); haptics.play(FEEL.land)
      }
      if (type === 'land') this.score(true)
      if (type === 'neat') { this.library.stamp(play.here); sound?.stamp(); haptics.play(FEEL.neat); if (!this.seen.has('neat')) { this.seen.add('neat'); this.say('Right in the middle. Stamped!') } }
      if (type === 'edge') sound?.scrabble()
      if (type === 'skip') this.say('You skipped one!')
      if (type === 'bump') sound?.bump(strength)
      if (type === 'floor') { sound?.floor(); sound?.shush(); haptics.play(FEEL.miss) }
      if (type === 'short' || type === 'long') {
        this.beaten = false; this.score()
        if (this.hops < 14) this.say(type === 'short' ? 'Too short. Press for longer' : 'Too far. Let go sooner')
      }
      if (type === 'part') this.say(PART_NAMES[play.here.part])
      if (type === 'best') {
        this.best[this.id] = strength
        try { localStorage.setItem(BEST, JSON.stringify(this.best)) } catch { /* Storage may be disabled. */ }
        // Only the first time in a row, and not for your first few.
        if (!this.beaten && strength > 3) { sound?.cheer(); this.say('Your best yet!') }
        this.beaten = true; this.score(true)
      }
    }
  }
  private score(up = false) {
    const box = byId('score'), { row, best } = this.play
    box.querySelector('b')!.textContent = String(row); box.querySelector('small')!.textContent = best ? `Best ${best}` : ''
    box.classList.toggle('best', this.beaten && row > 3)
    if (up && !this.calm) { box.classList.remove('up'); void box.offsetWidth; box.classList.add('up') }
  }

  // Everything around the game

  private go(state: State, travel = false) {
    this.state = state; this.root.dataset.state = state
    if (travel && this.shot) { this.from = { ...this.shot, eye: this.shot.eye.clone(), at: this.shot.at.clone() }; this.moving = 0 }
    this.quiet = 0; this.root.classList.remove('quiet')
    this.space(); this.stayAwake()
  }
  /** Starts the sound. iOS only allows it during a press. */
  private wake() {
    try { this.sound ??= new Sound(this.muted); if (this.state !== 'paused') this.sound.setActive(true) } catch { /* Sound is optional. */ }
  }
  private pause() {
    if (this.state === 'paused') { byId('resume').blur(); this.go('playing'); this.sound?.setActive(true); return }
    if (this.state !== 'playing') return
    this.input.drop()
    this.go('paused')
    this.haptics.stop(); this.sound?.press(undefined); this.sound?.setActive(false)
    void this.lock?.release()
    byId('resume').focus({ preventScroll: true })
  }
  private mute() {
    this.muted = !this.muted
    saveMuted(this.muted); this.sound?.setMuted(this.muted); byId('mute').setAttribute('aria-pressed', String(this.muted))
  }
  /** Saves the view. The lettering and buttons aren't on the canvas, so they stay out of the picture. */
  private photo() {
    // Draw the same frame again, because the browser empties the canvas once it has been shown.
    this.renderer.render(this.scene, this.camera)
    this.renderer.domElement.toBlob(blob => { if (blob) void save(blob) })
    const flash = this.root.querySelector('.flash')!
    flash.classList.add('on'); setTimeout(() => flash.classList.remove('on'), 60)
  }
  private stayAwake() {
    if (this.state !== 'playing' || (this.lock && !this.lock.released)) return
    navigator.wakeLock?.request('screen').then(lock => { this.lock = lock }, () => {})
  }
  private say(text: string) { this.note = { text, until: this.clock + 2.4 } }
  private hint() {
    let text = ''
    if (this.state === 'playing') {
      if (this.clock < this.note.until) text = this.note.text
      else if (this.hops < 2) text = this.play.phase === 'pressed' ? 'Longer goes further. Now let go' : this.coarse ? 'Press and hold, then let go' : 'Hold the mouse button or Space, then let go'
    }
    const hint = byId('hint')
    if (text && hint.textContent !== text) hint.textContent = text
    hint.classList.toggle('off', !text)
  }

  /** The part of the screen that's free for the sheet. */
  private space() {
    if (this.state !== 'making') return
    const box = this.renderer.domElement.getBoundingClientRect(), panel = this.root.querySelector('.make .panel')!.getBoundingClientRect(), title = this.root.querySelector('.make header')!.getBoundingClientRect()
    // On a short screen the title is beside the sheet instead of above the panel.
    if (this.width > this.height) { const x = this.height < 520 ? title.right - box.left : 0; this.free = { x, y: 0, wide: panel.left - box.left - x, high: this.height } }
    else this.free = { x: 0, y: title.bottom - box.top, wide: this.width, high: panel.top - title.bottom }
  }
  private resize() {
    const { clientWidth, clientHeight } = this.renderer.domElement
    if (!clientWidth || !clientHeight) return
    this.width = clientWidth; this.height = clientHeight
    this.renderer.setPixelRatio(Math.min(this.ratio, 2560 / this.width))
    this.renderer.setSize(this.width, this.height, false)
    this.camera.aspect = this.width / this.height
    this.space()
  }
  /** Draws fewer pixels if the device can't keep up. */
  private pace(ms: number) {
    const s = this.slow
    if (ms > 250) { s.time = s.frames = 0; return }
    s.time += ms; s.frames++
    if (s.time < 3000) return
    if (s.time / s.frames > 21 && this.ratio > 1) { this.ratio = Math.max(1, this.ratio - 0.25); this.resize() }
    s.time = s.frames = 0
  }

  // Every frame

  private frame(now: number) {
    const ms = now - this.last, dt = clamp(ms / 1000, 0, 0.1)
    this.last = now
    if (this.state === 'paused') return
    if (this.state !== 'making') this.pace(ms) // It would show, on a still screen.
    this.clock += dt
    if (this.state === 'folding') { this.folded += dt; if (this.folded >= FOLD) { this.squash = { at: 0.12, speed: 5 }; this.go('playing') } }
    if (this.state === 'playing') {
      this.accumulator += dt
      while (this.accumulator >= STEP) {
        this.accumulator -= STEP
        this.play.step()
        if (this.play.phase === 'hopping' || this.play.phase === 'falling') this.trail.add(this.play.at.x, this.play.at.y + 0.02, this.play.at.z)
      }
      this.happen()
      const { phase, pressed } = this.play
      this.sound?.press(phase === 'pressed' ? pressed : undefined)
      this.haptics.loop(phase === 'pressed' && pressed === 1 ? FEEL.full : undefined)
    }
    this.quiet += dt
    this.root.classList.toggle('quiet', this.state === 'playing' && this.quiet > QUIET)
    this.hint()
    this.draw(dt)
    if (this.stats) {
      const { triangles, calls } = this.renderer.info.render, { phase, row, held, aim, here } = this.play
      this.stats.textContent = `${(1000 / ms).toFixed(0)} fps  ${this.renderer.domElement.width}×${this.renderer.domElement.height}  ${(triangles / 1000).toFixed(1)}k tris  ${calls} calls\n${phase} ${held.toFixed(2)} s  row ${row}\nstack ${here.n}, ${here.part}, next ${(aim.far * 100).toFixed(0)} cm`
    }
  }

  private draw(dt: number) {
    const { camera, play, library } = this
    if (this.pictured !== this.paper) {
      this.pictured = this.paper
      const pictures = portraits(this.renderer, this.paper), images = this.root.querySelectorAll<HTMLImageElement>('.designs img')
      ANIMAL_IDS.forEach((id, i) => { images[i]!.src = pictures[id] })
    }
    // Everything waits for the paper, and starts with the folding.
    const still = this.state === 'making'
    this.flow = clamp(this.flow + (still ? -dt : dt) / 1.2, 0, 1)
    this.stand(dt)
    const middle = this.middle()
    if (!still) this.look.lerp(middle, ease(play.phase === 'hopping' ? 2.2 : 4.2, dt))
    library.update(this.look.x, this.look.z, still ? [play.here] : play.stacks, dt * this.flow, dt)

    const target = still ? this.above() : this.beside()
    this.moving = Math.min(1, this.moving + dt / (this.calm ? 0.6 : FOLD))
    if (this.from && this.moving < 1) {
      const t = smooth(0, 1, this.moving), { from } = this
      target.eye.lerpVectors(from.eye, target.eye, t); target.at.lerpVectors(from.at, target.at, t)
      for (const k of ['fov', 'dx', 'dy'] as const) target[k] = lerp(from[k], target[k], t)
    }
    this.shot = target
    camera.position.copy(target.eye); camera.lookAt(target.at)
    camera.fov = target.fov
    camera.setViewOffset(this.width, this.height, -target.dx, -target.dy, this.width, this.height)
    camera.updateMatrixWorld()
    // Solid while it's in the air, and then faint until the next one.
    if (play.phase !== 'hopping' && play.phase !== 'falling') this.faint = Math.max(0.5, this.faint - dt * 0.9)
    this.trail.draw(camera.position, this.faint * 0.92)
    this.renderer.render(this.scene, camera)
    if (!this.shown) { this.shown = true; window.loaded(1); byId('splash').classList.add('gone') }
  }

  /** Puts the animal, or the sheet it's made from, where it is. */
  private stand(dt: number) {
    const { play, animal, squash } = this, { root } = animal, { at, was, skid, phase } = play, fold = clamp(this.folded / FOLD / 0.92, 0, 1), k = this.accumulator / STEP
    let air = 0, tip = 0, flap = 0
    // Its body follows the press exactly, so that how far it has sunk is how far it will go.
    const pressed = phase === 'pressed' ? play.pressed : 0
    if (phase === 'pressed') { squash.at += (pressed - squash.at) * ease(26, dt); squash.speed = 0 }
    else { squash.speed += (-squash.at * 420 - squash.speed * 24) * Math.min(dt, 0.034); squash.at += squash.speed * Math.min(dt, 0.034) }
    if (phase === 'hopping' && play.hop) {
      const { up, down, far } = play.hop, t = play.since + this.accumulator, s = clamp(t / (up + down), 0, 1), a = along(play.hop, t), b = along(play.hop, t + 0.02)
      air = smooth(0, 0.24, s) * smooth(1, 0.7, s)
      tip = Math.atan2(b.high - a.high, b.gone - a.gone) * 0.55 * smooth(0, 0.15, s) * (this.calm ? 0.4 : 1)
      if (this.id === 'crane') { flap = Math.sin(Math.min(1, s * 2.6) * Math.PI) * 1.3 - 0.12 + Math.sin(this.clock * 9) * 0.06; tip *= 0.6 }
      if (far < play.animal.near * 1.3) air *= 0.5
    }
    if (phase === 'falling') this.tumble += dt * (this.calm ? 1.2 : 6.5)
    else if (phase === 'lying') this.tumble += (Math.PI * 0.44 - this.tumble % (Math.PI * 2)) * ease(12, dt)
    else if (phase === 'returning') this.tumble *= Math.exp(-13 * dt)
    else this.tumble = 0
    animal.pose({ fold, crouch: clamp(squash.at, -0.25, 1), air, flap })
    // It turns to face the next stack as it lands.
    if (this.state === 'playing') { let turn = play.aim.heading - this.facing; turn = Math.atan2(Math.sin(turn), Math.cos(turn)); if (phase === 'ready' || phase === 'pressed') this.facing += turn * ease(11, dt) }
    const tremble = pressed === 1 && !this.calm ? 0.0007 : 0
    root.position.set(lerp(was.x, at.x, k) + skid.x + Math.sin(this.clock * 71) * tremble, lerp(was.y, at.y, k) + (this.state === 'making' ? 0.0012 : 0.0012 + 0.05 * smooth(0, 0.3, fold) * smooth(1, 0.72, fold)), lerp(was.z, at.z, k) + skid.z + Math.sin(this.clock * 83) * tremble)
    if (phase === 'falling' || phase === 'lying' || phase === 'returning') root.position.y += 0.02 * Math.abs(Math.sin(this.tumble))
    // The sheet lies with its top away from you, and turns to face along the table as it folds.
    root.rotation.set(this.tumble, -this.facing + Math.PI / 2 * (1 - smooth(0.3, 0.95, fold)), tip, 'YXZ')
  }
  /** Halfway to the next stack. */
  private middle() {
    const { play } = this, to = play.next, a = play.phase === 'ready' || play.phase === 'pressed' ? play.at : play.here
    return new Vector3((a.x + to.x) / 2, 0.075, (a.z + to.z) / 2)
  }
  /** Straight above the sheet, so that it fits the free space with some of the atlas around it. */
  private above(): Shot {
    const { free, play: { here } } = this, fov = 34, each = Math.max(0.297 * SHEET * 1.24 / free.high, 0.21 * SHEET * 1.24 / free.wide, 0.3 * SHEET / 640), at = new Vector3(here.x, ATLAS.high, here.z)
    return { eye: new Vector3(0, 1, 0.001).setLength(each * this.height / 2 / Math.tan(fov * Math.PI / 360)).add(at), at, fov, dx: free.x + free.wide / 2 - this.width / 2, dy: free.y + free.high / 2 - this.height / 2 }
  }
  /**
   * Across the hop from a little behind, always at the same angle and the same size: how far a gap looks is what you're judging. The library is
   * only behind the table, so the camera never turns round.
   */
  private beside(): Shot {
    const { width, height, look } = this, aspect = width / height, tall = smooth(1.25, 0.62, aspect), fov = lerp(34, 44, tall), yaw = lerp(0.4, 0.86, tall), pitch = lerp(0.44, 0.62, tall), half = Math.tan(fov * Math.PI / 360)
    const wide = lerp(0.98, 0.69, tall), high = 0.53, back = Math.max(wide / 2 / half / aspect, high / 2 / half), c = Math.cos(pitch)
    return { eye: new Vector3(look.x - Math.sin(yaw) * c * back, look.y + Math.sin(pitch) * back, look.z + Math.cos(yaw) * c * back), at: look.clone(), fov, dx: 0, dy: height * lerp(0.1, 0.09, tall) }
  }

  dispose() {
    this.controller.abort(); this.renderer.setAnimationLoop(null)
    this.input.dispose(); this.sound?.dispose(); void this.lock?.release(); this.stats?.remove(); this.animal.dispose(); this.library.dispose(); this.renderer.dispose()
    for (const group of this.root.querySelectorAll('fieldset div')) group.replaceChildren()
  }
}

function readChoice(): { animal?: AnimalId; paper?: PaperId } {
  try {
    const [animal, paper] = (localStorage.getItem(CHOICE) ?? '').split(',')
    return { animal: ANIMAL_IDS.find(id => id === animal), paper: PAPER_IDS.find(id => id === paper) }
  } catch { return {} }
}
function readBest(): Partial<Record<AnimalId, number>> {
  try {
    const kept = JSON.parse(localStorage.getItem(BEST) ?? '{}') as Record<string, unknown> | null
    return Object.fromEntries(ANIMAL_IDS.flatMap(id => { const n = kept?.[id]; return typeof n === 'number' && Number.isInteger(n) && n > 0 ? [[id, n]] : [] }))
  } catch { return {} }
}
async function save(blob: Blob) {
  const file = new File([blob], 'paper-zoo.png', { type: blob.type })
  // On an iPhone or iPad only the share sheet can save to Photos.
  if ('standalone' in navigator && navigator.maxTouchPoints > 1 && navigator.canShare?.({ files: [file] })) {
    try { return await navigator.share({ files: [file] }) } catch (error) { if ((error as Error).name === 'AbortError') return }
  }
  const url = URL.createObjectURL(file)
  Object.assign(document.createElement('a'), { href: url, download: file.name }).click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
