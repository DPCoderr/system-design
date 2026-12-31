import type { SysDesignNode } from '../../schema/types';
import {
  ApiGatewayFields,
  LoadBalancerFields,
  MessageQueueFields,
  MicroserviceFields,
} from './ComputeConfigFields';
import { DatabaseFields, DatabaseShardFields } from './DataConfigFields';
import { BlobStorageFields, CacheFields, CdnFields } from './EdgeStorageConfigFields';
import { NumberField } from './FieldPrimitives';

interface NodeConfigFieldsProps {
  node: SysDesignNode;
  allNodes: SysDesignNode[];
  disabled?: boolean;
  onUpdateConfig: (patch: Record<string, unknown>) => void;
}

export function NodeConfigFields({
  node,
  allNodes,
  disabled,
  onUpdateConfig,
}: NodeConfigFieldsProps) {
  switch (node.type) {
    case 'client':
      return (
        <NumberField
          label="Base Traffic Share"
          value={node.config.baseTrafficShare}
          min={0.1}
          step={0.1}
          disabled={disabled}
          onChange={(baseTrafficShare) => onUpdateConfig({ baseTrafficShare })}
        />
      );
    case 'load_balancer':
      return (
        <LoadBalancerFields
          config={node.config}
          disabled={disabled}
          onUpdate={onUpdateConfig}
        />
      );
    case 'api_gateway':
      return (
        <ApiGatewayFields
          nodeId={node.id}
          config={node.config}
          allNodes={allNodes}
          disabled={disabled}
          onUpdate={onUpdateConfig}
        />
      );
    case 'cache':
      return <CacheFields config={node.config} disabled={disabled} onUpdate={onUpdateConfig} />;
    case 'message_queue':
      return (
        <MessageQueueFields
          config={node.config}
          disabled={disabled}
          onUpdate={onUpdateConfig}
        />
      );
    case 'microservice':
      return (
        <MicroserviceFields
          config={node.config}
          disabled={disabled}
          onUpdate={onUpdateConfig}
        />
      );
    case 'database':
      return <DatabaseFields config={node.config} disabled={disabled} onUpdate={onUpdateConfig} />;
    case 'database_shard':
      return (
        <DatabaseShardFields
          config={node.config}
          disabled={disabled}
          onUpdate={onUpdateConfig}
        />
      );
    case 'cdn':
      return <CdnFields config={node.config} disabled={disabled} onUpdate={onUpdateConfig} />;
    case 'blob_storage':
      return (
        <BlobStorageFields
          config={node.config}
          disabled={disabled}
          onUpdate={onUpdateConfig}
        />
      );
    default: {
      const exhaustive: never = node;
      return exhaustive;
    }
  }
}
