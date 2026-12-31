import type { BlobStorageConfig, CacheConfig, CdnConfig } from '../../schema/types';
import { NumberField, SelectField, type SelectOption } from './FieldPrimitives';
import { PercentField } from './RangeFieldPrimitives';

const CACHE_POLICIES: readonly SelectOption<'LRU' | 'LFU' | 'TTL'>[] = [
  { value: 'LRU', label: 'LRU (Least Recently Used)' },
  { value: 'LFU', label: 'LFU (Least Frequently Used)' },
  { value: 'TTL', label: 'TTL (Time To Live)' },
];

const STORAGE_TIERS: readonly SelectOption<'hot' | 'cool' | 'archive'>[] = [
  { value: 'hot', label: 'Hot' },
  { value: 'cool', label: 'Cool' },
  { value: 'archive', label: 'Archive' },
];

type ConfigUpdater = (patch: Record<string, unknown>) => void;

export function CacheFields({
  config,
  disabled,
  onUpdate,
}: {
  config: CacheConfig;
  disabled?: boolean;
  onUpdate: ConfigUpdater;
}) {
  return (
    <div className="space-y-3">
      <PercentField
        label="Hit Rate"
        value={config.hitRate}
        disabled={disabled}
        onChange={(hitRate) => onUpdate({ hitRate })}
      />
      <NumberField
        label="Max RPS"
        value={config.maxRps}
        min={1}
        max={1000000}
        step={500}
        unit="req/s"
        disabled={disabled}
        onChange={(maxRps) => onUpdate({ maxRps })}
      />
      <div className="grid grid-cols-2 gap-2">
        <NumberField
          label="Hit Latency"
          value={config.hitLatencyMs}
          min={0}
          max={5000}
          step={0.5}
          unit="ms"
          disabled={disabled}
          onChange={(hitLatencyMs) => onUpdate({ hitLatencyMs })}
        />
        <NumberField
          label="Miss Latency"
          value={config.missLatencyMs}
          min={0}
          max={5000}
          step={0.5}
          unit="ms"
          disabled={disabled}
          onChange={(missLatencyMs) => onUpdate({ missLatencyMs })}
        />
      </div>
      <SelectField
        label="Eviction Policy"
        value={config.evictionPolicy}
        options={CACHE_POLICIES}
        disabled={disabled}
        onChange={(evictionPolicy) => onUpdate({ evictionPolicy })}
      />
    </div>
  );
}

export function CdnFields({
  config,
  disabled,
  onUpdate,
}: {
  config: CdnConfig;
  disabled?: boolean;
  onUpdate: ConfigUpdater;
}) {
  return (
    <div className="space-y-3">
      <PercentField
        label="Hit Rate"
        value={config.hitRate}
        disabled={disabled}
        onChange={(hitRate) => onUpdate({ hitRate })}
      />
      <NumberField
        label="Max RPS"
        value={config.maxRps}
        min={1}
        max={1000000}
        step={1000}
        unit="req/s"
        disabled={disabled}
        onChange={(maxRps) => onUpdate({ maxRps })}
      />
      <div className="grid grid-cols-2 gap-2">
        <NumberField
          label="Edge Latency"
          value={config.edgeLatencyMs}
          min={0}
          max={5000}
          step={1}
          unit="ms"
          disabled={disabled}
          onChange={(edgeLatencyMs) => onUpdate({ edgeLatencyMs })}
        />
        <NumberField
          label="Origin Latency"
          value={config.originLatencyMs}
          min={0}
          max={5000}
          step={1}
          unit="ms"
          disabled={disabled}
          onChange={(originLatencyMs) => onUpdate({ originLatencyMs })}
        />
      </div>
    </div>
  );
}

export function BlobStorageFields({
  config,
  disabled,
  onUpdate,
}: {
  config: BlobStorageConfig;
  disabled?: boolean;
  onUpdate: ConfigUpdater;
}) {
  return (
    <div className="space-y-3">
      <NumberField
        label="Max RPS"
        value={config.maxRps}
        min={1}
        max={1000000}
        step={500}
        unit="req/s"
        disabled={disabled}
        onChange={(maxRps) => onUpdate({ maxRps })}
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
        label="Storage Tier"
        value={config.storageTier}
        options={STORAGE_TIERS}
        disabled={disabled}
        onChange={(storageTier) => onUpdate({ storageTier })}
      />
    </div>
  );
}
