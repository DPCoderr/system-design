import { expect, test } from '@playwright/test';
import {
  attachNetworkAudit,
  connectCanvasHandles,
  installIsolatedClipboard,
  openComponentsTab,
  readCodeTabYaml,
  replaceCodeTabYaml,
} from './helpers';

test.describe('Journey 2: Drag component, connect edge, edit in Inspector, preserve YAML comments', () => {
  test('drags a component onto the canvas, connects an edge, edits in Inspector, and preserves YAML comments', async ({
    page,
  }) => {
    await installIsolatedClipboard(page);
    const audit = attachNetworkAudit(page);

    await page.goto('/');
    await expect(page.locator('[data-testid^="canvas-node-"]')).toHaveCount(10);
    audit.markLoaded();

    // Add a custom YAML comment alongside the template header comment to verify comment preservation
    const initialYaml = await readCodeTabYaml(page);
    expect(initialYaml).toContain('# E-Commerce Event-Driven Architecture');

    const yamlWithCustomComment = initialYaml.replace(
      'nodes:\n',
      '# Custom reviewer note: keep audit trail intact\nnodes:\n',
    );
    await replaceCodeTabYaml(page, yamlWithCustomComment);
    await expect(page.getByText('Valid YAML')).toBeVisible();
    await expect(page.getByText('10 nodes, 11 edges')).toBeVisible();

    // Switch back to Components palette and drag a Database component onto the canvas
    await openComponentsTab(page);

    // Hide minimap so dropped cards in the lower-right area are never obscured
    const hideMapButton = page.getByRole('button', { name: 'Hide Map' });
    if (await hideMapButton.isVisible()) {
      await hideMapButton.click();
    }

    const dbPaletteButton = page.getByRole('button', { name: 'Database', exact: true });
    const canvas = page.getByTestId('design-canvas');
    await expect(dbPaletteButton).toBeVisible();

    await dbPaletteButton.dragTo(canvas, {
      targetPosition: { x: 460, y: 520 },
    });

    await expect(page.locator('[data-testid^="canvas-node-"]')).toHaveCount(11);

    // Find the newly dropped database node ID
    const newNodeTestId = await page
      .locator('[data-testid^="canvas-node-database"]')
      .first()
      .getAttribute('data-testid');
    expect(newNodeTestId).toBeTruthy();
    const newNodeId = (newNodeTestId ?? '').replace('canvas-node-', '');

    // Connect an edge from payment_svc to the newly created Database node
    await connectCanvasHandles(page, 'payment_svc', newNodeId);
    await expect(page.locator('path.react-flow__edge-path')).toHaveCount(12);

    // Click the newly created node to open the contextual right Inspector and edit its properties
    await page.getByTestId(`canvas-node-${newNodeId}`).click();
    const inspector = page.getByRole('complementary', { name: 'Inspector' });
    await expect(inspector).toBeVisible();
    await expect(inspector.getByText('Component Inspector')).toBeVisible();

    await inspector.getByLabel('Label').fill('Audit PostgreSQL');
    await inspector.getByLabel('Max Read RPS').fill('3400');
    await inspector.getByLabel('Notes').fill('Stores immutable payment audit records.');

    // Canvas card reflects the updated label immediately
    await expect(page.getByTestId(`canvas-node-${newNodeId}`)).toContainText('Audit PostgreSQL');

    // Switch to Code tab and verify YAML updates, comments, and 20px grid snapping
    const updatedYaml = await readCodeTabYaml(page);
    expect(updatedYaml).toContain('# E-Commerce Event-Driven Architecture');
    expect(updatedYaml).toContain('# Custom reviewer note: keep audit trail intact');
    expect(updatedYaml).toContain(`id: ${newNodeId}`);
    expect(updatedYaml).toMatch(/label:\s*"?Audit PostgreSQL"?/);
    expect(updatedYaml).toContain('maxReadRps: 3400');
    expect(updatedYaml).toContain('Stores immutable payment audit records.');
    expect(updatedYaml).toContain('from: payment_svc');
    expect(updatedYaml).toContain(`to: ${newNodeId}`);

    // Verify the new node's persisted layout coordinates are snapped to multiples of 20
    const coordMatch = updatedYaml.match(
      new RegExp(`${newNodeId}:\\s*\\{\\s*x:\\s*(-?\\d+),\\s*y:\\s*(-?\\d+)\\s*\\}`),
    );
    expect(coordMatch).not.toBeNull();
    if (coordMatch && coordMatch[1] && coordMatch[2]) {
      expect(Math.abs(Number(coordMatch[1])) % 20).toBe(0);
      expect(Math.abs(Number(coordMatch[2])) % 20).toBe(0);
    }

    await expect(page.getByText('11 nodes, 12 edges')).toBeVisible();
    await expect(page.getByText('Valid YAML')).toBeVisible();

    // Verify double-click inline rename, Undo/Redo, and localStorage autosave reload recovery
    const targetCard = page.getByTestId(`canvas-node-${newNodeId}`);
    await targetCard.getByText('Audit PostgreSQL').dblclick();
    const renameInput = page.getByLabel('Rename component');
    await expect(renameInput).toBeVisible();
    await renameInput.fill('Ledger PostgreSQL');
    await renameInput.press('Enter');
    await expect(targetCard).toContainText('Ledger PostgreSQL');

    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(targetCard).toContainText('Audit PostgreSQL');
    await page.getByRole('button', { name: 'Redo' }).click();
    await expect(targetCard).toContainText('Ledger PostgreSQL');

    // Reload and confirm autosave draft in localStorage restores edits and comments
    await page.reload();
    await expect(page.locator('[data-testid^="canvas-node-"]')).toHaveCount(11);
    await expect(page.getByTestId(`canvas-node-${newNodeId}`)).toContainText('Ledger PostgreSQL');
    const reloadedYaml = await readCodeTabYaml(page);
    expect(reloadedYaml).toContain('# Custom reviewer note: keep audit trail intact');

    audit.assertCleanRuntime();
  });
});
