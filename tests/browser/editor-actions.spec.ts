import { installOverviewFixture, waitForOverview } from './overview-fixture'
import { expect, test, type Page } from '@playwright/test'

async function fixture(page: Page) {
  const article = {
    id: 'actions',
    type: 'ARTICLE',
    status: 'PUBLISHED',
    version: 3,
    title: '操作测试',
    slug: 'actions-test',
    summary: '已发布摘要',
    bodyMarkdown: '# 操作测试\n\n正文。',
    tags: ['已有标签'],
    category: '未分类',
    coverUrl: null,
    publishedAt: '2026-11-01T00:00:00Z',
    createdAt: '2026-11-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
    publicUpdatedAt: '2026-11-01T00:00:00Z',
    hasUnpublishedChanges: true,
  }
  const writes: string[] = []
  await page.route('**/api/v1/**', async (route) => {
    const request = route.request(),
      path = new URL(request.url()).pathname
    if (request.method() !== 'GET') writes.push(request.method() + ' ' + path)
    let body: unknown = {}
    if (path.endsWith('/auth/session')) body = { authenticated: true, username: 'fixture' }
    else if (path.endsWith('/auth/csrf')) body = { token: 'fixture', headerName: 'X-CSRF-TOKEN' }
    else if (path.endsWith('/settings')) body = { siteName: '操作测试' }
    else if (path.endsWith('/categories')) body = [{ name: '未分类' }]
    else if (path.endsWith('/tags')) body = [{ name: '已有标签' }]
    else if (path.endsWith('/ai/assistants'))
      body = { items: [{ id: 'assistant', enabled: true, name: '测试助手' }] }
    else if (path.endsWith('/ai/turns'))
      body = {
        turnId: 'turn',
        status: 'succeeded',
        result: {
          proposal: {
            kind: 'metadata',
            title: '生成标题',
            summary: '生成摘要',
            slug: 'generated-slug',
          },
        },
      }
    else if (path.endsWith('/contents/actions/revisions'))
      body = { items: [], total: 0, page: 1, pageSize: 20 }
    else if (path.endsWith('/contents/actions/export'))
      return route.fulfill({ status: 200, contentType: 'application/zip', body: 'zip' })
    else if (path.endsWith('/contents/actions/publish')) {
      Object.assign(article, { publishedAt: '2026-12-02T00:00:00Z', hasUnpublishedChanges: false })
      body = article
    } else if (path.endsWith('/contents/actions')) {
      if (request.method() === 'PUT')
        Object.assign(article, request.postDataJSON(), { version: article.version + 1 })
      body = article
    } else if (path.endsWith('/contents'))
      body = { items: [article], total: 1, page: 1, pageSize: 50 }
    else throw Error('Unexpected API ' + request.method() + ' ' + path)
    await route.fulfill({ json: body })
  })
  await installOverviewFixture(page)
  await page.goto('/')
  await waitForOverview(page)
  await page.getByRole('button', { name: '内容管理', exact: true }).click()
  await page.getByRole('main').getByText('操作测试', { exact: true }).click()
  await expect(page.getByRole('button', { name: '← 返回内容管理', exact: true })).toBeVisible()
  return { article, writes }
}

