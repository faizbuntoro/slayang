'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import {
  CURRENT_DOC_KEY, applyTheme, docKey, getTheme, newId, readIndex, saveIndex, type Theme,
} from '@/lib/storage';
import type { DocData, IndexEntry } from '@/lib/types';

interface DocRow { en: IndexEntry; doc: DocData | null; }
type Filter = 'semua' | 'proses' | 'selesai';

function fmtAgo(t?: number): string {
  if (!t) return '—';
  const d = Date.now() - t;
  if (d < 60000) return 'baru saja';
  if (d < 3600000) return Math.floor(d / 60000) + ' mnt lalu';
  if (d < 86400000) return Math.floor(d / 3600000) + ' jam lalu';
  if (d < 604800000) return Math.floor(d / 86400000) + ' hari lalu';
  return new Date(t).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
}

function clipStr(s: unknown, maxChars: number): string {
  const str = String(s || '').replace(/\s+/g, ' ').trim();
  const n = Math.max(3, Math.floor(maxChars));
  return str.length > n ? str.slice(0, n - 1).trimEnd() + '…' : str;
}

// Pratinjau kanvas sebagai SVG mini — replika ringan dari objek dokumen
function Thumb({ doc, cardIdx, dark }: { doc: DocData | null; cardIdx: number; dark: boolean }) {
  const os = doc && Array.isArray(doc.objects) ? doc.objects : [];
  if (!os.length) {
    return (
      <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12.5, color: 'var(--faint)' }}>
        Kanvas kosong
      </div>
    );
  }
  let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
  os.forEach((o) => {
    const th = ((o.rot || 0) * Math.PI) / 180;
    const hw = (Math.abs(o.w * Math.cos(th)) + Math.abs(o.h * Math.sin(th))) / 2;
    const hh = (Math.abs(o.w * Math.sin(th)) + Math.abs(o.h * Math.cos(th))) / 2;
    x1 = Math.min(x1, o.x - hw); x2 = Math.max(x2, o.x + hw);
    y1 = Math.min(y1, o.y - hh); y2 = Math.max(y2, o.y + hh);
  });
  const pad = Math.max(x2 - x1, y2 - y1) * 0.09 + 34;
  x1 -= pad; y1 -= pad; x2 += pad; y2 += pad;
  const sw = Math.max(x2 - x1, y2 - y1) / 220;

  const byId: Record<string, (typeof os)[number]> = {};
  os.forEach((o) => { byId[o.id] = o; });
  const lines = (doc?.connections || []).map((cn, i) => {
    const a = byId[cn.from], b = byId[cn.to];
    if (!a || !b) return null;
    const dx = b.x - a.x, dy = b.y - a.y;
    const dist = Math.hypot(dx, dy) || 1;
    const off = dist * 0.12;
    const qx = (a.x + b.x) / 2 - (dy / dist) * off;
    const qy = (a.y + b.y) / 2 + (dx / dist) * off;
    return (
      <path key={'ln' + i} d={`M ${a.x} ${a.y} Q ${qx} ${qy} ${b.x} ${b.y}`} fill="none"
        stroke={dark ? 'rgba(165,198,206,0.5)' : 'rgba(47,86,97,0.45)'} strokeWidth={sw * 1.6} strokeLinecap="round" />
    );
  });

  const shapes = os.map((o, i) => {
    const fs = o.fs || 1;
    const w = o.w, h = o.h;
    const x = o.x - w / 2, y = o.y - h / 2;
    const tf = o.rot ? `rotate(${o.rot} ${o.x} ${o.y})` : undefined;
    const shx = x + sw * 2.5, shy = y + sw * 4.5;
    let node: ReactNode = null;
    if (o.type === 'ellipse') {
      node = <ellipse cx={o.x} cy={o.y} rx={w / 2} ry={h / 2} fill="rgba(232,163,61,0.16)" stroke="rgba(232,163,61,0.65)" strokeWidth={sw * 1.5} />;
    } else if (o.type === 'rect') {
      node = <rect x={x} y={y} width={w} height={h} rx={Math.min(w, h) * 0.12} fill="rgba(35,93,106,0.55)" stroke="rgba(150,196,204,0.7)" strokeWidth={sw * 1.5} />;
    } else if (o.type === 'label') {
      const fsL = 28 * fs;
      node = (
        <text x={o.x} y={o.y + fsL * 0.35} textAnchor="middle" fontFamily="'Instrument Sans',sans-serif" fontWeight={600} fontSize={fsL}
          fill={dark ? 'rgba(234,242,244,0.8)' : 'rgba(20,49,60,0.75)'}>
          {clipStr(o.text, (w * 1.1) / (fsL * 0.52))}
        </text>
      );
    } else if (o.type === 'image') {
      const r = Math.min(w, h) * 0.07;
      if (o.src) {
        const cpId = `thcp-${cardIdx}-${i}`;
        node = (
          <>
            <clipPath id={cpId}><rect x={x} y={y} width={w} height={h} rx={r} /></clipPath>
            <rect x={shx} y={shy} width={w} height={h} rx={r} fill="rgba(3,16,22,0.3)" />
            <image href={o.src} x={x} y={y} width={w} height={h} preserveAspectRatio="xMidYMid slice" clipPath={`url(#${cpId})`} />
          </>
        );
      } else {
        node = <rect x={x} y={y} width={w} height={h} rx={r} fill={dark ? 'rgba(143,169,178,0.3)' : 'rgba(94,119,128,0.3)'} />;
      }
    } else if (o.type === 'text') {
      const fsT = 20 * fs, padX = 18 * fs + 6, padY = 14 * fs + 2;
      const titleTxt = clipStr(o.title, (w - 2 * padX) / (fsT * 0.52));
      const bodyLen = String(o.body || '').trim().length;
      const barH = 14 * fs * 0.6;
      const ty = y + padY + fsT * 0.95;
      const by = ty + fsT * 0.75;
      const bw = w - 2 * padX;
      const bars: ReactNode[] = [];
      if (bodyLen > 0 && by + barH < y + h - padY * 0.5) bars.push(<rect key="b1" x={x + padX} y={by} width={bw * 0.92} height={barH} rx={barH / 2} fill="rgba(74,96,105,0.32)" />);
      if (bodyLen > 40 && by + barH * 2.8 < y + h - padY * 0.5) bars.push(<rect key="b2" x={x + padX} y={by + barH * 1.8} width={bw * 0.58} height={barH} rx={barH / 2} fill="rgba(74,96,105,0.32)" />);
      node = (
        <>
          <rect x={shx} y={shy} width={w} height={h} rx={10} fill="rgba(3,16,22,0.3)" />
          <rect x={x} y={y} width={w} height={h} rx={10} fill="#FBF8F0" />
          <text x={x + padX} y={ty} fontFamily="'Instrument Sans',sans-serif" fontWeight={700} fontSize={fsT} fill="#14313C">{titleTxt}</text>
          {bars}
        </>
      );
    }
    return <g key={o.id} transform={tf}>{node}</g>;
  });

  return (
    <svg viewBox={`${x1} ${y1} ${x2 - x1} ${y2 - y1}`} preserveAspectRatio="xMidYMid meet" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}>
      {lines}
      {shapes}
    </svg>
  );
}

