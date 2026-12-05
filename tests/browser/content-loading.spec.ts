import { installOverviewFixture, waitForOverview } from './overview-fixture'
import { test, expect } from '@playwright/test'

test('filter refresh retains content and statistics until success, discards stale responses and preserves rows on error', async ({ page }) => {
  let failQuery = true
  let filteredOut = false
  let release: (() => void) | undefined
  const article = { id: 'original', title: '原来的内容', type: 'ARTICLE', status: 'PUBLISHED', bodyMarkdown: '原正文', tags: [], category: '未分类', updatedAt: '2026-10-04T00:00:00Z' }
  await page.route('**/api/v1/**', async route => {
    const url = new URL(route.request().url()), path = url.pathname
    let body: unknown = {}
    if (path.endsWith('/auth/session')) body = { authenticated: true, username: 'fixture' }
    else if (path.endsWith('/auth/csrf')) body = { token: 'fixture', headerName: 'X-CSRF-TOKEN' }
    else if (path.endsWith('/settings')) body = { siteName: '测试站点' }
    else if (path.endsWith('/categories') || path.endsWith('/tags')) body = []
    else if (path.endsWith('/contents/ARTICLE')) body = { ...article, id: 'ARTICLE', slug: 'row', version: 1, summary: '', title: '最新文章结果' }
    else if (path.endsWith('/ai/assistants')) body = { items: [] }
    else if (path.endsWith('/contents')) {
      const type = url.searchParams.get('type')
      if (failQuery && url.searchParams.get('sort') === 'oldest') {
        await route.fulfill({ status: 503, json: { message: '暂时无法加载', code: 'UNAVAILABLE' } }); return
      }
      if (type === 'POST') await new Promise<void>(resolve => { release = resolve })
      body = filteredOut ? { items: [], total: 0, page: 1, pageSize: 50 } : { items: [{ ...article, id: type ?? 'original', title: type === 'POST' ? '较慢的帖子结果' : type === 'ARTICLE' ? '最新文章结果' : '原来的内容' }], total: 1, page: 1, pageSize: 50 }
    } else throw Error('Unexpected API ' + path)
    await route.fulfill({ json: body })
  })
  await installOverviewFixture(page)
  await page.goto('/')
  await waitForOverview(page)
  await page.getByRole('button', { name: '内容管理', exact: true }).click()
  await expect(page.getByText('原来的内容', { exact: true })).toBeVisible()
  await page.getByRole('combobox', { name: /^类型/ }).click()
  await page.getByRole('option', { name: '帖子', exact: true }).click()
  await expect(page.getByRole('status', { name: '正在加载内容' })).toBeVisible()
  await expect(page.getByText('原来的内容', { exact: true })).toBeVisible()
  await expect(page.locator('.content-list')).toHaveAttribute('aria-busy', 'true')
  await expect(page.locator('.content-list')).not.toContainText('正在加载')
  await page.getByRole('combobox', { name: /^类型/ }).click()
  await page.getByRole('option', { name: '文章', exact: true }).click()
  await expect(page.getByText('最新文章结果', { exact: true })).toBeVisible()
  release?.()
  await expect(page.getByRole('status', { name: '正在加载内容' })).toHaveCount(0)
  await page.getByRole('combobox', { name: /^排序/ }).click()
  await page.getByRole('option', { name: '最早更新', exact: true }).click()
  await expect(page.getByText('暂时无法加载', { exact: true })).toBeVisible()
  await expect(page.getByText('最新文章结果', { exact: true })).toBeVisible()
  await expect(page.getByText('较慢的帖子结果', { exact: true })).toHaveCount(0)
  await expect(page.getByRole('alert')).toContainText('仍显示上次结果：文章 · 全部状态 · 最近更新，第 1 页')
  failQuery = false
  await page.getByRole('button', { name: '重试', exact: true }).click()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(page.getByRole('combobox', { name: /^排序/ })).toContainText('最早更新')
  const row = page.getByRole('button', { name: /最新文章结果/ })
  await row.click()
  await page.getByRole('button', { name: '← 返回内容管理', exact: true }).click()
  await expect(row).toBeFocused()
  await row.click()
  await expect(page.getByRole('button', { name: '← 返回内容管理' })).toBeVisible()
  // Simulate a changed list on the next read, e.g. a draft published in another tab.
  filteredOut = true
  await page.evaluate(async () => {
    const cache = await import(/* @vite-ignore */ '/src/shared/api/sessionCache.ts')
    cache.invalidateReadCache()
  })
  await page.getByRole('button', { name: '← 返回内容管理' }).click()
  await expect(page.getByText('没有符合条件的内容', { exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: '0 篇文章' })).toBeFocused()
})

test('returning to a removed last page reloads the real last page once', async ({ page }) => {
  const requests: number[] = []
  let trimmed = false
  await page.route('**/api/v1/**', async route => {
    const url = new URL(route.request().url())
    const path = url.pathname
    if (path.endsWith('/auth/session')) return route.fulfill({ json: { authenticated: true, username: 'fixture' } })
    if (path.endsWith('/settings')) return route.fulfill({ json: { siteName: '测试站点' } })
    if (path.endsWith('/categories') || path.endsWith('/tags')) return route.fulfill({ json: [] })
    if (!path.endsWith('/contents')) throw new Error('Unexpected API ' + path)
    const number = Number(url.searchParams.get('page'))
    requests.push(number)
    if (number === 2) trimmed = true
    const item = { id: 'remaining', type: 'ARTICLE', title: '保留的文章', bodyMarkdown: '', tags: [], status: 'DRAFT', updatedAt: '2026-12-05T00:00:00Z' }
    return route.fulfill({json: { items: number === 1 ? [item] : [], page: number, pageSize: 50, total: trimmed ? 1 : 51 }})
  })
  await installOverviewFixture(page)
  await page.goto('/')
  await waitForOverview(page)
  await page.getByRole('button', {name:'内容管理',exact:true}).click()
  await page.getByRole('button', {name:'下一页',exact:true}).click()
  const pager = page.getByRole('navigation', {name:'管理内容分页'})
  await expect(pager).toContainText('1 / 1 页')
  await expect(page.getByRole('heading', {name:'1 条内容'})).toBeVisible()
  await expect(pager.getByRole('button', {name:'下一页'})).toBeDisabled()
  expect(requests).toEqual([1, 2, 1])
})