test('secondary actions stay in an accessible 更多操作 menu with guards and dialogs intact', async ({
  page,
}) => {
  await fixture(page)
  const trigger = page.getByRole('button', { name: '更多操作', exact: true })
  const menu = page.getByRole('menu', { name: '更多操作' })
  await expect(menu).toBeHidden()
  await expect(trigger).toHaveAttribute('aria-expanded', 'false')
  await trigger.click()
  await expect(menu).toBeVisible()
  await expect(trigger).toHaveAttribute('aria-expanded', 'true')
  for (const name of ['收起助手', '历史版本', '导出已保存内容', '移到回收站'])
    await expect(menu.getByRole('menuitem', { name, exact: true })).toBeVisible()
  await expect(menu.getByRole('menuitem', { name: '收起助手', exact: true })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(menu).toBeHidden()
  await expect(trigger).toBeFocused()

  // Unsaved edits keep the destructive and export guards in place.
  await page.locator('.editable-prose').first().click()
  await page.keyboard.insertText('新增内容')
  await trigger.click()
  await expect(menu.getByRole('menuitem', { name: '移到回收站', exact: true })).toBeDisabled()
  await expect(menu.getByRole('menuitem', { name: '导出已保存内容', exact: true })).toBeDisabled()

  // Existing dialogs still open from the menu, and the menu closes behind them.
  await menu.getByRole('menuitem', { name: '历史版本', exact: true }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await expect(menu).toBeHidden()
  await page.getByRole('button', { name: '关闭历史', exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('draft state sits beside the title and a dirty preview needs an explicit discard', async ({
  page,
}) => {
  const { article, writes } = await fixture(page)
  const state = page.getByRole('list', { name: '草稿状态' })
  await expect(state).toContainText('工作稿已保存')
  await expect(state).toContainText('公开内容有未发布修改')
  await page.locator('.editable-prose').first().click()
  await page.keyboard.insertText('新增内容')
  await expect(state).toContainText('尚未保存')

  await page.getByRole('button', { name: '保存工作稿', exact: true }).click()
  await expect(
    page.getByText('工作稿和发布信息已保存。点击预览发布可检查并修改，确认后才会公开。'),
  ).toBeVisible()
  await expect(state).toContainText('工作稿已保存')

  const trigger = page.getByRole('button', { name: '预览发布更新', exact: true })
  await trigger.click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await expect(page.getByLabel('地址别名')).toHaveAttribute('readonly', '')
  await page.getByLabel('发布标题').fill('预览中的临时标题')
  // Leaving the page with session-local preview edits stays protected.
  expect(
    await page.evaluate(() => {
      const event = new Event('beforeunload', { cancelable: true })
      window.dispatchEvent(event)
      return event.defaultPrevented
    }),
  ).toBe(true)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toBeVisible()
  await expect(page.getByRole('button', { name: '放弃修改', exact: true })).toBeVisible()
  await page.getByRole('button', { name: '放弃修改', exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(trigger).toBeFocused()
  expect(writes.filter((write) => write.includes('/publish'))).toEqual([])
  expect(article.title).toBe('生成标题')

  // The saved draft is untouched, so a clean preview closes without a prompt.
  await trigger.click()
  await expect(page.getByLabel('发布标题')).toHaveValue('生成标题')
  await page.getByRole('button', { name: '取消', exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(
    await page.evaluate(() => {
      const event = new Event('beforeunload', { cancelable: true })
      window.dispatchEvent(event)
      return event.defaultPrevented
    }),
  ).toBe(false)
})

test('editor actions keep 44px touch targets on a narrow viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 })
  await fixture(page)
  for (const name of ['更多操作', '保存工作稿', '预览发布更新', '撤回']) {
    const box = await page.getByRole('button', { name, exact: true }).boundingBox()
    expect(box!.height, name).toBeGreaterThanOrEqual(44)
  }
  await page.getByRole('button', { name: '更多操作', exact: true }).click()
  const item = await page.getByRole('menuitem', { name: '历史版本', exact: true }).boundingBox()
  expect(item!.height).toBeGreaterThanOrEqual(44)
})

test('a failed publication retries only the public snapshot and reloads conflicting drafts explicitly', async ({
  page,
}) => {
  const { article } = await fixture(page)
  const preview = page.getByRole('button', { name: '预览发布更新', exact: true })
  await preview.click()
  const title = page.getByLabel('发布标题')
  const confirm = page.getByRole('button', { name: '确认发布', exact: true })
  await expect(confirm).toBeEnabled()
  await title.fill('待核对的标题')
  let saves = 0
  let publishes = 0
  let reads = 0
  const mutations: string[] = []
  page.on('request', (req) => {
    if (req.url().includes('/api/v1/admin/') && req.method() !== 'GET')
      mutations.push(req.method() + ' ' + new URL(req.url()).pathname)
    if (req.method() === 'PUT' && req.url().endsWith('/contents/actions')) saves++
  })
  await page.route('**/contents/actions', async (route) => {
    if (route.request().method() !== 'GET') return route.fallback()
    reads++
    if (reads === 1)
      return route.fulfill({ status: 503, json: { code: 'UNAVAILABLE', message: '暂时不可用' } })
    return route.fulfill({ json: article })
  })
  await page.route('**/contents/actions/publish', async (route) => {
    publishes++
    if (publishes === 1) {
      await new Promise((resolve) => setTimeout(resolve, 160))
      return route.fulfill({ status: 503, json: { code: 'UNAVAILABLE', message: '暂时无法发布' } })
    }
    Object.assign(article, { title: '其他窗口保存的标题', version: article.version + 1 })
    return route.fulfill({
      status: 409,
      json: { code: 'ARTICLE_VERSION_CONFLICT', message: '工作稿版本已变化' },
    })
  })
  await confirm.dblclick({ delay: 12 })
  await expect(page.getByRole('alert')).toContainText('暂时无法发布')
  expect(saves).toBe(1)
  expect(publishes).toBe(1)
  await confirm.click()
  await expect(page.getByRole('alert')).toContainText('读取最新工作稿失败')
  await expect(title).toHaveValue('待核对的标题')
  await expect(confirm).toBeDisabled()
  expect(saves).toBe(1)
  expect(publishes).toBe(2)
  expect(reads).toBe(1)
  const originalMutations = [...mutations]
  const retry = page.getByRole('button', { name: '重试读取最新工作稿' })
  await expect(retry).toBeFocused()
  await page
    .getByRole('dialog')
    .locator('form')
    .evaluate((form: HTMLFormElement) => form.requestSubmit())
  await page.getByRole('button', { name: '取消', exact: true }).click()
  await preview.click()
  await expect(confirm).toBeDisabled()
  expect(reads).toBe(1)
  await retry.click()
  const load = page.getByRole('button', { name: '载入最新工作稿', exact: true })
  await expect(load).toBeFocused()
  await expect(confirm).toBeDisabled()
  await expect(title).toHaveValue('待核对的标题')
  expect(reads).toBe(2)
  expect(mutations).toEqual(originalMutations)
  await load.click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('heading', { name: '其他窗口保存的标题', exact: true })).toBeVisible()
  expect(reads).toBe(2)
  expect(mutations).toEqual(originalMutations)
})
