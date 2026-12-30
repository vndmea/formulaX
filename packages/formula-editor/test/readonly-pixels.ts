import { expect } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';

export async function expectUnclippedInk(page: Page, svg: Locator, scale: 'css' | 'device' = 'css'): Promise<void> {
  await svg.scrollIntoViewIfNeeded();
  const bounds = await svg.boundingBox();
  if (!bounds) throw new Error('Missing formula SVG');
  const viewport = page.viewportSize()!;
  const x = Math.max(0, Math.floor(bounds.x) - 12);
  const y = Math.max(0, Math.floor(bounds.y) - 12);
  const clip = {
    x, y,
    width: Math.min(viewport.width, Math.ceil(bounds.x + bounds.width) + 12) - x,
    height: Math.min(viewport.height, Math.ceil(bounds.y + bounds.height) + 12) - y,
  };
  await expect(svg).toHaveCSS('overflow', 'hidden');
  const target = '[data-fx-ink-probe]';
  const screenshotOptions = {
    clip,
    animations: 'disabled' as const,
    scale,
    // The screenshot margin may include nearby text or another formula.
    style: `body :not(${target}, ${target} *, :has(${target})) { visibility: hidden !important; }`,
  };
  const previousOverflow = await svg.evaluate((element: SVGSVGElement) => {
    element.setAttribute('data-fx-ink-probe', '');
    return element.style.overflow;
  });
  try {
    const clipped = await page.screenshot(screenshotOptions);
    await svg.evaluate((element: SVGSVGElement) => { element.style.overflow = 'visible'; });
    const uncropped = await page.screenshot(screenshotOptions);
    if (clipped.equals(uncropped)) return;
    const lostPixels = await page.evaluate(async ({ first, second, bounds, clip }) => {
      async function pixels(base64: string) {
        const image = new Image();
        image.src = 'data:image/png;base64,' + base64;
        await image.decode();
        const canvas = document.createElement('canvas');
        canvas.width = image.width;
        canvas.height = image.height;
        const context = canvas.getContext('2d')!;
        context.drawImage(image, 0, 0);
        return { data: context.getImageData(0, 0, canvas.width, canvas.height).data, width: canvas.width, height: canvas.height };
      }
      const [firstImage, secondImage] = await Promise.all([pixels(first), pixels(second)]);
      const { data: a, width, height } = firstImage;
      const { data: b } = secondImage;
      const pixelWidth = clip.width / width;
      const pixelHeight = clip.height / height;
      let lost = 0;
      for (let i = 0; i < a.length; i += 4) {
        const x = clip.x + (i / 4) % width * pixelWidth;
        const y = clip.y + Math.floor(i / 4 / width) * pixelHeight;
        // Changing SVG overflow can change antialiasing of curves inside its
        // viewport. Only edge pixels can have been lost to clipping.
        const touchesEdge = x < bounds.x || x + pixelWidth > bounds.x + bounds.width
          || y < bounds.y || y + pixelHeight > bounds.y + bounds.height;
        if (touchesEdge && (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2] || a[i + 3] !== b[i + 3])) {
          lost++;
        }
      }
      return lost;
    }, { first: clipped.toString('base64'), second: uncropped.toString('base64'), bounds, clip });
    expect(lostPixels).toBe(0);
  } finally {
    await svg.evaluate((element: SVGSVGElement, overflow) => {
      element.style.overflow = overflow;
      element.removeAttribute('data-fx-ink-probe');
    }, previousOverflow);
  }
}
