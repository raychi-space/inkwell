import { expect, test } from '@playwright/test'
import { installOverviewFixture, waitForOverview } from './overview-fixture'

test('IW-04: SettingsEditor prompts before leaving when site settings have unsaved edits', async ({
  page,
}) => {
  await page.route('**/api/v1/**', async (route) => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth/session')) {
      return route.fulfill({ json: { authenticated: true, username: 'fixture', nickname: 'Fixture' } })
    }
    if (path.endsWith('/auth/csrf')) {
      return route.fulfill({ json: { token: 'fixture', headerName: 'X-CSRF-TOKEN' } })
    }
    if (path.endsWith('/settings')) {
      return route.fulfill({
        json: {
          version: 1,
          siteName: 'RayChi',
          intro: '原始介绍',
          avatarUrl: null,
          contacts: [],
          accounts: [],
          socialAccounts: [],
          projectIntro: '原始项目说明',
          navigation: [],
          homeSections: [],
          homepage: {
            focus: '当前聚焦',
            projects: [],
            recentSections: [],
            bottomSections: [],
          },
        },
      })
    }
    if (path.endsWith('/ai/providers') || path.endsWith('/ai/assistants')) {
      return route.fulfill({ json: { items: [] } })
    }
    if (path.endsWith('/contents')) {
      return route.fulfill({ json: { items: [], total: 0, page: 1, pageSize: 50 } })
    }
    if (path.endsWith('/categories') || path.endsWith('/tags')) {
      return route.fulfill({ json: [] })
    }
    return route.fulfill({ json: {} })
  })

  await installOverviewFixture(page)
  await page.goto('/')
  await waitForOverview(page)

  // Open site settings
  await page.getByRole('button', { name: /网站管理/ }).click()
  const descInput = page.locator('input, textarea').first()
  await expect(descInput).toBeVisible()
  await descInput.fill('修改后的未保存内容')

  const dialogPromise = page.waitForEvent('dialog')
  await page.getByRole('button', { name: '概览', exact: true }).click()
  const dialog = await dialogPromise
  expect(dialog.message()).not.toBe('')
  await dialog.dismiss()
  // Still on site settings page because dialog was dismissed
  await expect(page.getByRole('heading', { name: '网站管理' })).toBeVisible()
})

test('IW-04: ProviderSettings prompts before leaving when AI provider form has unsaved edits', async ({
  page,
}) => {
  await page.route('**/api/v1/**', async (route) => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth/session')) {
      return route.fulfill({ json: { authenticated: true, username: 'fixture', nickname: 'Fixture' } })
    }
    if (path.endsWith('/auth/csrf')) {
      return route.fulfill({ json: { token: 'fixture', headerName: 'X-CSRF-TOKEN' } })
    }
    if (path.endsWith('/settings')) {
      return route.fulfill({
        json: {
          version: 1,
          siteName: 'RayChi',
          intro: '原始介绍',
          avatarUrl: null,
          contacts: [],
          accounts: [],
          socialAccounts: [],
          projectIntro: '原始项目说明',
          navigation: [],
          homeSections: [],
          homepage: { focus: '当前聚焦', projects: [], recentSections: [], bottomSections: [] },
        },
      })
    }
    if (path.endsWith('/ai/providers') || path.endsWith('/ai/assistants')) {
      return route.fulfill({ json: { items: [] } })
    }
    if (path.endsWith('/contents')) {
      return route.fulfill({ json: { items: [], total: 0, page: 1, pageSize: 50 } })
    }
    if (path.endsWith('/categories') || path.endsWith('/tags')) {
      return route.fulfill({ json: [] })
    }
    return route.fulfill({ json: {} })
  })

  await installOverviewFixture(page)
  await page.goto('/')
  await waitForOverview(page)

  await page.getByRole('button', { name: 'Agent管理', exact: true }).click()
  await page.getByRole('button', { name: '模型服务商', exact: true }).click()
  await page.getByRole('button', { name: /新增服务商/ }).click()
  const nameInput = page.getByLabel(/名称/).last()
  await expect(nameInput).toBeVisible()
  await nameInput.fill('未保存的新服务商')

  const dialogPromise = page.waitForEvent('dialog')
  await page.getByRole('button', { name: '概览', exact: true }).click()
  const dialog = await dialogPromise
  expect(dialog.message()).not.toBe('')
  await dialog.dismiss()
  await expect(page.getByRole('heading', { name: 'Agent管理' })).toBeVisible()
})
