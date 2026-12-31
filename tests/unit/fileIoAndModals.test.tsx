import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ShareModal, TemplateGalleryModal } from '../../src/components/modals';
import { TopToolbar } from '../../src/components/toolbar';
import { clearDraft } from '../../src/io/autosave';
import {
  downloadJsonFile,
  openDesignFile,
  saveDesignFile,
  supportsFileSystemAccess,
} from '../../src/io/fileAccess';
import {
  computeDiagramBounds,
  EXPORT_BACKGROUND_COLOR,
  EXPORT_PADDING_PX,
  exportDiagramImage,
} from '../../src/io/imageExport';
import { buildShareUrl, decodeDesignFromHash, encodeDesignToHash } from '../../src/io/urlShare';
import { serializeDocumentToJson } from '../../src/schema/jsonSync';
import { resolveBootDocument, useDesignStore, useSimulationStore, useUiStore } from '../../src/store';
import { DEFAULT_TEMPLATE, getTemplateById } from '../../src/templates';

const toPngMock = vi.fn<
  (node: HTMLElement, options?: Record<string, unknown>) => Promise<string>
>(async () => 'data:image/png;base64,iVBORw0KGgo=');
const toSvgMock = vi.fn<
  (node: HTMLElement, options?: Record<string, unknown>) => Promise<string>
>(async () => 'data:image/svg+xml;charset=utf-8,<svg></svg>');

vi.mock('html-to-image', () => ({
  toPng: (node: HTMLElement, options?: Record<string, unknown>) => toPngMock(node, options),
  toSvg: (node: HTMLElement, options?: Record<string, unknown>) => toSvgMock(node, options),
}));

interface MockWritable {
  written: string;
  write: ReturnType<typeof vi.fn>;
  close: ReturnType<typeof vi.fn>;
}

function createMockFileHandle(name: string, initialContent = ''): {
  handle: FileSystemFileHandle;
  writable: MockWritable;
} {
  let content = initialContent;
  const writable: MockWritable = {
    written: '',
    write: vi.fn(async (data: string) => {
      writable.written = data;
      content = data;
    }),
    close: vi.fn(async () => {}),
  };

  const handle = {
    kind: 'file',
    name,
    getFile: vi.fn(async () => ({
      name,
      text: async () => content,
    })),
    createWritable: vi.fn(async () => writable),
  } as unknown as FileSystemFileHandle;

  return { handle, writable };
}

function resetStores(): void {
  clearDraft();
  window.localStorage.clear();
  window.history.replaceState(null, '', '/');
  useDesignStore.getState().initFromBoot({ hash: '' });
  useSimulationStore.getState().reset();
  useSimulationStore.getState().clearFaultStates();
  useUiStore.setState({
    mode: 'design',
    sidebarTab: 'components',
    sidebarOpen: true,
    activeModal: null,
    toast: null,
  });
}

