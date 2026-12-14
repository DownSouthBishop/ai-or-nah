import type { ReactNode, Ref } from 'react'
import { CloseIcon } from './icons'

// Bottom sheet on a native <dialog>: Escape closes it, and so do the X button and a tap on the
// dimmed backdrop, so a phone user always has a way out. (The 18+ gate is deliberately not one.)
export function Sheet({ sheetRef, id, title, children }: {
  sheetRef: Ref<HTMLDialogElement>
  id: string
  title: string
  children: ReactNode
}) {
  return (
    <dialog
      ref={sheetRef}
      aria-labelledby={id}
      // The dialog has no padding, so a click whose target is the dialog itself is the backdrop.
      onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close() }}
      className="mx-auto mt-auto mb-0 w-full max-w-[430px] rounded-t-[28px] bg-surface p-0 text-text backdrop:bg-black/60"
    >
      <div className="flex flex-col gap-4 p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 id={id} className="font-display text-[1.375rem] font-extrabold">{title}</h2>
          <button type="button" aria-label="Close" onClick={(e) => e.currentTarget.closest('dialog')?.close()}
            className="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface-2">
            <CloseIcon />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
