import { Feedback } from '../../../shared/ui/Feedback'
import { Textarea } from '../../../shared/ui/Textarea'
import { Input } from '../../../shared/ui/Input'
import { Checkbox } from '../../../shared/ui/Checkbox'
import { Button } from '../../../shared/ui/Button'
import { useEffect, useId, useRef, useState } from 'react'
import { getSettings, saveSettings } from '../api'
import type { HomepageProject, SiteLink, SiteSettings, SocialAccount } from '../types'
import { errorMessage } from '../../../shared/lib/errors'
import { PageHeader } from '../../../shared/ui/PageHeader'
import type { ReactNode } from 'react'
import {
  FooterPreviewSlice,
  HeroPreviewSlice,
  ProjectsPreviewSlice,
  SettingsPreviewRow,
  SocialPreviewSlice,
  socialPlatforms,
} from './SitePreviewSlices'

const socialHrefPattern = /^https?:\/\/[^\s]+$/i
const socialHrefError = '请填写以 http:// 或 https:// 开头的完整链接。'

/** Enabled platforms whose link is incomplete, in the order the page shows them. */
function invalidSocialPlatforms(accounts: SocialAccount[]) {
  return socialPlatforms
    .filter(({ id }) => {
      const account = accounts.find((item) => item.platform === id)
      return Boolean(account?.enabled) && !socialHrefPattern.test(account?.href ?? '')
    })
    .map(({ id }) => id)
}

function SocialAccountsEditor({
  accounts,
  invalid,
  idPrefix,
  onChange,
}: {
  accounts: SocialAccount[]
  invalid: string[]
  idPrefix: string
  onChange: (accounts: SocialAccount[]) => void
}) {
  const update = (id: string, patch: Partial<SocialAccount>) =>
    onChange(
      socialPlatforms.map((platform) => ({
        ...(accounts.find((account) => account.platform === platform.id) ?? {
          platform: platform.id,
          enabled: false,
          href: '',
        }),
        ...(platform.id === id ? patch : {}),
      })),
    )
  return (
    <fieldset className="settings-group">
      <legend>外部账户</legend>
      <p className="settings-help">
        打开需要展示的平台，再填写该平台的完整网址。访客看到对应图标。
      </p>
      <div className="social-account-list">
        {socialPlatforms.map((platform) => {
          const account = accounts.find((item) => item.platform === platform.id)
          const inputId = `${idPrefix}-${platform.id}`
          const error = invalid.includes(platform.id) ? socialHrefError : undefined
          return (
            <div className="social-account-row" key={platform.id}>
              <label className="social-account-toggle">
                <Checkbox
                  checked={account?.enabled ?? false}
                  onChange={(event) => update(platform.id, { enabled: event.target.checked })}
                />
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d={platform.path} />
                </svg>
                <span>{platform.name}</span>
              </label>
              <Input
                id={inputId}
                aria-label={`${platform.name} 链接`}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? `${inputId}-error` : undefined}
                type="url"
                maxLength={500}
                placeholder="https://…"
                value={account?.href ?? ''}
                onChange={(event) => update(platform.id, { href: event.target.value })}
              />
              {error && (
                <p id={`${inputId}-error`} className="studio-field-error">
                  {error}
                </p>
              )}
            </div>
          )
        })}
      </div>
    </fieldset>
  )
}

function ProjectEditor({
  projects,
  onChange,
}: {
  projects: HomepageProject[]
  onChange: (projects: HomepageProject[]) => void
}) {
  const update = (index: number, patch: Partial<HomepageProject>) =>
    onChange(projects.map((item, n) => (n === index ? { ...item, ...patch } : item)))
  return (
    <fieldset className="settings-group">
      <legend>最近在做 · 项目</legend>
      <p className="settings-help">首页最多展示 3 个项目。名称、状态和链接会公开显示。</p>
      {projects.map((project, index) => (
        <div className="settings-project" key={index}>
          <div className="settings-project-head">
            <strong>项目 {index + 1}</strong>
            <div>
              <Button
                variant="secondary"
                type="button"
                disabled={index === 0}
                aria-label={`上移项目 ${index + 1}`}
                onClick={() => {
                  const next = [...projects]
                  ;[next[index - 1], next[index]] = [next[index], next[index - 1]]
                  onChange(next)
                }}
              >
                ↑
              </Button>
              <Button
                variant="secondary"
                type="button"
                disabled={index === projects.length - 1}
                aria-label={`下移项目 ${index + 1}`}
                onClick={() => {
                  const next = [...projects]
                  ;[next[index + 1], next[index]] = [next[index], next[index + 1]]
                  onChange(next)
                }}
              >
                ↓
              </Button>
              <Button
                variant="secondary"
                type="button"
                onClick={() => onChange(projects.filter((_, n) => n !== index))}
              >
                删除
              </Button>
            </div>
          </div>
          <div className="settings-project-fields">
            <label>
              名称
              <Input
                maxLength={80}
                value={project.name}
                onChange={(e) => update(index, { name: e.target.value })}
              />
            </label>
            <label>
              当前状态
              <Input
                maxLength={40}
                value={project.status}
                onChange={(e) => update(index, { status: e.target.value })}
              />
            </label>
            <label className="settings-wide">
              一句话说明
              <Input
                maxLength={240}
                value={project.description}
                onChange={(e) => update(index, { description: e.target.value })}
              />
            </label>
            <label className="settings-wide">
              详情链接
              <Input
                maxLength={500}
                placeholder="https://… 或 /路径"
                value={project.href}
                onChange={(e) => update(index, { href: e.target.value })}
              />
            </label>
          </div>
        </div>
      ))}
      <Button
        variant="secondary"
        type="button"
        disabled={projects.length >= 3}
        onClick={() =>
          onChange([...projects, { name: '新项目', description: '', status: '进行中', href: '/' }])
        }
      >
        ＋ 添加项目
      </Button>
    </fieldset>
  )
}

