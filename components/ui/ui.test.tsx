// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Button } from './button'
import { Input } from './input'
import { Badge } from './badge'
import { Card, CardHeader, CardFooter } from './card'

afterEach(cleanup)

describe('Button', () => {
  it('defaults to primary, type=button, pill radius', () => {
    render(<Button>Guardar</Button>)
    const b = screen.getByRole('button', { name: 'Guardar' })
    expect(b).toHaveProperty('type', 'button')
    expect(b.className).toContain('bg-primary')
    expect(b.className).toContain('text-primary-foreground')
    expect(b.className).toContain('rounded-interactive')
  })
  it('renders every variant with its tokens', () => {
    const expected = {
      primary: 'bg-primary',
      ghost: 'bg-surface-alt',
      outline: 'border-hairline',
      destructive: 'bg-ember-solid',
    } as const
    for (const [variant, cls] of Object.entries(expected)) {
      render(<Button variant={variant as keyof typeof expected}>{variant}</Button>)
      expect(screen.getByRole('button', { name: variant }).className).toContain(cls)
    }
  })
  it('destructive uses ember and no other variant does', () => {
    render(
      <>
        <Button variant="destructive">Eliminar</Button>
        <Button variant="primary">Ok</Button>
      </>,
    )
    expect(screen.getByText('Eliminar').className).toContain('bg-ember-solid')
    expect(screen.getByText('Eliminar').className).toContain('text-ember-foreground')
    expect(screen.getByText('Ok').className).not.toContain('ember')
  })
  it('has a visible keyboard focus ring and is focusable by Tab', async () => {
    render(<Button>Foco</Button>)
    const b = screen.getByRole('button', { name: 'Foco' })
    expect(b.className).toContain('focus-visible:outline-2')
    await userEvent.tab()
    expect(document.activeElement).toBe(b)
  })
  it('supports compact and comfortable sizes and disabled', () => {
    render(
      <>
        <Button size="compact">C</Button>
        <Button size="comfortable" disabled>
          K
        </Button>
      </>,
    )
    expect(screen.getByText('C').className).toContain('px-3')
    const k = screen.getByText('K') as HTMLButtonElement
    expect(k.className).toContain('px-4')
    expect(k.disabled).toBe(true)
  })
})

describe('Input', () => {
  it('has arena fill, no border, mid placeholder, radius 18, focus ring', () => {
    render(<Input placeholder="Monto" />)
    const i = screen.getByPlaceholderText('Monto')
    for (const c of ['bg-surface-alt', 'border-0', 'placeholder:text-mid', 'rounded-interactive', 'focus-visible:ring-hairline', 'focus-visible:outline-2'])
      expect(i.className).toContain(c)
  })
  it('accepts typing', async () => {
    render(<Input aria-label="Nombre" />)
    await userEvent.type(screen.getByLabelText('Nombre'), 'Café')
    expect((screen.getByLabelText('Nombre') as HTMLInputElement).value).toBe('Café')
  })
})

describe('Badge', () => {
  it('renders solid, soft and outline variants', () => {
    render(
      <>
        <Badge variant="solid">a</Badge>
        <Badge variant="soft">b</Badge>
        <Badge variant="outline">c</Badge>
        <Badge>d</Badge>
      </>,
    )
    expect(screen.getByText('a').className).toContain('bg-primary')
    expect(screen.getByText('b').className).toContain('bg-surface-alt')
    expect(screen.getByText('c').className).toContain('border-hairline')
    expect(screen.getByText('d').className).toContain('bg-surface-alt')
    expect(screen.getByText('a').className).toContain('rounded-interactive')
  })
})

describe('Card', () => {
  it('has crema surface, container radius, hairline border, subtle shadow', () => {
    render(
      <Card data-testid="c">
        <CardHeader>H</CardHeader>
        <CardFooter>F</CardFooter>
      </Card>,
    )
    const c = screen.getByTestId('c')
    for (const k of ['bg-paper', 'rounded-container', 'border-hairline', 'shadow-subtle']) expect(c.className).toContain(k)
    expect(screen.getByText('H').className).toContain('rounded-t-container')
    expect(screen.getByText('F').className).toContain('rounded-b-container')
  })
})
