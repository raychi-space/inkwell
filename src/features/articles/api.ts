import { readApi } from '../../shared/api/readApi'
import { api, apiResponse } from '../../shared/api/client'
import type {
  Article,
  Page,
  Uploaded,
  ContentRevision,
  ContentRevisionSummary,
  TrashItem,
  TrashPreview,
} from './types'

type ArticleInput = Pick<
  Article,
  'version' | 'title' | 'slug' | 'summary' | 'bodyMarkdown' | 'tags' | 'coverUrl' | 'category'
> & { publicationMetadata?: boolean }

export type AdminFilters = {
  status?: string
  type?: string
  category?: string
  tag?: string
  sort?: string
}
export async function listArticles(
  page = 1,
  filters: AdminFilters = {},
  options: { pageSize?: number; signal?: AbortSignal; force?: boolean } = {},
): Promise<Page<Article>> {
  const params = new URLSearchParams({
    page: String(page),
    pageSize: String(options.pageSize ?? 50),
  })
  for (const [key, value] of Object.entries(filters)) if (value) params.set(key, value)
  return readApi(`/api/v1/admin/contents?${params}`, {
    signal: options.signal,
    force: options.force,
  })
}

export async function getArticle(id: string): Promise<Article> {
  return api(`/api/v1/admin/contents/${id}`)
}

export async function createArticle(type: Article['type']): Promise<Article> {
  return api(`/api/v1/admin/contents?type=${type}`, { method: 'POST', body: '{}' })
}

export async function saveArticle(id: string, input: ArticleInput): Promise<Article> {
  return api(`/api/v1/admin/contents/${id}`, { method: 'PUT', body: JSON.stringify(input) })
}

export async function publishArticle(
  id: string,
  expectedVersion: number,
  assistantId?: string,
  metadataReviewed = false,
): Promise<Article> {
  return api(`/api/v1/admin/contents/${id}/publish`, {
    method: 'POST',
    body: JSON.stringify({
      expectedVersion,
      metadataReviewed,
      ...(assistantId ? { assistantId } : {}),
    }),
  })
}

export async function unpublishArticle(id: string, expectedVersion: number): Promise<Article> {
  return api(`/api/v1/admin/contents/${id}/unpublish`, {
    method: 'POST',
    body: JSON.stringify({ expectedVersion }),
  })
}

export async function upload(articleId: string, file: File): Promise<Uploaded> {
  const body = new FormData()
  body.append('file', file)
  return api<Uploaded>(`/api/v1/admin/articles/${articleId}/assets`, { method: 'POST', body })
}

export async function exportContent(
  id: string,
  version: number,
  signal: AbortSignal,
): Promise<Blob> {
  const response = await apiResponse(
    `/api/v1/admin/contents/${encodeURIComponent(id)}/export?expectedVersion=${version}`,
    { signal },
  )
  return response.blob()
}

export function contentRevisions(
  id: string,
  page: number,
  signal: AbortSignal,
): Promise<Page<ContentRevisionSummary>> {
  return readApi(
    `/api/v1/admin/contents/${encodeURIComponent(id)}/revisions?page=${page}&pageSize=20`,
    { signal },
  )
}
export function contentRevision(
  id: string,
  revisionId: string,
  signal: AbortSignal,
): Promise<ContentRevision> {
  return api(
    `/api/v1/admin/contents/${encodeURIComponent(id)}/revisions/${encodeURIComponent(revisionId)}`,
    { signal },
  )
}
export function restoreContentRevision(
  id: string,
  revisionId: string,
  expectedVersion: number,
  signal: AbortSignal,
): Promise<Article> {
  return api(
    `/api/v1/admin/contents/${encodeURIComponent(id)}/revisions/${encodeURIComponent(revisionId)}/restore`,
    { method: 'POST', body: JSON.stringify({ expectedVersion }), signal },
  )
}

export function listTrashedContent(page: number, signal: AbortSignal): Promise<Page<TrashItem>> {
  return readApi(`/api/v1/admin/trash?page=${page}&pageSize=20`, { signal })
}
export function getTrashPreview(id: string, signal: AbortSignal): Promise<TrashPreview> {
  return api(`/api/v1/admin/trash/${encodeURIComponent(id)}`, { signal })
}

export function moveContentToTrash(
  id: string,
  expectedVersion: number,
  signal: AbortSignal,
): Promise<TrashItem> {
  return api(`/api/v1/admin/contents/${encodeURIComponent(id)}/trash`, {
    method: 'POST',
    body: JSON.stringify({ expectedVersion }),
    signal,
  })
}
export function recoverTrashedContent(
  id: string,
  expectedVersion: number,
  signal: AbortSignal,
): Promise<Article> {
  return api(`/api/v1/admin/trash/${encodeURIComponent(id)}/restore`, {
    method: 'POST',
    body: JSON.stringify({ expectedVersion }),
    signal,
  })
}
export function purgeTrashedContent(
  id: string,
  expectedVersion: number,
  signal: AbortSignal,
): Promise<void> {
  return api(`/api/v1/admin/trash/${encodeURIComponent(id)}?expectedVersion=${expectedVersion}`, {
    method: 'DELETE',
    signal,
  })
}
