import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const base = process.env.BASE_URL ?? 'http://127.0.0.1:3156'
const browser = await chromium.launch({ executablePath: process.env.QA_CHROMIUM || undefined, args: ['--no-sandbox'] })
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 900 }, reducedMotion: 'reduce' })
  // Keep replays on the saved season data, independent of external badges or live feeds.
  // Match the accuracy harness. A blocked registration returns no worker to the PWA.
  await page.addInitScript(() => { delete Object.getPrototypeOf(navigator).serviceWorker })
  await page.route('**/*', route => {
    const url = new URL(route.request().url())
    if (route.request().resourceType() === 'image') {
      return route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>' })
    }
    if (url.origin !== new URL(base).origin || /^\/(api|_vercel)\//.test(url.pathname)) {
      return route.fulfill({ json: { available: false } })
    }
    return route.continue()
  })
  page.setDefaultTimeout(90000)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', msg => {
    if (msg.type() === 'error' && /hydrat|server rendered|Minified React/.test(msg.text())) errors.push(msg.text())
  })
  const visit = async query => {
    const response = await page.goto(base + '/explore?' + query, { waitUntil: 'domcontentloaded' })
    assert.equal(response.status(), 200)
    await page.locator('article:visible').first().waitFor()
    await page.waitForTimeout(500)
  }
  const button = name => page.getByRole('button', { name }).first()
  const noOverflow = async () => assert.equal(await page.evaluate(() =>
    document.documentElement.scrollWidth <= innerWidth + 1), true, page.url())
  await visit('competition=fifa.world&season=2022&match=633850')
  const article = page.locator('article:visible').first()
  await article.getByText('3–3', { exact: true }).waitFor()
  await article.getByText('4–2', { exact: true }).waitFor()
  await button(/Messi/).click()
  await article.getByText('1–0', { exact: true }).waitFor()
  await button('Full time').click()
  await button('Follow the season of Argentina').click()
  assert.equal(await page.getByLabel('Team journey', { exact: true }).inputValue(), 'Argentina')
  assert.equal(new URL(page.url()).searchParams.get('team'), 'Argentina')
  await button('Knockout').click()
  await noOverflow()
  console.log('World Cup replay, shootout, team and round filters passed')

  // The same season stays mounted. Back must restore the detail, not just the URL.
  const rows = page.getByRole('complementary', { name: 'Season matches' })
  const final = 'competition=uefa.champions&season=2025&view=knockout&match=401862897'
  for (const width of [1366, 390]) {
    await page.setViewportSize({ width, height: 850 })
    await visit(final)
    const original = page.url()
    const chooser = button(/Choose match/)
    if (width === 390) await chooser.click()
    await rows.locator('[data-expanded] > button').nth(1).press('Enter')
    await article.locator('header').getByText('Bayern Munich', { exact: true }).waitFor()
    const semifinal = page.url()
    assert.equal(new URL(semifinal).searchParams.get('match'), '401862895')
    if (width === 390) assert(await chooser.evaluate(el => el === document.activeElement))
    await page.goBack()
    await page.waitForURL(original)
    await article.locator('header').getByText('Arsenal', { exact: true }).waitFor()
    assert.match(await rows.locator('[aria-current=true]').textContent(), /Arsenal/)
    assert.equal(await button('Knockout').getAttribute('aria-pressed'), 'true')
    await page.goForward()
    await page.waitForURL(semifinal)
    await article.locator('header').getByText('Bayern Munich', { exact: true }).waitFor()
    await noOverflow()
  }
  console.log('Same-season match history, selection and mobile focus passed')

  await page.setViewportSize({ width: 390, height: 850 })
  await page.emulateMedia({ colorScheme: 'dark' })
  await visit('competition=usa.1&season=2026&view=knockout&team=Vancouver+Whitecaps')
  await article.getByText('1–0', { exact: true }).waitFor()
  await button(/Choose match/).click()
  await button(/Close matches/).click()
  await button('Next in list').click()
  assert.notEqual(new URL(page.url()).searchParams.get('match'), '401938809')
  await noOverflow()
  console.log('Mobile playoff navigation passed')
  await page.getByLabel('Season', { exact: true }).selectOption('2027')
  await page.waitForURL(/season=2027/)
  await article.getByText('Saved forecast').waitFor()
  assert.doesNotMatch(await article.innerText(), /Recorded before match day|Pre-match forecast/i)
  await article.getByRole('button', { name: /Draw/ }).click()
  await article.getByText(/your pick a/).waitFor()
  await page.setViewportSize({ width: 320, height: 700 })
  await noOverflow()
  await page.goBack({ waitUntil: 'domcontentloaded' })
  await page.waitForURL(/season=2026/)
  await page.waitForFunction(() => document.querySelector('select[aria-label="Season"]')?.value === '2026')
  assert.equal(await page.getByLabel('Season', { exact: true }).inputValue(), '2026')
  console.log('Season switching, forecast selection and browser back passed')
  await visit('competition=eng.1&season=2026&match=401879301')
  await article.getByText(/This forecast is ungraded/).waitFor()
  assert.doesNotMatch(await article.innerText(), /Recorded before match day|The most likely outcome came through/i)
  console.log('Legacy pick remains visible and ungraded')
  await visit('competition=eng.1&season=2024')
  assert.equal(await page.locator('select[aria-label="Team journey"] option').count(), 21)
  await noOverflow()
  assert.deepEqual(errors, [])
  console.log('Historical edition, width and hydration checks passed')
} finally {
  await browser.close()
}
