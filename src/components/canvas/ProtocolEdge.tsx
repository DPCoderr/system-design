import { memo } from 'react';
import {
  BaseEdge,
  EdgeLabelRenderer,
  getSmoothStepPath,
  type Edge,
  type EdgeProps,
} from '@xyflow/react';
import type { SysDesignConnection } from '../../schema/types';
import { PROTOCOL_STYLES } from '../shared/componentMeta';

export type ProtocolFlowEdgeData = {
  connection: SysDesignConnection;
};

export type ProtocolFlowEdge = Edge<ProtocolFlowEdgeData, 'protocolEdge'>;

function ProtocolEdgeInner({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  selected,
  data,
  markerEnd,
}: EdgeProps<ProtocolFlowEdge>) {
  const connection = data?.connection;
  const protocol = connection?.protocol ?? 'http';
  const style = PROTOCOL_STYLES[protocol];

  const [edgePath, labelX, labelY] = getSmoothStepPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
    borderRadius: 12,
  });

  const displayLabel = connection?.label;

  return (
    <>
      <BaseEdge
        id={id}
        path={edgePath}
        markerEnd={markerEnd}
        style={{
          stroke: selected ? '#60a5fa' : style.stroke,
          strokeWidth: selected ? 2.5 : 1.8,
          strokeDasharray: style.dashed ? '6 4' : undefined,
        }}
      />
      {displayLabel && (
        <EdgeLabelRenderer>
          <div
            style={{
              position: 'absolute',
              transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
              pointerEvents: 'all',
            }}
            className={`nodrag nopan rounded-full border px-1.5 py-0.5 font-mono text-[10px] shadow-sm ${style.badgeClass}`}
          >
            {displayLabel}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}

export const ProtocolEdge = memo(ProtocolEdgeInner);