function LinkEditor({
  title,
  links,
  onChange,
}: {
  title: string
  links: SiteLink[]
  onChange: (links: SiteLink[]) => void
}) {
  return (
    <fieldset className="settings-group">
      <legend>{title}</legend>
      {links.map((link, index) => (
        <div className="link-row" key={index}>
          <Input
            aria-label={`${title} ${index + 1} 名称`}
            placeholder="名称"
            value={link.label}
            onChange={(e) =>
              onChange(
                links.map((item, n) => (n === index ? { ...item, label: e.target.value } : item)),
              )
            }
          />
          <Input
            aria-label={`${title} ${index + 1} 链接`}
            placeholder="https://… 或 /路径"
            value={link.href}
            onChange={(e) =>
              onChange(
                links.map((item, n) => (n === index ? { ...item, href: e.target.value } : item)),
              )
            }
          />
          <Button
            variant="secondary"
            type="button"
            onClick={() => onChange(links.filter((_, n) => n !== index))}
          >
            删除
          </Button>
        </div>
      ))}
      <Button
        variant="secondary"
        type="button"
        onClick={() => onChange([...links, { label: '', href: '' }])}
      >
        ＋ 添加
      </Button>
    </fieldset>
  )
}

export function SettingsEditor({
  initialValue,
  onLoaded,
  onSaved,
  onDirtyChange,
  onBusyChange,
  providers,
}: {
  providers?: ReactNode
  initialValue: SiteSettings | null
  onLoaded: (value: SiteSettings) => void
  onSaved: (value: SiteSettings) => void
  onDirtyChange?: (dirty: boolean) => void
  onBusyChange?: (busy: boolean) => void
}) {
  const [value, setValue] = useState<SiteSettings | null>(initialValue)
  const [baseline, setBaseline] = useState<SiteSettings | null>(initialValue)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [readError, setReadError] = useState('')
  const [writeError, setWriteError] = useState('')
  const [attempted, setAttempted] = useState(false)
  const [reload, setReload] = useState(0)
  const editRevision = useRef(0)
  const socialIdPrefix = useId()
  useEffect(() => {
    let active = true
    const revision = editRevision.current
    setReadError('')
    // A retry reads past the session cache; the first read still shares it.
    void getSettings(reload > 0)
      .then((settings) => {
        if (!active) return
        // Refresh the snapshot without overwriting edits made while it was loading.
        if (revision === 0 && editRevision.current === 0) {
          setValue(settings)
          setBaseline(settings)
          onLoaded(settings)
        }
      })
      .catch((error) => {
        if (!active) return
        setReadError(errorMessage(error))
      })
    return () => {
      active = false
    }
  }, [onLoaded, reload])
  const dirty = Boolean(value && baseline && JSON.stringify(value) !== JSON.stringify(baseline))
  useEffect(() => {
    onDirtyChange?.(dirty)
  }, [dirty, onDirtyChange])
  useEffect(() => {
    onBusyChange?.(busy)
  }, [busy, onBusyChange])
  useEffect(() => {
    return () => {
      onDirtyChange?.(false)
      onBusyChange?.(false)
    }
  }, [onBusyChange, onDirtyChange])

  function change(next: SiteSettings) {
    editRevision.current++
    setValue(next)
  }

  async function save() {
    if (busy || !value) return
    setNotice('')
    setWriteError('')
    setAttempted(true)
    const invalid = invalidSocialPlatforms(value.socialAccounts)
    if (invalid.length) {
      // Each invalid link already shows its own message; take the user to the first one.
      document.getElementById(`${socialIdPrefix}-${invalid[0]}`)?.focus()
      return
    }
    const otherInvalid = value.socialAccounts.find(
      (account) => account.enabled && !socialHrefPattern.test(account.href),
    )
    if (otherInvalid) {
      setWriteError(`请先填写 ${otherInvalid.platform} 的完整 HTTP(S) 链接。`)
      return
    }
    setBusy(true)
    try {
      const saved = await saveSettings(value)
      editRevision.current++
      setValue(saved)
      setBaseline(saved)
      onSaved(saved)
      setReadError('')
      setAttempted(false)
      setNotice('站点设置已保存，访客刷新后即可看到。')
    } catch (error) {
      setWriteError(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="workspace studio-page management-page">
      <PageHeader
        title="网站管理"
        subtitle="管理个人介绍、项目与网站上的外部链接。"
        actions={
          <Button
            variant="primary"
            className="primary"
            disabled={busy || !value}
            onClick={() => void save()}
          >
            {busy ? '正在保存…' : '保存设置'}
          </Button>
        }
      />
      {notice && <Feedback className="dashboard-notice">{notice}</Feedback>}
      {writeError && (
        <Feedback className="dashboard-notice" tone="error">
          {writeError}
        </Feedback>
      )}
      {readError && (
        <Feedback
          className="dashboard-notice"
          tone="error"
          retryLabel="重新加载设置"
          busy={busy}
          onRetry={() => setReload((n) => n + 1)}
        >
          {readError}
        </Feedback>
      )}
      <div className="management-scroll website-settings-stack">
        {!value ? (
          !readError && (
            <div className="dashboard-card settings-page settings-placeholder" aria-busy="true">
              <p role="status">正在加载网站设置…</p>
              <div className="settings-placeholder-fields" aria-hidden="true">
                <span />
                <span />
                <span />
                <span />
                <span />
                <span />
              </div>
            </div>
          )
        ) : (
          <fieldset
            disabled={busy}
            className="dashboard-card settings-page settings-editor-fields"
            aria-label="站点设置"
          >
            <SettingsPreviewRow
              previewLabel="公开站 · 顶栏与首页首屏"
              preview={
                <HeroPreviewSlice
                  siteName={value.siteName}
                  intro={value.intro}
                  focus={value.homepage.focus}
                  avatarUrl={value.avatarUrl}
                />
              }
            >
              <div className="fields">
                <label>
                  站名
                  <Input
                    value={value.siteName}
                    onChange={(e) => change({ ...value, siteName: e.target.value })}
                  />
                </label>
                <label>
                  简短介绍
                  <Textarea
                    rows={3}
                    value={value.intro}
                    onChange={(e) => change({ ...value, intro: e.target.value })}
                  />
                </label>
              </div>
              <fieldset className="settings-group">
                <legend>首页个人介绍</legend>
                <p className="settings-help">首页姓名使用站名；介绍和下方外部链接在本页修改。</p>
                <label className="settings-single-field">
                  当前关注方向
                  <Input
                    maxLength={160}
                    value={value.homepage.focus}
                    onChange={(e) =>
                      change({ ...value, homepage: { ...value.homepage, focus: e.target.value } })
                    }
                  />
                </label>
              </fieldset>
            </SettingsPreviewRow>

            <SettingsPreviewRow
              previewLabel="公开站 · 首页最近在做"
              preview={
                <ProjectsPreviewSlice
                  projectIntro={value.projectIntro}
                  projects={value.homepage.projects}
                />
              }
            >
              <fieldset className="settings-group">
                <legend>最近在做 · 说明</legend>
                <label className="settings-single-field">
                  区块引言
                  <Input
                    maxLength={240}
                    value={value.projectIntro}
                    onChange={(e) => change({ ...value, projectIntro: e.target.value })}
                  />
                </label>
              </fieldset>
              <ProjectEditor
                projects={value.homepage.projects}
                onChange={(projects) =>
                  change({ ...value, homepage: { ...value.homepage, projects } })
                }
              />
            </SettingsPreviewRow>

            <SettingsPreviewRow
              previewLabel="公开站 · 外部账户图标"
              preview={<SocialPreviewSlice accounts={value.socialAccounts} />}
            >
              <SocialAccountsEditor
                accounts={value.socialAccounts}
                invalid={attempted ? invalidSocialPlatforms(value.socialAccounts) : []}
                idPrefix={socialIdPrefix}
                onChange={(socialAccounts) => change({ ...value, socialAccounts })}
              />
            </SettingsPreviewRow>

            <SettingsPreviewRow
              previewLabel="公开站 · 页脚与外链"
              preview={
                <FooterPreviewSlice
                  siteName={value.siteName}
                  contacts={value.contacts}
                  accounts={value.accounts}
                  socialAccounts={value.socialAccounts}
                />
              }
            >
              <LinkEditor
                title="联系方式"
                links={value.contacts}
                onChange={(contacts) => change({ ...value, contacts })}
              />
              <LinkEditor
                title="其他外部链接"
                links={value.accounts}
                onChange={(accounts) => change({ ...value, accounts })}
              />
            </SettingsPreviewRow>
          </fieldset>
        )}
        {value && providers}
      </div>
    </main>
  )
}
