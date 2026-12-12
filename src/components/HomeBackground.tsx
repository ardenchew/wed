import { useSearchParams } from 'react-router';
import type { HomeBackground } from '../hooks/useHomeBackground';

const OPTIONS: { value: HomeBackground; label: string }[] = [
  { value: 'none', label: 'Paper' },
  { value: 'a', label: 'A · Groves' },
  { value: 'b', label: 'B · Forest' },
];

/** PREVIEW ONLY: flips Home's background between the paper and the two paintings. */
export function BackgroundSwitch({ value }: { value: HomeBackground }) {
  const [, setParams] = useSearchParams();
  return (
    <div className="bg-switch" role="group" aria-label="Background preview">
      {OPTIONS.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => setParams({ bg: option.value }, { replace: true })}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
