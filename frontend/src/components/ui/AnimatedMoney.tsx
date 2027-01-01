import { useEffect, useRef, useState } from 'react';
import { formatMoney } from '../../lib/money';

export function AnimatedMoney({ value }: { value: bigint }) {
  const [shown, setShown] = useState(value);
  const current = useRef(value);
  useEffect(() => {
    const from = current.current;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      current.current = value;
      setShown(value);
      return;
    }
    let frame = 0;
    const start = performance.now();
    function tick(now: number) {
      const progress = Math.min((now - start) / 650, 1);
      const step = BigInt(Math.round((1 - (1 - progress) ** 3) * 1000));
      const next = from + (value - from) * step / 1000n;
      current.current = next;
      setShown(next);
      if (progress < 1) frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <span aria-label={formatMoney(value)}><span aria-hidden="true">{formatMoney(shown)}</span></span>;
}
