export function PlaceholderPage({ title }: { title: string }) {
  return (
    <section className="rounded-container border border-hairline bg-paper p-8 shadow-subtle">
      <h1 className="text-heading-sm text-ink">{title}</h1>
      <p className="mt-2 text-body text-mid">Esta sección estará disponible pronto.</p>
    </section>
  )
}
