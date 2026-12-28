import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
const dashboard = JSON.parse(readFileSync(new URL('./fixtures/reading-dashboard.json', import.meta.url), 'utf8'))
const sources = JSON.parse(readFileSync(new URL('./fixtures/reading-sources.json', import.meta.url), 'utf8'))
const settings = { version: 0, siteName: '测试站点', intro: '', avatarUrl: null, contacts: [], accounts: [], socialAccounts: [], projectIntro: '', navigation: [], homeSections: [], homepage: { focus: '', projects: [], recentSections: [], bottomSections: [] } }
async function fixture(page: Page) {
  const reads: string[] = []
  let username = 'first', site = { ...settings }
  await page.route('**/api/v1/**', async route => {
    const request = route.request(), url = new URL(request.url()), path = url.pathname
    if (request.method() === 'GET') reads.push(url.pathname + url.search)
    let body: unknown
    if (path.endsWith('/auth/session')) body = { authenticated: true, username }
    else if (path.endsWith('/auth/csrf')) body = { token: 'fixture', headerName: 'X-CSRF-TOKEN' }
    else if (path.endsWith('/analytics/settings')) body = { enabled: true, configured: true, version: 0 }
    else if (path.endsWith('/analytics/overview')) body = { summary: { pageViews: 20, visitors: 10, todayPageViews: 3, todayVisitors: 2 }, retention: { rawDays: 30, aggregateDays: 365, timeZone: 'Asia/Shanghai', geoConfigured: true, visitorTrackingSince: '2026-11-07T00:00:00Z' }, trend: [], countries: [], provinces: [], cities: [], sources: [] }
    else if (path.endsWith('/analytics/map')) body = { coverage: null, uniqueIps: 0, unlocatedIps: 0, detailLevel: 'city', points: [] }
    else if (path.endsWith('/reading/integration')) body = { mode: 'aihot', managementConfigured: true }
    else if (path.endsWith('/aihot/dashboard')) body = dashboard
    else if (path.endsWith('/aihot/sources')) body = sources
    else if (path.endsWith('/trash')) body = { items: [], total: 0, page: 1, pageSize: 20 }
    else if (path.endsWith('/settings')) {
      if (request.method() === 'PUT') site = { ...request.postDataJSON(), version: site.version + 1 }
      body = site
    }
    else if (path.endsWith('/categories') || path.endsWith('/tags')) body = []
    else if (path.endsWith('/ai/providers')) body = { items: [{ id: 'fixture-provider', name: 'OpenAI', enabled: true, type: 'openai-compatible', baseUrl: 'https://api.openai.com/v1', models: ['fixture'], version: 0, hasApiKey: false, apiKeyMask: null }] }
    else if (path.endsWith('/ai/assistants')) body = { items: [] }
    else if (path.endsWith('/contents/one')) body = { id: 'one', version: 1, title: '写作示例', slug: 'one', summary: '', type: 'ARTICLE', status: 'DRAFT', bodyMarkdown: '# 写作示例\n\n正文与 **加粗**，还有 `代码`。\n\n```js\nconst answer = 42\n```', tags: [], category: '未分类', createdAt: '2026-11-13T00:00:00Z', updatedAt: '2026-11-13T00:00:00Z', coverUrl: null }
    else if (path.endsWith('/contents')) body = {
      items: [{ id: 'one', title: username + ' 的内容', type: 'ARTICLE', status: 'PUBLISHED', bodyMarkdown: '正文', tags: [], category: '未分类', updatedAt: '2026-11-13T00:00:00Z' }],
      total: 120, page: Number(url.searchParams.get('page')), pageSize: Number(url.searchParams.get('pageSize')),
    }
    else throw Error('Unexpected API ' + path)
    await route.fulfill({ json: body })
  })
  await page.goto('/')
  await expect(page.locator('.overview-metrics')).toContainText('120')
  return { reads, setUser: (value: string) => { username = value } }
}
async function go(page: Page, name: string) {
  await page.getByRole('button', { name, exact: true }).click()
  await expect(page.getByRole('heading', { name, exact: true })).toBeVisible()
}

