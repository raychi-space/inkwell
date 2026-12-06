import { useEffect, useRef, useState } from 'react'
import { saveArticle, publishArticle, getArticle, type Article } from '../features/articles'
import { createTurn, getTurn } from '../features/ai/api'
import { ApiError } from '../shared/api/client'
import { errorMessage } from '../shared/lib/errors'

// The draft save already tried to read the version that rejected its write.
export class DraftSaveConflict extends Error {
  constructor(
    message: string,
    readonly latest?: Article,
  ) {
    super(message)
  }
}

export type PublicationFields = { title: string; summary: string; slug: string }
/** Preview-only taxonomy; nothing here reaches the server before the final submit. */
export type PublicationTaxonomy = { category: string; tags: string[]; tagInput: string }
type Snapshot = { fields: PublicationFields; taxonomy: PublicationTaxonomy }
type Phase =
  | 'saving'
  | 'generating'
  | 'ready'
  | 'failed'
  | 'save-failed'
  | 'publishing'
  | 'reading-conflict'
  | 'conflict'

/** Same rule the server applies when a new tag name is published. */
export function tagNameError(name: string): string | null {
  return name.length > 40 || /[\u0000-\u001f\u007f-\u009f]/.test(name)
    ? '标签不能超过 40 个字符或包含控制字符。'
    : null
}

function snapshotOf(article: Article, fields?: PublicationFields): Snapshot {
  return {
    fields: fields ?? { title: article.title, summary: article.summary, slug: article.slug },
    taxonomy: { category: article.category ?? '未分类', tags: article.tags, tagInput: '' },
  }
}

