'use client'

import * as React from 'react'
import { light, themes, type ThemeTokens } from '@/lib/design/tokens'

const VARS: Record<keyof ThemeTokens, string> = {
  canvas: '--cap-canvas',
  surfaceAlt: '--cap-surface-alt',
  paper: '--cap-paper',
  ink: '--cap-ink',
  inkSoft: '--cap-ink-soft',
  mid: '--cap-mid',
  hairline: '--cap-hairline',
  ember: '--cap-ember',
  primary: '--cap-primary',
  primaryForeground: '--cap-primary-foreground',
}

function resolve(el: Element | null): ThemeTokens {
  if (!el || typeof getComputedStyle === 'undefined') return light
  const cs = getComputedStyle(el)
  const fallback = el.closest('.dark') !== null ? themes.dark : themes.light
  const out = { ...fallback }
  for (const key of Object.keys(VARS) as (keyof ThemeTokens)[]) {
    const v = cs.getPropertyValue(VARS[key]).trim()
    if (v) out[key] = v
  }
  return out
}

/**
 * Resolves the café tokens for the theme scope of `ref`: reads the CSS variables
 * at runtime (so a `.dark` ancestor anywhere recolors the chart) and re-resolves
 * when any class changes in the document. Falls back to the typed token set from
 * lib/design/tokens (dark set under `.dark`) when variables are unavailable.
 */
export function useChartTokens(ref: React.RefObject<Element | null>): ThemeTokens {
  const [tokens, setTokens] = React.useState<ThemeTokens>(light)
  React.useEffect(() => {
    const update = () =>
      setTokens((prev) => {
        const next = resolve(ref.current)
        return (Object.keys(next) as (keyof ThemeTokens)[]).every((k) => next[k] === prev[k]) ? prev : next
      })
    update()
    const mo = new MutationObserver(update)
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme'], subtree: true })
    return () => mo.disconnect()
  }, [ref])
  return tokens
}
