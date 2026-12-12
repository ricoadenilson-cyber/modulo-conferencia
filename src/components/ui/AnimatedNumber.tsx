import { animate, useReducedMotion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { formatNumberBR } from '../../utils/formatters';

interface AnimatedNumberProps {
  value: number;
  formatter?: (val: number) => string;
  className?: string;
}

export function AnimatedNumber({
  value,
  formatter = formatNumberBR,
  className = '',
}: AnimatedNumberProps) {
  const prefersReducedMotion = useReducedMotion();
  const [displayValue, setDisplayValue] = useState<number>(value);
  const previousRef = useRef<number>(value);

  useEffect(() => {
    const startVal = previousRef.current;
    if (startVal === value || prefersReducedMotion) {
      previousRef.current = value;
      setDisplayValue(value);
      return;
    }

    const controls = animate(startVal, value, {
      duration: 0.3,
      ease: 'easeOut',
      onUpdate: (latest) => {
        setDisplayValue(Math.round(latest));
      },
      onComplete: () => {
        previousRef.current = value;
        setDisplayValue(value);
      },
    });

    return () => {
      controls.stop();
      previousRef.current = value;
    };
  }, [value, prefersReducedMotion]);

  return <span className={`font-mono-num ${className}`}>{formatter(displayValue)}</span>;
}
