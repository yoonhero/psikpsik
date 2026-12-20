// Start a real drag and let a scenario interrupt it before release.
// Touch input is used in the Chromium assembly and full-paper checks.
async function pointer(page, phone) {
  const cdp = phone && await page.context().newCDPSession(page);
  const touch = (type, points = []) => cdp.send('Input.dispatchTouchEvent', {
    type, touchPoints: points.map(([x, y], i) => ({ x, y, id: i + 1 })),
  });
  return {
    async down(pos) {
      if (phone) return touch('touchStart', [pos]);
      await page.mouse.move(...pos);
      await page.mouse.down();
    },
    move: (pos) => phone ? touch('touchMove', [pos]) : page.mouse.move(...pos),
    up: () => phone ? touch('touchEnd') : page.mouse.up(),
    touch,
  };
}

module.exports = { pointer };
