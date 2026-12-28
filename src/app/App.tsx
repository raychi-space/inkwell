import { Textarea } from '../shared/ui/Textarea'
import { Button } from '../shared/ui/Button'
import { DraftSaveConflict, tagNameError, usePublicationFlow } from './usePublicationFlow'
import { PublicationDialog } from '../features/articles/components/PublicationDialog'
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import type { MDXEditorMethods } from '@mdxeditor/editor'
import { logout, SessionBoundary, type Session } from '../features/auth'
import {
  getArticle,
  createArticle,
  saveArticle,
  unpublishArticle,
  ArticleSidebar,
  RichEditor,
  type Article,
} from '../features/articles'
import { categories, tags, addCategory } from '../features/taxonomy'
import { SettingsEditor, getSettings, type SiteSettings } from '../features/settings'
import { ProviderSettings } from '../features/ai/ProviderSettings'
import { AssistantManagement } from './AssistantManagement'
import { PersonalSettings } from './PersonalSettings'
import { ContentManagement } from './ContentManagement'
import { WritingAssistant } from '../features/ai/WritingAssistant'
import { assistants as loadAssistants } from '../features/ai/api'
import type { Assistant, EditorAgentAdapter } from '../features/ai/types'
import { errorMessage } from '../shared/lib/errors'
import { EditorTaxonomy } from '../features/articles/components/EditorTaxonomy'
import { documentTitle } from '../features/articles/documentTitle'
import { ApiError } from '../shared/api/client'
import { AnalyticsDashboard } from '../features/analytics/AnalyticsDashboard'
import { ExportContent } from '../features/articles/components/ExportContent'
import { MoveToTrash } from '../features/articles/components/TrashAction'
import { TrashDashboard } from '../features/articles/components/TrashDashboard'
import { ContentHistory } from '../features/articles/components/ContentHistory'
import { ReadingSettings } from '../features/reading'
import { OverviewDashboard } from './OverviewDashboard'
import { ThemePicker } from '../shared/ui/ThemePicker'
import { MoreMenu } from '../shared/ui/MoreMenu'
import { ViewSwap } from '../shared/ui/ViewSwap'

const AgentEditorFixture = lazy(() =>
  import('../features/articles/components/AgentEditorFixture').then((module) => ({
    default: module.AgentEditorFixture,
  })),
)
const typeNames = { ARTICLE: '文章', POST: '帖子' }

export default function App() {
  if (import.meta.env.DEV && new URLSearchParams(location.search).has('editor-agent-fixture'))
    return (
      <Suspense fallback={<p>加载中</p>}>
        <AgentEditorFixture />
      </Suspense>
    )
  return (
    <SessionBoundary>
      {(session, onSessionEnd, checkSession, onNicknameSaved) => (
        <Studio
          key={session.username}
          session={session}
          onSessionEnd={onSessionEnd}
          checkSession={checkSession}
          onNicknameSaved={onNicknameSaved}
        />
      )}
    </SessionBoundary>
  )
}

function SettingsWorkspace({
  initialValue,
  onLoaded,
  onSaved,
  onDirtyChange,
  onBusyChange,
}: {
  initialValue: SiteSettings | null
  onLoaded: (value: SiteSettings) => void
  onSaved: (value: SiteSettings) => void
  onDirtyChange: (dirty: boolean) => void
  onBusyChange: (busy: boolean) => void
}) {
  const [siteDirty, setSiteDirty] = useState(false)
  const [providerDirty, setProviderDirty] = useState(false)
  const [siteBusy, setSiteBusy] = useState(false)
  const [providerBusy, setProviderBusy] = useState(false)
  useEffect(() => {
    onDirtyChange(siteDirty || providerDirty)
  }, [onDirtyChange, providerDirty, siteDirty])
  useEffect(() => {
    onBusyChange(siteBusy || providerBusy)
  }, [onBusyChange, providerBusy, siteBusy])
  useEffect(() => {
    return () => {
      onDirtyChange(false)
      onBusyChange(false)
    }
  }, [onBusyChange, onDirtyChange])
  return (
    <SettingsEditor
      providers={
        <ProviderSettings onDirtyChange={setProviderDirty} onBusyChange={setProviderBusy} />
      }
      initialValue={initialValue}
      onLoaded={onLoaded}
      onSaved={onSaved}
      onDirtyChange={setSiteDirty}
      onBusyChange={setSiteBusy}
    />
  )
}

