import { useId, type ReactNode } from 'react'
import './field.css'

export type FieldControlProps = {
  id: string
  'aria-describedby'?: string
  'aria-invalid'?: true
}

/** Label, hint and error bound to the control rendered by children. */
export function Field({
  label,
  hint,
  error,
  errorRole,
  className,
  children,
}: {
  label: ReactNode
  hint?: ReactNode
  error?: ReactNode
  errorRole?: 'alert' | 'status'
  className?: string
  children: (control: FieldControlProps) => ReactNode
}) {
  const id = useId()
  const hintId = hint ? `${id}-hint` : undefined
  const errorId = error ? `${id}-error` : undefined
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined
  return (
    <div className={['studio-field', className].filter(Boolean).join(' ')}>
      <label className="studio-field-label" htmlFor={id}>
        {label}
      </label>
      {children({
        id,
        'aria-describedby': describedBy,
        'aria-invalid': error ? true : undefined,
      })}
      {hint && (
        <p id={hintId} className="studio-field-hint">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="studio-field-error" role={errorRole}>
          {error}
        </p>
      )}
    </div>
  )
}
