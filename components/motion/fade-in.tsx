'use client'

import { motion } from 'motion/react'
import { usePrefersReducedMotion } from '@/components/charts/use-reduced-motion'

/** Entrada única y discreta del contenido de una pantalla (fade + 8px). Sin movimiento con reduced-motion. */
export function FadeIn({ children, className, testId }: { children: React.ReactNode; className?: string; testId?: string }) {
  const reduced = usePrefersReducedMotion()
  return (
    <motion.div
      className={className}
      initial={reduced ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={reduced ? { duration: 0 } : { duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
      data-testid={testId}
    >
      {children}
    </motion.div>
  )
}
