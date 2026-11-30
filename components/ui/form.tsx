'use client'

import * as React from 'react'
import type { z } from 'zod'
import { Input } from '@/components/ui/input'
import { Button, type ButtonProps } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import '@/lib/forms/zod-es'

type Values = Record<string, string>
type Errors = Record<string, string>

type FormContextValue = {
  values: Values
  errors: Errors
  setValue: (name: string, value: string) => void
  touch: (name: string) => void
  pending: boolean
}

const FormContext = React.createContext<FormContextValue | null>(null)

function useFormContext() {
  const ctx = React.useContext(FormContext)
  if (!ctx) throw new Error('Field debe usarse dentro de <Form>.')
  return ctx
}

function validate(schema: z.ZodType, values: Values): { data?: unknown; errors: Errors } {
  const result = schema.safeParse(values)
  if (result.success) return { data: result.data, errors: {} }
  const errors: Errors = {}
  for (const issue of result.error.issues) {
    const key = String(issue.path[0] ?? '')
    if (key && !(key in errors)) errors[key] = issue.message
  }
  return { errors }
}

export type FormProps<S extends z.ZodType> = Omit<React.ComponentProps<'form'>, 'onSubmit'> & {
  /** Zod schema over string field values. Write messages in the interface voice (what is wrong + how to fix it). */
  schema: S
  initialValues: Values
  /** Called with the parsed (typed) output only when the schema passes. */
  onSubmit: (data: z.output<S>) => void | Promise<void>
}

/**
 * Controlled form + Zod. Validates on submit, then live for fields already
 * touched or submitted. Focuses the first invalid field on a failed submit.
 */
export function Form<S extends z.ZodType>({ schema, initialValues, onSubmit, className, children, ...props }: FormProps<S>) {
  const [values, setValues] = React.useState<Values>(initialValues)
  const [errors, setErrors] = React.useState<Errors>({})
  const [touched, setTouched] = React.useState<Record<string, boolean>>({})
  const [submitted, setSubmitted] = React.useState(false)
  const [pending, setPending] = React.useState(false)
  const pendingRef = React.useRef(false)
  const formRef = React.useRef<HTMLFormElement>(null)

  const run = React.useCallback(
    (next: Values, show: (name: string) => boolean) => {
      const { errors: all, data } = validate(schema, next)
      const visible: Errors = {}
      for (const [k, v] of Object.entries(all)) if (show(k)) visible[k] = v
      setErrors(visible)
      return { all, data }
    },
    [schema],
  )

  const ctx = React.useMemo<FormContextValue>(
    () => ({
      values,
      errors,
      pending,
      setValue: (name, value) => {
        const next = { ...values, [name]: value }
        setValues(next)
        if (submitted || touched[name]) run(next, (k) => submitted || touched[k] || k === name)
      },
      touch: (name) => {
        setTouched((t) => ({ ...t, [name]: true }))
        run(values, (k) => submitted || touched[k] || k === name)
      },
    }),
    [values, errors, pending, submitted, touched, run],
  )

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (pendingRef.current) return
    setSubmitted(true)
    const { all, data } = run(values, () => true)
    if (Object.keys(all).length > 0) {
      // Focus the first invalid field in DOM order, after React commits aria-invalid.
      requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())
      return
    }
    pendingRef.current = true
    setPending(true)
    try {
      await onSubmit(data as z.output<S>)
    } finally {
      pendingRef.current = false
      setPending(false)
    }
  }

  return (
    <FormContext.Provider value={ctx}>
      <form ref={formRef} noValidate aria-busy={pending || undefined} onSubmit={handleSubmit} className={cn('space-y-4', className)} {...props}>
        {children}
      </form>
    </FormContext.Provider>
  )
}

export type FieldControlProps = {
  id: string
  name: string
  value: string
  onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => void
  onBlur: () => void
  'aria-invalid': true | undefined
  'aria-required': true | undefined
  'aria-describedby': string | undefined
}

export type FieldProps = {
  name: string
  label: string
  /** Helper text shown under the control (linked via aria-describedby). */
  hint?: string
  /** Required marker is visual + announced by the label text; validation lives in the schema. */
  required?: boolean
  className?: string
  /** Custom control (e.g. <Select>). Defaults to <Input>. Spread `control` onto it. */
  children?: (control: FieldControlProps) => React.ReactNode
  /** Extra props for the default <Input> (type, placeholder, inputMode...). */
  inputProps?: Omit<React.ComponentProps<'input'>, keyof FieldControlProps>
}

export function Field({ name, label, hint, required, className, children, inputProps }: FieldProps) {
  const { values, errors, setValue, touch } = useFormContext()
  const baseId = React.useId()
  const id = `${baseId}-${name}`
  const error = errors[name]
  const hintId = hint ? `${id}-hint` : undefined
  const errorId = error ? `${id}-error` : undefined
  const control: FieldControlProps = {
    id,
    name,
    value: values[name] ?? '',
    onChange: (e) => setValue(name, e.target.value),
    onBlur: () => touch(name),
    'aria-invalid': error ? true : undefined,
    'aria-required': required ? true : undefined,
    'aria-describedby': [hintId, errorId].filter(Boolean).join(' ') || undefined,
  }
  return (
    <div className={cn('space-y-1.5', className)}>
      <label htmlFor={id} className="block text-body font-medium text-ink">
        {label}
        {/* ember aquí es una extensión intencional y documentada de DESIGN.md («ember = destructivo/error»): convención del marcador de campo obligatorio. */}
        {required && <span aria-hidden="true" className="text-ember"> *</span>}
      </label>
      {children ? children(control) : <Input {...inputProps} {...control} required={required} />}
      {hint && (
        <p id={hintId} className="text-caption text-mid">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} role="alert" className="text-body text-ember">
          {error}
        </p>
      )}
    </div>
  )
}

/** Submit button that disables itself while an async onSubmit is pending. */
export function SubmitButton({ children, disabled, ...props }: Omit<ButtonProps, 'type'>) {
  const { pending } = useFormContext()
  return (
    <Button type="submit" disabled={disabled || pending} {...props}>
      {children}
    </Button>
  )
}
