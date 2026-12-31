import { expect, test } from '@playwright/test';
import { attachNetworkAudit, installIsolatedClipboard, readCodeTabYaml } from './helpers';

interface RectBox {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

function rectsOverlap(a: RectBox, b: RectBox): boolean {
  const margin = 2;
  return (
    a.x + margin < b.x + b.width - margin &&
    a.x + a.width - margin > b.x + margin &&
    a.y + margin < b.y + b.height - margin &&
    a.y + a.height - margin > b.y + margin
  );
}

test.describe('Journey 4: Auto-Layout, Template switch, URL-hash share, and Zero-Network privacy audit', () => {
  test('applies Auto-Layout without overlap, switches templates with unsaved guard, round-trips #design= share URL, and enforces zero external network requests', async ({
    page,
    context,
  }) => {
    await installIsolatedClipboard(page);
    const audit = attachNetworkAudit(page);

    await page.goto('/');
    await expect(page.locator('[data-testid^="canvas-node-"]')).toHaveCount(10);
    audit.markLoaded();

    // Verify strict production CSP meta tag enforces connect-src 'none'
    const cspContent = await page
      .locator('meta[http-equiv="Content-Security-Policy"]')
      .getAttribute('content');
    expect(cspContent).toBeTruthy();
    expect(cspContent).toContain("connect-src 'none'");

    // Verify CSP blocks outbound fetch() at runtime
    const fetchRejected = await page.evaluate(async () => {
      try {
        await fetch('https://example.com/privacy-probe');
        return false;
      } catch {
        return true;
      }
    });
    expect(fetchRejected).toBe(true);

    // 1. Click Auto-Layout and verify all 10 component nodes remain non-overlapping and 20px-snapped
    await page.getByRole('button', { name: 'Auto-Layout' }).click();
    await expect(page.getByTestId('file-status')).toContainText('(Unsaved)');

    // Wait for elkjs async layout to complete and apply updated coordinates
    const layoutYaml = await readCodeTabYaml(page);
    const coordEntries = [...layoutYaml.matchAll(/\{\s*x:\s*(-?\d+),\s*y:\s*(-?\d+)\s*\}/g)];
    expect(coordEntries.length).toBeGreaterThanOrEqual(10);
    for (const match of coordEntries) {
      expect(Math.abs(Number(match[1])) % 20).toBe(0);
      expect(Math.abs(Number(match[2])) % 20).toBe(0);
    }

    // Check rendered node cards do not overlap each other
    const boxes: RectBox[] = [];
    const nodeLocators = page.locator('[data-testid^="canvas-node-"]');
    const nodeCount = await nodeLocators.count();
    for (let i = 0; i < nodeCount; i += 1) {
      const loc = nodeLocators.nth(i);
      const id = (await loc.getAttribute('data-testid')) ?? `node-${i}`;
      const box = await loc.boundingBox();
      expect(box).not.toBeNull();
      if (box) {
        boxes.push({ id, x: box.x, y: box.y, width: box.width, height: box.height });
      }
    }
    for (let i = 0; i < boxes.length; i += 1) {
      for (let j = i + 1; j < boxes.length; j += 1) {
        const a = boxes[i];
        const b = boxes[j];
        if (a && b) {
          expect(rectsOverlap(a, b), `Nodes ${a.id} and ${b.id} overlapped after Auto-Layout`).toBe(
            false,
          );
        }
      }
    }

    // 2. Switch templates while the workspace is dirty and verify the unsaved-changes guard.
    await page.getByRole('button', { name: 'Templates' }).click();
    await expect(page.getByTestId('template-gallery-modal')).toBeVisible();

    await page.getByTestId('template-card-url_shortener').click();
    await expect(page.getByTestId('unsaved-template-confirm')).toBeVisible();
    await page.getByRole('button', { name: 'Discard & Load Template' }).click();

    await expect(page.getByTestId('template-gallery-modal')).toHaveCount(0);
    await expect(page.locator('[data-testid^="canvas-node-"]')).toHaveCount(6);
    await expect(page.getByTestId('canvas-node-edge_cdn')).toBeVisible();
    await expect(page.getByTestId('canvas-node-url_svc')).toBeVisible();
    await expect(page.getByTestId('canvas-node-shard_01')).toHaveCount(0);

    // 3. Customize a node label, open Share modal, verify privacy notice, and round-trip #design= URL
    await page.getByTestId('canvas-node-edge_cdn').click();
    const inspector = page.getByRole('complementary', { name: 'Inspector' });
    await expect(inspector).toBeVisible();
    await inspector.getByLabel('Label').fill('Global Edge CDN');
    await expect(page.getByTestId('canvas-node-edge_cdn')).toContainText('Global Edge CDN');

    await page.getByRole('button', { name: 'Export' }).click();
    await expect(page.getByTestId('export-menu-dropdown')).toBeVisible();
    await page.getByRole('menuitem', { name: 'Copy Shareable Link' }).click();

    await expect(page.getByTestId('share-modal')).toBeVisible();
    await expect(page.getByTestId('share-privacy-notice')).toContainText(
      'No data is uploaded to any server',
    );

    const shareUrl = await page.locator('#share-url-input').inputValue();
    expect(shareUrl).toContain('#design=');
    await page.getByRole('button', { name: 'Done' }).click();
    await expect(page.getByTestId('share-modal')).toHaveCount(0);

    // Open the shared #design= URL in a completely fresh browser context (clean localStorage)
    const freshContext = await context.browser()?.newContext();
    expect(freshContext).toBeTruthy();
    if (!freshContext) {
      return;
    }

    try {
      const sharedPage = await freshContext.newPage();
      await installIsolatedClipboard(sharedPage);
      const sharedAudit = attachNetworkAudit(sharedPage);

      await sharedPage.goto(shareUrl);
      await expect(sharedPage.locator('[data-testid^="canvas-node-"]')).toHaveCount(6);
      await expect(sharedPage.getByTestId('canvas-node-edge_cdn')).toContainText(
        'Global Edge CDN',
      );
      await expect(sharedPage.getByTestId('canvas-node-postgres_db')).toBeVisible();

      // Verify preserved YAML header comment and custom label in the shared diagram
      const sharedYaml = await readCodeTabYaml(sharedPage);
      expect(sharedYaml).toContain('# URL Shortener (Read-Heavy Architecture)');
      expect(sharedYaml).toMatch(/label:\s*"?Global Edge CDN"?/);

      sharedAudit.assertCleanRuntime();
    } finally {
      await freshContext.close();
    }

    // Verify JSON and SVG exports trigger local client-side downloads with 0 external requests
    const jsonDownloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export' }).click();
    await page.getByRole('menuitem', { name: 'Export JSON' }).click();
    const jsonDownload = await jsonDownloadPromise;
    expect(jsonDownload.suggestedFilename()).toMatch(/\.json$/);

    const svgDownloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export' }).click();
    await page.getByRole('menuitem', { name: 'Export SVG' }).click();
    const svgDownload = await svgDownloadPromise;
    expect(svgDownload.suggestedFilename()).toMatch(/\.svg$/);

    // Zero external network requests and zero uncaught errors across the entire session
    audit.assertCleanRuntime();
  });

  test('shows desktop-recommended banner and collapses sidebar on viewports narrower than 1024px', async ({
    page,
  }) => {
    const audit = attachNetworkAudit(page);
    await page.setViewportSize({ width: 800, height: 720 });

    await page.goto('/');
    await expect(page.getByTestId('viewport-guard-banner')).toBeVisible();
    await expect(page.getByLabel('Collapsed sidebar')).toBeVisible();
    await expect(page.locator('[data-testid^="canvas-node-"]')).toHaveCount(10);

    audit.assertCleanRuntime();
  });
});