describe('File I/O adapters (T7.1)', () => {
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;

  beforeEach(() => {
    resetStores();
    toPngMock.mockClear();
    toSvgMock.mockClear();
    URL.createObjectURL = vi.fn(() => 'blob:mock-url');
    URL.revokeObjectURL = vi.fn();
    delete (window as unknown as Record<string, unknown>)['showOpenFilePicker'];
    delete (window as unknown as Record<string, unknown>)['showSaveFilePicker'];
  });

  afterEach(() => {
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
    delete (window as unknown as Record<string, unknown>)['showOpenFilePicker'];
    delete (window as unknown as Record<string, unknown>)['showSaveFilePicker'];
    vi.restoreAllMocks();
  });

  it('uses File System Access API for Save/Open round-trip, preserving comments and layout', async () => {
    const commentedYaml = DEFAULT_TEMPLATE.yaml.replace(
      '  - id: cache',
      '  # Critical cache layer comment\n  - id: cache',
    );
    const { handle, writable } = createMockFileHandle('my_arch.sysdesign.yaml', commentedYaml);

    const showSaveFilePicker = vi.fn(async () => handle);
    const showOpenFilePicker = vi.fn(async () => [handle]);
    Object.defineProperty(window, 'showSaveFilePicker', {
      configurable: true,
      writable: true,
      value: showSaveFilePicker,
    });
    Object.defineProperty(window, 'showOpenFilePicker', {
      configurable: true,
      writable: true,
      value: showOpenFilePicker,
    });

    expect(supportsFileSystemAccess()).toBe(true);

    // 1. Initial save opens picker and writes YAML.
    const firstSave = await saveDesignFile({
      yaml: commentedYaml,
      fileName: 'my_arch.sysdesign.yaml',
      fileHandle: null,
    });
    expect(firstSave.saved).toBe(true);
    expect(firstSave.mode).toBe('fsa');
    expect(firstSave.fileHandle).toBe(handle);
    expect(showSaveFilePicker).toHaveBeenCalledTimes(1);
    expect(writable.written).toContain('# Critical cache layer comment');

    // 2. Subsequent save with existing handle overwrites directly without re-opening picker.
    const updatedYaml = commentedYaml.replace('E-Commerce Order System', 'Updated E-Commerce');
    const secondSave = await saveDesignFile({
      yaml: updatedYaml,
      fileName: firstSave.fileName,
      fileHandle: firstSave.fileHandle,
    });
    expect(secondSave.saved).toBe(true);
    expect(showSaveFilePicker).toHaveBeenCalledTimes(1);
    expect(writable.written).toContain('Updated E-Commerce');
    expect(writable.written).toContain('# Critical cache layer comment');

    // 3. Re-opening preserves comments and layout.
    const opened = await openDesignFile();
    expect(opened).not.toBeNull();
    expect(opened?.format).toBe('yaml');
    expect(opened?.fileHandle).toBe(handle);
    expect(opened?.content).toContain('# Critical cache layer comment');
    expect(opened?.content).toContain('layout:');
  });

  it('handles user cancellation (AbortError) cleanly on File System Access pickers', async () => {
    const abortError = new DOMException('User cancelled', 'AbortError');
    Object.defineProperty(window, 'showSaveFilePicker', {
      configurable: true,
      writable: true,
      value: vi.fn(async () => {
        throw abortError;
      }),
    });
    Object.defineProperty(window, 'showOpenFilePicker', {
      configurable: true,
      writable: true,
      value: vi.fn(async () => {
        throw abortError;
      }),
    });

    const saveRes = await saveDesignFile({
      yaml: DEFAULT_TEMPLATE.yaml,
      fileName: 'test.sysdesign.yaml',
    });
    expect(saveRes.saved).toBe(false);
    expect(saveRes.cancelled).toBe(true);

    const openRes = await openDesignFile();
    expect(openRes).toBeNull();
  });

  it('falls back to Blob download and JSON export when File System Access API is absent', async () => {
    expect(supportsFileSystemAccess()).toBe(false);
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    const saveRes = await saveDesignFile({
      yaml: DEFAULT_TEMPLATE.yaml,
      fileName: 'fallback_diagram',
    });
    expect(saveRes.saved).toBe(true);
    expect(saveRes.mode).toBe('download');
    expect(saveRes.fileName).toBe('fallback_diagram.sysdesign.yaml');
    expect(saveRes.fileHandle).toBeNull();
    expect(clickSpy).toHaveBeenCalledTimes(1);

    const jsonFileName = downloadJsonFile(
      useDesignStore.getState().document,
      'fallback_diagram.sysdesign.yaml',
    );
    expect(jsonFileName).toBe('fallback_diagram.sysdesign.json');
    expect(clickSpy).toHaveBeenCalledTimes(2);
  });

  it('falls back to hidden file input when opening files in Firefox/Safari and imports JSON', async () => {
    const urlShortener = getTemplateById('url_shortener')!;
    useDesignStore.getState().loadDocumentFromYaml(urlShortener.yaml);
    const jsonPayload = serializeDocumentToJson(useDesignStore.getState().document, true);

    const mockFile = {
      name: 'imported.json',
      text: async () => jsonPayload,
    } as unknown as File;

    const clickSpy = vi
      .spyOn(HTMLInputElement.prototype, 'click')
      .mockImplementation(function (this: HTMLInputElement) {
        Object.defineProperty(this, 'files', {
          configurable: true,
          value: [mockFile],
        });
        this.dispatchEvent(new Event('change'));
      });

    const opened = await openDesignFile();
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(opened).not.toBeNull();
    expect(opened?.format).toBe('json');
    expect(opened?.fileName).toBe('imported.json');
    expect(opened?.fileHandle).toBeNull();
    expect(opened?.content).toContain('"URL Shortener"');
  });
});

