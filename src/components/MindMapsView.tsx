import React, { useEffect, useRef, useState } from 'react';
import { biochemistry } from '../data/mindmaps/biochemistry.ts';

type Cell = { id: string; label: string; detail?: string; page: number; kids: Cell[] };
type Raw = { l: string; d?: string; p?: number; k: Raw[] };

const build = (n: Raw, id: string): Cell => ({
  id, label: n.l, detail: n.d, page: n.p ?? 1,
  kids: n.k.map((c, i) => build(c, `${id}.${i}`)),
});
// Add the next subject here.
const MAPS = [build(biochemistry, 'biochem')];
const pageSrc = (p: number) => `${import.meta.env.BASE_URL}mindmaps/biochem/p-${String(p).padStart(2, '0')}.jpg`;

const KEY = 'mindmap-mastered';
const load = (): string[] => {
  try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; }
};
const leaves = (c: Cell): Cell[] => (c.kids.length ? c.kids.flatMap(leaves) : [c]);

const HUES = ['#8b7bff', '#2ee6c5', '#ffb347', '#ff6b9d', '#4fc3ff', '#b6f05a', '#ff8a65', '#d58cff'];
const hue = (id: string) => { const n = id.split('.')[1]; return HUES[n === undefined ? 0 : (Number(n) % 7) + 1]; };

const CSS = `
.nx{background:radial-gradient(circle at 50% 80px,#24205e 0,#0b0c26 260px,#05061a 100%)}
.nx-star{position:absolute;width:3px;height:3px;border-radius:9px;background:#aab4ff;animation:twinkle 4s ease-in-out infinite}
.nx-axon{stroke-dasharray:100;animation:grow .7s ease-out both}
.nx-cell{background:radial-gradient(circle at 30% 20%,color-mix(in srgb,var(--c) 55%,#0b0c26),#111338 75%);border:1.5px solid var(--c);box-shadow:0 0 18px -4px var(--c),inset 0 0 14px -6px var(--c);animation:pop .55s cubic-bezier(.2,1.6,.4,1) both,float 5s ease-in-out infinite;transition:scale .2s,filter .2s}
.nx-cell:active{scale:.92}
.nx-fire{filter:brightness(1.9);scale:1.18;z-index:5}
.nx-soma{background:radial-gradient(circle at 35% 30%,#fff 0,var(--c) 28%,#1a1650 85%);animation:pop .6s cubic-bezier(.2,1.6,.4,1) both,breathe 3s ease-in-out .6s infinite}
.nx-ring{position:absolute;inset:-10px;border-radius:50%;border:2px dashed var(--c);opacity:.55;animation:spin 18s linear infinite;pointer-events:none}
.nx-wave{position:absolute;inset:0;border-radius:50%;border:2px solid var(--c);animation:wave 2.4s ease-out infinite;pointer-events:none}
@keyframes twinkle{50%{opacity:.15;transform:translateY(-12px)}}
@keyframes grow{from{stroke-dashoffset:100}to{stroke-dashoffset:0}}
@keyframes pop{from{opacity:0;transform:scale(.2)}}
@keyframes float{50%{transform:translateY(-5px)}}
@keyframes breathe{50%{box-shadow:0 0 60px 8px var(--c)}}
@keyframes spin{to{transform:rotate(360deg)}}
@keyframes wave{to{transform:scale(1.9);opacity:0}}
@media (prefers-reduced-motion:reduce){.nx *,.nx{animation:none!important}.nx-pulse{display:none}}
`;

