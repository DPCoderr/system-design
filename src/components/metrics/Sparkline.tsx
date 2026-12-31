import { useId } from 'react';

interface SparklineProps {
  label: string;
  values: readonly number[];
  strokeColor: string;
  currentText: string;
  width?: number;
  height?: number;
  testId?: string;
}

const PADDING_X = 2;
const PADDING_Y = 3;

export function Sparkline({
  label,
  values,
  strokeColor,
  currentText,
  width = 128,
  height = 32,
  testId,
}: SparklineProps) {
  const gradientId = useId();
  const safeValues = values.map((v) => (Number.isFinite(v) && v >= 0 ? v : 0));

  const innerW = Math.max(1, width - PADDING_X * 2);
  const innerH = Math.max(1, height - PADDING_Y * 2);
  const maxVal = safeValues.reduce((max, v) => (v > max ? v : max), 0);
  const scaleMax = maxVal > 0 ? maxVal * 1.15 : 1;

  let linePoints = '';
  let areaPath = '';

  if (safeValues.length === 1) {
    const y = PADDING_Y + innerH - (safeValues[0]! / scaleMax) * innerH;
    linePoints = `${PADDING_X},${y.toFixed(1)} ${(width - PADDING_X).toFixed(1)},${y.toFixed(1)}`;
    areaPath = `M ${PADDING_X} ${height - PADDING_Y} L ${PADDING_X} ${y.toFixed(1)} L ${(width - PADDING_X).toFixed(1)} ${y.toFixed(1)} L ${(width - PADDING_X).toFixed(1)} ${height - PADDING_Y} Z`;
  } else if (safeValues.length > 1) {
    const coords = safeValues.map((v, idx) => {
      const x = PADDING_X + (idx / (safeValues.length - 1)) * innerW;
      const y = PADDING_Y + innerH - (v / scaleMax) * innerH;
      return { x, y };
    });
    linePoints = coords.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    const first = coords[0]!;
    const last = coords[coords.length - 1]!;
    const lineSegments = coords.map((p) => `L ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
    areaPath = `M ${first.x.toFixed(1)} ${height - PADDING_Y} ${lineSegments} L ${last.x.toFixed(1)} ${height - PADDING_Y} Z`;
  }

  return (
    <div className="flex flex-col gap-1" data-testid={testId}>
      <div className="flex items-center justify-between gap-2 text-[10px]">
        <span className="font-medium text-text-secondary">{label}</span>
        <span className="font-mono text-text-primary">{currentText}</span>
      </div>
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`${label} 60 second trend: ${currentText}`}
        className="overflow-visible rounded bg-canvas/80 ring-1 ring-border-subtle/70"
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={strokeColor} stopOpacity="0.28" />
            <stop offset="100%" stopColor={strokeColor} stopOpacity="0.02" />
          </linearGradient>
        </defs>
        {safeValues.length === 0 ? (
          <line
            x1={PADDING_X}
            y1={height - PADDING_Y}
            x2={width - PADDING_X}
            y2={height - PADDING_Y}
            stroke={strokeColor}
            strokeOpacity="0.35"
            strokeWidth="1.25"
            strokeDasharray="3 3"
          />
        ) : (
          <>
            <path d={areaPath} fill={`url(#${gradientId})`} />
            <polyline
              fill="none"
              stroke={strokeColor}
              strokeWidth="1.75"
              strokeLinejoin="round"
              strokeLinecap="round"
              points={linePoints}
            />
          </>
        )}
      </svg>
    </div>
  );
}
