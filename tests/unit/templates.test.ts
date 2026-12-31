import { describe, expect, it } from 'vitest';
import { COMPONENT_METADATA, GRID_SIZE } from '../../src/schema/defaults';
import { parseYamlDocument } from '../../src/schema/yamlSync';
import {
  DEFAULT_TEMPLATE,
  DEFAULT_TEMPLATE_ID,
  TEMPLATES,
  getTemplateById,
} from '../../src/templates';

describe('built-in templates', () => {
  it('exposes 5 templates with ecommerce as the default', () => {
    expect(TEMPLATES).toHaveLength(5);
    expect(DEFAULT_TEMPLATE_ID).toBe('ecommerce');
    expect(DEFAULT_TEMPLATE.id).toBe('ecommerce');
    expect(TEMPLATES.map((t) => t.id)).toEqual([
      'ecommerce',
      'url_shortener',
      'api_gateway_rate_limit',
      'async_job_processing',
      'blank',
    ]);
  });

  it('resolves templates by id and returns undefined for unknown ids', () => {
    for (const template of TEMPLATES) {
      expect(getTemplateById(template.id)).toBe(template);
    }
    expect(getTemplateById('non_existent_template')).toBeUndefined();
  });

  it.each(TEMPLATES.map((t) => [t.id, t] as const))(
    'template "%s" passes parseYamlDocument with 0 errors and 0 warnings',
    (_id, template) => {
      const result = parseYamlDocument(template.yaml);

      expect(result.document).not.toBeNull();
      expect(result.diagnostics).toEqual([]);
    },
  );

  it.each(TEMPLATES.map((t) => [t.id, t] as const))(
    'template "%s" snaps all layout coordinates and group dimensions to multiples of 20',
    (_id, template) => {
      const result = parseYamlDocument(template.yaml);
      expect(result.document).not.toBeNull();
      const doc = result.document;
      if (!doc) {
        return;
      }

      expect(doc.layout).toBeDefined();
      if (!doc.layout) {
        return;
      }

      for (const node of doc.nodes) {
        const pos = doc.layout.nodes[node.id];
        expect(pos).toBeDefined();
        if (pos) {
          expect(pos.x % GRID_SIZE).toBe(0);
          expect(pos.y % GRID_SIZE).toBe(0);
        }
      }

      for (const group of doc.groups) {
        const bounds = doc.layout.groups[group.id];
        expect(bounds).toBeDefined();
        if (bounds) {
          expect(bounds.x % GRID_SIZE).toBe(0);
          expect(bounds.y % GRID_SIZE).toBe(0);
          expect(bounds.width % GRID_SIZE).toBe(0);
          expect(bounds.height % GRID_SIZE).toBe(0);
        }
      }
    },
  );

  it('matches the expected structure for the default E-Commerce template', () => {
    const result = parseYamlDocument(DEFAULT_TEMPLATE.yaml);
    expect(result.document).not.toBeNull();
    const doc = result.document;
    if (!doc) {
      return;
    }

    expect(doc.system.name).toBe('E-Commerce Order System');
    expect(doc.nodes).toHaveLength(10);
    expect(doc.groups).toHaveLength(1);
    expect(doc.connections).toHaveLength(11);
    expect(DEFAULT_TEMPLATE.yaml).toContain('# E-Commerce Event-Driven Architecture');
  });

  it('provides an empty workspace for the blank template', () => {
    const blank = getTemplateById('blank');
    expect(blank).toBeDefined();
    if (!blank) {
      return;
    }

    const result = parseYamlDocument(blank.yaml);
    expect(result.document).not.toBeNull();
    const doc = result.document;
    if (!doc) {
      return;
    }

    expect(doc.nodes).toHaveLength(0);
    expect(doc.connections).toHaveLength(0);
    expect(doc.groups).toHaveLength(0);
  });

  it.each(TEMPLATES.filter((t) => t.id !== 'blank').map((t) => [t.id, t] as const))(
    'template "%s" maintains comfortable spacing between connected and stacked nodes',
    (_id, template) => {
      const result = parseYamlDocument(template.yaml);
      expect(result.document).not.toBeNull();
      const doc = result.document;
      if (!doc || !doc.layout) {
        return;
      }

      const layout = doc.layout;
      const absRects = new Map<string, { x: number; y: number; width: number; height: number }>();

      for (const node of doc.nodes) {
        const pos = layout.nodes[node.id];
        expect(pos).toBeDefined();
        if (!pos) continue;
        const size = COMPONENT_METADATA[node.type].defaultSize;
        const groupBounds = node.group ? layout.groups[node.group] : undefined;
        const absX = pos.x + (groupBounds?.x ?? 0);
        const absY = pos.y + (groupBounds?.y ?? 0);
        absRects.set(node.id, { x: absX, y: absY, width: size.width, height: size.height });

        if (groupBounds) {
          expect(pos.x).toBeGreaterThanOrEqual(20);
          expect(pos.y).toBeGreaterThanOrEqual(60);
          expect(pos.x + size.width).toBeLessThanOrEqual(groupBounds.width - 20);
          expect(pos.y + size.height).toBeLessThanOrEqual(groupBounds.height - 20);
        }
      }

      for (const conn of doc.connections) {
        const fromRect = absRects.get(conn.from);
        const toRect = absRects.get(conn.to);
        expect(fromRect).toBeDefined();
        expect(toRect).toBeDefined();
        if (!fromRect || !toRect) continue;

        const horizontalGap = toRect.x - (fromRect.x + fromRect.width);
        const minExpectedGap = conn.label ? 160 : 120;
        expect(
          horizontalGap,
          `Connection ${conn.from} -> ${conn.to} (label: ${conn.label ?? 'none'}) gap=${horizontalGap}`,
        ).toBeGreaterThanOrEqual(minExpectedGap);
      }

      const nodesByColumn = new Map<string, Array<{ y: number; height: number; inGroup: boolean }>>();
      for (const node of doc.nodes) {
        const rect = absRects.get(node.id);
        if (!rect) continue;
        const key = `${node.group ?? 'root'}:${rect.x}`;
        const list = nodesByColumn.get(key) ?? [];
        list.push({ y: rect.y, height: rect.height, inGroup: Boolean(node.group) });
        nodesByColumn.set(key, list);
      }

      for (const siblings of nodesByColumn.values()) {
        siblings.sort((a, b) => a.y - b.y);
        for (let i = 1; i < siblings.length; i++) {
          const prev = siblings[i - 1];
          const curr = siblings[i];
          if (!prev || !curr) continue;
          const verticalGap = curr.y - (prev.y + prev.height);
          expect(verticalGap).toBeGreaterThanOrEqual(curr.inGroup ? 60 : 80);
        }
      }
    },
  );
});
