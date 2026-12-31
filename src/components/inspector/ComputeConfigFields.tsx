import type {
  ApiGatewayConfig,
  LoadBalancerConfig,
  MessageQueueConfig,
  MicroserviceConfig,
  SysDesignNode,
} from '../../schema/types';
import { NumberField, SelectField, type SelectOption } from './FieldPrimitives';
import { GatewayRoutesField } from './GatewayRoutesField';
import { QueueTopicsField } from './QueueTopicsField';
import { PercentField } from './RangeFieldPrimitives';

const LB_ALGORITHMS: readonly SelectOption<'round_robin' | 'weighted' | 'least_connections'>[] = [
  { value: 'round_robin', label: 'Round Robin' },
  { value: 'weighted', label: 'Weighted' },
  { value: 'least_connections', label: 'Least Connections' },
];

type ConfigUpdater = (patch: Record<string, unknown>) => void;

export function LoadBalancerFields({
  config,
  disabled,
  onUpdate,
}: {
  config: LoadBalancerConfig;
  disabled?: boolean;
  onUpdate: ConfigUpdater;
}) {
  return (
    <div className="space-y-3">
      <SelectField
        label="Algorithm"
        value={config.algorithm}
        options={LB_ALGORITHMS}
        disabled={disabled}
        onChange={(algorithm) => onUpdate({ algorithm })}
      />
      <NumberField
        label="Max RPS"
        value={config.maxRps}
        min={1}
        max={1000000}
        step={100}
        unit="req/s"
        disabled={disabled}
        onChange={(maxRps) => onUpdate({ maxRps })}
      />
      <NumberField
        label="Base Latency"
        value={config.baseLatencyMs}
        min={0}
        max={5000}
        step={0.5}
        unit="ms"
        disabled={disabled}
        onChange={(baseLatencyMs) => onUpdate({ baseLatencyMs })}
      />
    </div>
  );
}

export function ApiGatewayFields({
  nodeId,
  config,
  allNodes,
  disabled,
  onUpdate,
}: {
  nodeId: string;
  config: ApiGatewayConfig;
  allNodes: SysDesignNode[];
  disabled?: boolean;
  onUpdate: ConfigUpdater;
}) {
  return (
    <div className="space-y-3">
      <NumberField
        label="Rate Limit"
        value={config.rateLimitRps}
        min={1}
        max={1000000}
        step={100}
        unit="req/s"
        disabled={disabled}
        onChange={(rateLimitRps) => onUpdate({ rateLimitRps })}
      />
      <NumberField
        label="Base Latency"
        value={config.baseLatencyMs}
        min={0}
        max={5000}
        step={0.5}
        unit="ms"
        disabled={disabled}
        onChange={(baseLatencyMs) => onUpdate({ baseLatencyMs })}
      />
      <GatewayRoutesField
        nodeId={nodeId}
        routes={config.routes}
        availableNodes={allNodes}
        disabled={disabled}
        onChange={(routes) => onUpdate({ routes })}
      />
    </div>
  );
}

export function MessageQueueFields({
  config,
  disabled,
  onUpdate,
}: {
  config: MessageQueueConfig;
  disabled?: boolean;
  onUpdate: ConfigUpdater;
}) {
  return (
    <div className="space-y-3">
      <QueueTopicsField
        topics={config.topics}
        disabled={disabled}
        onChange={(topics) => onUpdate({ topics })}
      />
      <NumberField
        label="Max Queue Depth"
        value={config.maxQueueDepth}
        min={10}
        max={1000000}
        step={100}
        unit="msgs"
        disabled={disabled}
        onChange={(maxQueueDepth) => onUpdate({ maxQueueDepth })}
      />
      <NumberField
        label="Max Throughput"
        value={config.maxThroughputRps}
        min={1}
        max={1000000}
        step={500}
        unit="msg/s"
        disabled={disabled}
        onChange={(maxThroughputRps) => onUpdate({ maxThroughputRps })}
      />
      <div className="grid grid-cols-2 gap-2">
        <NumberField
          label="Base Latency"
          value={config.baseLatencyMs}
          min={0}
          max={5000}
          step={0.5}
          unit="ms"
          disabled={disabled}
          onChange={(baseLatencyMs) => onUpdate({ baseLatencyMs })}
        />
        <NumberField
          label="Retention"
          value={config.retentionSec}
          min={0}
          step={60}
          unit="sec"
          disabled={disabled}
          onChange={(retentionSec) => onUpdate({ retentionSec })}
        />
      </div>
    </div>
  );
}

export function MicroserviceFields({
  config,
  disabled,
  onUpdate,
}: {
  config: MicroserviceConfig;
  disabled?: boolean;
  onUpdate: ConfigUpdater;
}) {
  return (
    <div className="space-y-3">
      <NumberField
        label="Instances"
        value={config.instances}
        min={1}
        max={100}
        step={1}
        integer
        disabled={disabled}
        onChange={(instances) => onUpdate({ instances })}
      />
      <NumberField
        label="Max RPS / Instance"
        value={config.maxRpsPerInstance}
        min={1}
        max={1000000}
        step={100}
        unit="req/s"
        disabled={disabled}
        onChange={(maxRpsPerInstance) => onUpdate({ maxRpsPerInstance })}
      />
      <NumberField
        label="Base Latency"
        value={config.baseLatencyMs}
        min={0}
        max={5000}
        step={1}
        unit="ms"
        disabled={disabled}
        onChange={(baseLatencyMs) => onUpdate({ baseLatencyMs })}
      />
      <PercentField
        label="Error Rate"
        value={config.errorRate}
        disabled={disabled}
        onChange={(errorRate) => onUpdate({ errorRate })}
      />
    </div>
  );
}