async function theme(page: Page, label: string) {
  await page.getByRole('combobox', { name: /管理台主题/ }).click()
  await page.getByRole('option', { name: label, exact: true }).click()
}

for (const width of [1440, 800, 680, 600, 560, 390, 320]) {
  test(`management pages share overview insets and header spacing at ${width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 844 })
    await fixture(page)
    if (width <= 680 && await page.locator('.shell:not(.sidebar-collapsed)').count())
      await page.getByRole('button', { name: '收起侧边栏', exact: true }).click()
    const layout = () => page.locator('main.studio-page').evaluate(main => {
      const style = getComputedStyle(main)
      const header = main.querySelector<HTMLElement>('.studio-head')!
      const bounds = main.getBoundingClientRect(), heading = header.getBoundingClientRect()
      return {
        padding: style.padding,
        top: heading.top - bounds.top,
        left: heading.left - bounds.left,
        right: bounds.right - heading.right,
        gap: getComputedStyle(header).marginBottom,
      }
    })
    const overview = await layout()
    for (const name of ['访问统计', '内容管理', '个人设置', '回收站', '精选管理', '网站管理', 'Agent管理']) {
      await go(page, name)
      expect(await layout(), name).toEqual(overview)
      if (name === '精选管理') {
        const header = await page.locator('.studio-head').boundingBox()
        const tabs = await page.getByRole('tablist').boundingBox()
        expect(Math.abs(tabs!.x - header!.x)).toBeLessThan(1)
      }
      if ([1440, 390].includes(width) && ['内容管理', '精选管理', '网站管理', 'Agent管理', '个人设置', '访问统计', '回收站'].includes(name))
        await page.screenshot({ path: testInfo.outputPath(name + '.png') })
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    }
    await page.getByRole('button', { name: /，账户菜单$/ }).click()
    await page.locator('.account-popover').getByRole('button', { name: '个人设置', exact: true }).click()
      await expect(page.getByRole('heading', { name: '个人设置', exact: true })).toBeVisible()
    expect(await layout()).toEqual(overview)
  })
}

test('brand returns to overview, retains unsaved guards and collapsed expansion', async ({ page }) => {
  await fixture(page)
  await go(page, '内容管理')
  await page.getByRole('button', { name: '返回概览', exact: true }).click()
  await expect(page.getByRole('heading', { name: '概览', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: '概览', exact: true })).toHaveAttribute('aria-current', 'page')
  await go(page, '内容管理')
  await page.getByRole('button', { name: /first 的内容/ }).click()
  const editor = page.locator('.editable-prose')
  await editor.click()
  await page.keyboard.insertText('尚未保存的修改')
  await expect(page.getByText(/尚未保存/).first()).toBeVisible()
  await Promise.all([
    page.waitForEvent('dialog').then(dialog => dialog.dismiss()),
    page.getByRole('button', { name: '返回概览', exact: true }).click(),
  ])
  await expect(editor).toContainText('尚未保存的修改')
  await Promise.all([
    page.waitForEvent('dialog').then(dialog => dialog.accept()),
    page.getByRole('button', { name: '返回概览', exact: true }).click(),
  ])
  await expect(page.getByRole('heading', { name: '概览', exact: true })).toBeVisible()
  await go(page, '内容管理')
  await page.getByRole('button', { name: '收起侧边栏', exact: true }).click()
  await page.getByRole('button', { name: '展开侧边栏', exact: true }).click()
  await expect(page.locator('.shell')).not.toHaveClass(/sidebar-collapsed/)
  await expect(page.getByRole('heading', { name: '内容管理', exact: true })).toBeVisible()
})

test('warm default, dark and system preferences apply to surfaces and survive reload', async ({ page }) => {
  await fixture(page)
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'warm')
  await theme(page, '深色')
  await expect(page.locator('html')).toHaveClass(/dark-theme/)
  expect(await page.locator('.dashboard-card').first().evaluate(el => getComputedStyle(el).backgroundColor)).toBe('rgb(41, 49, 43)')
  await page.keyboard.press('Escape')
  await go(page, 'Agent管理')
  await page.getByRole('button', { name: '模型服务商', exact: true }).click()
  await expect(page.locator('.provider-logo img').first()).toBeAttached()
  expect(await page.locator('.provider-logo img').first().evaluate(el => getComputedStyle(el).filter)).toBe('invert(0.88)')
  await go(page, '概览')
  await page.screenshot({ path: 'test-results/admin-dark.png', fullPage: true })
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await theme(page, '跟随系统')
  await page.emulateMedia({ colorScheme: 'light' })
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'warm')
  await page.emulateMedia({ colorScheme: 'dark' })
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await theme(page, '暖灰')
  await page.keyboard.press('Escape')
  await page.screenshot({ path: 'test-results/admin-warm.png', fullPage: true })
})

test('switching sections reuses reads, keeps filters/pages and explicit refresh fetches anew', async ({ page }) => {
  const { reads } = await fixture(page)
  await go(page, '内容管理')
  await expect(page.getByText('first 的内容', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: '下一页', exact: true }).click()
  await expect(page.getByRole('navigation', { name: '管理内容分页' }).getByText('2 / 3 页', { exact: true })).toBeVisible()
  const contentReads = () => reads.filter(path => path.startsWith('/api/v1/admin/contents?') && path.includes('pageSize=50')).length
  const before = contentReads()
  await go(page, '概览')
  await go(page, '内容管理')
  await expect(page.getByRole('navigation', { name: '管理内容分页' }).getByText('2 / 3 页', { exact: true })).toBeVisible()
  expect(contentReads()).toBe(before) // Returning to the unified list uses its cached page.
  await page.getByRole('button', { name: '刷新', exact: true }).click()
  await expect.poll(contentReads).toBe(before + 1)
  await go(page, '网站管理')
  await expect(page.getByLabel('站名', { exact: true })).toHaveValue('测试站点')
  const settingsReads = reads.filter(path => path === '/api/v1/admin/settings').length
  await go(page, 'Agent管理')
  await expect.poll(() => reads.filter(path => path.endsWith('/ai/providers')).length).toBe(1)
  await page.getByRole('button', { name: '模型服务商', exact: true }).click()
  await expect(page.getByRole('heading', { name: '模型服务商', exact: true })).toBeVisible()
  await go(page, '网站管理')
  await expect(page.getByLabel('站名', { exact: true })).toHaveValue('测试站点')
  expect(reads.filter(path => path === '/api/v1/admin/settings')).toHaveLength(settingsReads)
  expect(reads.filter(path => path.endsWith('/ai/providers'))).toHaveLength(1)
  await page.getByLabel('站名', { exact: true }).fill('保存的新站名')
  await page.getByRole('button', { name: '保存设置', exact: true }).click()
  await expect(page.getByText('站点设置已保存，访客刷新后即可看到。')).toBeVisible()
  await go(page, '内容管理')
  await expect.poll(contentReads).toBe(before + 2)
  await go(page, '精选管理')
  await page.getByRole('tab', { name: '采集来源' }).click()
  await expect(page.locator('.reading-table')).toBeVisible()
  const count = reads.filter(path => path.includes('/aihot/sources?')).length
  await go(page, '概览')
  await go(page, '精选管理')
  await expect(page.getByRole('tab', { name: '采集来源' })).toHaveAttribute('aria-selected', 'true')
  await expect(page.locator('.reading-table')).toBeVisible()
  expect(reads.filter(path => path.includes('/aihot/sources?'))).toHaveLength(count)
  await page.getByRole('button', { name: '手动刷新', exact: true }).click()
  await expect.poll(() => reads.filter(path => path.includes('/aihot/sources?')).length).toBe(count + 1)
})

test('cookie account changes discard cached data and navigation state', async ({ page }) => {
  const { reads, setUser } = await fixture(page)
  await go(page, '内容管理')
  await page.getByRole('button', { name: '下一页', exact: true }).click()
  await expect(page.getByRole('navigation', { name: '管理内容分页' }).getByText('2 / 3 页', { exact: true })).toBeVisible()
  const before = reads.filter(path => path.startsWith('/api/v1/admin/contents?')).length
  setUser('second')
  await go(page, '概览')
  await expect(page.getByRole('button', { name: 'second，账户菜单' })).toBeVisible()
  await go(page, '内容管理')
  await expect(page.getByText('second 的内容', { exact: true })).toBeVisible()
  await expect(page.getByRole('navigation', { name: '管理内容分页' }).getByText('1 / 3 页', { exact: true })).toBeVisible()
  expect(reads.filter(path => path.startsWith('/api/v1/admin/contents?')).length).toBeGreaterThan(before)
})


test('dark writing surfaces, toolbar and code blocks keep readable foregrounds', async ({ page }) => {
  await fixture(page)
  await theme(page, '深色')
  await page.keyboard.press('Escape')
  await go(page, '内容管理')
  await page.getByRole('button', { name: /first 的内容/ }).click()
  await expect(page.locator('[contenteditable=true]').first()).toBeVisible()
  await expect(page.locator('html')).toHaveClass(/dark-theme/)
  expect(await page.locator('[contenteditable=true]').first().evaluate(el => getComputedStyle(el).color)).toBe('rgb(220, 227, 218)')
  expect(await page.locator('.editable-prose p code span').evaluate(el => getComputedStyle(el).backgroundColor)).toBe('rgb(51, 60, 53)')
  expect(await page.locator('.mdxeditor [role=combobox]').first().evaluate(el => getComputedStyle(el).backgroundColor)).toBe('rgb(41, 49, 43)')
  await page.screenshot({ path: 'test-results/admin-editor-dark.png', fullPage: true })
})

test('theme control stays at the header right on desktop and mobile across management and editor views', async ({
  page,
}) => {
  await fixture(page)
  for (const width of [1280, 390, 320]) {
    await page.setViewportSize({ width, height: 844 })
    if (width < 680 && await page.locator('.shell:not(.sidebar-collapsed)').count())
      await page.getByRole('button', { name: '收起侧边栏', exact: true }).click()
    for (const name of [
      '概览',
      '内容管理',
      '个人设置',
      '回收站',
      '精选管理',
      '网站管理',
      'Agent管理',
      '访问统计',
    ]) {
      await go(page, name)
      const control = page.getByRole('combobox', { name: /管理台主题/ })
      await expect(control).toBeVisible()
      const header = await page.locator('.studio-head').boundingBox()
      const button = await control.boundingBox()
      expect(Math.abs(header!.x + header!.width - button!.x - button!.width)).toBeLessThan(2)
      expect(Math.abs(header!.y - button!.y)).toBeLessThan(2)
      await control.click()
      await expect(page.getByRole('option', { name: '跟随系统', exact: true })).toBeVisible()
      await control.press('Escape')
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      )
    }
  }
  await go(page, '内容管理')
  await page.getByRole('button', { name: /first 的内容/ }).click()
  await expect(page.locator('.editable-prose')).toBeVisible()
  const control = page.getByRole('combobox', { name: /管理台主题/ })
  await control.focus()
  await control.press('Enter')
  await control.press('ArrowDown')
  await control.press('Enter')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect(control).toBeFocused()
  await page.getByRole('button', { name: /，账户菜单$/ }).click()
  await expect(page.locator('.account-popover .theme-picker')).toHaveCount(0)
})
