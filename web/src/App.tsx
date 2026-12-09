import { useCallback, useEffect, useState, type MouseEvent } from 'react'
import { ArrowDown, ArrowUp, ListChecks, Pencil, Square, Trash2, X } from 'lucide-react'
import { Deco } from '@/components/Deco'
import { FileList } from '@/components/FileList'
import { PreviewPane } from '@/components/PreviewPane'
import { RenameDialog } from '@/components/RenameDialog'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { Progress } from '@/components/ui/progress'
import { cn } from '@/lib/utils'
import { readDpi, toTiff, type Item } from '@/lib/convert'

interface State {
  items: Item[]
  selected: Set<number>
  current: number
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

export default function App() {
  const [s, setS] = useState<State>({ items: [], selected: new Set(), current: -1 })
  const [enlarge, setEnlarge] = useState(false)
  const [over, setOver] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [converting, setConverting] = useState(false)
  const [progress, setProgress] = useState(0)
  const [renameIdx, setRenameIdx] = useState<number | null>(null)
  const { items, selected, current } = s
  const status = message ?? (items.length ? `${items.length}개 파일 대기 중` : '대기 중')

  // ---------- 파일 추가 ----------
  const addFiles = useCallback(async (list: File[]) => {
    const loaded: Item[] = []
    for (const file of list) {
      if (!file.type.startsWith('image/')) continue
      const key = `${file.name}|${file.size}|${file.lastModified}`
      try {
        const img = await createImageBitmap(file)
        loaded.push({ id: crypto.randomUUID(), file, name: file.name, img, dpi: await readDpi(file), rot: 0, key })
      } catch {
        setMessage(`열 수 없는 파일: ${file.name}`)
      }
    }
    setS((p) => {
      const fresh = loaded.filter((n, i) => !p.items.some((f) => f.key === n.key) && loaded.findIndex((x) => x.key === n.key) === i)
      if (!fresh.length) return p
      const next = [...p.items, ...fresh]
      return p.current < 0 ? { items: next, selected: new Set([0]), current: 0 } : { ...p, items: next }
    })
    if (loaded.length) setMessage(null)
  }, [])

  // 드래그 앤 드롭 / 붙여넣기(Ctrl/Cmd+V)
  useEffect(() => {
    const prevent = (e: DragEvent) => {
      e.preventDefault()
      setOver(e.type === 'dragenter' || e.type === 'dragover')
    }
    const drop = (e: DragEvent) => {
      prevent(e)
      void addFiles([...(e.dataTransfer?.files ?? [])])
    }
    const paste = (e: ClipboardEvent) => {
      const imgs = [...(e.clipboardData?.items ?? [])].filter((it) => it.kind === 'file' && it.type.startsWith('image/'))
      if (!imgs.length) return
      e.preventDefault()
      const stamp = new Date().toISOString().replace(/\D/g, '').slice(0, 14)
      const list = imgs
        .map((it, i) => {
          const b = it.getAsFile()
          if (!b) return null
          const ext = (b.type.split('/')[1] || 'png').replace('jpeg', 'jpg')
          return new File([b], `캡처_${stamp}${imgs.length > 1 ? `_${i + 1}` : ''}.${ext}`, { type: b.type, lastModified: Date.now() })
        })
        .filter((f): f is File => f !== null)
      void addFiles(list)
    }
    const evs = ['dragenter', 'dragover', 'dragleave'] as const
    evs.forEach((t) => document.addEventListener(t, prevent))
    document.addEventListener('drop', drop)
    document.addEventListener('paste', paste)
    return () => {
      evs.forEach((t) => document.removeEventListener(t, prevent))
      document.removeEventListener('drop', drop)
      document.removeEventListener('paste', paste)
    }
  }, [addFiles])

  const pickFiles = () => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = 'image/*'
    input.multiple = true
    input.onchange = () => void addFiles([...(input.files ?? [])])
    input.click()
  }

  // ---------- 목록 조작 ----------
  const onRowClick = (i: number, e: MouseEvent) =>
    setS((p) => {
      let selected: Set<number>
      if (e.metaKey || e.ctrlKey) {
        selected = new Set(p.selected)
        if (!selected.delete(i)) selected.add(i)
      } else if (e.shiftKey && p.current >= 0) {
        selected = new Set()
        for (let k = Math.min(i, p.current); k <= Math.max(i, p.current); k++) selected.add(k)
      } else selected = new Set([i])
      return { ...p, selected, current: i }
    })

