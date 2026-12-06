import { installOverviewFixture, waitForOverview } from './overview-fixture'
import { expect, test, type Page } from '@playwright/test'

async function fixture(page: Page, trashTotal = 40) {
  await page.route('**/api/v1/**', async route => {
    const path = new URL(route.request().url()).pathname
    let body: unknown
    if (path.endsWith('/auth/session')) body = { authenticated: true, username: 'layout-fixture' }
    else if (path.endsWith('/auth/csrf')) body = { token: 'fixture', headerName: 'X-CSRF-TOKEN' }
    else if (path.endsWith('/settings')) body = { siteName: '测试站点' }
    else if (path.endsWith('/categories') || path.endsWith('/tags')) body = []
    else if (path.endsWith('/trash')) {
      const currentPage = Number(new URL(route.request().url()).searchParams.get('page') ?? 1)
      const offset = (currentPage - 1) * 20
      const items = Array.from({ length: Math.min(20, Math.max(0, trashTotal - offset)) }, (_, i) => ({
        id: 'trash-' + (offset + i), type: 'ARTICLE', title: '回收站内容 ' + (offset + i + 1),
        trashedAt: '2026-11-07T00:00:00Z', version: 1,
      }))
      body = { total: trashTotal, page: currentPage, pageSize: 20, items }
    }
    else if (path.endsWith('/contents')) body = { items: [], total: 0, page: 1, pageSize: 50 }
    else throw Error('Unexpected layout fixture API: ' + path)
    await route.fulfill({ json: body })
  })
  await installOverviewFixture(page)
  await page.goto('/')
  await waitForOverview(page)
  await page.getByRole('button', { name: '内容管理', exact: true }).click()
  await expect(page.getByRole('heading', { name: '内容管理', exact: true })).toBeVisible()
}

test('password actions remain reachable by wheel on a short desktop viewport', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 440 })
  await fixture(page)
  await page.getByRole('button', { name: /，账户菜单$/ }).click()
  await page.locator('.account-popover').getByRole('button', { name: '个人设置', exact: true }).click()
  await page.getByRole('button', { name: '编辑密码', exact: true }).click()
  await expect(page.getByLabel('确认新密码', { exact: true })).toBeAttached()
  const header = await page.locator('main .dashboard-head').boundingBox()
  await page.mouse.move(700, 320)
  await page.mouse.wheel(0, 1500)
  await expect(page.getByRole('button', { name: '修改密码并退出', exact: true })).toBeInViewport({ ratio: 1 })
  expect((await page.locator('main .dashboard-head').boundingBox())!.y).toBe(header!.y)
})

test('a full trash page scrolls independently and keeps pagination reachable', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 600 })
  await fixture(page)
  await page.getByRole('button', { name: '回收站', exact: true }).click()
  await expect(page.locator('.trash-item')).toHaveCount(20)
  const header = await page.locator('main .dashboard-head').boundingBox()
  await page.mouse.move(800, 400)
  await page.mouse.wheel(0, 5000)
  await expect.poll(() => page.locator('.trash-list').evaluate(element => element.scrollTop)).toBeGreaterThan(0)
  await expect(page.getByRole('heading', { name: '回收站内容 20', exact: true })).toBeInViewport({ ratio: 1 })
  await expect(page.getByRole('button', { name: '下一页', exact: true })).toBeInViewport({ ratio: 1 })
  expect((await page.locator('main .dashboard-head').boundingBox())!.y).toBe(header!.y)
})

test('an empty trash panel has no pagination or content actions', async ({ page }) => {
  await fixture(page, 0)
  await page.getByRole('button', { name: '回收站', exact: true }).click()
  const panel = page.getByRole('region', { name: '回收站内容' })
  await expect(panel.getByText('回收站为空。')).toBeVisible()
  await expect(panel.getByRole('navigation')).toHaveCount(0)
  await expect(panel.getByRole('button')).toHaveCount(0)
})

test('a single trash row shows both actions and restores keyboard focus on cancel', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await fixture(page, 1)
  await page.getByRole('button', { name: '回收站', exact: true }).click()
  const row = page.getByRole('list', { name: '已移除的内容' }).getByRole('listitem')
  const purge = row.getByRole('button', { name: '永久删除', exact: true })
  await expect(row.getByRole('button', { name: '恢复为草稿', exact: true })).toBeInViewport({ ratio: 1 })
  await expect(purge).toBeInViewport({ ratio: 1 })
  await expect(page.getByRole('navigation', { name: '回收站分页' })).toHaveCount(0)
  await purge.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog')).toHaveAccessibleDescription(/回收站内容 1/)
  await page.keyboard.press('Escape')
  await expect(purge).toBeFocused()
})

test('preview closes back to the same title, scroll offset and page after a read retry', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 600 })
  await fixture(page)
  let unavailable = true
  let reads = 0
  await page.route('**/api/v1/admin/trash/trash-34', async route => {
    expect(route.request().method()).toBe('GET')
    reads++
    if (unavailable) {
      await route.fulfill({ status: 503, json: { code: 'UNAVAILABLE', message: '读取失败。' } })
    } else {
      await route.fulfill({ json: { title: '回收站内容 35', coverUrl: null, bodyMarkdown: '**私有工作稿**\n\n' + '预览段落。\n\n'.repeat(120) } })
    }
  })
  await page.getByRole('button', { name: '回收站', exact: true }).click()
  const pager = page.getByRole('navigation', { name: '回收站分页' })
  await pager.getByRole('button', { name: '下一页' }).click()
  const title = page.getByRole('button', { name: '回收站内容 35', exact: true })
  const list = page.getByRole('list', { name: '已移除的内容' })
  await title.scrollIntoViewIfNeeded()
  const offset = await list.evaluate(el => el.scrollTop)
  expect(offset).toBeGreaterThan(0)
  await title.click()
  const preview = page.getByRole('dialog', { name: '回收站内容 35' })
  await expect(preview.getByRole('alert')).toHaveText('读取失败。')
  unavailable = false
  await preview.getByRole('button', { name: '重试' }).click()
  await expect(preview.locator('strong')).toHaveText('私有工作稿')
  await preview.getByText('预览段落。', { exact: true }).last().scrollIntoViewIfNeeded()
  await preview.getByRole('button', { name: '关闭' }).click()
  await expect(title).toBeFocused()
  expect(await list.evaluate(el => el.scrollTop)).toBe(offset)
  await expect(pager.getByText('2 / 2 页')).toBeVisible()
  const readsBeforeReopen = reads
  await page.keyboard.press('Enter')
  await expect(preview.locator('strong')).toHaveText('私有工作稿')
  await page.keyboard.press('Escape')
  await expect(title).toBeFocused()
  expect(await list.evaluate(el => el.scrollTop)).toBe(offset)
  expect(reads).toBeGreaterThan(readsBeforeReopen)
})
