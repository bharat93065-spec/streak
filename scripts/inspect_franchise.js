const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  
  await page.goto('https://b4602420.streak-app.pages.dev', { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForTimeout(2000);
  
  await page.evaluate(() => window.scrollTo(0, 800));
  await page.waitForTimeout(1500);
  
  const franchiseRail = await page.waitForSelector('.franchiseRail', { timeout: 10000 });
  
  const franchiseChips = await page.$$('.franchiseChip');
  console.log(`Found ${franchiseChips.length} franchise chips.`);
  
  for (let i = 0; i < franchiseChips.length; i++) {
    const chip = franchiseChips[i];
    const name = await chip.innerText();
    await chip.click();
    await page.waitForTimeout(1000);
    
    const cards = await page.$$eval('.franchiseScroll .franchiseCard', els => els.map(el => ({
      title: el.querySelector('.franchiseTitle')?.innerText,
      imgSrc: el.querySelector('.franchisePosterImg')?.src,
      imgNaturalWidth: el.querySelector('.franchisePosterImg')?.naturalWidth,
      imgNaturalHeight: el.querySelector('.franchisePosterImg')?.naturalHeight,
      cardWidth: el.getBoundingClientRect().width,
      cardHeight: el.getBoundingClientRect().height
    })));
    
    console.log(`\n--- Franchise: ${name} (${cards.length} cards) ---`);
    cards.slice(0, 4).forEach(c => console.log(`  ✔ ${c.title} (Width: ${c.cardWidth}px, NaturalImg: ${c.imgNaturalWidth}x${c.imgNaturalHeight}, Img: ${c.imgSrc.slice(-25)})`));
  }
  
  if (franchiseRail) {
    await franchiseRail.screenshot({ path: '/Users/mac/.gemini/antigravity/brain/e044da1d-a128-459e-82e3-813850b71a3d/franchise-hub-check.png' });
  }
  
  await browser.close();
})();
