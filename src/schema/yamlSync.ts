import {
  Document,
  LineCounter,
  Scalar,
  YAMLMap,
  YAMLSeq,
  isMap,
  isNode,
  isScalar,
  isSeq,
  parseDocument,
} from 'yaml';
import { getDefaultNodeConfig, snapToGrid } from './defaults';
import { validateSysDesignDocument } from './validators';
import type {
  Diagnostic,
  LayoutConfig,
  ParseResult,
  SysDesignConnection,
  SysDesignDocument,
  SysDesignNode,
} from './types';

function snapLayout(layout: LayoutConfig | undefined): LayoutConfig | undefined {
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

function resolveAstPosition(
  yamlDoc: Document.Parsed,
  lineCounter: LineCounter,
  path: Array<string | number>,
): { line: number; col: number } {
  for (let len = path.length; len >= 0; len -= 1) {
    const subPath = path.slice(0, len);
    const astNode = subPath.length === 0 ? yamlDoc.contents : yamlDoc.getIn(subPath, true);
    if (isNode(astNode) && astNode.range) {
      return lineCounter.linePos(astNode.range[0]);
    }
  }
  return { line: 1, col: 1 };
}

export function parseYamlDocument(text: string): ParseResult {
  const lineCounter = new LineCounter();
  const yamlDoc = parseDocument(text, { lineCounter, prettyErrors: true });

  if (yamlDoc.errors.length > 0) {
    const diagnostics: Diagnostic[] = yamlDoc.errors.map((err) => {
      const pos = err.linePos?.[0] ?? lineCounter.linePos(err.pos[0]);
      return {
        line: pos.line,
        col: pos.col,
        message: err.message.split('\n')[0] ?? err.message,
        severity: 'error',
      };
    });
    return { document: null, diagnostics };
  }

  const yamlWarnings: Diagnostic[] = yamlDoc.warnings.map((warn) => {
    const pos = warn.linePos?.[0] ?? lineCounter.linePos(warn.pos[0]);
    return {
      line: pos.line,
      col: pos.col,
      message: warn.message.split('\n')[0] ?? warn.message,
      severity: 'warning',
    };
  });

  const raw: unknown = yamlDoc.toJS();
  const validation = validateSysDesignDocument(raw);

  const issueDiagnostics: Diagnostic[] = [
    ...validation.errors,
    ...validation.warnings,
  ].map((issue) => {
    const pos = resolveAstPosition(yamlDoc, lineCounter, issue.path);
    return {
      line: pos.line,
      col: pos.col,
      message: issue.message,
      severity: issue.severity,
    };
  });

  return {
    document: validation.document,
    diagnostics: [...yamlWarnings, ...issueDiagnostics],
  };
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function stripUndefined(obj: Record<string, unknown>): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      clean[k] = v;
    }
  }
  return clean;
}

function prepareNodeForPatch(
  node: SysDesignNode,
  existingMap?: YAMLMap,
): Record<string, unknown> {
  const omitDefaultConfig =
    existingMap !== undefined &&
    !existingMap.has('config') &&
    JSON.stringify(node.config) === JSON.stringify(getDefaultNodeConfig(node.type));

  return stripUndefined({
    id: node.id,
    type: node.type,
    label: node.label,
    group: node.group,
    config: omitDefaultConfig ? undefined : node.config,
    notes: node.notes,
  });
}

function prepareConnectionForPatch(
  conn: SysDesignConnection,
  existingMap?: YAMLMap,
): Record<string, unknown> {
  const derivedId = `${conn.from}__${conn.to}`;
  const includeId = existingMap?.has('id') || conn.id !== derivedId;
  return stripUndefined({
    id: includeId ? conn.id : undefined,
    from: conn.from,
    to: conn.to,
    label: conn.label,
    protocol: conn.protocol,
    weight: existingMap?.has('weight') || conn.weight !== 1 ? conn.weight : undefined,
  });
}

function getConnectionMatchKey(item: unknown): string | null {
  if (!isMap(item)) {
    return null;
  }
  const idVal = item.get('id');
  if (typeof idVal === 'string' && idVal.length > 0) {
    return idVal;
  }
  const fromVal = item.get('from');
  const toVal = item.get('to');
  if (typeof fromVal === 'string' && typeof toVal === 'string') {
    return `${fromVal}__${toVal}`;
  }
  return null;
}

