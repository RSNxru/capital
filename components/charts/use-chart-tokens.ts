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

const useIsoLayoutEffect = typeof window === 'undefined' ? React.useEffect : React.useLayoutEffect

export function resolveChartTokens(el: Element | null): ThemeTokens {
  return resolve(el)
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
 * when a class/data-theme changes on an ancestor. Falls back to the typed token set from
 * lib/design/tokens (dark set under `.dark`) when variables are unavailable.
 */
export function useChartTokens(ref: React.RefObject<Element | null>): ThemeTokens {
  const [tokens, setTokens] = React.useState<ThemeTokens>(light)
  // Layout effect: resolve before first paint so a dark page never flashes light.
  useIsoLayoutEffect(() => {
    const update = () =>
      setTokens((prev) => {
        const next = resolve(ref.current)
        return (Object.keys(next) as (keyof ThemeTokens)[]).every((k) => next[k] === prev[k]) ? prev : next
      })
    update()
    // Watch only the element's ancestor chain (no subtree): a theme switch is a class/data-theme change on one of them.
    const mo = new MutationObserver(update)
    for (let el = ref.current; el; el = el.parentElement) {
      mo.observe(el, { attributes: true, attributeFilter: ['class', 'data-theme'] })
    }
    return () => mo.disconnect()
  }, [ref])
  return tokens
}
