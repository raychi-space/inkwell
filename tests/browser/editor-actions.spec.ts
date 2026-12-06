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

for (const action of ['预览发布更新', '保存工作稿']) {
  test(`metadata save conflict during ${action} preserves the generated fields and recovers without replaying writes`, async ({
    page,
  }) => {
    const { article } = await fixture(page)
    const requests: string[] = []
    let conflicted = false
    let reads = 0
    page.on('request', (req) => {
      if (req.url().includes('/api/v1/admin/') && req.method() !== 'GET')
        requests.push(req.method() + ' ' + new URL(req.url()).pathname)
    })
    await page.route('**/contents/actions', async (route) => {
      const req = route.request()
      if (req.method() === 'PUT' && !conflicted && req.postDataJSON().title === '生成标题') {
        conflicted = true
        Object.assign(article, { title: '其他窗口的标题', version: article.version + 1 })
        return route.fulfill({
          status: 409,
          json: { code: 'ARTICLE_VERSION_CONFLICT', message: '工作稿版本已变化' },
        })
      }
      if (req.method() === 'GET' && ++reads === 1)
        return route.fulfill({ status: 503, json: { code: 'UNAVAILABLE', message: '读取失败' } })
      await route.fallback()
    })
    const preview = page.getByRole('button', { name: '预览发布更新', exact: true })
    const dialog = page.getByRole('dialog')
    await page.getByRole('button', { name: action, exact: true }).click()
    if (action === '保存工作稿') {
      await expect(page.getByText('工作稿已有新版本。请打开预览核对最新工作稿。')).toBeVisible()
      await expect(dialog).toHaveCount(0)
      await preview.click()
    }
    await expect(dialog.getByRole('alert')).toContainText('读取最新工作稿失败')
    await expect(page.getByLabel('发布标题')).toHaveValue('生成标题')
    await expect(dialog.getByRole('textbox', { name: '摘要', exact: true })).toHaveValue('生成摘要')
    await expect(dialog.getByRole('button', { name: '确认发布', exact: true })).toBeDisabled()
    await expect(dialog.getByRole('button', { name: '重新生成' })).toHaveCount(0)
    expect(requests).toEqual([
      'PUT /api/v1/admin/contents/actions',
      'POST /api/v1/admin/ai/turns',
      'PUT /api/v1/admin/contents/actions',
    ])
    const writes = [...requests]
    const retry = dialog.getByRole('button', { name: '重试读取最新工作稿' })
    await dialog.getByRole('button', { name: '取消', exact: true }).click()
    await preview.click()
    await expect(page.getByLabel('发布标题')).toHaveValue('生成标题')
    await retry.click()
    const load = dialog.getByRole('button', { name: '载入最新工作稿' })
    await expect(load).toBeVisible()
    expect(reads).toBe(2)
    expect(requests).toEqual(writes)

    if (action === '预览发布更新') {
      await load.click()
      await expect(page.getByRole('heading', { name: '其他窗口的标题', exact: true })).toBeVisible()
      expect(requests).toEqual(writes)
    } else {
      // Leaving the editor and opening the same row reads a new editing session.
      await dialog.getByRole('button', { name: '取消', exact: true }).click()
      await page.getByRole('button', { name: '← 返回内容管理', exact: true }).click()
      Object.assign(article, { title: '稍后保存的新版本', version: article.version + 1 })
      const freshVersion = article.version
      await page.locator('.content-row').first().click()
      await expect(
        page.getByRole('heading', { name: '稍后保存的新版本', exact: true }),
      ).toBeVisible()
      await page.locator('.editable-prose').first().click()
      await page.keyboard.insertText('新会话正文')
      const firstPut = page.waitForRequest(
        (req) => req.method() === 'PUT' && req.url().endsWith('/contents/actions'),
      )
      await page.getByRole('button', { name: '保存工作稿', exact: true }).click()
      const input = (await firstPut).postDataJSON()
      expect(input.version).toBe(freshVersion)
      expect(input.bodyMarkdown).toContain('新会话正文')
      await expect(page.getByText(/工作稿和发布信息已保存/)).toBeVisible()
      await expect(dialog).toHaveCount(0)
    }
  })
}

test('an initial draft conflict preserves unsaved text and retries only the failed version read', async ({
  page,
}) => {
  const { article } = await fixture(page)
  const editor = page.locator('.editable-prose').first()
  await editor.click()
  await page.keyboard.insertText('本地尚未保存的正文')
  const sequence: string[] = []
  await page.route('**/contents/actions', async (route) => {
    const method = route.request().method()
    sequence.push(method)
    if (method === 'PUT') {
      Object.assign(article, {
        title: '另一窗口的工作稿',
        bodyMarkdown: '# 另一窗口的工作稿\n\n来自新版本的正文。',
        version: article.version + 1,
        updatedAt: '2026-12-05T09:00:00Z',
      })
      return route.fulfill({
        status: 409,
        json: { code: 'ARTICLE_VERSION_CONFLICT', message: '版本冲突' },
      })
    }
    if (sequence.length === 2)
      return route.fulfill({ status: 503, json: { code: 'UNAVAILABLE', message: '读取失败' } })
    return route.fallback()
  })
  const preview = page.getByRole('button', { name: '预览发布更新', exact: true })
  await preview.click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('alert')).toContainText('读取最新工作稿失败')
  const retry = dialog.getByRole('button', { name: '重试读取最新工作稿' })
  await expect(retry).toBeFocused()
  await expect(dialog.getByRole('button', { name: '重试保存' })).toHaveCount(0)
  await expect(dialog.getByRole('button', { name: '确认发布' })).toBeDisabled()
  expect(sequence).toEqual(['PUT', 'GET'])
  await dialog.getByRole('button', { name: '取消', exact: true }).click()
  await expect(editor).toContainText('本地尚未保存的正文')
  await preview.click()
  await retry.click()
  const load = dialog.getByRole('button', { name: '载入最新工作稿' })
  await expect(load).toBeFocused()
  await expect(editor).toContainText('本地尚未保存的正文')
  await load.click()
  await expect(editor).toContainText('来自新版本的正文。')
  await expect(editor).not.toContainText('本地尚未保存的正文')
  expect(sequence).toEqual(['PUT', 'GET', 'GET'])
})

test('an initial version change from summary generation preserves that summary on retry', async ({
  page,
}) => {
  const { article } = await fixture(page)
  const editor = page.locator('.editable-prose').first()
  await editor.click()
  await page.keyboard.insertText('保留这一段正文')
  const version = article.version
  const sequence: string[] = []
  await page.route('**/contents/actions', async (route) => {
    const req = route.request()
    sequence.push(req.method())
    if (sequence.length === 1) {
      Object.assign(article, { summary: '由后台生成的摘要', version: version + 1 })
      return route.fulfill({
        status: 409,
        json: { code: 'ARTICLE_VERSION_CONFLICT', message: '版本冲突' },
      })
    }
    if (sequence.length === 3) {
      const input = req.postDataJSON()
      expect(input.version).toBe(version + 1)
      expect(input.summary).toBe('由后台生成的摘要')
      expect(input.bodyMarkdown).toContain('保留这一段正文')
    }
    return route.fallback()
  })
  await page.getByRole('button', { name: '保存工作稿', exact: true }).click()
  await expect(page.getByText(/工作稿和发布信息已保存/)).toBeVisible()
  expect(sequence).toEqual(['PUT', 'GET', 'PUT', 'PUT'])
  await expect(page.getByRole('dialog')).toHaveCount(0)
})