function Studio({
  session,
  onSessionEnd,
  checkSession,
  onNicknameSaved,
}: {
  session: Session
  onSessionEnd: (notice?: string) => void
  checkSession: () => Promise<boolean>
  onNicknameSaved: (value: Session) => void
}) {
  const displayName = session.nickname ?? session.username ?? '你'
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null)
  const [siteName, setSiteName] = useState('')
  const [siteSettings, setSiteSettings] = useState<SiteSettings | null>(null)
  const rememberSettings = useCallback((value: SiteSettings) => {
    setSiteSettings(value)
    setAvatarUrl(value.avatarUrl)
    setSiteName(value.siteName)
  }, [])
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try {
      const value = localStorage.getItem('raychi.sidebar.collapsed')
      return value === null ? window.matchMedia('(max-width:680px)').matches : value === 'true'
    } catch {
      return false
    }
  })
  const [current, setCurrent] = useState<Article | null>(null)
  const [view, setView] = useState<
    'overview' | 'content' | 'settings' | 'reading' | 'ai' | 'personal' | 'analytics' | 'trash'
  >('overview')
  const [assistantTab, setAssistantTab] = useState<'writing' | 'reading'>('writing')
  const [title, setTitle] = useState('')
  const [summary, setSummary] = useState('')
  const [body, setBody] = useState('')
  const [selectedTags, setSelectedTags] = useState<string[]>([])
  const [category, setCategory] = useState('未分类')
  const [categoryNames, setCategoryNames] = useState<string[]>([])
  const [tagNames, setTagNames] = useState<string[]>([])
  const [coverUrl, setCoverUrl] = useState('')
  const [dirty, setDirty] = useState(false)
  const [managementDirty, setManagementDirty] = useState(false)
  const [managementBusy, setManagementBusy] = useState(false)
  const [pendingUploads, setPendingUploads] = useState(0)
  const transfers = useRef(0)
  const [busy, setBusy] = useState(false)
  const saving = useRef(false)
  const [listOrigin, setListOrigin] = useState<string | null>(null)
  const [notice, setNotice] = useState('')
  const [assistantOpen, setAssistantOpen] = useState(true)
  const [agentLocked, setAgentLocked] = useState(false)
  const [agentBusy, setAgentBusy] = useState(false)
  const agentRef = useRef<EditorAgentAdapter>(null)
  const previewHost = useRef<HTMLDivElement>(null)
  const editorRef = useRef<MDXEditorMethods>(null)
  const previewTrigger = useRef<HTMLButtonElement>(null)
  const previewWasOpened = useRef(false)
  const [editorGeneration, setEditorGeneration] = useState(0)
  const [taxonomyBusy, setTaxonomyBusy] = useState(0)
  const nameWrites = useRef(new Map<string, Promise<string>>())
  const [selectedAssistantId, setSelectedAssistantId] = useState('')
  const [availableAssistants, setAvailableAssistants] = useState<Assistant[]>([])
  const [assistantsLoading, setAssistantsLoading] = useState(false)
  const editorReady = useCallback(() => {
    const markdown = editorRef.current?.getMarkdown()
    if (markdown !== undefined) setTitle((value) => value || documentTitle(markdown))
  }, [])
  const markDirty = useCallback(() => {
    setNotice('')
    setDirty(true)
    const markdown = editorRef.current?.getMarkdown()
    if (markdown !== undefined) setTitle(documentTitle(markdown))
  }, [])
  const publication = usePublicationFlow({
    current,
    dirty,
    assistantId: selectedAssistantId,
    saveDraft: () => save(true),
    // Only the confirmed submit resolves names, so preview edits write nothing.
    resolveTaxonomy: async (draft) => {
      const pendingTag = draft.tagInput.trim() ? await resolveName('tag', draft.tagInput) : ''
      const resolvedCategory =
        current?.type === 'ARTICLE' ? await resolveName('category', draft.category) : null
      const resolvedTags = [...new Set([...draft.tags, ...(pendingTag ? [pendingTag] : [])])]
      return { category: resolvedCategory, tags: resolvedTags }
    },
    onStored: (article) => {
      setDirty(false)
      setCurrent(article)
      setTitle(article.title)
      setSummary(article.summary)
      setCategory(article.category ?? '未分类')
      setSelectedTags(article.tags)
    },
    onReload: (article) => {
      edit(article)
      setEditorGeneration((value) => value + 1)
    },
    onPublished: (article) => {
      setCurrent(article)
      setView('content')
      setNotice(current?.publishedAt ? '更新已发布。' : '已发布，访客现在可以阅读。')
      void refreshTaxonomy()
    },
    onNotice: setNotice,
  })
  const changePending = useCallback((n: number) => {
    transfers.current = Math.max(0, transfers.current + n)
    setPendingUploads(transfers.current)
  }, [])

  useEffect(() => {
    void refreshTaxonomy()
    let active = true
    void getSettings()
      .then((value) => {
        if (active) rememberSettings(value)
      })
      .catch(() => {
        if (active) setAvatarUrl(null)
      })
    return () => {
      active = false
    }
  }, [session?.authenticated, rememberSettings])

  function toggleSidebar() {
    setSidebarCollapsed((value) => {
      try {
        localStorage.setItem('raychi.sidebar.collapsed', String(!value))
      } catch {
        /* Session-only preference when storage is unavailable. */
      }
      return !value
    })
  }

  useEffect(() => {
    if (current?.type !== 'ARTICLE') return
    let active = true
    setAvailableAssistants([])
    setAssistantsLoading(true)
    void loadAssistants()
      .then((items) => {
        if (!active) return
        const enabled = items.filter((item) => item.enabled)
        setAvailableAssistants(enabled)
        setSelectedAssistantId((id) =>
          enabled.some((item) => item.id === id) ? id : (enabled[0]?.id ?? ''),
        )
      })
      .catch((error) => {
        if (active) {
          setSelectedAssistantId('')
          setNotice(errorMessage(error))
        }
      })
      .finally(() => {
        if (active) setAssistantsLoading(false)
      })
    return () => {
      active = false
    }
  }, [current?.id])

  useEffect(() => {
    const leave = (event: BeforeUnloadEvent) => {
      if (
        dirty ||
        managementDirty ||
        managementBusy ||
        pendingUploads > 0 ||
        publication.pending ||
        publication.dirty
      )
        event.preventDefault()
    }
    window.addEventListener('beforeunload', leave)
    return () => window.removeEventListener('beforeunload', leave)
  }, [
    dirty,
    managementDirty,
    managementBusy,
    pendingUploads,
    publication.pending,
    publication.dirty,
  ])

  useEffect(() => {
    if (previewWasOpened.current && !publication.opened) previewTrigger.current?.focus()
    previewWasOpened.current = publication.opened
  }, [publication.opened])

  async function refreshTaxonomy() {
    try {
      const [allCategories, allTags] = await Promise.all([categories(), tags()])
      setCategoryNames(allCategories.map((item) => item.name))
      setTagNames(allTags.map((item) => item.name))
    } catch (error) {
      setNotice(errorMessage(error))
    }
  }

  function edit(article: Article) {
    publication.clearEditorConflict()
    setCurrent(article)
    setTitle(article.title || documentTitle(article.bodyMarkdown))
    setSummary(article.summary)
    setBody(article.bodyMarkdown)
    setSelectedTags(article.tags)
    setCategory(article.category ?? '未分类')
    setCoverUrl(article.coverUrl ?? '')
    setDirty(false)
    setNotice('')
    setView('content')
  }

  function canLeave() {
    if (busy || managementBusy || publication.pending || publication.opened || taxonomyBusy > 0) {
      setNotice('请等待当前保存或分类标签操作完成。')
      return false
    }
    if (pendingUploads > 0) {
      setNotice('请等待图片上传完成。')
      return false
    }
    return (!dirty && !managementDirty) || window.confirm('当前修改尚未保存，确定离开吗？')
  }

  async function open(id: string, fromList = false) {
    if (!canLeave()) return
    try {
      const article = await getArticle(id)
      setListOrigin(fromList ? id : null)
      edit(article)
    } catch (error) {
      setNotice(errorMessage(error))
    }
  }

  async function create(type: Article['type']) {
    if (!canLeave()) return
    setBusy(true)
    try {
      const created = await createArticle(type)
      edit(created)
    } catch (error) {
      setNotice(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  function resolveName(kind: 'category' | 'tag', raw: string): Promise<string> {
    const name = raw.trim()
    if (!name) return Promise.resolve(kind === 'category' ? '未分类' : '')
    // New tag names belong to the draft until the server publishes atomically.
    if (kind === 'tag') {
      const problem = tagNameError(name)
      if (problem) return Promise.reject(new Error(problem))
      return Promise.resolve(name)
    }
    const existing = categoryNames.find((value) => value === name)
    if (existing) return Promise.resolve(existing)
    const key = 'category:' + name
    const pending = nameWrites.current.get(key)
    if (pending) return pending
    setTaxonomyBusy((value) => value + 1)
    const work = (async () => {
      let actual: string
      try {
        actual = (await addCategory(name)).name
      } catch (error) {
        if (!(error instanceof ApiError) || error.code !== 'NAME_CONFLICT') throw error
        const all = await categories()
        const normalized = (value: string) =>
          value.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase()
        const matched = all.find((item) => normalized(item.name) === normalized(name))
        if (!matched) throw error
        actual = matched.name
      }
      setCategoryNames((values) => [...new Set([...values, actual])].sort())
      return actual
    })().finally(() => {
      nameWrites.current.delete(key)
      setTaxonomyBusy((value) => value - 1)
    })
    nameWrites.current.set(key, work)
    return work
  }

  async function save(reportFailure = false): Promise<Article | null> {
    if (!current) return null
    if (pendingUploads > 0) {
      setNotice('请等待图片上传完成。')
      return null
    }
    const markdown =
      current.type === 'ARTICLE' ? (editorRef.current?.getMarkdown() ?? current.bodyMarkdown) : body
    if (current.type !== 'ARTICLE' && /!\[[^\]]*\]\s*\(|<\s*img\b/i.test(markdown)) {
      const message = '帖子和思考不支持图片，请删除图片引用后再保存。'
      if (reportFailure) throw new Error(message)
      setNotice(message)
      return null
    }
    saving.current = true
    setBusy(true)
    try {
      const input = {
        version: current.version,
        title:
          current.type === 'POST'
            ? ''
            : current.type === 'ARTICLE' && dirty
              ? documentTitle(markdown, documentTitle(current.bodyMarkdown) ? '' : current.title)
              : title,
        publicationMetadata: !dirty,
        slug: current.slug,
        summary: current.type === 'POST' ? '' : summary,
        bodyMarkdown: markdown,
        // Taxonomy follows the stored article; new names are written only on confirmed publish.
        tags: selectedTags,
        category: current.type === 'ARTICLE' ? category : null,
        coverUrl: current.type === 'ARTICLE' ? coverUrl || null : null,
      }
      let saved: Article
      try {
        saved = await saveArticle(current.id, input)
      } catch (error) {
        if (!(error instanceof ApiError) || error.code !== 'ARTICLE_VERSION_CONFLICT') throw error
        let fresh: Article
        try {
          fresh = await getArticle(current.id)
        } catch (cause) {
          throw new DraftSaveConflict('读取最新工作稿失败。' + errorMessage(cause))
        }
        if (
          fresh.updatedAt !== current.updatedAt ||
          fresh.publicUpdatedAt !== current.publicUpdatedAt
        )
          throw new DraftSaveConflict(error.message, fresh)
        // A background summary completed during saving; preserve it and retry only this version change.
        saved = await saveArticle(current.id, {
          ...input,
          version: fresh.version,
          summary: fresh.summary,
        })
      }
      setCurrent(saved)
      setTitle(saved.title)
      setSummary(saved.summary)
      setCategory(saved.category ?? '未分类')
      setSelectedTags(saved.tags)
      setDirty(false)
      setNotice('工作稿已保存，公开内容未改变。')
      return saved
    } catch (error) {
      if (reportFailure) throw error
      setNotice(errorMessage(error))
      return null
    } finally {
      saving.current = false
      setBusy(false)
    }
  }

  async function publish() {
    await publication.prepare(true)
  }

  async function unpublish() {
    if (!current) return
    const saved = dirty ? await save() : current
    if (!saved) return
    setBusy(true)
    try {
      const draft = await unpublishArticle(saved.id, saved.version)
      setCurrent(draft)
      setView('content')
      setNotice('文章已撤回，公开页面与图片不再提供新的读取。')
    } catch (error) {
      setNotice(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  async function signOut() {
    if (!canLeave()) return
    try {
      await logout()
      onSessionEnd()
    } catch (error) {
      setNotice(errorMessage(error))
    }
  }

  async function showSection(section: 'overview' | 'content' | 'trash') {
    if (!(await checkSession()) || !canLeave()) return
    if (section !== 'content' || current?.id !== listOrigin) setListOrigin(null)
    setCurrent(null)
    setDirty(false)
    setView(section)
    setNotice('')
  }

  async function showSettings() {
    if (!(await checkSession()) || !canLeave()) return
    setCurrent(null)
    setDirty(false)
    setView('settings')
    setNotice('')
  }

  async function showPersonal() {
    if (!(await checkSession()) || !canLeave()) return
    setCurrent(null)
    setDirty(false)
    setView('personal')
    setNotice('')
  }

  async function showAssistants(tab: 'writing' | 'reading' = 'writing') {
    if (!(await checkSession()) || !canLeave()) return
    setCurrent(null)
    setDirty(false)
    setAssistantTab(tab)
    setView('ai')
    setNotice('')
  }

  async function showReading() {
    if (!(await checkSession()) || !canLeave()) return
    setCurrent(null)
    setDirty(false)
    setView('reading')
    setNotice('')
  }

  async function showAnalytics() {
    if (!(await checkSession()) || !canLeave()) return
    setCurrent(null)
    setDirty(false)
    setView('analytics')
    setNotice('')
  }

  return (
    <div className={'shell' + (sidebarCollapsed ? ' sidebar-collapsed' : '')}>
      {!sidebarCollapsed && (
        <Button
          variant="unstyled"
          className="sidebar-backdrop"
          aria-label="收起侧边栏遮罩"
          onClick={toggleSidebar}
        />
      )}
      <ArticleSidebar
        active={view}
        username={displayName}
        siteName={siteName}
        avatarUrl={avatarUrl}
        collapsed={sidebarCollapsed}
        onToggle={toggleSidebar}
        onOverview={() => void showSection('overview')}
        onContent={() => showSection('content')}
        onTrash={() => showSection('trash')}
        onReading={() => void showReading()}
        onAI={() => void showAssistants()}
        onAnalytics={() => void showAnalytics()}
        onSettings={() => void showSettings()}
        onPersonal={() => void showPersonal()}
        onSignOut={() => void signOut()}
      />
      <ViewSwap swapKey={view === 'content' && current ? 'editor' : view}>
        {view === 'overview' ? (
          <OverviewDashboard
            busy={busy}
            notice={notice}
            onCreate={(type) => void create(type)}
            onOpen={(id) => void open(id)}
            onContent={() => void showSection('content')}
            onAnalytics={() => void showAnalytics()}
            onReading={() => void showReading()}
          />
        ) : view === 'trash' ? (
          <TrashDashboard
            busy={busy}
            notice={notice}
            onBusy={setBusy}
            onNotice={setNotice}
            onRecovered={(article) => {
              edit(article)
              setEditorGeneration((value) => value + 1)
              setNotice('已恢复为草稿，手动发布后才会公开。')
            }}
          />
        ) : view === 'analytics' ? (
          <AnalyticsDashboard />
        ) : view === 'personal' ? (
          <PersonalSettings
            username={session.username ?? ''}
            nickname={displayName}
            initialValue={siteSettings}
            onSaved={rememberSettings}
            onNicknameSaved={onNicknameSaved}
            onRefreshSession={checkSession}
            onSessionEnd={onSessionEnd}
            onDirtyChange={setManagementDirty}
            onBusyChange={setManagementBusy}
          />
        ) : view === 'ai' ? (
          <AssistantManagement
            initialTab={assistantTab}
            dirty={managementDirty}
            pending={managementBusy}
            onDirtyChange={setManagementDirty}
            onBusyChange={setManagementBusy}
          />
        ) : view === 'reading' ? (
          <ReadingSettings
            onOpenReadingModels={() => void showAssistants('reading')}
            onDirtyChange={setManagementDirty}
            onBusyChange={setManagementBusy}
          />
        ) : view === 'settings' ? (
          <SettingsWorkspace
            initialValue={siteSettings}
            onLoaded={rememberSettings}
            onSaved={rememberSettings}
            onDirtyChange={setManagementDirty}
            onBusyChange={setManagementBusy}
          />
        ) : current ? (
          <main className="workspace studio-page editor-workspace">
            <header className="studio-head editor-head has-theme-control">
              <div>
                <div className="editor-navigation">
                  <Button
                    variant="unstyled"
                    className="back-link"
                    onClick={() => showSection('content')}
                  >
                    ← 返回内容管理
                  </Button>
                  <p className="eyebrow">
                    {current.status === 'PUBLISHED' ? '已发布' : '草稿'} · {typeNames[current.type]}
                  </p>
                </div>
                <h1 title={title}>{current.type === 'ARTICLE' ? title || '写文章' : '写帖子'}</h1>
                <ul className="editor-state" aria-label="草稿状态">
                  <li className={dirty ? 'state-unsaved' : 'state-saved'}>
                    {saving.current ? '正在保存工作稿…' : dirty ? '尚未保存' : '工作稿已保存'}
                  </li>
                  <li>
                    {current.status !== 'PUBLISHED'
                      ? '尚未公开'
                      : current.hasUnpublishedChanges
                        ? '公开内容有未发布修改'
                        : '公开内容已是最新'}
                  </li>
                </ul>
                {notice && !publication.opened && (
                  <p className="notice editor-notice" role="status">
                    {notice}
                  </p>
                )}
              </div>
              <div className="actions">
                <MoreMenu>
                  {current.type === 'ARTICLE' && (
                    <Button
                      variant="unstyled"
                      className="menu-item"
                      role="menuitem"
                      aria-expanded={assistantOpen}
                      aria-controls="writing-conversation"
                      disabled={agentBusy || agentLocked}
                      onClick={() => setAssistantOpen((v) => !v)}
                    >
                      {assistantOpen ? '收起助手' : '写作助手'}
                    </Button>
                  )}
                  <ContentHistory
                    article={current}
                    dirty={dirty}
                    menuItem
                    disabled={
                      busy ||
                      publication.pending ||
                      taxonomyBusy > 0 ||
                      pendingUploads > 0 ||
                      agentLocked ||
                      agentBusy
                    }
                    onRestored={(article) => {
                      edit(article)
                      setEditorGeneration((value) => value + 1)
                    }}
                    onBusy={setBusy}
                    onNotice={setNotice}
                  />
                  <ExportContent
                    id={current.id}
                    version={current.version}
                    dirty={dirty}
                    menuItem
                    disabled={
                      busy ||
                      publication.pending ||
                      taxonomyBusy > 0 ||
                      pendingUploads > 0 ||
                      agentLocked ||
                      agentBusy
                    }
                    onNotice={setNotice}
                  />
                  <MoveToTrash
                    article={current}
                    menuItem
                    disabled={
                      dirty ||
                      busy ||
                      publication.opened ||
                      publication.pending ||
                      taxonomyBusy > 0 ||
                      pendingUploads > 0 ||
                      agentLocked ||
                      agentBusy
                    }
                    onBusy={setBusy}
                    onMoved={() => {
                      setCurrent(null)
                      setDirty(false)
                      setView('trash')
                      setNotice('已移到回收站，访客无法阅读。')
                    }}
                  />
                </MoreMenu>
                <Button
                  variant="secondary"
                  onClick={() =>
                    void (current.type === 'ARTICLE' ? publication.prepare(false) : save())
                  }
                  disabled={
                    busy ||
                    (current.type === 'ARTICLE' && assistantsLoading) ||
                    publication.pending ||
                    taxonomyBusy > 0 ||
                    pendingUploads > 0 ||
                    agentLocked ||
                    agentBusy
                  }
                >
                  保存工作稿
                </Button>
                <Button
                  ref={previewTrigger}
                  variant="primary"
                  className="primary"
                  onClick={() => void publish()}
                  disabled={
                    busy ||
                    (current.type === 'ARTICLE' && assistantsLoading) ||
                    publication.pending ||
                    taxonomyBusy > 0 ||
                    pendingUploads > 0 ||
                    agentLocked ||
                    agentBusy
                  }
                >
                  {current.publishedAt ? '预览发布更新' : '预览发布'}
                </Button>
                {current.status === 'PUBLISHED' && (
                  <Button
                    variant="secondary"
                    onClick={() => void unpublish()}
                    disabled={busy || publication.pending || agentLocked || agentBusy}
                  >
                    撤回
                  </Button>
                )}
              </div>
              <ThemePicker />
            </header>
            {publication.opened && (
              <PublicationDialog
                fields={publication.fields}
                phase={publication.phase}
                error={publication.error}
                slugInvalid={publication.slugInvalid}
                canLoadLatest={publication.canLoadLatest}
                onRetryConflictRead={publication.retryConflictRead}
                onReload={publication.reload}
                pending={publication.pending}
                addressLocked={!!current.publishedAt}
                confirmingDiscard={publication.confirmDiscard}
                onChange={publication.setFields}
                onClose={publication.requestClose}
                onDiscard={publication.discard}
                onKeepEditing={publication.keepEditing}
                onRetry={() => void publication.prepare(true)}
                onSubmit={() => void publication.submit()}
                article={current.type === 'ARTICLE'}
                taxonomyBusy={taxonomyBusy > 0}
              >
                {current.type === 'ARTICLE' && (
                  <EditorTaxonomy
                    article
                    category={publication.taxonomy.category}
                    categoryNames={categoryNames}
                    tags={publication.taxonomy.tags}
                    tagNames={tagNames}
                    tagInput={publication.taxonomy.tagInput}
                    busy={publication.pending || taxonomyBusy > 0 || agentLocked}
                    onCategory={publication.setCategory}
                    onCategoryCommit={publication.commitCategory}
                    onTagInput={publication.setTagInput}
                    onTagCommit={publication.commitTag}
                    onRemoveTag={publication.removeTag}
                  />
                )}
              </PublicationDialog>
            )}
            <section
              className={
                'studio-grid editor-page' +
                (current.type !== 'ARTICLE'
                  ? ' without-conversation'
                  : !assistantOpen
                    ? ' conversation-collapsed'
                    : '')
              }
            >
              <div className="editor-content-column">
                <div className="dashboard-card editor-main">
                  <div className="card-head editor-label">
                    <div>
                      <h2>正文</h2>
                    </div>
                    <span>
                      {current.type === 'ARTICLE'
                        ? '直接编辑排版后的内容 · 粘贴图片会自动上传'
                        : 'Markdown 文字内容 · 正文输入 #标签 · 不支持图片'}
                    </span>
                  </div>
                  <div className="editor-writing-area" ref={previewHost}>
                    {current.type === 'ARTICLE' ? (
                      <div className="editor-surface">
                        <Suspense fallback={<p className="upload-state">正在加载编辑器…</p>}>
                          <RichEditor
                            key={`${current.id}:${editorGeneration}`}
                            article={current}
                            editorRef={editorRef}
                            agentRef={agentRef}
                            readOnly={agentLocked || busy || publication.pending}
                            onReady={editorReady}
                            onDirty={markDirty}
                            onPending={changePending}
                            onError={setNotice}
                          />
                        </Suspense>
                      </div>
                    ) : (
                      <Textarea
                        className="markdown-editor"
                        aria-label="正文 Markdown"
                        rows={18}
                        value={body}
                        onChange={(e) => {
                          setBody(e.target.value)
                          setDirty(true)
                        }}
                        placeholder="从这里开始写…"
                      />
                    )}
                    {pendingUploads > 0 && (
                      <p className="upload-state" role="status">
                        正在上传 {pendingUploads} 张图片…
                      </p>
                    )}
                  </div>
                </div>
              </div>
              {current.type === 'ARTICLE' && (
                <div
                  id="writing-conversation"
                  className="conversation-panel"
                  inert={!assistantOpen || busy || publication.pending}
                  aria-hidden={!assistantOpen}
                >
                  <WritingAssistant
                    username={displayName}
                    userAvatar={avatarUrl}
                    key={current.id}
                    adapterRef={agentRef}
                    previewHost={previewHost}
                    title={title}
                    available={availableAssistants}
                    assistantId={
                      availableAssistants.some((v) => v.id === selectedAssistantId)
                        ? selectedAssistantId
                        : ''
                    }
                    onAssistantChange={setSelectedAssistantId}
                    onLock={setAgentLocked}
                    onBusy={setAgentBusy}
                  />
                </div>
              )}
            </section>
          </main>
        ) : (
          <ContentManagement
            onTrash={() => void showSection('trash')}
            onChanged={() => void refreshTaxonomy()}
            onDirtyChange={setManagementDirty}
            onBusyChange={setManagementBusy}
            dirty={managementDirty}
            pending={managementBusy}
            categories={categoryNames}
            tags={tagNames}
            busy={busy}
            notice={notice}
            onCreate={(type) => void create(type)}
            onOpen={(id) => void open(id, true)}
            returnTo={listOrigin}
            onReturnFocus={() => {
              setListOrigin(null)
            }}
          />
        )}
      </ViewSwap>
    </div>
  )
}