export const MindMapsView: React.FC = () => {
  const [path, setPath] = useState<Cell[]>([MAPS[0]]);
  const [open, setOpen] = useState<Cell | null>(null);
  const [page, setPage] = useState<number | null>(null);
  const [done, setDone] = useState<string[]>(load);
  const soma = path[path.length - 1];
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(360);
  const [firing, setFiring] = useState<Cell | null>(null);
  useEffect(() => {
    const measure = () => setWidth(box.current?.clientWidth || 360);
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);
  useEffect(() => {
    if (!firing) return;
    const t = setTimeout(() => {
      if (firing.kids.length) { setPath((old) => [...old, firing]); setOpen(null); } else setOpen(firing);
      setFiring(null);
    }, 380);
    return () => clearTimeout(t);
  }, [firing]);
  const rows = Math.ceil(soma.kids.length / 2);
  const height = 160 + rows * 92;
  const score = (c: Cell) => {
    const all = leaves(c);
    return `${all.filter((l) => done.includes(l.id)).length}/${all.length}`;
  };
  const toggle = (id: string) => {
    const next = done.includes(id) ? done.filter((x) => x !== id) : [...done, id];
    setDone(next);
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* storage full or blocked */ }
  };
  const nodes = soma.kids.map((cell, i) => {
    const left = i % 2 === 0;
    const inRows = left ? rows : soma.kids.length - rows;
    const y = ((160 + ((Math.floor(i / 2) + 0.5) / inRows) * rows * 92) / height) * 100;
    return { cell, x: left ? 22 : 78, y };
  });

  return (
    <section className="max-w-2xl mx-auto px-3 py-4 pb-28">
      <style>{CSS}</style>
      <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Mind maps</h1>
      <nav aria-label="Map path" className="flex flex-wrap items-center text-sm text-slate-500 dark:text-slate-400">
        {path.map((c, i) => (
          <button key={c.id} className="min-h-[40px] pr-2 underline-offset-2 hover:underline"
            onClick={() => { setPath(path.slice(0, i + 1)); setOpen(null); }}>
            {i > 0 && <span className="pr-2">/</span>}{c.label}
          </button>
        ))}
      </nav>

      <div ref={box} className="nx relative rounded-3xl text-white overflow-hidden" style={{ height }}>
        {Array.from({ length: 36 }, (_, i) => (
          <span key={i} aria-hidden="true" className="nx-star" style={{ left: `${(i * 37) % 100}%`, top: `${(i * 61) % 100}%`, animationDelay: `${(i % 9) * -0.5}s` }} />
        ))}
        <div key={soma.id}>
          <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="absolute inset-0" fill="none" aria-hidden="true">
            {nodes.map(({ cell, x, y }, i) => {
              const cx = width / 2, ex = (x / 100) * width, ey = (y / 100) * height;
              const d = `M${cx} 64 C ${cx} ${ey}, ${cx} ${ey}, ${ex} ${ey}`;
              const c = hue(cell.id);
              return (
                <g key={cell.id}>
                  <path d={d} pathLength={100} className="nx-axon" stroke={c} strokeOpacity={0.18} strokeWidth={9} strokeLinecap="round" />
                  <path d={d} pathLength={100} className="nx-axon" stroke={c} strokeOpacity={0.75} strokeWidth={1.6} />
                  <circle r={firing?.id === cell.id ? 7 : 3.5} fill="#fff" className="nx-pulse" style={{ filter: `drop-shadow(0 0 6px ${c})` }}>
                    <animateMotion path={d} dur={firing?.id === cell.id ? '0.38s' : `${2.2 + (i % 4) * 0.4}s`} begin={firing?.id === cell.id ? '0s' : `${(i % 6) * 0.3}s`} repeatCount="indefinite" />
                  </circle>
                </g>
              );
            })}
          </svg>
          <div className="absolute left-1/2 top-2 -translate-x-1/2 w-28 h-28" style={{ '--c': hue(soma.id) } as React.CSSProperties}>
            <span className="nx-wave" /><span className="nx-wave" style={{ animationDelay: '1.2s' }} /><span className="nx-ring" />
            <button onClick={() => { setPath(path.length > 1 ? path.slice(0, -1) : path); setOpen(null); }}
              aria-label={path.length > 1 ? `Back from ${soma.label}` : soma.label}
              className="nx-soma relative w-full h-full rounded-full p-2 text-sm font-bold leading-tight [text-shadow:0_1px_4px_#000]">
              <span className="line-clamp-3">{soma.label}</span>
              <span className="block text-[11px] font-normal">{score(soma)}</span>
            </button>
          </div>
          {nodes.map(({ cell, x, y }, i) => {
            const lit = leaves(cell).every((l) => done.includes(l.id));
            return (
              <button key={cell.id} onClick={() => !firing && setFiring(cell)} aria-pressed={open?.id === cell.id}
                style={{ left: `${x}%`, top: `${y}%`, '--c': lit ? '#5dffb0' : hue(cell.id), animationDelay: `${Math.min(i, 12) * 70}ms, ${-(i % 5)}s` } as React.CSSProperties}
                className={`nx-cell absolute -translate-x-1/2 -translate-y-1/2 w-[42%] min-h-[64px] rounded-[28px] px-2 py-2 text-xs font-semibold leading-tight ${firing?.id === cell.id || open?.id === cell.id ? 'nx-fire' : ''}`}>
                <span className="line-clamp-3">{lit ? '✓ ' : ''}{cell.label}</span>
                {cell.kids.length > 0 && <span className="block text-[10px] font-normal opacity-75">{score(cell)}</span>}
              </button>
            );
          })}
        </div>
      </div>

      <button onClick={() => setPage(soma.page)} className="mt-3 w-full min-h-[44px] rounded-xl border border-indigo-400 font-semibold text-indigo-700 dark:text-indigo-300">
        View PDF page {soma.page}
      </button>

      {page && (
        <div role="dialog" aria-label={`PDF page ${page}`} className="fixed inset-0 z-50 bg-black/90 overflow-auto">
          <div className="sticky top-0 left-0 flex gap-2 p-3 bg-black">
            {[['Previous', Math.max(1, page - 1)], ['Next', Math.min(44, page + 1)], ['Close', null]].map(([name, to]) => (
              <button key={String(name)} onClick={() => setPage(to as number | null)} className="flex-1 min-h-[44px] rounded-xl bg-white text-slate-900 font-semibold">{name}</button>
            ))}
          </div>
          <img src={pageSrc(page)} alt={`Page ${page}`} className="w-[200%] max-w-none sm:w-full" />
        </div>
      )}

      {open && (
        <div role="status" className="fixed md:static bottom-20 left-3 right-3 z-30 mt-3 rounded-2xl border border-indigo-300 dark:border-indigo-700 bg-white dark:bg-slate-900 p-4 shadow-lg">
          <h2 className="font-bold text-slate-900 dark:text-white">{open.label}</h2>
          <p className="mt-1 max-h-[35vh] overflow-auto whitespace-pre-line text-slate-700 dark:text-slate-200">{open.detail}</p>
          <button onClick={() => setPage(open.page)} className="min-h-[44px] underline text-indigo-700 dark:text-indigo-300">View PDF page {open.page}</button>
          <div className="mt-3 flex gap-2">
            <button onClick={() => toggle(open.id)} className="min-h-[44px] flex-1 rounded-xl bg-indigo-600 text-white font-semibold">
              {done.includes(open.id) ? 'Unmark' : 'Mark as mastered'}
            </button>
            <button onClick={() => setOpen(null)} className="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200">Close</button>
          </div>
        </div>
      )}
    </section>
  );
};
