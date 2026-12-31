import '@xyflow/react/dist/style.css';

import { useCallback, useEffect, useMemo, useRef, type DragEvent } from 'react';
import {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  Panel,
  ReactFlow,
  ReactFlowProvider,
  SelectionMode,
  useReactFlow,
  type Connection,
  type EdgeTypes,
  type NodeChange,
  type NodeTypes,
  type OnSelectionChangeParams,
} from '@xyflow/react';
import { Map as MapIcon } from 'lucide-react';
import { COMPONENT_TYPES } from '../../schema/validators';
import type { ComponentType } from '../../schema/types';
import { useDesignStore, useUiStore } from '../../store';
import { SimulationBottomBar } from '../metrics';
import { DND_COMPONENT_MIME, DND_GROUP_TOKEN } from '../shared/componentMeta';
import { ComponentNode } from './ComponentNode';
import {
  buildFlowEdges,
  buildFlowNodes,
  findContainingGroup,
  type CanvasFlowNode,
} from './flowAdapter';
import { GroupNode } from './GroupNode';
import { PacketOverlay } from './PacketOverlay';
import { ProtocolEdge, type ProtocolFlowEdge } from './ProtocolEdge';

const NODE_TYPES: NodeTypes = {
  componentCard: ComponentNode,
  groupContainer: GroupNode,
};

const EDGE_TYPES: EdgeTypes = {
  protocolEdge: ProtocolEdge,
};

const VALID_COMPONENT_TYPE_SET = new Set<string>(COMPONENT_TYPES);

