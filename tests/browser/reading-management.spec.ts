import { installOverviewFixture, waitForOverview } from './overview-fixture'
import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
const sample = (name: string) =>
  JSON.parse(readFileSync(new URL('./fixtures/reading-' + name + '.json', import.meta.url), 'utf8'))
async function fixture(page: Page, missingModel = false, managed = false) {
  const sources = sample('sources'),
    models = sample('models'),
    dashboard = sample('dashboard')
  if (missingModel) Object.assign(models.capabilities[0], { currentKey: 'retired', currentLabel: '旧模型' })
  if (managed) {
    Object.assign(models.capabilities[0], { currentKey: 'assistant:fixture', currentLabel: '精选预筛助手 · MiniMax-M4' })
    Object.assign(models.budgets[0], { service: 'agent-core', perMinute: 2, usedMinute: 1 })
  }
  const writes: string[] = []
  let release: (() => void) | undefined
  let holdWrites = false
  await page.route('**/api/v1/**', async (route) => {
    const req = route.request(),
      url = new URL(req.url()),
      path = url.pathname,
      method = req.method()
    let body: unknown
    if (path.endsWith('/auth/session')) body = { authenticated: true, username: 'reading-fixture' }
    else if (path.endsWith('/auth/csrf')) body = { headerName: 'X-CSRF-TOKEN', token: 'test-only' }
    else if (path.endsWith('/settings')) body = { siteName: '测试站点' }
    else if (path.endsWith('/categories') || path.endsWith('/tags')) body = []
    else if (path.endsWith('/ai/assistants') || path.endsWith('/ai/providers') || path.endsWith('/ai/assistant-templates')) body = { items: [] }
    else if (path.endsWith('/contents')) body = { items: [], total: 0, page: 1, pageSize: 50 }
    else if (path.endsWith('/reading/integration'))
      body = { mode: 'aihot', managementConfigured: true }
    else if (path.endsWith('/aihot/dashboard')) {
      const n = Number(url.searchParams.get('page') || 1)
      body = {
        ...dashboard,
        tasks: {
          ...dashboard.tasks,
          page: n,
          items: n === 1 ? dashboard.tasks.items : dashboard.tasks.items.slice(0, 8),
        },
      }
    } else if (path.endsWith('/aihot/models')) body = models
    else if (path.endsWith('/aihot/sources')) body = sources
    else if (path.includes('/aihot/sources/') && method === 'GET') {
      const row = sources.items.find((s: { id: string }) => path.endsWith('/' + s.id))
      body = {
        ...row,
        feedUrl: 'https://example.org/feed.xml',
        version: '2026-11-11T00:00:00.000Z',
      }
    } else if (path.includes('/aihot/') && method === 'PUT') {
      writes.push(path)
      if (holdWrites)
        await new Promise<void>((resolve) => {
          release = resolve
        })
      const input = req.postDataJSON()
      if (path.includes('/sources/'))
        body = { ...sources.items[0], ...input, version: '2026-11-11T00:01:00.000Z' }
      else if (path.includes('/budgets/')) {
        Object.assign(
          models.budgets.find((b: { service: string }) => path.endsWith('/' + b.service)),
          input,
        )
        body = models
      } else {
        const cap = models.capabilities.find((c: { key: string }) => path.endsWith('/' + c.key))
        Object.assign(cap, {
          currentKey: input.model || 'default',
          currentLabel: input.model || 'fixture-default',
        })
        body = models
      }
    } else throw Error('Unexpected reading fixture: ' + method + ' ' + path)
    await route.fulfill({ json: body })
  })
  await installOverviewFixture(page)
  await page.goto('/')
  await waitForOverview(page)
  await page.getByRole('button', { name: '精选管理', exact: true }).click()
  await expect(page.getByRole('heading', { name: '近 7 天采集与处理', exact: true })).toBeVisible()
  return {
    writes,
    hold: () => {
      holdWrites = true
    },
    release: () => {
      holdWrites = false
      release?.()
    },
  }
}

