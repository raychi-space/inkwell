import { Input } from '../../../shared/ui/Input'
import { Button } from '../../../shared/ui/Button'
import type { FormEvent } from 'react'
import { BrandMark } from '../../../shared/ui/BrandMark'
import { Field } from '../../../shared/ui/Field'

type Props = {
  username: string
  password: string
  busy: boolean
  notice: string
  onUsername: (value: string) => void
  onPassword: (value: string) => void
  onSubmit: (event: FormEvent) => void
}

export function LoginScreen({
  username,
  password,
  busy,
  notice,
  onUsername,
  onPassword,
  onSubmit,
}: Props) {
  return (
    <main className="login-screen">
      <div className="login-card">
        <BrandMark />
        <p className="eyebrow">RAYCHI · CONTENT STUDIO</p>
        <h1>墨池</h1>
        <p className="muted">在这里写下文章，再决定何时让它被看见。</p>
        <form onSubmit={onSubmit} aria-busy={busy}>
          <Field label="站长账号">
            {(control) => (
              <Input
                {...control}
                name="username"
                autoComplete="username"
                value={username}
                onChange={(e) => onUsername(e.target.value)}
                required
              />
            )}
          </Field>
          <Field label="密码">
            {(control) => (
              <Input
                {...control}
                name="password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => onPassword(e.target.value)}
                required
              />
            )}
          </Field>
          <Button variant="primary" className="primary" type="submit" disabled={busy}>
            {busy ? '正在登录…' : '登录'}
          </Button>
        </form>
        {/* Hidden while a new attempt runs, so a repeated failure is announced again. */}
        {notice && !busy && (
          <p className="notice error" role="alert">
            {notice}
          </p>
        )}
      </div>
    </main>
  )
}
