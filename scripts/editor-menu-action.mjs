export async function editorMenuAction(page, name) {
  const trigger = page.getByRole('button', { name: '更多操作', exact: true })
  if ((await trigger.getAttribute('aria-expanded')) !== 'true') await trigger.click()
  return page.getByRole('menuitem', { name, exact: true })
}