test('Agent Core bindings and actual-send limits are visible and read-only in Reading', async ({ page }) => {
  const f = await fixture(page, false, true)
  await page.getByRole('button', { name: 'Agent管理', exact: true }).click()
  await page.getByRole('button', { name: '精选模型', exact: true }).click()
  await expect(page.getByRole('heading', { name: '处理链路模型图', exact: true })).toBeVisible()
  const row = page.getByRole('row').filter({ hasText: '精选预筛助手 · MiniMax-M4' })
  await expect(row.getByRole('combobox')).toBeDisabled()
  await expect(row.getByRole('button', { name: '由 Agent Core 管理' })).toBeDisabled()
  const budget = page.getByRole('spinbutton', { name: 'agent-core每分钟限额' })
  await expect(budget).toHaveValue('2')
  await expect(budget).toBeDisabled()
  expect(f.writes).toEqual([])
})

test('refresh is read-only; task paging and configured model choices remain available', async ({
  page,
}) => {
  const f = await fixture(page)
  await page.getByRole('button', { name: '手动刷新', exact: true }).click()
  await page
    .getByRole('navigation', { name: '任务分页' })
    .getByRole('button', { name: '下一页' })
    .click()
  await expect(page.getByRole('navigation', { name: '任务分页' })).toContainText('2 / 2')
  await page.getByRole('button', { name: 'Agent管理', exact: true }).click()
  await page.getByRole('button', { name: '精选模型', exact: true }).click()
  const model = page.getByRole('combobox', { name: /模型 / }).first()
  await model.click()
  await expect(page.getByRole('option').locator('.select-value')).toHaveText([
    'fixture-default',
    'deepseek-flash',
    'deepseek-flash-think',
    '恢复环境默认',
  ])
  await page.keyboard.press('Escape')
  expect(f.writes).toEqual([])
})

test('a missing integration endpoint can be retried without opening the retired shelf', async ({ page }) => {
  await fixture(page)
  const endpoint = '**/api/v1/admin/reading/integration'
  await page.route(endpoint, (route) =>
    route.fulfill({ status: 404, json: { message: '拾阅状态暂不可用。' } }),
  )
  await page.getByRole('button', { name: '手动刷新', exact: true }).click()
  const alert = page.getByRole('alert').filter({ hasText: '拾阅状态暂不可用。' })
  await expect(alert).toBeVisible()
  await expect(page.getByText('展示与翻译', { exact: true })).toHaveCount(0)
  await page.unroute(endpoint)
  await page.getByRole('button', { name: '重试', exact: true }).click()
  await expect(alert).toHaveCount(0)
  await expect(page.getByRole('heading', { name: '近 7 天采集与处理' })).toBeVisible()
})

