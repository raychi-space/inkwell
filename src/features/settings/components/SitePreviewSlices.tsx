import type { ReactNode } from 'react'
import {
  siGithub,
  siX,
  siBilibili,
  siYoutube,
  siZhihu,
  siJuejin,
  siXiaohongshu,
  siMastodon,
} from 'simple-icons'
import type { HomepageProject, SiteLink, SocialAccount } from '../types'
import './settings-preview.css'

export const socialPlatforms = [
  { id: 'github', name: 'GitHub', path: siGithub.path },
  { id: 'x', name: 'X', path: siX.path },
  { id: 'bilibili', name: '哔哩哔哩', path: siBilibili.path },
  { id: 'youtube', name: 'YouTube', path: siYoutube.path },
  { id: 'zhihu', name: '知乎', path: siZhihu.path },
  { id: 'juejin', name: '掘金', path: siJuejin.path },
  { id: 'xiaohongshu', name: '小红书', path: siXiaohongshu.path },
  { id: 'mastodon', name: 'Mastodon', path: siMastodon.path },
] as const

export function SettingsPreviewRow({
  children,
  previewLabel,
  preview,
}: {
  children: ReactNode
  previewLabel: string
  preview: ReactNode
}) {
  return (
    <div className="settings-preview-row">
      <div className="settings-preview-editor">{children}</div>
      <aside className="settings-preview-aside" aria-label={`公开站预览：${previewLabel}`}>
        <div className="settings-preview-card">
          <div className="settings-preview-bar">
            <span className="settings-preview-dots" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
            <span className="settings-preview-tag">{previewLabel}</span>
          </div>
          <div className="settings-preview-surface">{preview}</div>
        </div>
      </aside>
    </div>
  )
}

export function HeroPreviewSlice({
  siteName,
  intro,
  focus,
  avatarUrl,
}: {
  siteName: string
  intro: string
  focus: string
  avatarUrl?: string | null
}) {
  const brand = siteName.trim() || 'Raychi'
  const headline = focus.trim() || 'Build with AI Agents'
  const bio = intro.trim() || '一个正在生长的个人空间'
  return (
    <div className="preview-hero-slice">
      <div className="preview-mini-header">
        <span className="preview-mini-brand">{brand}</span>
        <span className="preview-mini-nav" aria-hidden="true">
          <span>首页</span>
          <span>文章</span>
          <span>精选</span>
          <span>归档</span>
        </span>
      </div>
      <div className="preview-mini-hero">
        <div className="preview-mini-hero-copy">
          <span className="preview-mini-kicker">Mia San Mia</span>
          <strong className="preview-mini-headline">{headline}</strong>
          <p className="preview-mini-bio">{bio}</p>
        </div>
        {avatarUrl ? (
          <img className="preview-mini-avatar" src={avatarUrl} alt="" />
        ) : (
          <div className="preview-mini-avatar preview-mini-avatar-fallback" aria-hidden="true">
            {brand.slice(0, 1).toUpperCase()}
          </div>
        )}
      </div>
    </div>
  )
}

export function ProjectsPreviewSlice({
  projectIntro,
  projects,
}: {
  projectIntro: string
  projects: HomepageProject[]
}) {
  return (
    <div className="preview-projects-slice">
      <div className="preview-section-head">
        <span className="preview-mini-eyebrow">In Progress</span>
        <strong>最近在做</strong>
        {projectIntro.trim() && <p>{projectIntro.trim()}</p>}
      </div>
      {projects.length === 0 ? (
        <p className="preview-empty-hint">未添加项目时，首页不展示项目卡片。</p>
      ) : (
        <div className="preview-project-grid">
          {projects.slice(0, 3).map((project, index) => (
            <div className="preview-project-card" key={index}>
              <div className="preview-project-top">
                <strong>{project.name.trim() || `项目 ${index + 1}`}</strong>
                {project.status.trim() && (
                  <span className="preview-project-status">{project.status.trim()}</span>
                )}
              </div>
              <p>{project.description.trim() || '暂无一句话说明'}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export function SocialPreviewSlice({ accounts }: { accounts: SocialAccount[] }) {
  const enabled = socialPlatforms.filter((platform) =>
    accounts.some((account) => account.platform === platform.id && account.enabled),
  )
  return (
    <div className="preview-social-slice">
      <div className="preview-section-head">
        <span className="preview-mini-eyebrow">Social Links</span>
        <strong>首页与页脚图标行</strong>
      </div>
      {enabled.length === 0 ? (
        <p className="preview-empty-hint">勾选任意平台后，对应图标会实时显示在这里。</p>
      ) : (
        <div className="preview-social-icons">
          {enabled.map((platform) => {
            const account = accounts.find((item) => item.platform === platform.id)
            const hasHref = Boolean(account?.href.trim())
            return (
              <span
                key={platform.id}
                className={
                  hasHref ? 'preview-social-chip' : 'preview-social-chip preview-social-chip-warn'
                }
                title={
                  hasHref ? `${platform.name}: ${account?.href}` : `${platform.name}（待填链接）`
                }
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d={platform.path} />
                </svg>
                <span>{platform.name}</span>
              </span>
            )
          })}
        </div>
      )}
    </div>
  )
}

export function FooterPreviewSlice({
  siteName,
  contacts,
  accounts,
  socialAccounts,
}: {
  siteName: string
  contacts: SiteLink[]
  accounts: SiteLink[]
  socialAccounts: SocialAccount[]
}) {
  const brand = siteName.trim() || 'Raychi'
  const validContacts = contacts.filter((item) => item.label.trim() || item.href.trim())
  const validAccounts = accounts.filter((item) => item.label.trim() || item.href.trim())
  const enabledSocial = socialPlatforms.filter((platform) =>
    socialAccounts.some((account) => account.platform === platform.id && account.enabled),
  )
  const allLinks = [...validContacts, ...validAccounts]
  return (
    <div className="preview-footer-slice">
      <div className="preview-mini-footer">
        <span className="preview-footer-brand">
          © {new Date().getFullYear()} {brand}
        </span>
        <div className="preview-footer-right">
          {allLinks.length > 0 ? (
            allLinks.map((link, index) => (
              <span className="preview-footer-link" key={`${link.label}-${index}`}>
                {link.label.trim() || link.href.trim()}
              </span>
            ))
          ) : (
            <span className="preview-empty-inline">暂无文字外链</span>
          )}
          {enabledSocial.length > 0 && (
            <span className="preview-footer-icons" aria-hidden="true">
              {enabledSocial.map((platform) => (
                <svg key={platform.id} viewBox="0 0 24 24">
                  <path d={platform.path} />
                </svg>
              ))}
            </span>
          )}
        </div>
      </div>
    </div>
  )
}
