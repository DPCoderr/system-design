import { expect, type Page } from '@playwright/test';

const LOCAL_ORIGIN = 'http://127.0.0.1:4173';

export interface NetworkAudit {
  readonly allRequests: string[];
  readonly externalRequests: string[];
  readonly postLoadRequests: string[];
  readonly pageErrors: string[];
  markLoaded: () => void;
  assertZeroExternalRequests: () => void;
  assertCleanRuntime: () => void;
}

export function isLocalUrl(rawUrl: string): boolean {
  if (rawUrl.startsWith('data:') || rawUrl.startsWith('blob:')) {
    return true;
  }
  try {
    const parsed = new URL(rawUrl);
    return parsed.origin === LOCAL_ORIGIN;
  } catch {
    return false;
  }
}

export function attachNetworkAudit(page: Page): NetworkAudit {
  const allRequests: string[] = [];
  const externalRequests: string[] = [];
  const postLoadRequests: string[] = [];
  const pageErrors: string[] = [];
  let loaded = false;

  page.on('request', (request) => {
    const url = request.url();
    allRequests.push(url);
    if (!isLocalUrl(url)) {
      externalRequests.push(url);
    }
    if (loaded) {
      postLoadRequests.push(url);
    }
  });

  page.on('pageerror', (error) => {
    pageErrors.push(error.message);
  });

  const assertZeroExternalRequests = () => {
    expect(
      externalRequests,
      `Unexpected external network requests: ${externalRequests.join(', ')}`,
    ).toEqual([]);
  };

  const assertCleanRuntime = () => {
    assertZeroExternalRequests();
    expect(pageErrors, `Uncaught page errors: ${pageErrors.join(' | ')}`).toEqual([]);
  };

  return {
    allRequests,
    externalRequests,
    postLoadRequests,
    pageErrors,
    markLoaded: () => {
      loaded = true;
    },
    assertZeroExternalRequests,
    assertCleanRuntime,
  };
}

export async function installIsolatedClipboard(page: Page): Promise<void> {
  await page.addInitScript(() => {
    let buffer = '';
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async (text: string) => {
          buffer = text;
        },
        readText: async () => buffer,
      },
    });
  });
}

export async function openCodeTab(page: Page): Promise<void> {
  await page.getByRole('tab', { name: 'Code' }).click();
  await expect(page.locator('.cm-content[aria-label="YAML architecture editor"]')).toBeVisible();
}

export async function openComponentsTab(page: Page): Promise<void> {
  await page.getByRole('tab', { name: 'Components' }).click();
  await expect(page.getByText('Beginner tooltips')).toBeVisible();
}

export async function readCodeTabYaml(page: Page): Promise<string> {
  await openCodeTab(page);
  const copyBtn = page.getByRole('button', { name: /Copy YAML|Copied/ });
  await copyBtn.click();
  await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible();
  return page.evaluate(async () => navigator.clipboard.readText());
}

export async function replaceCodeTabYaml(page: Page, yaml: string): Promise<void> {
  await openCodeTab(page);
  const editor = page.locator('.cm-content[aria-label="YAML architecture editor"]');
  await editor.click();
  await page.keyboard.press('Control+a');
  await page.keyboard.press('Backspace');
  await page.keyboard.insertText(yaml);
}

export async function parseQueueDepthNumber(text: string): Promise<number> {
  const match = text.match(/([\d.]+)(k)?/i);
  if (!match || !match[1]) {
    return 0;
  }
  const base = Number(match[1]);
  return match[2] ? base * 1000 : base;
}

export async function connectCanvasHandles(
  page: Page,
  sourceNodeId: string,
  targetNodeId: string,
): Promise<void> {
  const sourceHandle = page
    .getByTestId(`canvas-node-${sourceNodeId}`)
    .locator('.react-flow__handle.source');
  const targetHandle = page
    .getByTestId(`canvas-node-${targetNodeId}`)
    .locator('.react-flow__handle.target');

  await expect(sourceHandle).toBeVisible();
  await expect(targetHandle).toBeVisible();

  const sourceBox = await sourceHandle.boundingBox();
  const targetBox = await targetHandle.boundingBox();
  if (!sourceBox || !targetBox) {
    throw new Error(`Could not measure handles for ${sourceNodeId} -> ${targetNodeId}`);
  }

  await page.mouse.move(sourceBox.x + sourceBox.width / 2, sourceBox.y + sourceBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(targetBox.x + targetBox.width / 2, targetBox.y + targetBox.height / 2, {
    steps: 12,
  });
  await page.mouse.up();
}
