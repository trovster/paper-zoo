import { CanvasTexture, SRGBColorSpace } from 'three'
import type { Part } from '../sim/Stacks.ts'

/** What's on the spines. Some are worth stopping for. */
const TITLES: Record<Part, readonly string[]> = {
  picture: ['The Hop', 'Overdue Bear', 'Where’s Page 9?', 'Big Fold, Little Fold', 'Paper Moon', 'Sheet Music', 'The Very Flat Cat', 'Goodnight, Stapler', 'Ten Tiny Creases', 'Mind the Gap', 'Oh No, Scissors', 'A Frog Too Far'],
  encyclopaedia: ['A to Ant', 'Ant to Bee', 'Bee to Cat', 'Cat to Crane', 'Crane to Fox', 'Fox to Frog', 'Frog to Hop', 'Hop to Leap', 'Leap to Paper', 'Paper to Rabbit', 'Rabbit to Spring', 'Spring to Zoo'],
  atlas: ['Fold Mountains', 'Rivers, Mostly', 'The Flat Earth', 'Islands I’ve Missed', 'Contours for All', 'Atlas of Gaps', 'North, and Why', 'Small Peaks', 'Crease Plains', 'Maps of Maps', 'Here Be Dragons', 'Leap Year Almanac'],
  desk: ['The Origami of Species', 'A Brief History of Tables', 'Shelf Help', 'War and Paper', 'Late, Again', 'Jumping to Conclusions', 'Pulp Non-Fiction', 'Fines: 1974 to Now', 'Crease and Desist', 'Lost Property', 'Tall Stories', 'How to Land Quietly'],
}
const SIGNS: Record<Part, string> = { picture: 'PICTURE BOOKS', encyclopaedia: 'ENCYCLOPAEDIAS', atlas: 'ATLASES', desk: 'QUIET, PLEASE' }
const PARTS = Object.keys(TITLES) as Part[]

/** The sheet of print: titles in four columns, then the signs, a map of the world, a slip for the date and a white corner. */
const SIZE = 2048
const STRIP = { wide: 512, high: 64 }
export type Patch = readonly [number, number, number, number]
const patch = (x: number, y: number, wide: number, high: number): Patch => [x / SIZE, 1 - (y + high) / SIZE, (x + wide) / SIZE, 1 - y / SIZE]
export const TITLE_SHAPE = STRIP.wide / STRIP.high
export const title = (part: Part, n: number) => patch(PARTS.indexOf(part) * STRIP.wide, n % TITLES[part].length * STRIP.high, STRIP.wide, STRIP.high)
export const sign = (part: Part) => patch(PARTS.indexOf(part) * 512, 800, 512, 96)
export const WORLD = patch(0, 928, 1024, 512)
export const SLIP = patch(1056, 928, 256, 192)
/** Pictures for the fronts of picture books. */
export const COVER = (n: number) => patch(1056 + n % 3 * 320, 1152, 288, 360)
/** The sign over the start, in gold on leather. */
export const ATLAS_TITLE = patch(0, 1500, 1024, 160)

