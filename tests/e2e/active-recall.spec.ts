import { expect, test } from '@playwright/test'
import { signInAs } from './sign-in'

test('Active Recall chapters, self grading, exam and mobile theme', async ({
  page,
}) => {
  await signInAs(page)
  await page
    .getByRole('link', { name: 'Active Recall VSKS', exact: true })
    .click()
  await expect(page.getByText('0 / 416 ý', { exact: true })).toBeVisible()
  await expect(page.locator('.recall-chapter')).toHaveCount(5)
  await page.locator('a[href="/active-recall/chuong-11"]').click()
  await expect(page.locator('.recall-tabs button')).toHaveCount(4)
  await page.getByRole('button', { name: 'Lật gợi ý khung' }).click()
  await page.getByRole('button', { name: 'Mở đáp án chuẩn' }).click()
  await page
    .getByRole('button', { name: '✓ Đã nhớ (+0,25 đ)', exact: true })
    .first()
    .click()
  await expect(
    page.getByText('1 / 108 ý đã nhớ', { exact: true }),
  ).toBeVisible()
  await page.reload()
  await expect(
    page.getByText('1 / 108 ý đã nhớ', { exact: true }),
  ).toBeVisible()
  await page
    .getByRole('button', { name: '02 · Điền khuyết', exact: true })
    .click()
  await page.getByRole('button', { name: 'Lật tất cả ô', exact: true }).click()
  await expect(
    page.getByText('Human Immunodeficiency Virus', { exact: true }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Gõ kiểm tra', exact: true }).click()
  const inlineInput = page
    .locator('.cloze-body input.cloze-inline-input')
    .first()
  await expect(inlineInput).toBeVisible()
  await inlineInput.fill('Human Immunodeficiency Virus')
  await page.getByRole('button', { name: 'Kiểm tra', exact: true }).click()
  await expect(inlineInput).toHaveClass(/is-correct/)
  await page
    .getByRole('button', { name: '03 · Trắc nghiệm', exact: true })
    .click()
  await page.locator('.recall-options button').first().click()
  await expect(page.locator('.recall-explanation')).toBeVisible()
  await page
    .getByRole('button', { name: '04 · Bảng so sánh', exact: true })
    .click()
  await page.getByRole('button', { name: 'Mở tất cả', exact: true }).click()
  await page
    .getByRole('link', { name: 'Active Recall VSKS', exact: true })
    .click()
  await page
    .getByRole('button', { name: 'Tạo đề thi thử', exact: true })
    .click()
  await expect(page.getByRole('timer')).toHaveText('60:00')
  await expect(page.locator('.recall-exam-question')).toHaveCount(5)
  await page.getByRole('button', { name: 'Kết thúc và tự chấm' }).click()
  await expect(
    page.locator('.recall-exam-question input[type="checkbox"]'),
  ).toHaveCount(40)
  if (
    await page.getByRole('button', { name: 'Chế độ tối', exact: true }).count()
  )
    await page.getByRole('button', { name: 'Chế độ tối', exact: true }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  for (const width of [1440, 1024, 390, 320]) {
    await page.setViewportSize({ width, height: 900 })
    for (const route of ['/active-recall', '/active-recall/chuong-11']) {
      await page.goto(route)
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      ).toBe(true)
    }
  }
})

test('Active Recall guards invalid chapters and unauthenticated routes', async ({
  page,
}) => {
  await page.goto('/active-recall/chuong-11')
  await expect(page).toHaveURL(/\/login\?next=/)
  await signInAs(page)
  const response = await page.goto('/active-recall/invalid-chapter')
  expect(response?.status()).toBe(404)
})
