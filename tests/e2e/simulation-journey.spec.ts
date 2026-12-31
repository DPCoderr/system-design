import { expect, test } from '@playwright/test';
import { attachNetworkAudit, parseQueueDepthNumber } from './helpers';

test.describe('Journey 1: Default boot, Simulate mode, Traffic Spike, and Beginner Guide', () => {
  test('boots default E-Commerce template, animates packets, grows Kafka queue on 3x spike, and updates Beginner Guide insights', async ({
    page,
  }) => {
    const audit = attachNetworkAudit(page);

    await page.goto('/');
    await expect(page.getByText('SysDesign.io')).toBeVisible();
    await expect(page.getByText('100% Local')).toBeVisible();
    audit.markLoaded();

    // Default E-Commerce Event-Driven template renders all 10 nodes and 1 cluster group
    await expect(page.locator('[data-testid^="canvas-node-"]')).toHaveCount(10);
    await expect(page.getByTestId('canvas-group-db_cluster')).toBeVisible();
    await expect(page.getByTestId('canvas-node-clients')).toBeVisible();
    await expect(page.getByTestId('canvas-node-broker')).toBeVisible();
    await expect(page.getByTestId('canvas-node-shard_01')).toBeVisible();
    await expect(page.locator('path.react-flow__edge-path')).toHaveCount(11);

    // Switch to Simulate (Live) mode
    await page.getByRole('button', { name: 'Simulate (Live)' }).click();
    await expect(page.getByTestId('simulation-controls')).toBeVisible();
    await expect(page.getByTestId('live-metrics-panel')).toBeVisible();
    await expect(page.getByTestId('beginner-guide-callout')).toBeVisible();
    await expect(page.getByTestId('packet-overlay')).toBeVisible();

    // Structural editing controls are locked in Simulate mode
    await expect(page.getByRole('button', { name: 'Templates' })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Auto-Layout' })).toBeDisabled();

    // Wait for live 10Hz ticks to populate KPIs and sparkline SVG paths
    await expect(page.getByTestId('kpi-throughput')).not.toContainText('0 rps');
    await expect(page.getByTestId('kpi-latency')).not.toContainText('0.0ms');
    await expect(page.getByTestId('sparkline-throughput').locator('path').first()).toBeVisible();

    // Verify the 60fps HTML5 canvas PacketOverlay actively draws animated pixels
    await expect
      .poll(
        async () =>
          page.evaluate(() => {
            const canvas = document.querySelector<HTMLCanvasElement>(
              'canvas[data-testid="packet-overlay"]',
            );
            if (!canvas || canvas.width === 0 || canvas.height === 0) {
              return 0;
            }
            const ctx = canvas.getContext('2d');
            if (!ctx) {
              return 0;
            }
            const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
            let nonTransparentPixels = 0;
            for (let i = 3; i < data.length; i += 4) {
              if ((data[i] ?? 0) > 0) {
                nonTransparentPixels += 1;
              }
            }
            return nonTransparentPixels;
          }),
        { timeout: 5000 },
      )
      .toBeGreaterThan(20);

    // Increase simulation speed to 4x and trigger Traffic Spike (3x)
    await page.getByLabel('Speed').selectOption('4');
    await page.getByRole('button', { name: 'Spike (3x)' }).click();
    await expect(page.getByRole('button', { name: /Spike 3x/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    // Queue Depth grows during the 3x spike as incoming load exceeds shard drain capacity
    await expect
      .poll(
        async () => {
          const text = await page.getByTestId('kpi-queue').innerText();
          return parseQueueDepthNumber(text);
        },
        { timeout: 6000 },
      )
      .toBeGreaterThan(0);

    // Beginner Guide updates from healthy idle to an active bottleneck or queue buffering insight
    await expect(page.getByTestId('beginner-guide-message')).toContainText(
      /Bottleneck|Message broker|Queue Overflow/i,
      { timeout: 6000 },
    );

    // Cycle Load Balancer fault state from Healthy to Degraded to Down.
    const lbFaultBtn = page.getByTestId('fault-toggle-lb');
    await lbFaultBtn.click({ force: true });
    await expect(lbFaultBtn).toContainText('Degraded');
    await lbFaultBtn.click({ force: true });
    await expect(lbFaultBtn).toContainText('Down');

    await expect(page.getByTestId('beginner-guide-message')).toContainText(
      /Single Point of Failure: Load Balancer \(Nginx\) is down/i,
      { timeout: 6000 },
    );

    // Restore faults and verify Beginner Guide dismissal persists across reload
    await page.getByRole('button', { name: /Restore \(1\)/ }).click();
    await expect(lbFaultBtn).toContainText('Fault');

    await page.getByRole('button', { name: 'Dismiss Beginner Guide' }).click();
    await expect(page.getByTestId('beginner-guide-callout')).toHaveCount(0);
    await expect(page.getByTestId('reopen-beginner-guide')).toBeVisible();

    await page.reload();
    await page.getByRole('button', { name: 'Simulate (Live)' }).click();
    await expect(page.getByTestId('beginner-guide-callout')).toHaveCount(0);
    await expect(page.getByTestId('reopen-beginner-guide')).toBeVisible();

    audit.assertCleanRuntime();
  });
});