export default function Dashboard() {
  const router = useRouter();
  const [docs, setDocs] = useState<DocRow[]>([]);
  const [filter, setFilter] = useState<Filter>('semua');
  const [theme, setTheme] = useState<Theme>('dark');
  const [ready, setReady] = useState(false);

  const refresh = useCallback(() => {
    let ix = readIndex();
    // Migrasi dokumen lama tanpa entri indeks
    if (!ix.some((x) => x.id === 'utama')) {
      let legacy: DocData | null = null;
      try { legacy = JSON.parse(localStorage.getItem('prezi-kanvas-doc-v1') || 'null'); } catch {}
      if (legacy && Array.isArray(legacy.objects) && legacy.objects.length) {
        ix = [{ id: 'utama', name: 'Kanvas Presentasi', status: 'proses', createdAt: Date.now(), updatedAt: Date.now() }, ...ix];
        saveIndex(ix);
      }
    }
    setDocs(ix.map((en) => {
      let doc: DocData | null = null;
      try { doc = JSON.parse(localStorage.getItem(docKey(en.id)) || 'null'); } catch {}
      return { en, doc };
    }));
  }, []);

  useEffect(() => {
    setTheme(getTheme());
    refresh();
    setReady(true);
    const onRefresh = () => refresh();
    window.addEventListener('storage', onRefresh);
    window.addEventListener('focus', onRefresh);
    document.addEventListener('visibilitychange', onRefresh);
    return () => {
      window.removeEventListener('storage', onRefresh);
      window.removeEventListener('focus', onRefresh);
      document.removeEventListener('visibilitychange', onRefresh);
    };
  }, [refresh]);

  const toggleTheme = () => {
    const t: Theme = theme === 'dark' ? 'light' : 'dark';
    applyTheme(t);
    setTheme(t);
  };

  const open = (id: string) => {
    try { localStorage.setItem(CURRENT_DOC_KEY, id); } catch {}
    router.push('/kanvas?doc=' + encodeURIComponent(id));
  };

  const createDoc = () => {
    const id = newId('k');
    const ix = readIndex();
    ix.unshift({ id, name: 'Kanvas tanpa judul', status: 'proses', createdAt: Date.now(), updatedAt: Date.now(), objCount: 0, stepCount: 0 });
    saveIndex(ix);
    try {
      localStorage.setItem(docKey(id), JSON.stringify({ objects: [], connections: [], steps: [], camera: { cx: 0, cy: 0, z: 0.6 } }));
    } catch {}
    open(id);
  };

  const patchEntry = (id: string, patch: Partial<IndexEntry>) => {
    saveIndex(readIndex().map((x) => (x.id === id ? { ...x, ...patch } : x)));
    refresh();
  };

  const all = [...docs].sort((a, b) => (b.en.updatedAt || 0) - (a.en.updatedAt || 0));
  const count = (k: Filter) => all.filter((d) => (d.en.status || 'proses') === k).length;
  const tabs: { key: Filter; label: string; n: number }[] = [
    { key: 'semua', label: 'Semua', n: all.length },
    { key: 'proses', label: 'Sedang dikerjakan', n: count('proses') },
    { key: 'selesai', label: 'Selesai', n: count('selesai') },
  ];
  const dark = theme !== 'light';
  const cards = all.filter((d) => filter === 'semua' || (d.en.status || 'proses') === filter);

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg)', color: 'var(--text)', fontFamily: "'Instrument Sans',system-ui,sans-serif" }}>
      <div style={{ maxWidth: 1180, margin: '0 auto', padding: '30px 28px 70px', display: 'flex', flexDirection: 'column', gap: 22 }}>

        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <div style={{ width: 11, height: 11, flex: 'none', borderRadius: '50%', background: 'var(--ac)', boxShadow: '0 0 12px rgba(232,163,61,0.6)' }} />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
            <div style={{ fontSize: 20, fontWeight: 700, color: 'var(--ink)', letterSpacing: '0.01em' }}>Kanvas Presentasi</div>
          </div>
          <div style={{ flex: 1 }} />
          <button onClick={toggleTheme} title={dark ? 'Tema terang' : 'Tema gelap'} className="hv"
            style={{ width: 38, height: 38, border: '1px solid var(--panel-border)', borderRadius: 11, background: 'var(--panel)', color: 'var(--text)', cursor: 'pointer', fontSize: 15, boxShadow: 'var(--shadow-ui)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0 }}>
            {dark ? (
              <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="12" r="5" /><g stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M12 1.5 V4" /><path d="M12 20 V22.5" /><path d="M1.5 12 H4" /><path d="M20 12 H22.5" /><path d="M4.6 4.6 L6.3 6.3" /><path d="M17.7 17.7 L19.4 19.4" /><path d="M4.6 19.4 L6.3 17.7" /><path d="M17.7 6.3 L19.4 4.6" /></g></svg>
            ) : (
              <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor"><path d="M12 3 a6 6 0 0 0 9 9 9 9 0 1 1 -9 -9 Z" /></svg>
            )}
          </button>
          <button onClick={createDoc} title="Buat kanvas baru" className="hv-bright"
            style={{ height: 38, padding: '0 18px', border: 'none', borderRadius: 99, background: 'var(--ac)', color: '#16303A', font: "700 13px 'Instrument Sans',sans-serif", cursor: 'pointer', boxShadow: 'var(--shadow-ui)' }}>
            ＋ Kanvas baru
          </button>
        </div>

        <div style={{ display: 'flex', gap: 3, background: 'var(--panel)', border: '1px solid var(--panel-border)', borderRadius: 12, padding: 4, width: 'fit-content', boxShadow: 'var(--shadow-ui)' }}>
          {tabs.map((t) => (
            <button key={t.key} onClick={() => setFilter(t.key)}
              style={{ height: 30, padding: '0 14px', border: 'none', borderRadius: 9, background: filter === t.key ? 'var(--ac)' : 'transparent', color: filter === t.key ? '#16303A' : 'var(--text)', font: "600 12.5px 'Instrument Sans',sans-serif", cursor: 'pointer', whiteSpace: 'nowrap' }}>
              {t.label} · {t.n}
            </button>
          ))}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(290px,1fr))', gap: 18 }}>
          {cards.map(({ en, doc }, cardIdx) => {
            const done = (en.status || 'proses') === 'selesai';
            return (
              <div key={en.id} onClick={() => open(en.id)} title="Klik untuk membuka kanvas" className="hv-card"
                style={{ display: 'flex', flexDirection: 'column', background: 'var(--panel)', border: '1px solid var(--panel-border)', borderRadius: 16, overflow: 'hidden', cursor: 'pointer', boxShadow: 'var(--shadow-ui)', transition: 'border-color 0.15s' }}>
                <div style={{ position: 'relative', aspectRatio: '16/9', backgroundColor: 'var(--bg)', backgroundImage: 'radial-gradient(var(--dots) 1px, transparent 1.35px)', backgroundSize: '17px 17px', borderBottom: '1px solid var(--divider)' }}>
                  <Thumb doc={doc} cardIdx={cardIdx} dark={dark} />
                  <button
                    onClick={(e) => { e.stopPropagation(); patchEntry(en.id, { status: done ? 'proses' : 'selesai' }); }}
                    title={done ? 'Klik untuk menandai sedang dikerjakan' : 'Klik untuk menandai selesai'}
                    style={{
                      position: 'absolute', left: 10, top: 10, height: 24, padding: '0 11px',
                      border: `1px solid ${done ? 'rgba(94,194,178,0.5)' : 'rgba(232,163,61,0.5)'}`, borderRadius: 99,
                      background: dark ? 'rgba(11,30,39,0.75)' : 'rgba(255,255,255,0.85)',
                      color: done ? (dark ? '#8FD8CC' : '#1F7A6C') : 'var(--amber-ink)',
                      font: "600 11px 'Instrument Sans',sans-serif", cursor: 'pointer', backdropFilter: 'blur(4px)',
                    }}>
                    {done ? '✓ Selesai' : '● Dikerjakan'}
                  </button>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 5, padding: '11px 12px 12px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <input
                      defaultValue={en.name || 'Tanpa judul'}
                      onChange={(e) => patchEntry(en.id, { name: e.target.value })}
                      onClick={(e) => e.stopPropagation()}
                      title="Klik untuk mengganti nama" spellCheck={false} className="focus-row"
                      style={{ flex: 1, minWidth: 0, background: 'transparent', border: 'none', outline: 'none', color: 'var(--ink)', font: "700 14.5px 'Instrument Sans',sans-serif", padding: '3px 6px', borderRadius: 7 }}
                    />
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        const nid = newId('k');
                        try {
                          const raw = localStorage.getItem(docKey(en.id));
                          if (raw) localStorage.setItem(docKey(nid), raw);
                        } catch {}
                        const ix = readIndex();
                        ix.unshift({ ...en, id: nid, name: (en.name || 'Kanvas') + ' (salinan)', status: 'proses', createdAt: Date.now(), updatedAt: Date.now() });
                        saveIndex(ix);
                        refresh();
                      }}
                      title="Duplikat kanvas" className="hv-dup"
                      style={{ width: 28, height: 28, flex: 'none', border: 'none', borderRadius: 8, background: 'transparent', color: 'var(--muted)', cursor: 'pointer', padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="9" width="12" height="12" rx="2.5" /><path d="M5 15 H4.5 A2.5 2.5 0 0 1 2 12.5 V5 A3 3 0 0 1 5 2 h7.5 A2.5 2.5 0 0 1 15 4.5 V5" /></svg>
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        if (!confirm(`Hapus kanvas "${en.name || 'Tanpa judul'}"? Tindakan ini tidak bisa dibatalkan.`)) return;
                        try { localStorage.removeItem(docKey(en.id)); } catch {}
                        saveIndex(readIndex().filter((x) => x.id !== en.id));
                        refresh();
                      }}
                      title="Hapus kanvas" className="hv-del-card"
                      style={{ width: 28, height: 28, flex: 'none', border: 'none', borderRadius: 8, background: 'transparent', color: 'var(--muted)', cursor: 'pointer', padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6 h18" /><path d="M8 6 V4.5 A1.5 1.5 0 0 1 9.5 3 h5 A1.5 1.5 0 0 1 16 4.5 V6" /><path d="M5 6 l1 14 a2 2 0 0 0 2 1.8 h8 a2 2 0 0 0 2 -1.8 l1 -14" /><path d="M10 10.5 V17" /><path d="M14 10.5 V17" /></svg>
                    </button>
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--muted)', padding: '0 6px' }}>Diubah {fmtAgo(en.updatedAt)}</div>
                </div>
              </div>
            );
          })}
        </div>

        {ready && cards.length === 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14, padding: '70px 20px', border: '1.5px dashed var(--panel-border)', borderRadius: 18, background: 'var(--row)' }}>
            <div style={{ fontSize: 14, color: 'var(--muted)' }}>
              {all.length === 0 ? 'Belum ada kanvas. Buat kanvas pertamamu!' : 'Tidak ada kanvas di kategori ini.'}
            </div>
            {all.length === 0 && (
              <button onClick={createDoc} className="hv-bright"
                style={{ height: 38, padding: '0 18px', border: 'none', borderRadius: 99, background: 'var(--ac)', color: '#16303A', font: "700 13px 'Instrument Sans',sans-serif", cursor: 'pointer' }}>
                ＋ Buat kanvas pertama
              </button>
            )}
          </div>
        )}

      </div>
    </div>
  );
}
