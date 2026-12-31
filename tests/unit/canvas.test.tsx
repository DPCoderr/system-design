import { describe, expect, it } from 'vitest';
import { buildFlowEdges, buildFlowNodes } from '../../src/components/canvas/flowAdapter';
import { COMPONENT_METADATA } from '../../src/schema/defaults';
import { parseYamlDocument } from '../../src/schema/yamlSync';
import { TEMPLATES } from '../../src/templates';

interface Rect {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

function overlaps(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

describe('Canvas flow adapter across all 5 templates (T4.2)', () => {
  it('orders parent groups before child nodes and produces zero overlapping top-level cards for all 5 templates', () => {
    for (const template of TEMPLATES) {
      const parsed = parseYamlDocument(template.yaml);
      expect(parsed.document, `Template ${template.id} should parse cleanly`).not.toBeNull();
      const doc = parsed.document!;

      const nodes = buildFlowNodes(doc, null, new Set());
      const edges = buildFlowEdges(doc, null);

      expect(nodes).toHaveLength(doc.groups.length + doc.nodes.length);
      expect(edges).toHaveLength(doc.connections.length);

      // Verify parent groups always appear before children
      const seenIds = new Set<string>();
      for (const n of nodes) {
        if (n.parentId !== undefined) {
          expect(seenIds.has(n.parentId)).toBe(true);
        }
        seenIds.add(n.id);
      }

      // Verify zero overlaps among top-level nodes/groups
      const topLevelRects: Rect[] = nodes
        .filter((n) => n.parentId === undefined)
        .map((n) => {
          if (n.type === 'groupContainer') {
            return {
              id: n.id,
              x: n.position.x,
              y: n.position.y,
              width: Number(n.style?.width ?? 320),
              height: Number(n.style?.height ?? 240),
            };
          }
          const size = COMPONENT_METADATA[n.data.node.type].defaultSize;
          return {
            id: n.id,
            x: n.position.x,
            y: n.position.y,
            width: size.width,
            height: size.height,
          };
        });

      for (let i = 0; i < topLevelRects.length; i += 1) {
        for (let j = i + 1; j < topLevelRects.length; j += 1) {
          const a = topLevelRects[i]!;
          const b = topLevelRects[j]!;
          expect(
            overlaps(a, b),
            `Template ${template.id}: "${a.id}" overlaps "${b.id}"`,
          ).toBe(false);
        }
      }
    }
  });
});
