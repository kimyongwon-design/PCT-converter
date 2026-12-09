import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'

interface Props {
  /** 이름을 바꿀 파일명. null 이면 닫힘 */
  name: string | null
  onClose: () => void
  onSubmit: (newName: string) => void
}

const splitExt = (name: string) => {
  const ext = (name.match(/\.[^.]+$/) ?? [''])[0]
  return { ext, stem: name.slice(0, name.length - ext.length) }
}

export function RenameDialog({ name, onClose, onSubmit }: Props) {
  return (
    <Dialog open={name !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>{name !== null && <Form key={name} name={name} onClose={onClose} onSubmit={onSubmit} />}</DialogContent>
    </Dialog>
  )
}

function Form({ name, onClose, onSubmit }: { name: string; onClose: () => void; onSubmit: (n: string) => void }) {
  const { ext, stem } = splitExt(name)
  const [v, setV] = useState(stem)
  const submit = (e: FormEvent) => {
    e.preventDefault()
    onSubmit(v)
  }
  return (
    <form onSubmit={submit} className="grid gap-4">
      <DialogHeader>
        <DialogTitle>이름 바꾸기</DialogTitle>
        <DialogDescription>새 파일 이름을 입력하세요 (확장자 {ext || '없음'} 는 변경되지 않습니다)</DialogDescription>
      </DialogHeader>
      <Input value={v} onChange={(e) => setV(e.target.value)} autoFocus onFocus={(e) => e.currentTarget.select()} />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>취소</Button>
        <Button type="submit">확인</Button>
      </DialogFooter>
    </form>
  )
}
