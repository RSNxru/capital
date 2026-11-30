'use client'

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { usePathname } from 'next/navigation'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import { NavLinks } from './nav-links'
import { Brand, OwnerBlock } from './brand'
import { ThemeToggle } from '@/components/theme/theme-toggle'
import { usePrefersReducedMotion } from '@/components/charts/use-reduced-motion'

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink'
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
/** Id del contenedor de la app (layout protegido): se marca `inert` mientras el drawer está abierto. */
export const APP_SHELL_ID = 'app-shell'

const noop = () => () => {}

export function MobileNav({ ownerEmail }: { ownerEmail: string }) {
  const pathname = usePathname()
  // El drawer queda abierto solo para la ruta en la que se abrió: navegar lo cierra.
  const [openAt, setOpenAt] = useState<string | null>(null)
  const [prevPath, setPrevPath] = useState(pathname)
  if (prevPath !== pathname) {
    // Al cambiar de ruta se descarta el estado: volver luego a la misma ruta no reabre el drawer.
    setPrevPath(pathname)
    setOpenAt(null)
  }
  const open = openAt === pathname
  const setOpen = useCallback((v: boolean) => setOpenAt(v ? pathname : null), [pathname])
  const reduced = usePrefersReducedMotion()
  const mounted = useSyncExternalStore(noop, () => true, () => false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const dialogRef = useRef<HTMLDivElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)

  // Todas las vías de cierre (Esc, fondo, botón, enlace) pasan por aquí y devuelven el foco al disparador.
  const close = useCallback(() => {
    // `inert` debe salir ANTES de enfocar: los navegadores ignoran focus() dentro de un subárbol inerte.
    document.getElementById(APP_SHELL_ID)?.removeAttribute('inert')
    setOpen(false)
    triggerRef.current?.focus()
  }, [setOpen])

  useEffect(() => {
    if (!open) return
    const shell = document.getElementById(APP_SHELL_ID)
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    shell?.setAttribute('inert', '')
    closeRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        close()
        return
      }
      if (e.key !== 'Tab') return
      const items = Array.from(dialogRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])
      if (items.length === 0) return
      const first = items[0]
      const last = items[items.length - 1]
      const active = document.activeElement
      if (!dialogRef.current?.contains(active)) {
        e.preventDefault()
        first.focus()
      } else if (e.shiftKey && active === first) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && active === last) {
        e.preventDefault()
        first.focus()
      }
    }
    const mq = typeof window.matchMedia === 'function' ? window.matchMedia('(min-width: 768px)') : null
    const onMq = () => {
      if (mq?.matches) setOpen(false)
    }
    mq?.addEventListener('change', onMq)
    document.addEventListener('keydown', onKey)
    return () => {
      mq?.removeEventListener('change', onMq)
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
      shell?.removeAttribute('inert')
    }
  }, [open, close, setOpen])

  const t = (d: number) => (reduced ? { duration: 0 } : { duration: d, ease: [0.22, 1, 0.36, 1] as const })

  return (
    <div className="md:hidden">
      <button
        ref={triggerRef}
        type="button"
        aria-label="Abrir menú"
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className={`inline-flex size-11 items-center justify-center rounded-interactive text-ink hover:bg-surface-alt ${focusRing}`}
      >
        <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden="true">
          <path d="M3 5h14M3 10h14M3 15h14" />
        </svg>
      </button>
      {mounted &&
        createPortal(
          <AnimatePresence>
            {open && (
              <div className="fixed inset-0 z-50">
                <motion.div
                  className="absolute inset-0 bg-ink/40"
                  onClick={close}
                  aria-hidden="true"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={t(0.18)}
                />
                <motion.div
                  ref={dialogRef}
                  role="dialog"
                  aria-modal="true"
                  aria-label="Menú principal"
                  className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col gap-6 overflow-y-auto bg-surface-alt px-3 py-5 text-ink shadow-subtle"
                  initial={reduced ? false : { x: '-100%' }}
                  animate={{ x: 0 }}
                  exit={reduced ? { opacity: 0 } : { x: '-100%' }}
                  transition={t(0.22)}
                >
                  <div className="flex items-center justify-between">
                    <Brand />
                    <button
                      ref={closeRef}
                      type="button"
                      aria-label="Cerrar menú"
                      onClick={close}
                      className={`inline-flex size-11 items-center justify-center rounded-interactive text-ink hover:bg-hairline ${focusRing}`}
                    >
                      <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden="true">
                        <path d="M4 4l10 10M14 4L4 14" />
                      </svg>
                    </button>
                  </div>
                  <div className="flex-1">
                    <NavLinks onNavigate={close} />
                  </div>
                  <ThemeToggle className="self-start" />
                  <OwnerBlock email={ownerEmail} />
                </motion.div>
              </div>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </div>
  )
}