export function usePublicationFlow({
  current,
  dirty,
  assistantId,
  saveDraft,
  resolveTaxonomy,
  onStored,
  onPublished,
  onReload,
  onNotice,
}: {
  current: Article | null
  dirty: boolean
  assistantId: string
  saveDraft: () => Promise<Article | null>
  resolveTaxonomy: (
    taxonomy: PublicationTaxonomy,
  ) => Promise<{ category: string | null; tags: string[] }>
  onStored: (article: Article) => void
  onReload: (article: Article) => void
  onPublished: (article: Article) => void
  onNotice: (message: string) => void
}) {
  const empty: Snapshot = {
    fields: { title: '', summary: '', slug: '' },
    taxonomy: { category: '未分类', tags: [], tagInput: '' },
  }
  const [opened, setOpened] = useState(false)
  const [phase, setPhase] = useState<Phase>('ready')
  const [fields, setFields] = useState<PublicationFields>(empty.fields)
  const [taxonomy, setTaxonomy] = useState<PublicationTaxonomy>(empty.taxonomy)
  const [baseline, setBaseline] = useState<Snapshot>(empty)
  const [error, setError] = useState('')
  const [slugInvalid, setSlugInvalid] = useState(false)
  const [confirmDiscard, setConfirmDiscard] = useState(false)
  const active = useRef(false)
  const prepared = useRef<Article | null>(null)
  const savedDraft = useRef<Article | null>(null)
  const [conflict, setConflict] = useState<{ id: string; latest?: Article } | null>(null)
  const controller = useRef<AbortController | null>(null)
  useEffect(() => () => controller.current?.abort(), [])
  const pending =
    phase === 'saving' ||
    phase === 'generating' ||
    phase === 'publishing' ||
    phase === 'reading-conflict'
  // Preview edits live in this session only; the saved draft stays as prepared.
  const previewDirty = JSON.stringify({ fields, taxonomy }) !== JSON.stringify(baseline)

  function apply(snapshot: Snapshot) {
    setFields(snapshot.fields)
    setTaxonomy(snapshot.taxonomy)
    setBaseline(snapshot)
  }

  async function prepare(preview: boolean) {
    if (active.current || !current) return
    if (conflict?.id === current.id) {
      // Closing the preview does not make the editor's old version current again.
      apply(baseline)
      setOpened(true)
      return
    }
    active.current = true
    setError('')
    setConfirmDiscard(false)
    setConflict(null)
    setSlugInvalid(false)
    setOpened(preview)
    setPhase('saving')
    apply(snapshotOf(current))
    let workingCopySaved = false
    let generating = false
    try {
      if (
        !dirty &&
        prepared.current?.id === current.id &&
        prepared.current.version === current.version
      ) {
        apply(snapshotOf(prepared.current))
        setPhase('ready')
        return
      }
      prepared.current = null
      const previous = savedDraft.current
      const saved =
        !dirty && previous?.id === current.id && previous.version === current.version
          ? previous
          : await saveDraft()
      if (!saved) throw new Error('工作稿保存失败，请关闭预览并检查编辑区提示。')
      workingCopySaved = true
      savedDraft.current = saved
      apply(snapshotOf(saved))
      if (saved.type !== 'ARTICLE') {
        prepared.current = saved
        setPhase('ready')
        return
      }
      if (!assistantId) throw new Error('工作稿已保存。请先选择已启用的写作助手，再生成发布信息。')
      generating = true
      setPhase('generating')
      onNotice('工作稿已保存，正在生成标题、摘要和地址别名…')
      const abort = new AbortController()
      controller.current = abort
      const timeout = window.setTimeout(() => abort.abort(), 180_000)
      try {
        let turn = await createTurn(
          {
            requestId: crypto.randomUUID(),
            assistantId,
            mode: 'metadata',
            message:
              '根据正文生成发布标题和摘要。将标题翻译为英文，用于生成地址别名。保留原文含义，不添加事实。',
            history: [],
            context: { title: saved.title.slice(0, 200), documentMarkdown: saved.bodyMarkdown },
          },
          abort.signal,
        )
        while (turn.status === 'pending' || turn.status === 'running') {
          await new Promise((resolve) => window.setTimeout(resolve, 1000))
          if (abort.signal.aborted) throw new Error('生成已取消或超时，工作稿已保留，请重试。')
          turn = await getTurn(turn.turnId, abort.signal)
        }
        const proposal = turn.result?.proposal
        if (turn.status !== 'succeeded' || proposal?.kind !== 'metadata')
          throw new Error(turn.error?.message || '模型未返回完整的发布信息，请重试。')
        const metadata = {
          title: proposal.title,
          summary: proposal.summary,
          slug: saved.publishedAt ? saved.slug : proposal.slug,
        }
        apply({ ...snapshotOf(saved), fields: metadata })
        let stored: Article
        try {
          stored = await saveArticle(saved.id, { ...saved, ...metadata, publicationMetadata: true })
        } catch (cause) {
          if (!(cause instanceof ApiError) || cause.code !== 'SLUG_CONFLICT' || saved.publishedAt)
            throw cause
          metadata.slug =
            metadata.slug.slice(0, 100).replace(/-+$/, '') + '-' + saved.id.slice(0, 8)
          stored = await saveArticle(saved.id, { ...saved, ...metadata, publicationMetadata: true })
        }
        onStored(stored)
        prepared.current = stored
        apply(snapshotOf(stored, metadata))
        setPhase('ready')
        onNotice('工作稿和发布信息已保存。点击预览发布可检查并修改，确认后才会公开。')
      } finally {
        window.clearTimeout(timeout)
        controller.current = null
      }
    } catch (cause) {
      if (
        cause instanceof DraftSaveConflict ||
        (cause instanceof ApiError && cause.code === 'ARTICLE_VERSION_CONFLICT')
      ) {
        onNotice('工作稿已有新版本。请打开预览核对最新工作稿。')
        if (cause instanceof DraftSaveConflict)
          showConflict(current.id, cause.latest, cause.latest ? '' : cause.message)
        else await readConflictingDraft(current.id)
        return
      }
      const message = generating
        ? '工作稿已保存，发布信息生成失败。' + errorMessage(cause)
        : errorMessage(cause)
      setError(message)
      onNotice(message)
      setPhase(workingCopySaved ? 'failed' : 'save-failed')
    } finally {
      active.current = false
    }
  }

  function showConflict(id: string, latest?: Article, readError = '') {
    setConflict({ id, latest })
    setError(readError)
    setPhase('conflict')
  }

  async function readConflictingDraft(id: string) {
    setConflict({ id })
    setPhase('reading-conflict')
    setError('')
    try {
      showConflict(id, await getArticle(id))
    } catch (cause) {
      showConflict(id, undefined, '读取最新工作稿失败。' + errorMessage(cause))
    }
  }

  async function retryConflictRead() {
    if (active.current || !conflict || conflict.latest) return
    active.current = true
    try {
      await readConflictingDraft(conflict.id)
    } finally {
      active.current = false
    }
  }

  async function submit() {
    const article = prepared.current
    if (active.current || phase !== 'ready' || conflict || !article) return
    active.current = true
    setPhase('publishing')
    setError('')
    try {
      const names = await resolveTaxonomy(taxonomy)
      const metadata = article.type === 'POST' ? { ...fields, title: '', summary: '' } : fields
      const changed =
        article.title !== metadata.title ||
        article.summary !== metadata.summary ||
        article.slug !== metadata.slug ||
        article.category !== names.category ||
        JSON.stringify(article.tags) !== JSON.stringify(names.tags)
      const stored = changed
        ? await saveArticle(article.id, {
            ...article,
            ...metadata,
            ...names,
            publicationMetadata: true,
          })
        : article
      prepared.current = stored
      onStored(stored)
      apply(snapshotOf(stored))
      const published = await publishArticle(stored.id, stored.version, undefined, true)
      prepared.current = published
      onPublished(published)
      setConfirmDiscard(false)
      setOpened(false)
      setPhase('ready')
    } catch (cause) {
      if (cause instanceof ApiError && cause.code === 'ARTICLE_VERSION_CONFLICT') {
        await readConflictingDraft(article.id)
      } else {
        setSlugInvalid(cause instanceof ApiError && cause.code === 'SLUG_CONFLICT')
        setError(errorMessage(cause))
        setPhase('ready')
      }
    } finally {
      active.current = false
    }
  }

  function setCategory(value: string) {
    setTaxonomy((state) => ({ ...state, category: value }))
  }
  function setTagInput(value: string) {
    setTaxonomy((state) => ({ ...state, tagInput: value }))
  }
  async function commitCategory(value: string) {
    const name = value.trim()
    if (name) setCategory(name)
  }
  async function commitTag(value: string) {
    const name = value.trim()
    if (!name) return
    const problem = tagNameError(name)
    if (problem) {
      setError(problem)
      return
    }
    setError('')
    setTaxonomy((state) => ({
      ...state,
      tags: [...new Set([...state.tags, name])],
      tagInput: '',
    }))
  }
  function removeTag(value: string) {
    setTaxonomy((state) => ({ ...state, tags: state.tags.filter((tag) => tag !== value) }))
  }

  return {
    opened,
    phase,
    fields,
    taxonomy,
    error,
    pending,
    dirty: opened && previewDirty,
    canLoadLatest: Boolean(conflict?.latest),
    retryConflictRead,
    reload: () => {
      if (conflict?.latest) onReload(conflict.latest)
    },
    // A freshly opened or restored editor has its own authoritative draft.
    clearEditorConflict: () => {
      if (!conflict) return
      prepared.current = null
      savedDraft.current = null
      setConflict(null)
      setPhase('ready')
      setOpened(false)
    },
    confirmDiscard,
    slugInvalid,
    setFields: (next: PublicationFields) => {
      if (slugInvalid && next.slug !== fields.slug) {
        setSlugInvalid(false)
        setError('')
      }
      setFields(next)
    },
    setCategory,
    setTagInput,
    commitCategory,
    commitTag,
    removeTag,
    prepare,
    submit,
    /** Closing a preview with session-local edits needs an explicit discard. */
    requestClose: () => {
      if (active.current) return
      if (previewDirty) setConfirmDiscard(true)
      else setOpened(false)
    },
    discard: () => {
      setConfirmDiscard(false)
      setOpened(false)
    },
    keepEditing: () => setConfirmDiscard(false),
  }
}
