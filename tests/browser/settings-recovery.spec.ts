import { expect, test, type Page } from '@playwright/test'
import { installOverviewFixture, waitForOverview } from './overview-fixture'

const site = {
  version: 0,
  siteName: '测试站点',
  intro: '',
  avatarUrl: null,
  contacts: [],
  accounts: [],
  socialAccounts: [],
  projectIntro: '',
  navigation: [],
  homeSections: [],
  homepage: { focus: '', projects: [], recentSections: [], bottomSections: [] },
}
const provider = {
  id: 'sample',
  name: '本地模型',
  enabled: true,
  baseUrl: 'https://example.org/v1',
  models: ['sample-model'],
  hasApiKey: true,
}

async function fixture(page: Page, siteUnavailable = false) {
  const writes: string[] = []
  let providerReadFails = false
  await page.route('**/api/v1/**', async (route) => {
    const req = route.request(),
      path = new URL(req.url()).pathname
    if (req.method() !== 'GET') writes.push(req.method() + ' ' + path)
    let body: unknown
    if (path.endsWith('/auth/session')) body = { authenticated: true, username: 'sample' }
    else if (path.endsWith('/auth/csrf')) body = { headerName: 'X-CSRF-TOKEN', token: 'test-only' }
    else if (path.endsWith('/settings')) {
      if (siteUnavailable)
        return route.fulfill({ status: 503, json: { code: 'TEST', message: '网站配置读取失败' } })
      body = req.method() === 'PUT' ? { ...req.postDataJSON(), version: 1 } : site
    } else if (path.endsWith('/categories') || path.endsWith('/tags')) body = []
    else if (path.endsWith('/ai/providers')) {
      if (providerReadFails)
        return route.fulfill({
          status: 503,
          json: { code: 'TEST', message: '服务商列表暂时不可用' },
        })
      body = { items: [provider] }
    } else if (path.endsWith('/ai/providers/sample')) body = { ...provider, ...req.postDataJSON() }
    else if (path.endsWith('/ai/assistants')) body = { items: [] }
    else throw Error('Unexpected test request: ' + req.method() + ' ' + path)
    return route.fulfill({ json: body })
  })
  await installOverviewFixture(page)
  await page.goto('/')
  await waitForOverview(page)
  await page.getByRole('button', { name: '网站管理', exact: true }).click()
  return {
    writes,
    recoverSite: () => {
      siteUnavailable = false
    },
    providerFailure: (v: boolean) => {
      providerReadFails = v
    },
  }
}

test('failed website reads can recover and invalid social links focus the field without saving', async ({
  page,
}) => {
  const state = await fixture(page, true)
  await expect(page.getByRole('alert')).toHaveText('网站配置读取失败')
  state.recoverSite()
  await page.getByRole('button', { name: '重新加载设置' }).click()
  await expect(page.getByLabel('站名', { exact: true })).toHaveValue('测试站点')
  await page.getByRole('checkbox', { name: 'GitHub', exact: true }).check()
  await page.getByRole('button', { name: '保存设置' }).click()
  const link = page.getByRole('textbox', { name: 'GitHub 链接', exact: true })
  await expect(link).toBeFocused()
  await expect(link).toHaveAttribute('aria-invalid', 'true')
  await expect(link).toHaveAccessibleDescription(/完整链接/)
  expect(state.writes).toHaveLength(0)
  await link.fill('https://example.org/profile')
  await page.getByRole('button', { name: '保存设置' }).click()
  await expect(page.getByRole('status')).toContainText('站点设置已保存')
  expect(state.writes).toEqual(['PUT /api/v1/admin/settings'])
})

test('provider validation and unsaved dialog preserve the form and a read retry never repeats a write', async ({
  page,
}) => {
  const state = await fixture(page)
  await page.getByRole('button', { name: 'Agent管理', exact: true }).click()
  await page.getByRole('button', { name: '模型服务商', exact: true }).click()
  const row = page.getByRole('button', { name: /本地模型/ })
  await row.click()
  const input = page.getByRole('textbox', { name: '新模型 ID', exact: true })
  await input.fill('sample-model')
  await page.getByRole('button', { name: '添加模型' }).click()
  await expect(input).toBeFocused()
  await expect(input).toHaveAccessibleDescription('这个模型 ID 已经在列表中。')
  const create = page.getByRole('button', { name: '新增服务商' })
  await create.click()
  const dialog = page.getByRole('dialog', { name: '保留当前修改？' })
  await expect(dialog.getByRole('button', { name: '返回编辑' })).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(dialog.getByRole('button', { name: '放弃修改并切换' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(create).toBeFocused()
  await expect(input).toHaveValue('sample-model')
  expect(state.writes).toHaveLength(0)
  await input.fill('')
  await page.getByRole('textbox', { name: '服务商名称' }).fill('编辑后的模型')
  state.providerFailure(true)
  await page.getByRole('button', { name: '保存服务商' }).click()
  await expect(page.getByRole('status')).toHaveText('服务商已保存。')
  await expect(page.getByRole('alert')).toHaveText('服务商列表暂时不可用')
  await page.getByRole('textbox', { name: '服务商名称' }).fill('新的未保存输入')
  state.providerFailure(false)
  await page.getByRole('button', { name: '重试', exact: true }).click()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(page.getByRole('textbox', { name: '服务商名称' })).toHaveValue('新的未保存输入')
  expect(state.writes).toEqual(['PATCH /api/v1/admin/ai/providers/sample'])
})