let print: CanvasTexture | undefined
export function printed() {
  if (print) return print
  const canvas = document.createElement('canvas'), pen = canvas.getContext('2d')!, serif = 'Georgia, "Times New Roman", serif', sans = 'Outfit, system-ui, sans-serif'
  canvas.width = canvas.height = SIZE
  pen.fillStyle = '#ffffff'; pen.fillRect(0, 0, SIZE, SIZE)
  pen.textAlign = 'center'; pen.textBaseline = 'middle'
  const write = (text: string, x: number, y: number, wide: number, size: number, font: string, colour: string) => { pen.fillStyle = colour; pen.font = `600 ${size}px ${font}`; pen.fillText(text, x, y + size * 0.05, wide) }
  PARTS.forEach((part, column) => {
    TITLES[part].forEach((text, i) => {
      pen.fillStyle = '#f6e3ae'; pen.fillRect(column * STRIP.wide, i * STRIP.high, STRIP.wide, STRIP.high)
      write(text, (column + 0.5) * STRIP.wide, (i + 0.5) * STRIP.high, STRIP.wide - 28, 46, part === 'picture' ? sans : serif, '#4a3420')
    })
    pen.fillStyle = '#f3ead2'; pen.fillRect(column * 512, 800, 512, 96)
    write(SIGNS[part], (column + 0.5) * 512, 848, 470, 54, sans, '#5b3a1c')
  })
  world(pen, 0, 928)
  // The slip in the front of a library book.
  pen.fillStyle = '#fbf3da'; pen.fillRect(1056, 928, 256, 192)
  write('DATE DUE', 1184, 952, 220, 26, sans, '#5b3a1c')
  pen.fillStyle = '#d8c79c'; for (let y = 976; y < 1110; y += 34) pen.fillRect(1070, y, 228, 3)
  pen.fillRect(1183, 976, 3, 136)
  // A sun, a fish and a mountain.
  for (let n = 0; n < 3; n++) {
    const x = 1056 + n * 320, y = 1152
    pen.save(); pen.beginPath(); pen.rect(x, y, 288, 360); pen.clip()
    pen.fillStyle = ['#7cc4d8', '#2f8f9a', '#f0b95a'][n]!; pen.fillRect(x, y, 288, 360)
    pen.fillStyle = ['#f6d04d', '#ef8a4a', '#5b8f6a'][n]!; pen.beginPath()
    if (n === 0) pen.arc(x + 144, y + 200, 74, 0, 7)
    else if (n === 1) { pen.ellipse(x + 130, y + 200, 82, 48, 0, 0, 7); pen.moveTo(x + 196, y + 200); pen.lineTo(x + 256, y + 150); pen.lineTo(x + 256, y + 250) }
    else { pen.moveTo(x - 20, y + 360); pen.lineTo(x + 130, y + 130); pen.lineTo(x + 210, y + 260); pen.lineTo(x + 250, y + 210); pen.lineTo(x + 340, y + 360) }
    pen.fill()
    pen.fillStyle = '#fff8e8'; pen.fillRect(x + 34, y + 34, 220, 26); pen.fillRect(x + 74, y + 74, 140, 14)
    pen.restore()
  }
  pen.fillStyle = '#8a531f'; pen.fillRect(0, 1500, 1024, 160)
  write('An Atlas of Flat Places', 512, 1580, 960, 92, serif, '#e8bd66')
  print = new CanvasTexture(canvas)
  print.colorSpace = SRGBColorSpace; print.anisotropy = 8
  return print
}
/** A map with the countries left vague. */
function world(pen: CanvasRenderingContext2D, x: number, y: number) {
  pen.fillStyle = '#8fc4cf'; pen.fillRect(x, y, 1024, 512)
  pen.strokeStyle = '#ffffff55'; pen.lineWidth = 2
  for (let i = 1; i < 12; i++) { pen.beginPath(); pen.moveTo(x + i * 85, y); pen.lineTo(x + i * 85, y + 512); pen.moveTo(x, y + i * 85); pen.lineTo(x + 1024, y + i * 85); pen.stroke() }
  const land: [string, number[]][] = [
    ['#e8c56a', [90, 90, 250, 60, 330, 120, 280, 190, 220, 230, 190, 280, 130, 200]], ['#d98a5a', [230, 290, 300, 300, 330, 350, 280, 460, 250, 400]],
    ['#7fb57a', [450, 120, 540, 80, 590, 130, 550, 190, 470, 190]], ['#e0a04f', [460, 215, 590, 210, 620, 290, 560, 420, 510, 340, 455, 270]], ['#c9d08a', [600, 80, 860, 60, 930, 130, 860, 220, 780, 260, 720, 230, 640, 190]], ['#d98a5a', [820, 330, 920, 320, 940, 400, 850, 410]],
  ]
  for (const [colour, p] of land) { pen.fillStyle = colour; pen.beginPath(); for (let i = 0; i < p.length; i += 2) pen.lineTo(x + p[i]!, y + p[i + 1]!); pen.closePath(); pen.fill() }
}

/** Today's date, as the stamp prints it. */
export function stamp() {
  const canvas = document.createElement('canvas'), pen = canvas.getContext('2d')!
  canvas.width = 384; canvas.height = 208
  pen.strokeStyle = pen.fillStyle = '#c23a2c'; pen.lineWidth = 12
  pen.strokeRect(14, 14, 356, 180); pen.lineWidth = 4; pen.strokeRect(30, 30, 324, 148)
  pen.textAlign = 'center'; pen.textBaseline = 'middle'
  pen.font = '600 38px Outfit, system-ui, sans-serif'; pen.fillText('PAPER ZOO', 192, 66)
  pen.font = '600 60px Outfit, system-ui, sans-serif'
  pen.fillText(new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: '2-digit' }).toUpperCase(), 192, 128, 300)
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace; map.anisotropy = 8
  return map
}
