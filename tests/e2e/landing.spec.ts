import { expect, test } from '@playwright/test'
import { signInAs } from './sign-in'

test('unauthenticated landing page shows interactive preview, theme toggle and responsive layout', async ({
  page,
}) => {
  await page.goto('/')
  await expect(
    page.getByRole('heading', {
      name: 'Ôn thi 5 môn Dược đúng trọng tâm đề thi.',
      exact: true,
    }),
  ).toBeVisible()
  await expect(page.locator('.lp-subject-card')).toHaveCount(5)

  // Interactive hero inline cloze preview
  await page.getByRole('button', { name: 'Gõ kiểm tra', exact: true }).click()
  const firstInput = page.getByLabel('Dùng thử ô trống 1')
  await expect(firstInput).toBeVisible()
  await page.getByLabel('Dùng thử ô trống 2').fill('Herpesviridae')
  await page.getByRole('button', { name: 'Kiểm tra', exact: true }).click()
  await expect(firstInput).toHaveClass(/is-correct/)

  // Interactive hero MCQ preview
  await page.getByRole('tab', { name: 'Trắc nghiệm HPT1', exact: true }).click()
  await expect(page.locator('.lp-preview-explain')).toBeVisible()

  // Dark mode toggle & zero overflow across desktop and mobile
  if (
    await page.getByRole('button', { name: 'Chế độ tối', exact: true }).count()
  )
    await page.getByRole('button', { name: 'Chế độ tối', exact: true }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')

  for (const width of [1440, 1024, 390, 320]) {
    await page.setViewportSize({ width, height: 900 })
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true)
  }

  // Primary CTA navigates to login
  await page.setViewportSize({ width: 1440, height: 900 })
  await page
    .getByRole('link', { name: 'Bắt đầu ôn thi', exact: true })
    .first()
    .click()
  await expect(page).toHaveURL(/\/login/)
})

test('signed-in learners stay on practice at / and can still view /gioi-thieu', async ({
  page,
}) => {
  await signInAs(page)
  await expect(
    page.getByRole('button', { name: /Môn mẫu tổng hợp/ }),
  ).toBeVisible()
  await page.goto('/gioi-thieu')
  await expect(
    page
      .getByRole('link', { name: 'Mở không gian luyện tập', exact: true })
      .first(),
  ).toBeVisible()
})
