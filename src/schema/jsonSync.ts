import { snapToGrid } from './defaults';
import { validateSysDesignDocument } from './validators';
import type { Diagnostic, LayoutConfig, ParseResult, SysDesignDocument } from './types';

function snapLayoutForJson(layout: LayoutConfig | undefined): LayoutConfig | undefined {
  if (!layout) {
    return undefined;
  }

  const nodes: LayoutConfig['nodes'] = {};
  for (const [id, pos] of Object.entries(layout.nodes)) {
    nodes[id] = {
      x: snapToGrid(pos.x),
      y: snapToGrid(pos.y),
    };
  }

  const groups: LayoutConfig['groups'] = {};
  for (const [id, box] of Object.entries(layout.groups)) {
    groups[id] = {
      x: snapToGrid(box.x),
      y: snapToGrid(box.y),
      width: Math.max(20, snapToGrid(box.width)),
      height: Math.max(20, snapToGrid(box.height)),
    };
  }

  return {
    direction: layout.direction,
    nodes,
    groups,
  };
}

function extractJsonSyntaxLine(text: string, message: string): { line: number; col: number } {
  const posMatch = /position\s+(\d+)/i.exec(message);
  if (!posMatch?.[1]) {
    return { line: 1, col: 1 };
  }
  const offset = Number(posMatch[1]);
  if (!Number.isFinite(offset) || offset < 0) {
    return { line: 1, col: 1 };
  }
  const before = text.slice(0, offset);
  const lines = before.split('\n');
  const lastLine = lines[lines.length - 1] ?? '';
  return { line: lines.length, col: lastLine.length + 1 };
}

export function parseJsonDocument(text: string): ParseResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Invalid JSON syntax';
    const pos = extractJsonSyntaxLine(text, message);
    return {
      document: null,
      diagnostics: [
        {
          line: pos.line,
          col: pos.col,
          message,
          severity: 'error',
        },
      ],
    };
  }

  const validation = validateSysDesignDocument(raw);
  const diagnostics: Diagnostic[] = [...validation.errors, ...validation.warnings].map((issue) => ({
    line: 1,
    col: 1,
    message: issue.path.length > 0 ? `${issue.path.join('.')}: ${issue.message}` : issue.message,
    severity: issue.severity,
  }));

  return {
    document: validation.document,
    diagnostics,
  };
}

export function serializeDocumentToJson(doc: SysDesignDocument, pretty = true): string {
  const payload: SysDesignDocument = {
    ...doc,
    ...(doc.layout ? { layout: snapLayoutForJson(doc.layout) } : {}),
  };
  return JSON.stringify(payload, null, pretty ? 2 : 0);
}
