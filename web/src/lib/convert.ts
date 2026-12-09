import { ditherFS, makeTiff } from './g4'

export const DPI = 300
export const MAX_W = Math.floor((16 / 2.54) * DPI)
export const MAX_H = Math.floor((26 / 2.54) * DPI)
/** '최대 크기로 확대' 시 세로 한도 25cm */
export const ENLARGE_H = Math.floor((25 / 2.54) * DPI)
export const A4_W = Math.round((210 / 25.4) * DPI)
export const A4_H = Math.round((297 / 25.4) * DPI)
const DEFAULT_SRC_DPI = 72

export interface Item {
  id: string
  file: File
  name: string
  img: ImageBitmap
  dpi: [number, number]
  rot: number
  /** 사용자가 드래그로 지정한 가로(300dpi 기준 px) */
  size?: number
  key: string
}

/** 원본 dpi 읽기 (PNG pHYs / JPEG JFIF). 없으면 72dpi 로 가정. */
export async function readDpi(file: File): Promise<[number, number]> {
  try {
    const b = new DataView(await file.slice(0, 65536).arrayBuffer())
    if (b.getUint32(0) === 0x89504e47) {
      let p = 8
      while (p + 12 <= b.byteLength) {
        const len = b.getUint32(p)
        const type = b.getUint32(p + 4)
        if (type === 0x70485973 && b.getUint8(p + 16) === 1)
          return [b.getUint32(p + 8) * 0.0254, b.getUint32(p + 12) * 0.0254]
        if (type === 0x49444154) break
        p += 12 + len
      }
    } else if (b.getUint16(0) === 0xffd8) {
      let p = 2
      while (p + 4 < b.byteLength) {
        const m = b.getUint16(p)
        const len = b.getUint16(p + 2)
        if (m === 0xffe0 && b.getUint32(p + 4) === 0x4a464946) {
          const u = b.getUint8(p + 11)
          const x = b.getUint16(p + 12)
          const y = b.getUint16(p + 14)
          if (u === 1 && x && y) return [x, y]
          if (u === 2 && x && y) return [x * 2.54, y * 2.54]
          break
        }
        if ((m & 0xff00) !== 0xff00) break
        p += 2 + len
      }
    }
  } catch {
    /* 무시 */
  }
  return [DEFAULT_SRC_DPI, DEFAULT_SRC_DPI]
}

export const maxHeight = (enlarge: boolean) => (enlarge ? ENLARGE_H : MAX_H)

export function targetSize(f: Item, enlarge: boolean) {
  const rot90 = f.rot % 180 !== 0
  const iw = rot90 ? f.img.height : f.img.width
  const ih = rot90 ? f.img.width : f.img.height
  const [dx, dy] = rot90 ? [f.dpi[1], f.dpi[0]] : f.dpi
  const pw = (iw * DPI) / dx
  const ph = (ih * DPI) / dy
  if (f.size) {
    const w = Math.max(20, Math.min(f.size, MAX_W, (maxHeight(enlarge) * iw) / ih))
    return { iw, ih, w: Math.round(w), h: Math.max(1, Math.round((w * ih) / iw)) }
  }
  let s = Math.min(MAX_W / pw, maxHeight(enlarge) / ph)
  if (!enlarge) s = Math.min(s, 1)
  return { iw, ih, w: Math.max(1, Math.round(pw * s)), h: Math.max(1, Math.round(ph * s)) }
}

/** 1비트(1=검정) 비트맵으로 렌더링 */
export function renderBits(f: Item, enlarge: boolean) {
  const { w, h } = targetSize(f, enlarge)
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d', { willReadFrequently: true })!
  g.fillStyle = '#fff'
  g.fillRect(0, 0, w, h) // 투명 → 흰 배경
  g.imageSmoothingEnabled = true
  g.imageSmoothingQuality = 'high'
  g.save()
  g.translate(w / 2, h / 2)
  g.rotate((f.rot * Math.PI) / 180)
  const dw = f.rot % 180 ? h : w
  const dh = f.rot % 180 ? w : h
  g.drawImage(f.img, -dw / 2, -dh / 2, dw, dh)
  g.restore()
  const px = g.getImageData(0, 0, w, h).data
  const gray = new Uint8Array(w * h)
  for (let i = 0; i < gray.length; i++)
    gray[i] = Math.round(0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2])
  return { bits: ditherFS(gray, w, h), w, h }
}

export function toTiff(f: Item, enlarge: boolean) {
  const { bits, w, h } = renderBits(f, enlarge)
  return makeTiff(bits, w, h, DPI)
}

export const cm = (px: number) => ((px / DPI) * 2.54).toFixed(1)
