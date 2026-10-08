import { chromium } from 'playwright';

async function testFullUserFlows() {
  const browser = await chromium.launch({ headless: true });
  const report = {
    search: null,
    movieWatch: null,
    tvWatch: null,
    settings: null,
    myList: null,
    mobileResponsiveness: null,
    errorsFound: [],
  };

  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await context.newPage();

  page.on('console', msg => {
    if (msg.type() === 'error') {
      report.errorsFound.push({ type: 'console.error', text: msg.text(), url: page.url() });
    }
  });

  page.on('pageerror', err => {
    report.errorsFound.push({ type: 'pageerror', text: err.message, url: page.url() });
  });

  // 1. Search Flow
  console.log('Testing Search Flow...');
  try {
    await page.goto('https://4movie.in/browse', { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForTimeout(2000);
    const searchInput = page.locator('input[type="text"], input[placeholder*="Search"], input[placeholder*="search"]').first();
    if (await searchInput.count() > 0) {
      await searchInput.fill('Inception');
      await page.waitForTimeout(1500);
      const cards = page.locator('.movieCard, .card, a[href*="/movie/"], a[href*="/tv/"]');
      const count = await cards.count();
      report.search = { success: count > 0, resultCardsFound: count };
    } else {
      report.search = { success: false, reason: 'Search input not found' };
    }
  } catch (e) {
    report.search = { success: false, error: e.message };
  }

  // 2. Movie Watch Flow
  console.log('Testing Movie Watch Flow...');
  try {
    await page.goto('https://4movie.in/movie/550', { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForTimeout(2000);

    const playBtn = page.locator('button:has-text("Play"), button:has-text("Watch"), .play-btn, .titlePlay').first();
    await playBtn.click();
    await page.waitForTimeout(4000);

    const videoEl = page.locator('video').first();
    const videoExists = (await videoEl.count()) > 0;
    const isPlaying = videoExists ? await videoEl.evaluate(v => !v.paused || v.readyState >= 2) : false;
    const serverPill = page.locator('.unified-server-pill').first();
    const serverPillVisible = await serverPill.isVisible();
    const serverText = serverPillVisible ? await serverPill.innerText() : '';

    // Test close player
    const closeBtn = page.locator('.watchClose').first();
    const closeBtnCount = await closeBtn.count();
    let closedCleanly = false;
    if (closeBtnCount > 0) {
      await closeBtn.click();
      await page.waitForTimeout(1000);
      closedCleanly = (await page.locator('.watchPlayer').count()) === 0;
    }

    report.movieWatch = {
      videoExists,
      isPlaying,
      serverPillVisible,
      serverText: serverText.trim(),
      closedCleanly,
    };
  } catch (e) {
    report.movieWatch = { success: false, error: e.message };
  }

  // 3. TV Watch Flow & Episode Navigation
  console.log('Testing TV Watch Flow...');
  try {
    await page.goto('https://4movie.in/tv/1399', { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForTimeout(2500);

    const watchBtn = page.locator('.titlePlay, button:has-text("Play S"), button:has-text("Watch"), .titleEp').first();
    await watchBtn.click();
    await page.waitForTimeout(4000);

    const videoEl = page.locator('video').first();
    const videoExists = (await videoEl.count()) > 0;
    const isPlaying = videoExists ? await videoEl.evaluate(v => !v.paused || v.readyState >= 2) : false;

    // Check episodes drawer button
    const epDrawerBtn = page.locator('.watchEpBtn, button:has-text("Episodes"), button[title*="Episodes"]').first();
    const epDrawerCount = await epDrawerBtn.count();

    report.tvWatch = {
      videoExists,
      isPlaying,
      hasEpisodesButton: epDrawerCount > 0,
    };
  } catch (e) {
    report.tvWatch = { success: false, error: e.message };
  }

  // 4. Settings Flow
  console.log('Testing Settings Flow...');
  try {
    await page.goto('https://4movie.in/settings', { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForTimeout(2000);

    const serverItems = page.locator('.settingsServerItem');
    const serverCount = await serverItems.count();

    const serverNames = [];
    for (let i = 0; i < serverCount; i++) {
      const name = await serverItems.nth(i).locator('.settingsServerName').innerText();
      serverNames.push(name.trim());
    }

    report.settings = {
      success: serverCount > 0,
      serverOptionsFound: serverCount,
      servers: serverNames,
    };
  } catch (e) {
    report.settings = { success: false, error: e.message };
  }

  // 5. My List Flow
  console.log('Testing My List Flow...');
  try {
    await page.goto('https://4movie.in/list', { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForTimeout(2000);
    const bodyText = await page.innerText('body');
    report.myList = {
      success: true,
      hasContent: bodyText.length > 50,
    };
  } catch (e) {
    report.myList = { success: false, error: e.message };
  }

  // 6. Mobile Responsiveness & Overflow Test
  console.log('Testing Mobile Responsiveness...');
  const mobileContext = await browser.newContext({
    viewport: { width: 375, height: 812 },
    isMobile: true,
    hasTouch: true,
  });
  const mobilePage = await mobileContext.newPage();

  const routesToTestMobile = ['/', '/browse', '/settings', '/list', '/movie/550', '/tv/1399'];
  const mobileResults = [];

  for (const r of routesToTestMobile) {
    await mobilePage.goto('https://4movie.in' + r, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await mobilePage.waitForTimeout(1500);

    const hasHorizontalScroll = await mobilePage.evaluate(() => {
      return document.documentElement.scrollWidth > window.innerWidth || document.body.scrollWidth > window.innerWidth;
    });

    mobileResults.push({ route: r, hasHorizontalScroll });
  }
  report.mobileResponsiveness = mobileResults;

  await mobileContext.close();
  await context.close();
  await browser.close();

  console.log('\n=== FULL DIAGNOSTIC REPORT ===');
  console.log(JSON.stringify(report, null, 2));
}

testFullUserFlows().catch(e => {
  console.error('Test script crashed:', e);
  process.exit(1);
});
