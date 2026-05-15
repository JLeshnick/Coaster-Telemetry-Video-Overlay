interface Props {
  value: number | null;
  label: string;
  unit: string;
  color: string;
  size?: 'sm' | 'md' | 'lg';
}

const SIZES = {
  sm: { val: '1.1rem', label: '0.55rem' },
  md: { val: '1.5rem', label: '0.65rem' },
  lg: { val: '2rem', label: '0.75rem' },
};

export function NumericReadout({ value, label, unit, color, size = 'md' }: Props) {
  const { val: valSize, label: labelSize } = SIZES[size];
  const displayVal = value !== null ? (Math.abs(value) >= 10 ? Math.round(value) : value.toFixed(1)) : '--';

  return (
    <div className="glass rounded-xl px-3 py-2 flex flex-col items-center gap-0.5 min-w-16">
      <span className="font-bold font-mono text-white leading-none" style={{ fontSize: valSize, color }}>
        {displayVal}
      </span>
      <span className="text-white/50 font-mono uppercase" style={{ fontSize: labelSize }}>{unit}</span>
      <span className="text-white/30 uppercase tracking-wider" style={{ fontSize: labelSize }}>{label}</span>
    </div>
  );
}
