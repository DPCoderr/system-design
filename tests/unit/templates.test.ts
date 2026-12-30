import { describe, expect, it } from 'vitest';
import { GRID_SIZE } from '../../src/schema/defaults';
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
});
