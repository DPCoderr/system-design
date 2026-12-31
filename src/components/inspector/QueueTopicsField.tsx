import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';

const MAX_TOPICS = 10;

interface QueueTopicsFieldProps {
  topics: string[];
  disabled?: boolean;
  onChange: (topics: string[]) => void;
}

export function QueueTopicsField({ topics, disabled, onChange }: QueueTopicsFieldProps) {
  const [newTopic, setNewTopic] = useState('');

  const handleAdd = () => {
    const trimmed = newTopic.trim();
    if (!trimmed || topics.length >= MAX_TOPICS) {
      return;
    }
    onChange([...topics, trimmed]);
    setNewTopic('');
  };

  const handleRemove = (index: number) => {
    onChange(topics.filter((_, idx) => idx !== index));
  };

  const handleRename = (index: number, value: string) => {
    if (value.trim().length === 0) {
      return;
    }
    onChange(topics.map((topic, idx) => (idx === index ? value : topic)));
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-medium text-text-secondary">
          Topics ({topics.length}/{MAX_TOPICS})
        </span>
      </div>

      <div className="space-y-1.5">
        {topics.map((topic, index) => (
          <div key={`${topic}-${index}`} className="flex items-center gap-1.5">
            <input
              type="text"
              aria-label={`Topic ${index + 1}`}
              value={topic}
              disabled={disabled}
              onChange={(e) => handleRename(index, e.target.value)}
              className="min-w-0 flex-1 rounded border border-border-subtle bg-canvas px-2 py-1 font-mono text-[11px] text-text-primary focus:border-accent-blue focus:outline-none disabled:opacity-60"
            />
            <button
              type="button"
              disabled={disabled}
              aria-label={`Remove topic ${topic}`}
              onClick={() => handleRemove(index)}
              className="rounded p-1 text-text-secondary transition-colors hover:bg-status-critical/15 hover:text-status-critical disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>

      <div className="flex items-center gap-1.5">
        <input
          type="text"
          aria-label="New topic name"
          value={newTopic}
          disabled={disabled || topics.length >= MAX_TOPICS}
          placeholder="e.g. orders.created"
          onChange={(e) => setNewTopic(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleAdd();
            }
          }}
          className="min-w-0 flex-1 rounded border border-border-subtle bg-canvas px-2 py-1 font-mono text-[11px] text-text-primary placeholder:text-text-secondary/60 focus:border-accent-blue focus:outline-none disabled:opacity-60"
        />
        <button
          type="button"
          disabled={disabled || topics.length >= MAX_TOPICS || newTopic.trim().length === 0}
          onClick={handleAdd}
          className="inline-flex items-center gap-1 rounded border border-border-subtle bg-card px-2 py-1 text-[11px] text-text-primary transition-colors hover:border-accent-blue disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Plus className="h-3 w-3" aria-hidden="true" />
          Add
        </button>
      </div>
    </div>
  );
}