test('unsaved sources survive cancelled navigation and mutations block filters and tab changes', async ({
  page,
}) => {
  const f = await fixture(page)
  await page.getByRole('tab', { name: '采集来源' }).click()
  await page
    .getByRole('row')
    .filter({ hasText: '隔离RSS来源' })
    .getByRole('button', { name: '编辑', exact: true })
    .click()
  await page.getByLabel('来源名称', { exact: true }).fill('修改尚未保存')
  page.once('dialog', (d) => d.dismiss())
  await page.getByRole('tab', { name: '概览' }).click()
  await expect(page.getByLabel('来源名称', { exact: true })).toHaveValue('修改尚未保存')
  page.once('dialog', (d) => d.dismiss())
  await page.getByRole('button', { name: '网站管理', exact: true }).click()
  await expect(page.getByLabel('来源名称', { exact: true })).toHaveValue('修改尚未保存')
  f.hold()
  await page.getByRole('button', { name: '保存来源', exact: true }).click()
  await expect(page.getByLabel('来源名称', { exact: true })).toBeDisabled()
  await expect(page.getByLabel('健康状态', { exact: true })).toBeDisabled()
  await expect(page.getByRole('button', { name: '手动刷新', exact: true })).toBeDisabled()
  await expect(page.getByRole('tab', { name: '采集来源' })).toHaveAttribute('aria-selected', 'true')
  f.release()
  await expect(page.getByText('来源已保存。', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Agent管理', exact: true }).click()
  await page.getByRole('button', { name: '精选模型', exact: true }).click()
  await expect(page.getByRole('heading', { name: '各环节模型' })).toBeVisible()
  expect(f.writes).toHaveLength(1)
})

test('saving one setting retains other model and budget drafts; confirmed refresh discards drafts', async ({
  page,
}) => {
  await fixture(page)
  await page.getByRole('button', { name: 'Agent管理', exact: true }).click()
  await page.getByRole('button', { name: '精选模型', exact: true }).click()
  const models = page.getByRole('combobox', { name: /模型 / })
  await models.nth(0).click()
  await page.getByRole('option', {name:'deepseek-flash',exact:true}).click()
  await expect(page.locator('.reading-pipeline-node').first()).toContainText('deepseek-flash')
  await expect(page.locator('.reading-pipeline-node').first()).toContainText('待保存')
  const secondNode = page.locator('.reading-pipeline-node').nth(1)
  await secondNode.click()
  await expect(secondNode).toHaveAttribute('data-selected', 'true')
  await secondNode.click()
  await expect(secondNode).not.toHaveAttribute('data-selected', 'true')
  await models.nth(1).click()
  await page.getByRole('option', {name:'deepseek-flash-think',exact:true}).click()
  await page.getByLabel('llm每分钟限额', { exact: true }).fill('7')
  await models
    .nth(0)
    .locator('xpath=ancestor::tr')
    .getByRole('button', { name: '保存模型' })
    .click()
  await expect(page.getByRole('status').filter({ hasText: '已保存' })).toBeVisible()
  await expect(models.nth(1)).toContainText('deepseek-flash-think')
  await expect(page.getByLabel('llm每分钟限额', { exact: true })).toHaveValue('7')
  page.once('dialog', (d) => d.dismiss())
  await page.getByRole('button', { name: '手动刷新', exact: true }).click()
  await expect(page.getByLabel('llm每分钟限额', { exact: true })).toHaveValue('7')
  page.once('dialog', (d) => d.accept())
  await page.getByRole('button', { name: '手动刷新', exact: true }).click()
  await expect(page.getByLabel('llm每分钟限额', { exact: true })).toHaveValue('10')
})

for (const width of [1280, 390, 320])
  test(`reading tabs scroll inside workspace at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 440 })
    await fixture(page)
    for (const [tab, heading, pager] of [
      ['概览', '最近任务', '任务分页'],
      ['采集来源', 'RSS 来源', '来源分页'],
      ['精选模型', '近7天环节用量', '模型用量分页'],
    ]) {
      if (tab === '精选模型') {
        await page.getByRole('button', { name: 'Agent管理', exact: true }).click()
        await page.getByRole('button', { name: '精选模型', exact: true }).click()
      } else {
        await page.getByRole('tab', { name: tab }).click()
      }
      await expect(page.getByRole('heading', { name: heading, exact: true })).toBeVisible()
      const pagination = page.getByRole('navigation', { name: pager })
      await expect(pagination).toBeVisible()
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth))
        .toBeLessThanOrEqual(1)
      if (width > 680) {
        const scroll = page.locator('.management-scroll')
        await scroll.evaluate((e) => {
          e.scrollTop = e.scrollHeight
        })
        await expect
          .poll(() => scroll.evaluate((e) => e.scrollHeight <= e.clientHeight || e.scrollTop > 0))
          .toBe(true)
      } else {
        await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
        await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0)
      }
      await expect(pagination).toBeInViewport()
    }
  })




test('model selector skips unavailable choices with keyboard and closes without changing drafts', async ({ page }) => {
  await fixture(page, true)
  await page.getByRole('button', { name: 'Agent管理', exact: true }).click()
  await page.getByRole('button', { name: '精选模型', exact: true }).click()
  const model = page.getByRole('combobox', { name: /模型 / }).first()
  await model.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('option', { name: '旧模型（未配置）' })).toHaveAttribute('aria-disabled', 'true')
  await page.keyboard.press('Home')
  const firstAvailable = page.getByRole('option', { name: 'fixture-default', exact: true })
  await expect(firstAvailable).toHaveClass(/focused/)
  await page.keyboard.press('ArrowUp')
  await expect(page.getByRole('option', { name: '恢复环境默认' })).toHaveClass(/focused/)
  await page.keyboard.press('Escape')
  await expect(model).toBeFocused()
  await expect(model).toContainText('旧模型（未配置）')
  await expect(model.locator('xpath=ancestor::tr').getByRole('button', { name: '保存模型' })).toBeDisabled()
  await model.press('Enter')
  await page.keyboard.press('Home')
  await page.keyboard.press('Enter')
  await expect(model).toContainText('fixture-default')
  await expect(model.locator('xpath=ancestor::tr').getByRole('button', { name: '保存模型' })).toBeEnabled()
})
