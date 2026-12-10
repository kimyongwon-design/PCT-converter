import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { ChevronLeft, ChevronRight, RotateCcw, RotateCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { A4_H, A4_W, MAX_W, cm, maxHeight, renderBits, targetSize, type Item } from '@/lib/convert'

interface Props {
  item: Item | undefined
  index: number
  total: number
  enlarge: boolean
  onPrev: () => void
  onNext: () => void
  onRotate: (deg: number) => void
  onResize: (w: number) => void
}

export function PreviewPane({ item, index, total, enlarge, onPrev, onNext, onRotate, onResize }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const pageRef = useRef<HTMLDivElement>(null)
  const [dragW, setDragW] = useState<number | null>(null)
  const drag = useRef<{ cx: number; sc: number; iw: number; ih: number; w: number } | null>(null)

  // 1비트 비트맵 렌더링은 무거우므로 이미지/회전/크기/확대 옵션이 바뀔 때만 다시 계산 (이름 변경 등은 제외)
  const rendered = useMemo(
    () => (item ? renderBits(item, enlarge) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [item?.id, item?.rot, item?.size, enlarge],
  )

  useEffect(() => {
    const cv = canvasRef.current
    if (!cv || !rendered) return
    const { bits, w, h } = rendered
    const rgba = new ImageData(w, h)
    for (let i = 0; i < bits.length; i++) {
      const v = bits[i] ? 0 : 255
      rgba.data.set([v, v, v, 255], i * 4)
    }
    cv.width = w
    cv.height = h
    cv.getContext('2d')!.putImageData(rgba, 0, 0)
  }, [rendered])

  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    if (!item || !pageRef.current) return
    e.preventDefault()
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    const r = pageRef.current.getBoundingClientRect()
    const { iw, ih, w } = targetSize(item, enlarge)
    drag.current = { cx: r.left + r.width / 2, sc: r.width / A4_W, iw, ih, w }
  }
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d) return
    d.w = Math.max(20, Math.min((2 * (e.clientX - d.cx)) / d.sc, MAX_W, (maxHeight(enlarge) * d.iw) / d.ih))
    setDragW(d.w)
  }
  const onUp = () => {
    const d = drag.current
    if (!d) return
    drag.current = null
    setDragW(null)
    onResize(Math.round(d.w)) // 놓으면 1비트로 다시 렌더
  }

  let w = 0
  let h = 0
  let info = '파일을 선택하면 표시됩니다'
  if (item && rendered) {
    const ratio = rendered.h / rendered.w
    w = dragW ?? rendered.w
    h = dragW !== null ? dragW * ratio : rendered.h
    info =
      dragW !== null
        ? `크기 조정 중: ${cm(w)}×${cm(h)}cm`
        : `원본 ${item.img.width}×${item.img.height}px (${item.dpi.map((d) => Math.round(d)).join('×')}dpi) → 변환 ${w}×${h}px · ${cm(w)}×${cm(h)}cm`
  }

  return (
    <section className="min-w-75 flex-1 basis-90">
      <div className="mb-1.5 grid w-full max-w-130 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1.5">
        <span className="text-sm font-normal">미리보기 (A4 용지 기준)</span>
        <div className="col-start-2 flex items-center justify-center gap-3 text-[13px] text-foreground">
          <Button variant="outline" size="icon-sm" onClick={onPrev} aria-label="이전">
            <ChevronLeft />
          </Button>
          <span className="min-w-10 text-center tabular-nums">{item ? `${index + 1} / ${total}` : ''}</span>
          <Button variant="outline" size="icon-sm" onClick={onNext} aria-label="다음">
            <ChevronRight />
          </Button>
        </div>
        <div className="col-start-3 flex justify-self-end gap-1">
          <Button variant="outline" size="sm" onClick={() => onRotate(-90)}>
            <RotateCcw /> 90°
          </Button>
          <Button variant="outline" size="sm" onClick={() => onRotate(90)}>
            <RotateCw /> 90°
          </Button>
        </div>
      </div>

      <div
        ref={pageRef}
        className="relative w-full max-w-130 border bg-white shadow-[0_6px_24px_rgba(0,0,0,.15)]"
        style={{ aspectRatio: '210 / 297' }}
      >
        {item && rendered && (
          <div
            className="absolute border border-dashed border-primary"
            style={{
              width: `${(w / A4_W) * 100}%`,
              height: `${(h / A4_H) * 100}%`,
              left: `${((A4_W - w) / 2 / A4_W) * 100}%`,
              top: `${((A4_H - h) / 2 / A4_H) * 100}%`,
            }}
          >
            <canvas ref={canvasRef} className="block size-full [image-rendering:pixelated]" />
            <div
              title="드래그하여 크기 조정"
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={onUp}
              className="absolute -right-1.75 -bottom-1.75 size-3.25 cursor-nwse-resize touch-none border border-background bg-primary"
            />
          </div>
        )}
      </div>
      <div className="mt-2.5 text-[13px] text-foreground">{info}</div>
    </section>
  )
}