function patchMapInPlace(
  targetMap: YAMLMap,
  nextObj: Record<string, unknown>,
  yamlDoc: Document,
  flowLeafMaps = false,
): void {
  const nextKeys = new Set(Object.keys(nextObj));

  for (const pair of [...targetMap.items]) {
    if (isScalar(pair.key) && typeof pair.key.value === 'string' && !nextKeys.has(pair.key.value)) {
      targetMap.delete(pair.key.value);
    }
  }

  for (const [key, nextVal] of Object.entries(nextObj)) {
    if (nextVal === undefined) {
      targetMap.delete(key);
      continue;
    }

    const existing = targetMap.get(key, true);

    if (isPlainRecord(nextVal)) {
      const cleaned = stripUndefined(nextVal);
      if (isMap(existing)) {
        patchMapInPlace(existing, cleaned, yamlDoc, flowLeafMaps);
      } else {
        const created = yamlDoc.createNode(cleaned);
        if (flowLeafMaps && isMap(created)) {
          created.flow = true;
        }
        targetMap.set(key, created);
      }
      continue;
    }

    if (Array.isArray(nextVal)) {
      if (isSeq(existing)) {
        patchGenericSeq(existing, nextVal, yamlDoc);
      } else {
        targetMap.set(key, yamlDoc.createNode(nextVal));
      }
      continue;
    }

    if (isScalar(existing)) {
      if (existing.value !== nextVal) {
        existing.value = nextVal;
      }
    } else {
      targetMap.set(key, new Scalar(nextVal));
    }
  }
}

function patchGenericSeq(targetSeq: YAMLSeq, nextItems: unknown[], yamlDoc: Document): void {
  const isAllPrimitives = nextItems.every((item) => !isPlainRecord(item) && !Array.isArray(item));
  if (isAllPrimitives && targetSeq.items.length === nextItems.length) {
    let allScalars = true;
    for (let i = 0; i < nextItems.length; i += 1) {
      const existingItem = targetSeq.items[i];
      if (isScalar(existingItem)) {
        if (existingItem.value !== nextItems[i]) {
          existingItem.value = nextItems[i];
        }
      } else {
        allScalars = false;
        break;
      }
    }
    if (allScalars) {
      return;
    }
  }

  targetSeq.items = nextItems.map((item) => {
    const cleaned = isPlainRecord(item) ? stripUndefined(item) : item;
    return yamlDoc.createNode(cleaned);
  });
}

function patchIdKeyedSeq(
  targetSeq: YAMLSeq,
  nextItems: Array<Record<string, unknown>>,
  yamlDoc: Document,
  getExistingKey: (item: unknown) => string | null,
  getNextKey: (item: Record<string, unknown>) => string,
  prepareItem?: (item: Record<string, unknown>, existingMap?: YAMLMap) => Record<string, unknown>,
): void {
  const existingByKey = new Map<string, YAMLMap>();
  for (const item of targetSeq.items) {
    const key = getExistingKey(item);
    if (key !== null && isMap(item) && !existingByKey.has(key)) {
      existingByKey.set(key, item);
    }
  }

  const updatedItems: YAMLMap[] = [];
  for (const rawNext of nextItems) {
    const key = getNextKey(rawNext);
    const existingMap = existingByKey.get(key);
    const prepared = prepareItem ? prepareItem(rawNext, existingMap) : stripUndefined(rawNext);

    if (existingMap) {
      patchMapInPlace(existingMap, prepared, yamlDoc);
      updatedItems.push(existingMap);
    } else {
      const created = yamlDoc.createNode(prepared);
      if (isMap(created)) {
        updatedItems.push(created);
      }
    }
  }

  targetSeq.items = updatedItems;
}

function buildFreshSerializableDoc(nextDoc: SysDesignDocument): Record<string, unknown> {
  const snappedLayout = snapLayout(nextDoc.layout);
  return stripUndefined({
    version: nextDoc.version,
    system: stripUndefined({ ...nextDoc.system }),
    simulation: { ...nextDoc.simulation },
    groups: nextDoc.groups.map((g) => stripUndefined({ ...g })),
    nodes: nextDoc.nodes.map((n) => stripUndefined({ ...n })),
    connections: nextDoc.connections.map((c) => prepareConnectionForPatch(c)),
    layout: snappedLayout,
  });
}

export function serializeDocumentToYaml(doc: SysDesignDocument): string {
  const fresh = new Document(buildFreshSerializableDoc(doc));
  const layoutNode = fresh.get('layout', true);
  if (isMap(layoutNode)) {
    const nodesLayout = layoutNode.get('nodes', true);
    if (isMap(nodesLayout)) {
      for (const pair of nodesLayout.items) {
        if (isMap(pair.value)) {
          pair.value.flow = true;
        }
      }
    }
    const groupsLayout = layoutNode.get('groups', true);
    if (isMap(groupsLayout)) {
      for (const pair of groupsLayout.items) {
        if (isMap(pair.value)) {
          pair.value.flow = true;
        }
      }
    }
  }
  return fresh.toString({ lineWidth: 100 });
}

