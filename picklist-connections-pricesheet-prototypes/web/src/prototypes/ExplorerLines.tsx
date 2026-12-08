// SVG curves from the focused value to its direct neighbours. Measures the DOM after render.
import { useLayoutEffect, useRef, useState } from 'react';

interface Props { focus: number | null; inc?: Set<number>; out?: Set<number> }
interface Path { d: string; kind: 'in' | 'out' }

export function Lines({ focus, inc, out }: Props) {
  const ref = useRef<SVGSVGElement>(null);
  const [paths, setPaths] = useState<Path[]>([]);
  const [size, setSize] = useState({ w: 0, h: 0 });

  useLayoutEffect(() => {
    const host = ref.current?.parentElement;
    if (!host || focus === null) return setPaths([]);
    const base = host.getBoundingClientRect();
    const box = (id: number) => {
      const el = host.querySelector<HTMLElement>(`[data-vid="${id}"]`);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      const top = r.top - base.top + host.scrollTop;
      const left = r.left - base.left + host.scrollLeft;
      return { l: left, r: left + r.width, y: top + r.height / 2 };
    };
    const f = box(focus);
    if (!f) return setPaths([]);
    const curve = (x1: number, y1: number, x2: number, y2: number) => {
      const dx = Math.max(30, Math.abs(x2 - x1) / 2);
      return `M${x1},${y1} C${x1 + dx},${y1} ${x2 - dx},${y2} ${x2},${y2}`;
    };
    const next: Path[] = [];
    for (const id of inc ?? []) {
      const b = box(id);
      if (b) next.push({ kind: 'in', d: curve(b.r, b.y, f.l, f.y) });
    }
    for (const id of out ?? []) {
      const b = box(id);
      if (b) next.push({ kind: 'out', d: curve(f.r, f.y, b.l, b.y) });
    }
    setPaths(next);
    setSize({ w: host.scrollWidth, h: host.scrollHeight });
  }, [focus, inc, out]);

  return (
    <svg ref={ref} className="ex-lines" width={size.w} height={size.h}>
      {paths.map((p, i) => <path key={i} d={p.d} className={p.kind} />)}
    </svg>
  );
}