  const onToggle = (i: number, checked: boolean) =>
    setS((p) => {
      const selected = new Set(p.selected)
      if (checked) selected.add(i)
      else selected.delete(i)
      return { ...p, selected }
    })

  const selectAll = () => setS((p) => ({ ...p, selected: new Set(p.items.keys()) }))
  const selectNone = () => setS((p) => ({ ...p, selected: new Set() }))

  const deleteSelected = () =>
    setS((p) => {
      const items = p.items.filter((_, i) => !p.selected.has(i))
      const current = items.length ? Math.min(p.current, items.length - 1) : -1
      return { items, current, selected: current >= 0 ? new Set([current]) : new Set() }
    })

  const deleteAll = () => {
    setS({ items: [], selected: new Set(), current: -1 })
    setMessage(null)
  }

  const move = (d: number) => {
    const sel = [...selected].sort((a, b) => a - b)
    if (!sel.length) return setMessage('순서를 바꿀 파일을 먼저 선택하세요.')
    if ((d < 0 && sel[0] === 0) || (d > 0 && sel[sel.length - 1] === items.length - 1)) return
    setS((p) => {
      const arr = [...p.items]
      for (const i of d < 0 ? sel : [...sel].reverse()) [arr[i], arr[i + d]] = [arr[i + d], arr[i]]
      return { items: arr, selected: new Set(sel.map((i) => i + d)), current: p.current + d }
    })
  }

  const rotate = (deg: number) =>
    setS((p) => {
      const targets = p.selected.size ? p.selected : new Set(p.current >= 0 ? [p.current] : [])
      return {
        ...p,
        items: p.items.map((f, i) => (targets.has(i) ? { ...f, rot: (f.rot + deg + 360) % 360, size: undefined } : f)),
      }
    })

  const go = (d: number) =>
    setS((p) => {
      const n = p.current + d
      return n < 0 || n >= p.items.length ? p : { ...p, current: n, selected: new Set([n]) }
    })

  const toggleEnlarge = (v: boolean) => {
    setEnlarge(v)
    setS((p) => ({ ...p, items: p.items.map((f) => ({ ...f, size: undefined })) })) // 직접 지정한 크기 초기화
  }

  const resize = (size: number) =>
    setS((p) => ({ ...p, items: p.items.map((f, i) => (i === p.current ? { ...f, size } : f)) }))

