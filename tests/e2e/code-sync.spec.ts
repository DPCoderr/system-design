import { expect, test } from '@playwright/test';
import {
  attachNetworkAudit,
  installIsolatedClipboard,
  openCodeTab,
  openComponentsTab,
  readCodeTabYaml,
  replaceCodeTabYaml,
} from './helpers';

test.describe('Journey 3: Code tab YAML editing, syntax error Last Known Good State, and recovery', () => {
  test('syncs YAML edits to canvas, retains Last Known Good State on syntax error, handles conflict, and resumes sync on fix', async ({
    page,
  }) => {
    await installIsolatedClipboard(page);
    const audit = attachNetworkAudit(page);

    await page.goto('/');
    await expect(page.locator('[data-testid^="canvas-node-"]')).toHaveCount(10);
    audit.markLoaded();

    const baseYaml = await readCodeTabYaml(page);
    expect(baseYaml).toContain('connections:');
    expect(baseYaml).toContain('layout:');

    // 1. Add a valid new microservice and edge directly in YAML
    const withAnalyticsYaml = baseYaml
      .replace(
        /\r?\nconnections:\r?\n/,
        [
          '',
          '  - id: analytics_svc',
          '    type: microservice',
          '    label: "Analytics Worker"',
          '    config:',
          '      instances: 2',
          '      maxRpsPerInstance: 750',
          '      baseLatencyMs: 20',
          '',
          'connections:',
          '',
        ].join('\n'),
      )
      .replace(
        /\r?\nlayout:\r?\n/,
        [
          '',
          '  - from: broker',
          '    to: analytics_svc',
          '    protocol: async',
          '',
          'layout:',
          '',
        ].join('\n'),
      );
    expect(withAnalyticsYaml).toContain('id: analytics_svc');

    await replaceCodeTabYaml(page, withAnalyticsYaml);

    // Debounced sync (~300ms) updates the canvas and footer summary
    await expect(page.getByTestId('canvas-node-analytics_svc')).toBeVisible({ timeout: 3000 });
    await expect(page.getByTestId('canvas-node-analytics_svc')).toContainText('Analytics Worker');
    await expect(page.getByText('11 nodes, 12 edges')).toBeVisible();
    await expect(page.getByText('Valid YAML')).toBeVisible();

    // 2. Introduce a YAML syntax error and confirm Last Known Good State is preserved
    const brokenYaml = withAnalyticsYaml.replace('nodes:', 'nodes: [unclosed');
    await replaceCodeTabYaml(page, brokenYaml);

    await expect(page.getByRole('button', { name: /Line \d+:/ })).toBeVisible({ timeout: 3000 });
    await expect(page.getByLabel('YAML errors present')).toBeVisible();

    // Canvas must keep rendering all 11 last-known-good nodes without blanking out.
    await expect(page.locator('[data-testid^="canvas-node-"]')).toHaveCount(11);
    await expect(page.getByTestId('canvas-node-analytics_svc')).toBeVisible();
    await expect(page.getByTestId('canvas-node-gateway')).toBeVisible();

    // 3. Trigger a canvas edit while Code has syntax errors and verify the conflict banner appears.
    await openComponentsTab(page);
    await page.getByRole('button', { name: 'CDN', exact: true }).click();
    await openCodeTab(page);

    const conflictAlert = page.getByRole('alert');
    await expect(conflictAlert).toBeVisible();
    await expect(conflictAlert).toContainText('Code has syntax errors');

    // Revert Code restores the last valid YAML without losing the canvas state
    await page.getByRole('button', { name: 'Revert Code' }).click();
    await expect(conflictAlert).toHaveCount(0);
    await expect(page.getByText('Valid YAML')).toBeVisible();
    await expect(page.locator('[data-testid^="canvas-node-"]')).toHaveCount(11);

    // 4. Introduce a syntax error again, then fix it directly in the editor with a new label
    await replaceCodeTabYaml(page, brokenYaml);
    await expect(page.getByRole('button', { name: /Line \d+:/ })).toBeVisible({ timeout: 3000 });

    const fixedYaml = withAnalyticsYaml.replace(
      'label: "Analytics Worker"',
      'label: "Analytics Worker V2"',
    );
    await replaceCodeTabYaml(page, fixedYaml);

    await expect(page.getByText('Valid YAML')).toBeVisible({ timeout: 3000 });
    await expect(page.getByTestId('canvas-node-analytics_svc')).toContainText(
      'Analytics Worker V2',
    );
    await expect(page.getByText('11 nodes, 12 edges')).toBeVisible();

    audit.assertCleanRuntime();
  });
});
