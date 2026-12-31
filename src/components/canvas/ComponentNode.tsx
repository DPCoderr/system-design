import { memo } from 'react';
import type { Node, NodeProps } from '@xyflow/react';
import { COMPONENT_METADATA } from '../../schema/defaults';
import type { LayoutDirection, SysDesignNode } from '../../schema/types';
import { useSimulationStore, useUiStore } from '../../store';
import { BaseCard } from './BaseCard';
import { renderCardBody, renderLiveBadge } from './CardBodies';

export type ComponentFlowNodeData = {
  node: SysDesignNode;
  direction: LayoutDirection;
};

export type ComponentFlowNode = Node<ComponentFlowNodeData, 'componentCard'>;

function ComponentNodeInner({ data, selected }: NodeProps<ComponentFlowNode>) {
  const { node, direction } = data;
  const isSimulate = useUiStore((s) => s.mode === 'simulate');
  const metrics = useSimulationStore((s) => (isSimulate ? s.nodeMetrics[node.id] : undefined));
  const size = COMPONENT_METADATA[node.type].defaultSize;

  return (
    <BaseCard
      nodeId={node.id}
      type={node.type}
      label={node.label}
      selected={Boolean(selected)}
      direction={direction}
      width={size.width}
      minHeight={size.height}
      liveBadge={renderLiveBadge(node, metrics)}
    >
      {renderCardBody(node, metrics)}
    </BaseCard>
  );
}

export const ComponentNode = memo(ComponentNodeInner);