  // ---------- 이름 바꾸기 ----------
  const startRename = (i?: number) => {
    const idx = i ?? (selected.size === 1 ? [...selected][0] : current)
    if (idx < 0 || !items[idx]) return setMessage('이름을 바꿀 파일을 선택하세요')
    setRenameIdx(idx)
  }
  const applyRename = (input: string) => {
    const idx = renameIdx
    setRenameIdx(null)
    const f = idx === null ? undefined : items[idx]
    if (idx === null || !f) return
    const ext = (f.name.match(/\.[^.]+$/) ?? [''])[0] // 확장자는 수정 불가
    const v = ext && input.toLowerCase().endsWith(ext.toLowerCase()) ? input.slice(0, input.length - ext.length) : input
    const name = v.replace(/[\\/:*?"<>|\n\r\t]/g, '_').trim()
    if (!name) return setMessage('이름이 비어 있어 변경하지 않았습니다')
    setS((p) => ({ ...p, items: p.items.map((x, i) => (i === idx ? { ...x, name: name + ext } : x)) }))
  }

  // ---------- 변환 ----------
  const convert = async () => {
    if (converting) return
    if (!items.length) return setMessage('변환할 파일이 없습니다.')
    setConverting(true)
    setProgress(0)
    const used = new Set<string>()
    for (let i = 0; i < items.length; i++) {
      const f = items[i]
      setMessage(`변환 중 (${i + 1}/${items.length}): ${f.name}`)
      await sleep(20) // 화면 갱신
      const tiff = toTiff(f, enlarge)
      const stem = 'PCT_' + f.name.replace(/\.[^.]+$/, '')
      let name = stem
      let n = 1
      while (used.has(name)) name = `${stem}_${n++}`
      used.add(name)
      const a = document.createElement('a')
      a.href = URL.createObjectURL(new Blob([tiff as BlobPart], { type: 'image/tiff' }))
      a.download = name + '.tif'
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(a.href), 10000)
      setProgress(((i + 1) / items.length) * 100)
      await sleep(250) // 브라우저 연속 다운로드 간격
    }
    setMessage(`완료: ${items.length}개 파일 변환·다운로드 (여러 파일 다운로드 허용 여부를 묻는 경우 허용해 주세요)`)
    setConverting(false)
  }

  return (
    <div className="min-h-screen">
      <header className="px-5 pt-3.5">
        <h1 className="mb-1 text-xl font-bold">PCT 도면 변환 프로그램</h1>
        <p className="text-[13px] text-muted-foreground">
          300dpi · 가로 16cm × 세로 26cm 이내 · 1비트(Floyd-Steinberg) · TIFF Group 4 — 모든 변환은 브라우저 안에서 처리되며 파일이 업로드되지 않습니다.
        </p>
      </header>

      <main className="flex flex-wrap items-start gap-5 px-5 pt-3.5 pb-5">
        <section className="max-w-full flex-none basis-110">
          <button
            type="button"
            onClick={pickFiles}
            className={cn(
              'flex h-32.5 w-full cursor-pointer font-normal items-center justify-center rounded-lg border border-dashed bg-card text-center text-[12.8px] leading-relaxed select-none transition-colors',
              over && 'border-primary bg-muted',
            )}
          >
            <span>
              여기에 이미지 파일을 드래그하세요<br />
              (여러 파일 한 번에 가능)<br />
              <br />
              또는 클릭하여 파일 선택<br />
              화면 캡처는 Ctrl+V (Mac: ⌘+V)로 붙여넣기
            </span>
          </button>

          <div className="my-2.5">
            <FileList items={items} selected={selected} onRowClick={onRowClick} onToggle={onToggle} onRename={startRename} />
          </div>

          <div className="my-1.5 grid grid-cols-3 gap-1.5">
            <Button variant="outline" onClick={() => move(-1)}><ArrowUp /> 위로</Button>
            <Button variant="outline" onClick={() => move(1)}><ArrowDown /> 아래로</Button>
            <Button variant="outline" onClick={() => startRename()}><Pencil /> 이름 바꾸기</Button>
          </div>
          <div className="my-1.5 grid grid-cols-4 gap-1.5">
            <Button variant="outline" onClick={selectAll}><ListChecks /> 전체 선택</Button>
            <Button variant="outline" onClick={selectNone}><Square /> 선택 해제</Button>
            <Button variant="outline" onClick={deleteSelected}><X /> 선택 삭제</Button>
            <Button variant="outline" onClick={deleteAll}><Trash2 /> 전체 삭제</Button>
          </div>
          <div className="my-1.5 flex items-center gap-1.5">
            <Label className="flex-1 cursor-pointer text-[13px] font-normal">
              <Checkbox checked={enlarge} onCheckedChange={toggleEnlarge} /> 최대 크기로 확대
            </Label>
            <Button size="lg" className="px-6" disabled={converting} onClick={convert}>변환</Button>
          </div>

          <Progress value={progress} className="mt-2.5" />
          <div className="mt-1.5 min-h-4.5 text-[13px] text-muted-foreground">{status}</div>
          <Deco />
        </section>

        <PreviewPane
          item={items[current]}
          index={current}
          total={items.length}
          enlarge={enlarge}
          onPrev={() => go(-1)}
          onNext={() => go(1)}
          onRotate={rotate}
          onResize={resize}
        />
      </main>

      <footer className="px-5 pb-5 text-xs text-muted-foreground/70">
        미리보기 이미지의 오른쪽 아래 주황 모서리를 끌면 크기를 조정할 수 있습니다(16×26cm 이내, 비율 유지). 원본에 dpi 정보가 없으면 72dpi로 가정합니다. 변환 결과는 "PCT_원본이름.tif" 로 다운로드됩니다.
      </footer>

      <RenameDialog name={renameIdx === null ? null : (items[renameIdx]?.name ?? null)} onClose={() => setRenameIdx(null)} onSubmit={applyRename} />
    </div>
  )
}
