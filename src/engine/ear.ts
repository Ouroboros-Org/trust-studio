export type Point = { x: number; y: number }
export type Side = 'Left' | 'Right'
export type Site = keyof typeof positions
// Positions in the 1200 px square guide. The photo faces left for matching.
import guide from './guide.json'
export const { positions } = guide
export const sites = Object.keys(positions) as Site[]
export const anchors = [...Object.values(positions).map(([x, y]) => ({ x, y })), ...guide.contour]
export const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n))
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
export const mirrored = (p: Point, mirror: boolean) => (mirror ? { x: 1200 - p.x, y: p.y } : p)
export function sitePoint(site: Site, points: Point[], mirror: boolean) {
  return mirrored(points[sites.indexOf(site)], mirror)
}
export function nearest(p: Point, points: Point[], mirror: boolean) {
  return sites.reduce((a, b) =>
    distance(sitePoint(a, points, mirror), p) < distance(sitePoint(b, points, mirror), p) ? a : b,
  )
}
export const outline =
  'M405 790 C422 746 371 691 399 639 C438 581 403 506 452 414 C473 332 489 269 524 226 C615 103 788 154 829 301 C879 473 822 659 707 778 C654 834 559 990 454 955 Q373 927 405 790Z'
export const folds = [
  'M522 380 C536 312 532 250 596 229 C702 198 798 285 796 421 Q803 555 724 653 Q683 706 612 732',
  'M518 364 C575 417 663 420 689 507 C720 611 642 630 591 652 Q548 660 506 705',
  'M620 334 Q675 389 701 443 M738 405 Q691 333 715 282',
  'M440 499 C504 506 509 605 460 632 Q399 687 470 710 C526 736 514 675 596 659',
  'M492 758 Q521 780 575 737 Q609 712 649 697',
  'M552 430 Q551 483 592 500 Q643 515 631 575',
]
export type Shape = {
  points: Point[]
  depth: Float32Array
  width: number
  height: number
  ms: number
  confidence: number
}
export const products = [
  { name: 'Diamond Stud', kind: 'Studs', price: 85, mm: 5 },
  { name: 'Classic Hoop', kind: 'Hoops', price: 65, mm: 9 },
  { name: 'Marquise Trio', kind: 'Clusters', price: 120, mm: 8 },
  { name: 'Celestial Star', kind: 'Studs', price: 95, mm: 6 },
  { name: 'Pavé Hoop', kind: 'Hoops', price: 110, mm: 10 },
  { name: 'Gold Trinity', kind: 'Clusters', price: 55, mm: 4 },
  { name: 'Diamond Bloom', kind: 'Clusters', price: 130, mm: 6 },
  { name: 'Crescent Moon', kind: 'Studs', price: 75, mm: 6 },
  { name: 'Opal Stud', kind: 'Studs', price: 70, mm: 5 },
]
const images =
  typeof window === 'undefined'
    ? ({} as Record<string, string>)
    : import.meta.glob<string>('./assets/[0-9].webp', { eager: true, query: '?url', import: 'default' })
export const srcFor = (id: number) => images['./assets/' + id + '.webp']
export const money = (price: number) => '€' + price
export type Piece = Point & {
  id: number
  item: number | null
  site: Site
  mm: number
  previewScale: number
  rotation: number
  metal: 'Gold' | 'Silver' | 'Rose'
}
export function anchorFor(item: number | null, site: Site, points: Point[], mirror: boolean) {
  const centre = sitePoint(site, points, mirror)
  if (item === null || products[item].kind !== 'Hoops') return centre
  const k = clamp(distance(points[12], points[15]) / 802, 0.8, 1.22)
  const dx = (mirror ? -1 : 1) * k
  if (site === 'Tragus') return { x: centre.x - 7 * dx, y: centre.y + 23 * k }
  if (site === 'Conch') return { x: centre.x + 74 * dx, y: centre.y + 34 * k }
  return centre
}

export function replaceItem(p: Piece, item: number | null, points: Point[], mirror: boolean) {
  const a = anchorFor(p.item, p.site, points, mirror),
    b = anchorFor(item, p.site, points, mirror)
  return {
    ...p,
    item,
    x: p.x + b.x - a.x,
    y: p.y + b.y - a.y,
    mm: item === null ? 4 : products[item].mm,
    previewScale: 1,
  }
}
let serial = 0
export const piece = (item: number | null, site: Site, points = anchors, mirror = false): Piece => ({
  id: ++serial,
  item,
  site,
  ...anchorFor(item, site, points, mirror),
  mm: item === null ? 4 : products[item].mm,
  rotation: 0,
  previewScale: 1,
  metal: 'Gold',
})
export function demoStack() {
  return [
    piece(1, 'Helix'),
    { ...piece(2, 'Upper lobe'), x: 671, y: 752, rotation: -35 },
    piece(0, 'Lobe'),
  ]
}
export const titleFor = (item: number | null) => (item === null ? 'Placement only' : products[item].name)
export const total = (stack: Piece[]) =>
  stack.reduce((s, p) => s + (p.item === null ? 0 : products[p.item].price), 0)
