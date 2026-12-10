import { _electron as electron, expect, test } from '@playwright/test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

test('creates a project and shows a real terminal', async () => {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'commandhub-e2e-'))
  const app = await electron.launch({
    args: [path.join(process.cwd(), 'out/main/index.js')],
    env: {
      ...process.env,
      COMMANDHUB_USER_DATA: userData,
      COMMANDHUB_ALLOW_MULTI: '1'
    }
  })
  const page = await app.firstWindow()
  await page.getByRole('button', { name: '新建项目' }).click()
  await page.getByLabel('名称').fill('验收项目')
  await page.getByRole('textbox', { name: '工作目录' }).fill(userData)
  await page.locator('.modal').getByRole('button', { name: '保存' }).click()
  await expect(page.getByRole('button', { name: '验收项目' })).toBeVisible()
  await page.getByRole('button', { name: '新建终端', exact: true }).click()
  await expect(page.locator('.xterm')).toBeVisible({ timeout: 20_000 })
  await page.screenshot({ path: path.join('docs', 'evidence', 'workbench.png') })
  await app.close()
})
