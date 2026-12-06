import { readApi } from '../../shared/api/readApi'

export type ReadingIntegration = {
  mode: 'aihot'
  configured: boolean
  connected: boolean
  checkedAt: string | null
  lastSuccessAt: string | null
  updatedAt: string | null
  managementConfigured?: boolean
}
export const readingIntegration = (signal?: AbortSignal) =>
  readApi<ReadingIntegration>('/api/v1/admin/reading/integration', { signal, ttl: 30_000 })