export function patchYamlSource(prevYaml: string, nextDoc: SysDesignDocument): string {
  if (prevYaml.trim().length === 0) {
    return serializeDocumentToYaml(nextDoc);
  }

  const yamlDoc: Document = parseDocument(prevYaml);
  if (yamlDoc.errors.length > 0 || !isMap(yamlDoc.contents)) {
    return serializeDocumentToYaml(nextDoc);
  }

  const root = yamlDoc.contents;

  // version
  const existingVersion = root.get('version', true);
  if (isScalar(existingVersion)) {
    existingVersion.value = nextDoc.version;
  } else {
    root.set('version', new Scalar(nextDoc.version));
  }

  // system
  const systemObj = stripUndefined({ ...nextDoc.system });
  const existingSystem = root.get('system', true);
  if (isMap(existingSystem)) {
    patchMapInPlace(existingSystem, systemObj, yamlDoc);
  } else {
    root.set('system', yamlDoc.createNode(systemObj));
  }

  // simulation
  const simObj: Record<string, unknown> = { ...nextDoc.simulation };
  const existingSim = root.get('simulation', true);
  if (isMap(existingSim)) {
    patchMapInPlace(existingSim, simObj, yamlDoc);
  } else if (root.has('simulation')) {
    root.set('simulation', yamlDoc.createNode(simObj));
  }

  // groups
  const existingGroups = root.get('groups', true);
  if (isSeq(existingGroups)) {
    patchIdKeyedSeq(
      existingGroups,
      nextDoc.groups.map((g) => ({ ...g })),
      yamlDoc,
      (item) => (isMap(item) && typeof item.get('id') === 'string' ? (item.get('id') as string) : null),
      (item) => String(item['id']),
    );
  } else if (nextDoc.groups.length > 0) {
    root.set('groups', yamlDoc.createNode(nextDoc.groups.map((g) => stripUndefined({ ...g }))));
  }

  // nodes
  const existingNodes = root.get('nodes', true);
  if (isSeq(existingNodes)) {
    patchIdKeyedSeq(
      existingNodes,
      nextDoc.nodes.map((n) => ({ ...n })),
      yamlDoc,
      (item) => (isMap(item) && typeof item.get('id') === 'string' ? (item.get('id') as string) : null),
      (item) => String(item['id']),
      (item, existingMap) => prepareNodeForPatch(item as unknown as SysDesignNode, existingMap),
    );
  } else {
    root.set('nodes', yamlDoc.createNode(nextDoc.nodes.map((n) => stripUndefined({ ...n }))));
  }

  // connections
  const existingConns = root.get('connections', true);
  if (isSeq(existingConns)) {
    patchIdKeyedSeq(
      existingConns,
      nextDoc.connections.map((c) => ({ ...c })),
      yamlDoc,
      getConnectionMatchKey,
      (item) => String(item['id']),
      (item, existingMap) => prepareConnectionForPatch(item as unknown as SysDesignConnection, existingMap),
    );
  } else {
    root.set(
      'connections',
      yamlDoc.createNode(nextDoc.connections.map((c) => prepareConnectionForPatch(c))),
    );
  }

  // layout (always snapped to 20px grid)
  const snappedLayout = snapLayout(nextDoc.layout);
  if (snappedLayout) {
    const existingLayout = root.get('layout', true);
    if (isMap(existingLayout)) {
      const existingDir = existingLayout.get('direction', true);
      if (isScalar(existingDir)) {
        existingDir.value = snappedLayout.direction;
      } else {
        existingLayout.set('direction', new Scalar(snappedLayout.direction));
      }

      const existingNodesLayout = existingLayout.get('nodes', true);
      if (isMap(existingNodesLayout)) {
        patchMapInPlace(existingNodesLayout, snappedLayout.nodes, yamlDoc, true);
      } else {
        const created = yamlDoc.createNode(snappedLayout.nodes);
        if (isMap(created)) {
          for (const pair of created.items) {
            if (isMap(pair.value)) {
              pair.value.flow = true;
            }
          }
        }
        existingLayout.set('nodes', created);
      }

      const existingGroupsLayout = existingLayout.get('groups', true);
      if (Object.keys(snappedLayout.groups).length > 0) {
        if (isMap(existingGroupsLayout)) {
          patchMapInPlace(existingGroupsLayout, snappedLayout.groups, yamlDoc, true);
        } else {
          const created = yamlDoc.createNode(snappedLayout.groups);
          if (isMap(created)) {
            for (const pair of created.items) {
              if (isMap(pair.value)) {
                pair.value.flow = true;
              }
            }
          }
          existingLayout.set('groups', created);
        }
      } else if (existingLayout.has('groups')) {
        existingLayout.delete('groups');
      }
    } else {
      const createdLayout = yamlDoc.createNode(snappedLayout);
      if (isMap(createdLayout)) {
        for (const section of ['nodes', 'groups']) {
          const sub = createdLayout.get(section, true);
          if (isMap(sub)) {
            for (const pair of sub.items) {
              if (isMap(pair.value)) {
                pair.value.flow = true;
              }
            }
          }
        }
      }
      root.set('layout', createdLayout);
    }
  } else {
    root.delete('layout');
  }

  return yamlDoc.toString({ lineWidth: 100 });
}
