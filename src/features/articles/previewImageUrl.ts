/** Resolve stored Markdown image paths when rendering with the administrator session. */
export function previewImageUrl(source: string) {
  return source.replace(/^\/api\/v1\/public\/assets\//, '/api/v1/admin/assets/')
}
