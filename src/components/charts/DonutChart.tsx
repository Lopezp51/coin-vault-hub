import React from "react";

export interface DonutSegment {
  label: string;
  value: number;
  color: string;
}

interface DonutChartProps {
  segments: DonutSegment[];
  centerLabel: string;
  centerSublabel?: string;
  size?: number;
  strokeWidth?: number;
}

export const DonutChart: React.FC<DonutChartProps> = React.memo(
  ({
    segments,
    centerLabel,
    centerSublabel,
    size = 112,
    strokeWidth = 13,
  }) => {
    const radius = (size - strokeWidth) / 2;
    const circumference = 2 * Math.PI * radius;
    const total = segments.reduce((acc, s) => acc + Math.max(0, s.value), 0);

    let accumulated = 0;

    return (
      <div
        className="cvh-donut-wrap"
        style={{ width: size, height: size }}
      >
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="var(--background-modifier-border)"
            strokeWidth={strokeWidth}
          />
          {total > 0 &&
            segments.map((seg) => {
              const val = Math.max(0, seg.value);
              if (val === 0) return null;
              const fraction = val / total;
              const dash = fraction * circumference;
              const offset = -accumulated * circumference;
              accumulated += fraction;
              return (
                <circle
                  key={seg.label}
                  cx={size / 2}
                  cy={size / 2}
                  r={radius}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth={strokeWidth}
                  strokeDasharray={`${dash} ${circumference - dash}`}
                  strokeDashoffset={offset}
                  transform={`rotate(-90 ${size / 2} ${size / 2})`}
                  strokeLinecap="butt"
                />
              );
            })}
        </svg>
        <div className="cvh-donut-center">
          <span className="cvh-donut-val">{centerLabel}</span>
          {centerSublabel && (
            <span className="cvh-donut-sub">{centerSublabel}</span>
          )}
        </div>
      </div>
    );
  }
);

DonutChart.displayName = "DonutChart";
