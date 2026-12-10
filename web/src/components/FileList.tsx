import type { MouseEvent } from 'react'
import { Checkbox } from '@/components/ui/checkbox'
import { ScrollArea } from '@/components/ui/scroll-area'
import { cn } from '@/lib/utils'
import type { Item } from '@/lib/convert'

interface Props {
  items: Item[]
  selected: Set<number>
  onRowClick: (i: number, e: MouseEvent) => void
  onToggle: (i: number, checked: boolean) => void
  onRename: (i: number) => void
}

export function FileList({ items, selected, onRowClick, onToggle, onRename }: Props) {
  return (
    <ScrollArea className="h-56 rounded-lg border bg-card">
      <ul>
        {items.map((f, i) => (
          <li
            key={f.id}
            onClick={(e) => onRowClick(i, e)}
            onDoubleClick={() => onRename(i)}
            className={cn(
              'flex cursor-pointer items-center gap-2 border-b px-2 py-1.5 text-[13px] text-foreground select-none hover:bg-muted/60',
              selected.has(i) && 'bg-muted',
            )}
          >
            <span className="min-w-0 flex-1 truncate">
              {i + 1}. {f.name}
              {f.rot ? `  (↻${f.rot}°)` : ''}
            </span>
            <span onClick={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()} className="flex">
              <Checkbox
                checked={selected.has(i)}
                onCheckedChange={(v) => onToggle(i, v)}
                aria-label="삭제할 파일 선택"
                title="삭제할 파일 선택"
              />
            </span>
          </li>
        ))}
      </ul>
    </ScrollArea>
  )
}