function DesignCanvasInner() {
  const { fitView, screenToFlowPosition } = useReactFlow();

  const document = useDesignStore((s) => s.document);
  const selection = useDesignStore((s) => s.selection);
  const selectedNodeIds = useDesignStore((s) => s.selectedNodeIds);
  const setSelection = useDesignStore((s) => s.setSelection);
  const setSelectedNodeIds = useDesignStore((s) => s.setSelectedNodeIds);
  const clearSelection = useDesignStore((s) => s.clearSelection);
  const addNode = useDesignStore((s) => s.addNode);
  const addGroup = useDesignStore((s) => s.addGroup);
  const addConnection = useDesignStore((s) => s.addConnection);
  const deleteNodes = useDesignStore((s) => s.deleteNodes);
  const deleteGroup = useDesignStore((s) => s.deleteGroup);
  const deleteConnections = useDesignStore((s) => s.deleteConnections);
  const startNodeDrag = useDesignStore((s) => s.startNodeDrag);
  const previewNodePositions = useDesignStore((s) => s.previewNodePositions);
  const commitNodeDrag = useDesignStore((s) => s.commitNodeDrag);

  const mode = useUiStore((s) => s.mode);
  const minimapVisible = useUiStore((s) => s.minimapVisible);
  const toggleMinimap = useUiStore((s) => s.toggleMinimap);
  const fitViewNonce = useUiStore((s) => s.fitViewNonce);

  const prevFitViewNonceRef = useRef(fitViewNonce);
  useEffect(() => {
    if (fitViewNonce !== prevFitViewNonceRef.current) {
      prevFitViewNonceRef.current = fitViewNonce;
      void fitView({ padding: 0.16, duration: 200, maxZoom: 1 });
    }
  }, [fitView, fitViewNonce]);

  const selectedMultiIds = useMemo(() => new Set(selectedNodeIds), [selectedNodeIds]);

  const isSimulate = mode === 'simulate';
  const groupIdSet = useMemo(() => new Set(document.groups.map((g) => g.id)), [document.groups]);

  const flowNodes = useMemo(
    () => buildFlowNodes(document, selection, selectedMultiIds),
    [document, selection, selectedMultiIds],
  );

  const flowEdges = useMemo(() => buildFlowEdges(document, selection), [document, selection]);

  const handleNodesChange = useCallback(
    (changes: NodeChange<CanvasFlowNode>[]) => {
      if (isSimulate) {
        return;
      }
      const posUpdates: Array<{ id: string; x: number; y: number; isGroup: boolean }> = [];
      for (const change of changes) {
        if (change.type === 'position' && change.position) {
          posUpdates.push({
            id: change.id,
            x: change.position.x,
            y: change.position.y,
            isGroup: groupIdSet.has(change.id),
          });
        }
      }
      if (posUpdates.length > 0) {
        previewNodePositions(posUpdates);
      }
    },
    [groupIdSet, isSimulate, previewNodePositions],
  );

  const handleNodeDragStart = useCallback(() => {
    if (isSimulate) {
      return;
    }
    startNodeDrag();
  }, [isSimulate, startNodeDrag]);

  const handleNodeDragStop = useCallback(
    (_event: unknown, _node: CanvasFlowNode, draggedNodes: CanvasFlowNode[]) => {
      if (isSimulate) {
        return;
      }
      const updates = draggedNodes.map((n) => ({
        id: n.id,
        x: n.position.x,
        y: n.position.y,
        isGroup: groupIdSet.has(n.id),
      }));
      commitNodeDrag(updates);
    },
    [commitNodeDrag, groupIdSet, isSimulate],
  );

  const handleConnect = useCallback(
    (connection: Connection) => {
      if (isSimulate || !connection.source || !connection.target) {
        return;
      }
      addConnection(connection.source, connection.target);
    },
    [addConnection, isSimulate],
  );

  const handleNodesDelete = useCallback(
    (deleted: CanvasFlowNode[]) => {
      if (isSimulate || deleted.length === 0) {
        return;
      }
      const groupIds: string[] = [];
      const nodeIds: string[] = [];
      for (const item of deleted) {
        if (groupIdSet.has(item.id)) {
          groupIds.push(item.id);
        } else {
          nodeIds.push(item.id);
        }
      }
      for (const gid of groupIds) {
        deleteGroup(gid);
      }
      if (nodeIds.length > 0) {
        deleteNodes(nodeIds);
      }
    },
    [deleteGroup, deleteNodes, groupIdSet, isSimulate],
  );

  const handleEdgesDelete = useCallback(
    (deleted: ProtocolFlowEdge[]) => {
      if (isSimulate || deleted.length === 0) {
        return;
      }
      deleteConnections(deleted.map((e) => e.id));
    },
    [deleteConnections, isSimulate],
  );

  const handleNodeClick = useCallback(
    (_event: unknown, node: CanvasFlowNode) => {
      setSelectedNodeIds([]);
      setSelection({
        type: groupIdSet.has(node.id) ? 'group' : 'node',
        id: node.id,
      });
    },
    [groupIdSet, setSelectedNodeIds, setSelection],
  );

  const handleEdgeClick = useCallback(
    (_event: unknown, edge: ProtocolFlowEdge) => {
      setSelectedNodeIds([]);
      setSelection({ type: 'edge', id: edge.id });
    },
    [setSelectedNodeIds, setSelection],
  );

  const handlePaneClick = useCallback(() => {
    clearSelection();
  }, [clearSelection]);

  const handleSelectionChange = useCallback(
    ({ nodes }: OnSelectionChangeParams) => {
      if (nodes.length > 1) {
        setSelectedNodeIds(nodes.map((n) => n.id));
      } else if (useDesignStore.getState().selectedNodeIds.length > 0) {
        setSelectedNodeIds([]);
      }
    },
    [setSelectedNodeIds],
  );

  const handleDragOver = useCallback(
    (event: DragEvent<HTMLDivElement>) => {
      if (isSimulate) {
        return;
      }
      event.preventDefault();
      event.dataTransfer.dropEffect = 'move';
    },
    [isSimulate],
  );

  const handleDrop = useCallback(
    (event: DragEvent<HTMLDivElement>) => {
      if (isSimulate) {
        return;
      }
      event.preventDefault();
      const payload = event.dataTransfer.getData(DND_COMPONENT_MIME);
      if (!payload) {
        return;
      }

      const flowPoint = screenToFlowPosition({
        x: event.clientX,
        y: event.clientY,
      });

      if (payload === DND_GROUP_TOKEN) {
        addGroup(flowPoint);
        return;
      }

      if (VALID_COMPONENT_TYPE_SET.has(payload)) {
        const containing = findContainingGroup(document, flowPoint);
        if (containing) {
          addNode(payload as ComponentType, containing.relPos, containing.groupId);
        } else {
          addNode(payload as ComponentType, flowPoint);
        }
      }
    },
    [addGroup, addNode, document, isSimulate, screenToFlowPosition],
  );

  return (
    <div
      className="relative h-full w-full flex-1 bg-canvas"
      onDragOver={handleDragOver}
      onDrop={handleDrop}
      data-testid="design-canvas"
    >
      <ReactFlow<CanvasFlowNode, ProtocolFlowEdge>
        nodes={flowNodes}
        edges={flowEdges}
        nodeTypes={NODE_TYPES}
        edgeTypes={EDGE_TYPES}
        onNodesChange={handleNodesChange}
        onNodeDragStart={handleNodeDragStart}
        onNodeDragStop={handleNodeDragStop}
        onConnect={handleConnect}
        onNodesDelete={handleNodesDelete}
        onEdgesDelete={handleEdgesDelete}
        onNodeClick={handleNodeClick}
        onEdgeClick={handleEdgeClick}
        onPaneClick={handlePaneClick}
        onSelectionChange={handleSelectionChange}
        nodesDraggable={!isSimulate}
        nodesConnectable={!isSimulate}
        elementsSelectable
        deleteKeyCode={isSimulate ? null : ['Backspace', 'Delete']}
        snapToGrid
        snapGrid={[20, 20]}
        selectionKeyCode={isSimulate ? null : 'Shift'}
        selectionMode={SelectionMode.Partial}
        panOnDrag
        autoPanOnNodeFocus={false}
        zoomOnDoubleClick={false}
        fitView
        fitViewOptions={{ padding: 0.16, maxZoom: 1 }}
        minZoom={0.25}
        maxZoom={2}
        proOptions={{ hideAttribution: true }}
        colorMode="dark"
      >
        <Background variant={BackgroundVariant.Dots} gap={20} size={1.2} color="#1e293b" />
        <PacketOverlay />
        <Controls
          showInteractive={false}
          className="!border !border-border-subtle !bg-surface !shadow-lg [&>button]:!border-border-subtle [&>button]:!bg-surface [&>button]:!text-text-secondary hover:[&>button]:!bg-card hover:[&>button]:!text-text-primary"
        />
        {minimapVisible && (
          <MiniMap
            pannable
            zoomable
            nodeColor={(n) => (n.type === 'groupContainer' ? '#334155' : '#3b82f6')}
            maskColor="rgba(11, 16, 27, 0.72)"
            className="!border !border-border-subtle !bg-surface/95 !shadow-lg"
          />
        )}
        <Panel position="bottom-right" className="!mb-1 !mr-1">
          <button
            type="button"
            onClick={toggleMinimap}
            className="inline-flex items-center gap-1 rounded border border-border-subtle bg-surface/95 px-2 py-1 text-[11px] font-medium text-text-secondary shadow-sm transition-colors hover:bg-card hover:text-text-primary"
            title={minimapVisible ? 'Hide Minimap' : 'Show Minimap'}
          >
            <MapIcon className="h-3.5 w-3.5" aria-hidden="true" />
            {minimapVisible ? 'Hide Map' : 'Map'}
          </button>
        </Panel>
      </ReactFlow>
      <SimulationBottomBar />
    </div>
  );
}

export function DesignCanvas() {
  return (
    <ReactFlowProvider>
      <DesignCanvasInner />
    </ReactFlowProvider>
  );
}
