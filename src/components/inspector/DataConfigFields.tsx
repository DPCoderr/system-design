import type { DatabaseConfig, DatabaseShardConfig } from '../../schema/types';
import { NumberField, SelectField, TextField, type SelectOption } from './FieldPrimitives';
import { PercentField, SliderField } from './RangeFieldPrimitives';

const DB_REPLICATIONS: readonly SelectOption<'none' | 'read_replica' | 'multi_az'>[] = [
  { value: 'none', label: 'None' },
  { value: 'read_replica', label: 'Read Replica' },
  { value: 'multi_az', label: 'Multi-AZ' },
];

type ConfigUpdater = (patch: Record<string, unknown>) => void;

export function DatabaseFields({
  config,
  disabled,
  onUpdate,
}: {
  config: DatabaseConfig;
  disabled?: boolean;
  onUpdate: ConfigUpdater;
}) {
  return (
    <div className="space-y-3">
      <TextField
        label="Engine"
        value={config.engine}
        disabled={disabled}
        onChange={(engine) => {
          if (engine.trim().length > 0) {
            onUpdate({ engine });
          }
        }}
      />
      <div className="grid grid-cols-2 gap-2">
        <NumberField
          label="Max Read RPS"
          value={config.maxReadRps}
          min={1}
          max={1000000}
          step={100}
          disabled={disabled}
          onChange={(maxReadRps) => onUpdate({ maxReadRps })}
        />
        <NumberField
          label="Max Write RPS"
          value={config.maxWriteRps}
          min={1}
          max={1000000}
          step={100}
          disabled={disabled}
          onChange={(maxWriteRps) => onUpdate({ maxWriteRps })}
        />
      </div>
      <PercentField
        label="Read / Write Ratio (Reads)"
        value={config.readWriteRatio}
        disabled={disabled}
        onChange={(readWriteRatio) => onUpdate({ readWriteRatio })}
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
      <SelectField
        label="Replication"
        value={config.replication}
        options={DB_REPLICATIONS}
        disabled={disabled}
        onChange={(replication) => onUpdate({ replication })}
      />
    </div>
  );
}

export function DatabaseShardFields({
  config,
  disabled,
  onUpdate,
}: {
  config: DatabaseShardConfig;
  disabled?: boolean;
  onUpdate: ConfigUpdater;
}) {
  return (
    <div className="space-y-3">
      <TextField
        label="Shard Key Range"
        value={config.shardKeyRange}
        mono
        disabled={disabled}
        onChange={(shardKeyRange) => {
          if (shardKeyRange.trim().length > 0) {
            onUpdate({ shardKeyRange });
          }
        }}
      />
      <div className="grid grid-cols-2 gap-2">
        <NumberField
          label="Max Read RPS"
          value={config.maxReadRps}
          min={1}
          max={1000000}
          step={100}
          disabled={disabled}
          onChange={(maxReadRps) => onUpdate({ maxReadRps })}
        />
        <NumberField
          label="Max Write RPS"
          value={config.maxWriteRps}
          min={1}
          max={1000000}
          step={100}
          disabled={disabled}
          onChange={(maxWriteRps) => onUpdate({ maxWriteRps })}
        />
      </div>
      <PercentField
        label="Read / Write Ratio (Reads)"
        value={config.readWriteRatio}
        disabled={disabled}
        onChange={(readWriteRatio) => onUpdate({ readWriteRatio })}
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
      <SliderField
        label="Traffic Skew"
        value={config.trafficSkew}
        min={0.1}
        max={5.0}
        step={0.1}
        disabled={disabled}
        onChange={(trafficSkew) => onUpdate({ trafficSkew })}
      />
    </div>
  );
}