describe('PNG/SVG auto-fit export & URL-hash sharing (T7.1)', () => {
  beforeEach(() => {
    resetStores();
    toPngMock.mockClear();
    toSvgMock.mockClear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('computes full diagram bounds and exports PNG and SVG with 40px padding, #0b101b background, and skipFonts: true', async () => {
    const doc = useDesignStore.getState().document;
    const bounds = computeDiagramBounds(doc);
    expect(bounds.x).toBe(40);
    expect(bounds.y).toBe(40);
    expect(bounds.width).toBeGreaterThan(1000);
    expect(bounds.height).toBeGreaterThan(400);

    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const mockViewport = document.createElement('div');
    mockViewport.className = 'react-flow__viewport';

    const pngResult = await exportDiagramImage(
      doc,
      'png',
      'e_commerce_system.sysdesign.yaml',
      mockViewport,
    );

    expect(pngResult.fileName).toBe('e_commerce_system.png');
    expect(pngResult.width).toBe(Math.ceil(bounds.width + EXPORT_PADDING_PX * 2));
    expect(pngResult.height).toBe(Math.ceil(bounds.height + EXPORT_PADDING_PX * 2));
    expect(toPngMock).toHaveBeenCalledTimes(1);
    const pngOpts = toPngMock.mock.calls[0]?.[1] as Record<string, unknown>;
    expect(pngOpts['backgroundColor']).toBe(EXPORT_BACKGROUND_COLOR);
    expect(pngOpts['skipFonts']).toBe(true);
    expect(pngOpts['pixelRatio']).toBe(2);

    const svgResult = await exportDiagramImage(
      doc,
      'svg',
      'e_commerce_system.sysdesign.yaml',
      mockViewport,
    );
    expect(svgResult.fileName).toBe('e_commerce_system.svg');
    expect(toSvgMock).toHaveBeenCalledTimes(1);
    const svgOpts = toSvgMock.mock.calls[0]?.[1] as Record<string, unknown>;
    expect(svgOpts['backgroundColor']).toBe(EXPORT_BACKGROUND_COLOR);
    expect(svgOpts['skipFonts']).toBe(true);
    expect(clickSpy).toHaveBeenCalledTimes(2);
  });

  it('round-trips full YAML with comments via #design= URL hash with 0 network calls', () => {
    const commentedYaml = `# Custom share comment\n${DEFAULT_TEMPLATE.yaml}`;
    const url = buildShareUrl(commentedYaml, 'https://sysdesign.local/');
    expect(url).toContain('https://sysdesign.local/#design=');

    const hash = url.slice(url.indexOf('#'));
    expect(decodeDesignFromHash(hash)).toBe(commentedYaml);
    expect(encodeDesignToHash(commentedYaml)).toBe(hash);

    const booted = resolveBootDocument(hash);
    expect(booted.bootSource).toBe('url_hash');
    expect(booted.yamlSource).toBe(commentedYaml);
    expect(booted.document.nodes).toHaveLength(10);
  });
});

describe('Template Gallery Modal, Share Modal, and Toolbar file actions (T7.1)', () => {
  beforeEach(() => {
    resetStores();
    toPngMock.mockClear();
    toSvgMock.mockClear();
    delete (window as unknown as Record<string, unknown>)['showOpenFilePicker'];
    delete (window as unknown as Record<string, unknown>)['showSaveFilePicker'];
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('shows explicit privacy notice in ShareModal and copies the #design= URL', async () => {
    const writeText = vi.fn(async () => {});
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });

    useUiStore.getState().setActiveModal('share');
    render(<ShareModal />);

    expect(screen.getByTestId('share-modal')).toBeInTheDocument();
    expect(screen.getByTestId('share-privacy-notice')).toHaveTextContent(
      /full architecture is embedded in this link/i,
    );
    expect(screen.getByTestId('share-privacy-notice')).toHaveTextContent(/never send in HTTP requests/i);

    const input = screen.getByLabelText(/shareable url/i) as HTMLInputElement;
    expect(input.value).toContain('#design=');

    fireEvent.click(screen.getByRole('button', { name: /copy link/i }));
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith(input.value);
    });
    expect(screen.getByRole('button', { name: /copied/i })).toBeInTheDocument();
  });

  it('confirms unsaved changes before switching templates in TemplateGalleryModal', () => {
    render(<TemplateGalleryModal />);
    expect(screen.queryByTestId('template-gallery-modal')).not.toBeInTheDocument();

    // Open modal while document is clean -> loads immediately.
    act(() => {
      useUiStore.getState().setActiveModal('templates');
    });
    expect(screen.getByTestId('template-gallery-modal')).toBeInTheDocument();
    expect(screen.getByTestId('template-card-url_shortener')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('template-card-url_shortener'));
    expect(useDesignStore.getState().document.system.name).toBe('URL Shortener');
    expect(useUiStore.getState().activeModal).toBeNull();

    // Make document dirty, reopen modal -> requires confirmation before discarding.
    act(() => {
      useDesignStore.getState().updateNode('clients', { label: 'Modified Clients' });
      useUiStore.getState().setActiveModal('templates');
    });
    expect(useDesignStore.getState().isDirty).toBe(true);

    fireEvent.click(screen.getByTestId('template-card-blank'));
    expect(screen.getByTestId('unsaved-template-confirm')).toBeInTheDocument();
    expect(useDesignStore.getState().document.system.name).toBe('URL Shortener');

    // Keep Current Diagram cancels switch.
    fireEvent.click(screen.getByRole('button', { name: /keep current diagram/i }));
    expect(screen.queryByTestId('unsaved-template-confirm')).not.toBeInTheDocument();
    expect(useDesignStore.getState().document.system.name).toBe('URL Shortener');

    // Confirming replaces current diagram and resets dirty flag.
    fireEvent.click(screen.getByTestId('template-card-blank'));
    fireEvent.click(screen.getByRole('button', { name: /discard & load template/i }));
    expect(useDesignStore.getState().document.system.name).toBe('Untitled Architecture');
    expect(useDesignStore.getState().isDirty).toBe(false);
    expect(useUiStore.getState().activeModal).toBeNull();
  });

  it('opens Export menu from TopToolbar and triggers Save, Open, and Share modal cleanly', async () => {
    const { handle, writable } = createMockFileHandle('saved_via_toolbar.sysdesign.yaml');
    Object.defineProperty(window, 'showSaveFilePicker', {
      configurable: true,
      writable: true,
      value: vi.fn(async () => handle),
    });

    render(<TopToolbar />);

    // Open Export dropdown and select Copy Shareable Link -> opens Share modal.
    fireEvent.click(screen.getByRole('button', { name: /^export$/i }));
    expect(screen.getByTestId('export-menu-dropdown')).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: /export png/i })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: /export svg/i })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: /export json/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('menuitem', { name: /copy shareable link/i }));
    expect(useUiStore.getState().activeModal).toBe('share');

    // Make dirty then click Save -> marks file Saved and writes YAML.
    act(() => {
      useDesignStore.getState().updateNode('clients', { label: 'Saved Clients' });
    });
    expect(screen.getByTestId('file-status')).toHaveTextContent('(Unsaved)');

    fireEvent.click(screen.getByRole('button', { name: /^save$/i }));
    await waitFor(() => {
      expect(useDesignStore.getState().isDirty).toBe(false);
    });
    expect(writable.written).toContain('Saved Clients');
    expect(screen.getByTestId('file-status')).toHaveTextContent('(Saved)');
  });

  it('imports JSON and layout-less YAML via Open button, and rejects invalid YAML with error toast', async () => {
    // 1. Open valid JSON file -> loads diagram and drops fileHandle so Save targets YAML.
    const urlShortener = getTemplateById('url_shortener')!;
    useDesignStore.getState().loadDocumentFromYaml(urlShortener.yaml);
    const jsonPayload = serializeDocumentToJson(useDesignStore.getState().document, true);
    useDesignStore.getState().initFromBoot({ hash: '' });

    const { handle: jsonHandle } = createMockFileHandle('shortener.json', jsonPayload);
    Object.defineProperty(window, 'showOpenFilePicker', {
      configurable: true,
      writable: true,
      value: vi.fn(async () => [jsonHandle]),
    });

    render(<TopToolbar />);
    fireEvent.click(screen.getByRole('button', { name: /^open$/i }));
    await waitFor(() => {
      expect(useDesignStore.getState().document.system.name).toBe('URL Shortener');
    });
    expect(useDesignStore.getState().fileHandle).toBeNull();
    expect(useDesignStore.getState().fileName).toBe('shortener.sysdesign.yaml');

    // 2. Open layout-less YAML -> automatically runs elkjs Auto-Layout with 20px snapping.
    const layoutlessYaml = [
      'version: "1.0"',
      'system:',
      '  name: "Layoutless API"',
      'nodes:',
      '  - id: client_a',
      '    type: client',
      '    label: "Clients"',
      '  - id: svc_a',
      '    type: microservice',
      '    label: "API"',
      'connections:',
      '  - from: client_a',
      '    to: svc_a',
      '    protocol: http',
    ].join('\n');
    const { handle: layoutlessHandle } = createMockFileHandle(
      'layoutless.sysdesign.yaml',
      layoutlessYaml,
    );
    Object.defineProperty(window, 'showOpenFilePicker', {
      configurable: true,
      writable: true,
      value: vi.fn(async () => [layoutlessHandle]),
    });

    fireEvent.click(screen.getByRole('button', { name: /^open$/i }));
    await waitFor(() => {
      expect(useDesignStore.getState().document.system.name).toBe('Layoutless API');
      expect(useDesignStore.getState().document.layout?.nodes['client_a']).toBeDefined();
      expect(useDesignStore.getState().document.layout?.nodes['svc_a']).toBeDefined();
    });
    const posA = useDesignStore.getState().document.layout!.nodes['client_a']!;
    expect(posA.x % 20).toBe(0);
    expect(posA.y % 20).toBe(0);

    // 3. Open broken YAML -> keeps current diagram and emits error toast.
    const { handle: brokenHandle } = createMockFileHandle(
      'broken.sysdesign.yaml',
      'version: "1.0"\nsystem:\n  name: [broken',
    );
    Object.defineProperty(window, 'showOpenFilePicker', {
      configurable: true,
      writable: true,
      value: vi.fn(async () => [brokenHandle]),
    });

    fireEvent.click(screen.getByRole('button', { name: /^open$/i }));
    await waitFor(() => {
      expect(useUiStore.getState().toast?.tone).toBe('error');
    });
    expect(useDesignStore.getState().document.system.name).toBe('Layoutless API');
  });

  it('encodes lastGoodYamlSource in ShareModal when YAML editor has unresolved syntax errors', () => {
    useDesignStore.getState().setYamlFromEditor('version: "1.0"\nsystem:\n  name: [broken');
    expect(useDesignStore.getState().hasYamlErrors).toBe(true);

    useUiStore.getState().setActiveModal('share');
    render(<ShareModal />);

    expect(screen.getByText(/last valid diagram state/i)).toBeInTheDocument();
    const input = screen.getByLabelText(/shareable url/i) as HTMLInputElement;
    const hash = input.value.slice(input.value.indexOf('#'));
    const decoded = decodeDesignFromHash(hash);
    expect(decoded).toBe(useDesignStore.getState().lastGoodYamlSource);
  });
});
