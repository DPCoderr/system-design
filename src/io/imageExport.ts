import { toPng, toSvg } from 'html-to-image';
import { COMPONENT_METADATA } from '../schema/defaults';
import type { SysDesignDocument } from '../schema/types';
import { toBaseFileStem, triggerDataUrlDownload } from './fileAccess';

export const EXPORT_PADDING_PX = 40;
export const EXPORT_BACKGROUND_COLOR = '#0b101b';
const MIN_EXPORT_WIDTH = 360;
const MIN_EXPORT_HEIGHT = 240;

export interface DiagramBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type ImageExportFormat = 'png' | 'svg';

export interface ExportImageResult {
  fileName: string;
  dataUrl: string;
  width: number;
  height: number;
}

/**
 * Computes the bounding rectangle of all groups and nodes in flow coordinates.
 * Works purely from canonical document layout + component default sizes so it
 * never depends on React Flow internal hooks or external network calls.
 */
export function computeDiagramBounds(doc: SysDesignDocument): DiagramBounds {
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;

  const groupBoxes = doc.layout?.groups ?? {};
  const nodePositions = doc.layout?.nodes ?? {};

  for (const group of doc.groups) {
    const box = groupBoxes[group.id];
    if (!box) {
      continue;
    }
    minX = Math.min(minX, box.x);
    minY = Math.min(minY, box.y);
    maxX = Math.max(maxX, box.x + box.width);
    maxY = Math.max(maxY, box.y + box.height);
  }

  for (const node of doc.nodes) {
    const pos = nodePositions[node.id];
    if (!pos) {
      continue;
    }
    const size = COMPONENT_METADATA[node.type].defaultSize;
    const parentBox = node.group ? groupBoxes[node.group] : undefined;
    const absX = parentBox ? parentBox.x + pos.x : pos.x;
    const absY = parentBox ? parentBox.y + pos.y : pos.y;

    minX = Math.min(minX, absX);
    minY = Math.min(minY, absY);
    maxX = Math.max(maxX, absX + size.width);
    maxY = Math.max(maxY, absY + size.height);
  }

  if (!Number.isFinite(minX) || !Number.isFinite(minY)) {
    return { x: 0, y: 0, width: MIN_EXPORT_WIDTH, height: MIN_EXPORT_HEIGHT };
  }

  return {
    x: minX,
    y: minY,
    width: Math.max(1, maxX - minX),
    height: Math.max(1, maxY - minY),
  };
}

export function findCanvasViewportElement(): HTMLElement | null {
  if (typeof document === 'undefined') {
    return null;
  }
  return document.querySelector<HTMLElement>('.react-flow__viewport');
}

export async function exportDiagramImage(
  doc: SysDesignDocument,
  format: ImageExportFormat,
  fileName: string,
  viewportElement?: HTMLElement | null,
): Promise<ExportImageResult> {
  const target = viewportElement ?? findCanvasViewportElement();
  if (!target) {
    throw new Error('Diagram canvas is not ready for export.');
  }

  const bounds = computeDiagramBounds(doc);
  const imageWidth = Math.max(MIN_EXPORT_WIDTH, Math.ceil(bounds.width + EXPORT_PADDING_PX * 2));
  const imageHeight = Math.max(MIN_EXPORT_HEIGHT, Math.ceil(bounds.height + EXPORT_PADDING_PX * 2));
  const translateX = Math.round(EXPORT_PADDING_PX - bounds.x);
  const translateY = Math.round(EXPORT_PADDING_PX - bounds.y);

  // skipFonts: true prevents html-to-image from calling fetch() on stylesheet @font-face
  // URLs, preserving connect-src 'none' CSP compliance and zero network requests.
  const options = {
    backgroundColor: EXPORT_BACKGROUND_COLOR,
    width: imageWidth,
    height: imageHeight,
    pixelRatio: format === 'png' ? 2 : 1,
    skipFonts: true,
    style: {
      width: `${imageWidth}px`,
      height: `${imageHeight}px`,
      transform: `translate(${translateX}px, ${translateY}px) scale(1)`,
      transformOrigin: 'top left',
    },
  };

  const dataUrl = format === 'png' ? await toPng(target, options) : await toSvg(target, options);
  const outputFileName = `${toBaseFileStem(fileName)}.${format}`;
  triggerDataUrlDownload(dataUrl, outputFileName);

  return {
    fileName: outputFileName,
    dataUrl,
    width: imageWidth,
    height: imageHeight,
  };
}
