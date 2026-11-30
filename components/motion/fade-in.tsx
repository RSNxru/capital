/**
 * Entrada única y discreta del contenido (CSS puro, mejora progresiva): el contenido es visible por
 * defecto y la animación solo corre si el usuario no pidió reducir el movimiento (ver globals.css).
 */
export function FadeIn({ children, className, testId }: { children: React.ReactNode; className?: string; testId?: string }) {
  return (
    <div className={`cap-fade-in ${className ?? ''}`} data-testid={testId}>
      {children}
    </div>
  )
}
