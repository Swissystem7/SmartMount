export default async ({ base, phone, check }) => {
  for (const size of [{ width: 360, height: 780 }, { width: 1280, height: 850 }]) {
    const page = await phone({ viewport: size, isMobile: size.width < 500, hasTouch: size.width < 500 });
    const w = `${size.width}px: `;
    const wide = size.width > 500 ? '-wide' : '';
    await page.goto(`${base}/lab/index.html`);
    await page.waitForTimeout(6000);
    const pts = async () => page.locator('#ratioLines polyline').evaluateAll((l) => l.map((p) => p.getAttribute('points').trim().split(/\s+/).length));
    const a = await pts();
    check(a.length >= 1 && a.reduce((x, y) => x + y, 0) > 8, w + 'the graph fills up: ' + JSON.stringify(a));
    await page.click('#failTop'); await page.waitForTimeout(1800); await page.click('#failTop'); await page.waitForTimeout(1500);
    const b = await pts();
    check(b.length >= 2, w + 'a sensor fault leaves a gap: ' + JSON.stringify(b));
    await page.locator('#ratioPlot').scrollIntoViewIfNeeded();
    await page.shot('graph' + wide);
    const angle = async () => page.textContent('#mTgt b');
    await page.locator('#calGlare').fill('1.5'); await page.locator('#calGain').fill('10'); await page.waitForTimeout(500);
    check((await page.textContent('#calGlareVal')) === '1.5', w + 'the slider shows its value');
    check(await page.isVisible('#calTag'), w + 'the "different from the firmware" tag shows');
    check((await page.textContent('#ratioThresholdVal')) === '1.5', w + 'the dashed line follows the slider');
    await page.click('#calDirect'); await page.waitForTimeout(3500);
    const live = await page.textContent('#calLive');
    const [t, f] = [...live.matchAll(/([\d.]+)°/g)].map((m) => Number(m[1]));
    check(t > f && f > 0, w + 'the card compares both tilts: ' + live);
    check(/מתנדנדת/.test(await page.textContent('#calLive')), w + 'it says the arm keeps swinging');
    const steep = await angle();
    await page.locator('#calLive').scrollIntoViewIfNeeded();
    if (size.width > 500) { const b = await page.locator('#room').boundingBox(); check(b.y >= 0 && b.y < 200, w + 'the room stays in view, y=' + b.y); }
    await page.shot('calibration' + wide);
    await page.reload(); await page.waitForTimeout(700);
    check((await page.inputValue('#calGlare')) === '1.5', w + 'the values are kept after a reload');
    await page.click('#calReset'); await page.waitForTimeout(500);
    check(!(await page.isVisible('#calTag')) && (await page.textContent('#calGlareVal')) === '3.0', w + 'reset brings the firmware values back');
    console.log('target with trial values:', steep, 'with firmware values:', await angle());
    await page.locator('#simClock').fill('60');
    await page.locator('#quietOn').check(); await page.waitForTimeout(4000);
    check(/שקט/.test(await page.textContent('#mDec')), w + 'at 01:00 with night mode: ' + (await page.textContent('#mDec')).trim());
    await page.locator('#quietOn').scrollIntoViewIfNeeded();
    await page.shot('night' + wide);
    await page.locator('#simClock').fill('720'); await page.waitForTimeout(1500);
    check(!/לילה/.test(await page.textContent('#mDec')), w + 'at 12:00 the normal law is back: ' + (await page.textContent('#mDec')).trim());
    await page.shot('top' + wide, true);
  }
};
