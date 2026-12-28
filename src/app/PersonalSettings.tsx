import { Feedback } from '../shared/ui/Feedback'
import { useEffect, useLayoutEffect, useState, useRef, type FormEvent } from 'react'
import { ChangePassword, changeUsername, saveNickname, type Session } from '../features/auth'
import { getSettings, type SiteSettings } from '../features/settings'
import { saveAvatar } from '../features/settings/api'
import { Button } from '../shared/ui/Button'
import { PageHeader } from '../shared/ui/PageHeader'
import { Input } from '../shared/ui/Input'
import { Icon } from '../shared/ui/Icon'
import { errorMessage } from '../shared/lib/errors'
import './personal-settings.css'

type Props = {
  username: string
  nickname: string
  initialValue: SiteSettings | null
  onSaved: (value: SiteSettings) => void
  onNicknameSaved: (value: Session) => void
  onSessionEnd: (notice: string) => void
  onRefreshSession: () => Promise<boolean>
  onDirtyChange: (value: boolean) => void
  onBusyChange: (value: boolean) => void
}

export function PersonalSettings(p: Props) {
  const [settings, setSettings] = useState(p.initialValue)
  const [editingAvatar, setEditingAvatar] = useState(false)
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState('')
  const [failed, setFailed] = useState(false)
  const [nicknameDraft, setNicknameDraft] = useState<{ initial: string; value: string } | null>(
    null,
  )
  const [username, setUsername] = useState<string | null>(null)
  const [editingPassword, setEditingPassword] = useState(false)
  const [notice, setNotice] = useState('')
  const [avatarError, setAvatarError] = useState('')
  const [fileError, setFileError] = useState('')
  const [nicknameError, setNicknameError] = useState('')
  const [avatarNotice, setAvatarNotice] = useState('')
  const [nicknameNotice, setNicknameNotice] = useState('')
  const [usernameNotice, setUsernameNotice] = useState('')
  const [busy, setBusy] = useState<'avatar' | 'nickname' | 'username' | 'refresh' | null>(null)
  const [passwordDirty, setPasswordDirty] = useState(false)
  const [passwordBusy, setPasswordBusy] = useState(false)
  const returnFocus = useRef<string | null>(null)
  const submitting = useRef(false)
  const settingsGeneration = useRef(0)
  const nicknameDirty =
    nicknameDraft !== null && nicknameDraft.value.trim() !== nicknameDraft.initial
  const usernameDirty = username !== null && username !== p.username
  const dirty = Boolean(file) || nicknameDirty || usernameDirty || passwordDirty
  const pending = busy !== null || passwordBusy

  useEffect(() => {
    let active = true
    const request = ++settingsGeneration.current
    void getSettings()
      .then((v) => {
        if (active && request === settingsGeneration.current) setSettings(v)
      })
      .catch((e) => {
        if (active && request === settingsGeneration.current) setNotice(errorMessage(e))
      })
    return () => {
      active = false
    }
  }, [])
  useEffect(() => {
    if (!file) {
      setPreview('')
      return
    }
    const url = URL.createObjectURL(file)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [file])
  useEffect(() => {
    setFailed(false)
  }, [preview, settings?.avatarUrl])
  useEffect(() => {
    p.onDirtyChange(dirty)
    return () => p.onDirtyChange(false)
  }, [dirty, p.onDirtyChange])
  useEffect(() => {
    p.onBusyChange(pending)
    return () => p.onBusyChange(false)
  }, [pending, p.onBusyChange])

  useLayoutEffect(() => {
    if (!returnFocus.current || pending) return
    document.getElementById(returnFocus.current)?.focus()
    returnFocus.current = null
  })

  function closeAvatar() {
    setFileError('')
    setAvatarError('')
    setEditingAvatar(false)
    setFile(null)
    setAvatarNotice('')
  }
  function closeNickname() {
    setNicknameError('')
    setNicknameDraft(null)
    setNicknameNotice('')
  }
  function closeUsername() {
    setUsername(null)
    setUsernameNotice('')
  }

  async function submit(
    event: FormEvent<HTMLFormElement>,
    section: 'avatar' | 'nickname' | 'username',
  ) {
    event.preventDefault()
    if (submitting.current || pending) return
    if (section === 'avatar' && (!file || !settings || failed)) return
    if (section === 'nickname' && (!nicknameDirty || !nicknameDraft?.value.trim())) return
    if (
      section === 'username' &&
      (!usernameDirty ||
        ((file || nicknameDirty || passwordDirty) &&
          !window.confirm('修改用户名将退出登录，其他未保存修改会丢失，确定继续吗？')))
    )
      return

    const currentPassword =
      section === 'username'
        ? String(new FormData(event.currentTarget).get('currentPassword') ?? '')
        : ''
    submitting.current = true
    setBusy(section)
    const setSectionNotice = {
      avatar: setAvatarError,
      nickname: setNicknameError,
      username: setUsernameNotice,
    }[section]
    setSectionNotice('')
    try {
      if (section === 'avatar' && file && settings) {
        settingsGeneration.current++
        const saved = await saveAvatar(file, settings.version)
        setSettings(saved)
        p.onSaved(saved)
        returnFocus.current = 'personal-avatar-edit'
        closeAvatar()
        setAvatarNotice('头像已保存。')
      } else if (section === 'nickname' && nicknameDraft) {
        const saved = await saveNickname(nicknameDraft.value)
        p.onNicknameSaved(saved)
        returnFocus.current = 'personal-nickname-edit'
        closeNickname()
        setNicknameNotice('昵称已保存。')
      } else if (section === 'username' && username !== null) {
        await changeUsername(currentPassword, username)
        p.onSessionEnd('用户名已修改，请使用新用户名重新登录。')
      }
    } catch (e) {
      setSectionNotice(errorMessage(e))
    } finally {
      submitting.current = false
      setBusy(null)
    }
  }

  async function refresh() {
    if (pending || (dirty && !window.confirm('当前修改尚未保存，确定放弃并刷新吗？'))) return
    closeAvatar()
    closeNickname()
    closeUsername()
    setEditingPassword(false)
    setNotice('')
    const request = ++settingsGeneration.current
    setBusy('refresh')
    try {
      const [value] = await Promise.all([getSettings(true), p.onRefreshSession()])
      if (request === settingsGeneration.current) {
        setSettings(value)
        p.onSaved(value)
      }
    } catch (e) {
      if (request === settingsGeneration.current) setNotice(errorMessage(e))
    } finally {
      if (request === settingsGeneration.current) setBusy(null)
    }
  }

  return (
    <main className="workspace studio-page management-page">
      <PageHeader
        title="个人设置"
        actions={
          <Button variant="secondary" disabled={pending} onClick={() => void refresh()}>
            刷新
          </Button>
        }
      />
      <div className="management-scroll personal-settings">
        {notice && (
          <Feedback tone="error" busy={pending} onRetry={() => void refresh()}>
            {notice}
          </Feedback>
        )}
        <div className="personal-settings-list">
          <form
            className="personal-setting-row"
            aria-label="头像设置"
            onSubmit={(e) => void submit(e, 'avatar')}
          >
            <div className="personal-setting-meta">
              <h2>头像</h2>
              <p className="personal-setting-desc">显示在管理台与站点个人资料中。</p>
            </div>
            <div className="personal-setting-content">
              <div className="personal-setting-value-row">
                <div className="personal-avatar-thumb">
                  {(preview || settings?.avatarUrl) && !failed ? (
                    <img
                      alt={file ? '头像预览' : '当前头像'}
                      src={preview || settings?.avatarUrl || ''}
                      onError={() => setFailed(true)}
                    />
                  ) : (
                    <Icon name="user" size={28} />
                  )}
                </div>
                {!editingAvatar && (
                  <Button
                    id="personal-avatar-edit"
                    type="button"
                    disabled={pending}
                    onClick={() => {
                      setAvatarNotice('')
                      setEditingAvatar(true)
                    }}
                  >
                    编辑头像
                  </Button>
                )}
              </div>
              {editingAvatar && (
                <div className="personal-setting-editor">
                  <fieldset className="personal-setting-fieldset" disabled={pending}>
                    <label className="personal-setting-label">
                      选择头像
                      <Input
                        autoFocus
                        type="file"
                        aria-describedby={
                          fileError
                            ? 'personal-avatar-hint personal-avatar-error'
                            : 'personal-avatar-hint'
                        }
                        aria-invalid={!!fileError || undefined}
                        accept="image/png,image/jpeg"
                        onChange={(e) => {
                          const next = e.target.files?.[0]
                          setAvatarNotice('')
                          setFile(null)
                          setAvatarError('')
                          setFileError('')
                          if (!next) return
                          if (
                            !['image/png', 'image/jpeg'].includes(next.type) ||
                            next.size > 5 * 1024 * 1024
                          ) {
                            setFileError('请选择不超过 5 MiB 的 PNG 或 JPEG 图片。')
                            e.target.value = ''
                            return
                          }
                          setFile(next)
                        }}
                      />
                    </label>
                    <p className="personal-setting-help" id="personal-avatar-hint">
                      PNG 或 JPEG，最大 5 MiB。
                    </p>
                    {fileError && (
                      <p id="personal-avatar-error" className="notice error" role="alert">
                        {fileError}
                      </p>
                    )}
                  </fieldset>
                  <div className="personal-setting-actions">
                    <Button
                      type="button"
                      disabled={pending}
                      onClick={() => {
                        returnFocus.current = 'personal-avatar-edit'
                        closeAvatar()
                      }}
                    >
                      取消
                    </Button>
                    <Button
                      variant="primary"
                      type="submit"
                      disabled={pending || !file || !settings || failed}
                    >
                      {busy === 'avatar' ? '正在保存…' : '保存头像'}
                    </Button>
                  </div>
                </div>
              )}
              {avatarNotice && <Feedback>{avatarNotice}</Feedback>}
              {avatarError && <Feedback tone="error">{avatarError}</Feedback>}
            </div>
          </form>

          <form
            className="personal-setting-row"
            aria-label="昵称设置"
            onSubmit={(e) => void submit(e, 'nickname')}
          >
            <div className="personal-setting-meta">
              <h2>昵称</h2>
              <p className="personal-setting-desc">用于账户展示与署名。</p>
            </div>
            <div className="personal-setting-content">
              {nicknameDraft ? (
                <div className="personal-setting-editor">
                  <fieldset className="personal-setting-fieldset" disabled={pending}>
                    <label className="personal-setting-label">
                      昵称
                      <Input
                        autoFocus
                        autoComplete="off"
                        required
                        maxLength={100}
                        value={nicknameDraft.value}
                        onChange={(e) =>
                          setNicknameDraft({ ...nicknameDraft, value: e.target.value })
                        }
                      />
                    </label>
                  </fieldset>
                  <div className="personal-setting-actions">
                    <Button
                      type="button"
                      disabled={pending}
                      onClick={() => {
                        returnFocus.current = 'personal-nickname-edit'
                        closeNickname()
                      }}
                    >
                      取消
                    </Button>
                    <Button
                      variant="primary"
                      type="submit"
                      disabled={pending || !nicknameDirty || !nicknameDraft.value.trim()}
                    >
                      {busy === 'nickname' ? '正在保存…' : '保存昵称'}
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="personal-setting-value-row">
                  <p className="personal-setting-value">{p.nickname}</p>
                  <Button
                    id="personal-nickname-edit"
                    type="button"
                    disabled={pending}
                    onClick={() => {
                      setNicknameNotice('')
                      setNicknameDraft({ initial: p.nickname, value: p.nickname })
                    }}
                  >
                    编辑昵称
                  </Button>
                </div>
              )}
              {nicknameNotice && <Feedback>{nicknameNotice}</Feedback>}
              {nicknameError && <Feedback tone="error">{nicknameError}</Feedback>}
            </div>
          </form>

          {username === null ? (
            <section className="personal-setting-row" aria-label="用户名设置">
              <div className="personal-setting-meta">
                <h2>登录用户名</h2>
                <p className="personal-setting-desc">用于登录管理台的账号标识。</p>
              </div>
              <div className="personal-setting-content">
                <div className="personal-setting-value-row">
                  <p className="personal-setting-value personal-setting-mono">{p.username}</p>
                  <Button
                    id="personal-username-edit"
                    type="button"
                    disabled={pending}
                    onClick={() => setUsername(p.username)}
                  >
                    修改登录用户名
                  </Button>
                </div>
              </div>
            </section>
          ) : (
            <form
              className="personal-setting-row"
              aria-label="用户名设置"
              onSubmit={(e) => void submit(e, 'username')}
            >
              <div className="personal-setting-meta">
                <h2>登录用户名</h2>
                <p className="personal-setting-desc">用于登录管理台的账号标识。</p>
              </div>
              <div className="personal-setting-content">
                <div className="personal-setting-editor">
                  <fieldset className="personal-setting-fieldset" disabled={pending}>
                    <label className="personal-setting-label">
                      用户名
                      <Input
                        autoFocus
                        autoComplete="username"
                        required
                        maxLength={100}
                        value={username}
                        onChange={(e) => {
                          if (!e.currentTarget.matches(':autofill'))
                            setUsername(e.currentTarget.value)
                        }}
                      />
                    </label>
                    <label className="personal-setting-label">
                      当前密码
                      <Input
                        name="currentPassword"
                        type="password"
                        autoComplete="current-password"
                        required
                        maxLength={72}
                      />
                    </label>
                    <p className="personal-setting-help">修改后所有设备需使用新用户名重新登录。</p>
                  </fieldset>
                  {usernameNotice && (
                    <p role="alert" className="notice error">
                      {usernameNotice}
                    </p>
                  )}
                  <div className="personal-setting-actions">
                    <Button
                      type="button"
                      disabled={pending}
                      onClick={() => {
                        returnFocus.current = 'personal-username-edit'
                        closeUsername()
                      }}
                    >
                      取消
                    </Button>
                    <Button variant="primary" type="submit" disabled={pending || !usernameDirty}>
                      {busy === 'username' ? '正在保存…' : '修改用户名并退出'}
                    </Button>
                  </div>
                </div>
              </div>
            </form>
          )}

          <section className="personal-setting-row" aria-label="登录密码设置">
            <div className="personal-setting-meta">
              <h2>登录密码</h2>
              <p className="personal-setting-desc">定期更新密码以保障账户安全。</p>
            </div>
            <div className="personal-setting-content">
              {editingPassword ? (
                <ChangePassword
                  embedded
                  disabled={busy !== null}
                  onDirtyChange={setPasswordDirty}
                  onBusyChange={setPasswordBusy}
                  beforeSubmit={() =>
                    (!file && !nicknameDirty && !usernameDirty) ||
                    window.confirm('修改密码将退出登录，其他未保存修改会丢失，确定继续吗？')
                  }
                  onComplete={() => p.onSessionEnd('密码已修改，请使用新密码重新登录。')}
                  onCancel={() => {
                    returnFocus.current = 'personal-password-edit'
                    setEditingPassword(false)
                  }}
                />
              ) : (
                <div className="personal-setting-value-row">
                  <p className="personal-setting-value personal-setting-masked" aria-hidden="true">
                    ••••••••••••
                  </p>
                  <Button
                    id="personal-password-edit"
                    type="button"
                    disabled={pending}
                    onClick={() => setEditingPassword(true)}
                  >
                    编辑密码
                  </Button>
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </main>
  )
}
