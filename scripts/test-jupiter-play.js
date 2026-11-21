const { chromium } = require('playwright');

async function run() {
  console.log('Launching browser with JUPITER as default server in localStorage...');
  const browser = await chromium.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--autoplay-policy=no-user-gesture-required']
  });

  const context = await browser.newContext({
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
    viewport: { width: 1280, height: 720 },
  });

  const page = await context.newPage();

  // Set localStorage prior to navigation
  await page.addInitScript(() => {
    localStorage.setItem('streak.server', 'jupiter');
  });

  page.on('console', msg => console.log(`[BROWSER CONSOLE] ${msg.type()}: ${msg.text()}`));
  page.on('pageerror', err => console.log(`[BROWSER PAGEERROR] ${err.message}`));
  page.on('response', res => {
    const u = res.url();
    if (u.includes('jupiter') || u.includes('.mp4') || u.includes('.m3u8') || u.includes('hakunaymatata')) {
      console.log(`[NET RESPONSE] ${res.status()} ${u.slice(0, 110)}`);
    }
  });

  console.log('Navigating to https://4movie.in/movie/533535 (Deadpool & Wolverine)...');
  await page.goto('https://4movie.in/movie/533535', { waitUntil: 'domcontentloaded', timeout: 30000 });

  console.log('Waiting 3s for page render...');
  await page.waitForTimeout(3000);

  // Click Play button
  console.log('Clicking Play button...');
  const playBtn = await page.waitForSelector('button:has-text("Play")', { timeout: 10000 });
  await playBtn.click();

  console.log('Waiting 8s for JUPITER stream resolution & video playback...');
  await page.waitForTimeout(8000);

  // Take screenshot of JUPITER playback
  await page.screenshot({ path: '/Users/mac/.gemini/antigravity/brain/e044da1d-a128-459e-82e3-813850b71a3d/jupiter_direct_play_step1.png' });

  // Inspect video element status
  const videoState = await page.evaluate(() => {
    const v = document.querySelector('video');
    const sBtn = document.querySelector('button[title="Select Server Source"]');
    return {
      serverButtonText: sBtn ? sBtn.innerText : 'not found',
      video: v ? {
        found: true,
        src: v.src,
        currentSrc: v.currentSrc,
        readyState: v.readyState,
        networkState: v.networkState,
        paused: v.paused,
        currentTime: v.currentTime,
        duration: v.duration,
        videoWidth: v.videoWidth,
        videoHeight: v.videoHeight,
        error: v.error ? { code: v.error.code, message: v.error.message } : null,
      } : { found: false },
    };
  });

  console.log('Initial Video element state on JUPITER:', JSON.stringify(videoState, null, 2));

  // Wait an additional 5s to check progression
  console.log('Waiting 5s to verify time advancement...');
  await page.waitForTimeout(5000);

  const finalVideoState = await page.evaluate(() => {
    const v = document.querySelector('video');
    return v ? {
      readyState: v.readyState,
      paused: v.paused,
      currentTime: v.currentTime,
      error: v.error ? { code: v.error.code, message: v.error.message } : null,
    } : null;
  });

  console.log('Final Video element state on JUPITER:', JSON.stringify(finalVideoState, null, 2));

  await page.screenshot({ path: '/Users/mac/.gemini/antigravity/brain/e044da1d-a128-459e-82e3-813850b71a3d/jupiter_direct_play_step2.png' });

  await browser.close();
  console.log('Test completed successfully!');
}

run().catch(err => {
  console.error('Test error:', err);
  process.exit(1);
});
