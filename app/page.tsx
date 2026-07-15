'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type CSSProperties } from 'react';

const STEPS = [
  { name: 'Semua ide', cx: 0, cy: 120, z: 0.4 },
  { name: 'Judul', cx: 0, cy: 0, z: 1.05 },
  { name: 'Riset Pengguna', cx: -420, cy: 260, z: 1.2 },
  { name: 'Roadmap', cx: 30, cy: 340, z: 1.2 },
  { name: 'Peluncuran', cx: 460, cy: 240, z: 1.2 },
];

function DemoCanvas() {
  const [step, setStep] = useState(0);
  const [cam, setCam] = useState({ cx: 0, cy: 120, z: 0.4 });
  const [dragging, setDragging] = useState(false);
  const dragRef = useRef<{ lastX: number; lastY: number } | null>(null);
  const autoRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const stepRef = useRef(0);
  const elRef = useRef<HTMLDivElement | null>(null);
  stepRef.current = step;

  const markInteracted = () => {
    if (autoRef.current) { clearInterval(autoRef.current); autoRef.current = null; }
  };

  const goStep = (i: number, user: boolean) => {
    if (user) markInteracted();
    const n = STEPS.length;
    const idx = ((i % n) + n) % n;
    const t = STEPS[idx];
    setStep(idx);
    setCam({ cx: t.cx, cy: t.cy, z: t.z });
    setDragging(false);
  };

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const d = dragRef.current;
      if (!d) return;
      const dx = e.clientX - d.lastX, dy = e.clientY - d.lastY;
      d.lastX = e.clientX; d.lastY = e.clientY;
      setCam((c) => ({ cx: c.cx - dx / c.z, cy: c.cy - dy / c.z, z: c.z }));
    };
    const onUp = () => {
      if (dragRef.current) { dragRef.current = null; setDragging(false); }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    autoRef.current = setInterval(() => goStep(stepRef.current + 1, false), 3400);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      if (autoRef.current) clearInterval(autoRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const demoRef = (el: HTMLDivElement | null) => {
    if (el === elRef.current) return;
    elRef.current = el;
    if (!el) return;
    el.addEventListener('wheel', (e) => {
      e.preventDefault();
      markInteracted();
      setCam((c) => ({ cx: c.cx, cy: c.cy, z: Math.min(2.6, Math.max(0.18, c.z * Math.exp(-e.deltaY * 0.0016))) }));
    }, { passive: false });
    el.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      if ((e.target as HTMLElement).closest('button,a')) return;
      e.preventDefault();
      markInteracted();
      dragRef.current = { lastX: e.clientX, lastY: e.clientY };
      setDragging(true);
    });
  };

  const cardStyle = (extra: CSSProperties): CSSProperties => ({
    position: 'absolute', background: '#FBF8F0', borderRadius: 12,
    boxShadow: '0 12px 32px rgba(3,16,22,0.45)', ...extra,
  });

  return (
    <div
      ref={demoRef}
      style={{
        position: 'relative', height: 460, border: '1px solid var(--panel-border)', borderRadius: 20,
        overflow: 'hidden', backgroundColor: '#0A1C24',
        backgroundImage: 'radial-gradient(rgba(255,255,255,0.07) 1px, transparent 1.4px)',
        backgroundSize: '26px 26px', cursor: dragging ? 'grabbing' : 'grab',
        touchAction: 'none', userSelect: 'none', boxShadow: '0 24px 60px rgba(3,16,22,0.5)',
      }}
    >
      <div style={{ position: 'absolute', left: '50%', top: '50%' }}>
        <div
          style={{
            transform: `scale(${cam.z}) translate(${-cam.cx}px, ${-cam.cy}px)`,
            transformOrigin: '0 0',
            transition: dragging ? 'none' : 'transform 1s cubic-bezier(0.35, 0, 0.22, 1)',
            willChange: 'transform',
          }}
        >
          <svg style={{ position: 'absolute', left: 0, top: 0, width: 1, height: 1, overflow: 'visible', pointerEvents: 'none' }}>
            <path d="M 0 0 Q -236 88 -420 260" fill="none" stroke="rgba(165,198,206,0.5)" strokeWidth="2.5" />
            <path d="M 0 0 Q -19 173 30 340" fill="none" stroke="rgba(165,198,206,0.5)" strokeWidth="2.5" />
            <path d="M 0 0 Q 206 166 460 240" fill="none" stroke="rgba(165,198,206,0.5)" strokeWidth="2.5" />
          </svg>
          <div style={{ position: 'absolute', left: -520, top: -260, width: 120, height: 120, borderRadius: '50%', background: 'rgba(232,163,61,0.14)', border: '2px solid rgba(232,163,61,0.6)' }} />
          <div style={{ position: 'absolute', left: 390, top: -240, width: 160, height: 100, borderRadius: 10, background: 'rgba(35,93,106,0.55)', border: '1.5px solid rgba(150,196,204,0.7)', transform: 'rotate(6deg)' }} />
          <div style={cardStyle({ left: -160, top: -60, width: 320, height: 120, padding: '18px 20px' })}>
            <div style={{ fontFamily: "'Lora',serif", fontSize: 21, fontWeight: 700, color: '#14313C', lineHeight: 1.2 }}>Strategi Produk 2026</div>
            <div style={{ marginTop: 6, fontSize: 12.5, color: '#4A6069', lineHeight: 1.45 }}>Dari kanvas ke cerita yang mengalir.</div>
          </div>
          <div style={cardStyle({ left: -540, top: 208, width: 240, height: 104, padding: '14px 16px', transform: 'rotate(-2deg)' })}>
            <div style={{ fontSize: 16, fontWeight: 700, color: '#14313C' }}>Riset Pengguna</div>
            <div style={{ marginTop: 5, fontSize: 11.5, color: '#4A6069', lineHeight: 1.45 }}>Apa yang sebenarnya dibutuhkan.</div>
          </div>
          <div style={cardStyle({ left: -90, top: 288, width: 240, height: 104, padding: '14px 16px' })}>
            <div style={{ fontSize: 16, fontWeight: 700, color: '#14313C' }}>Roadmap</div>
            <div style={{ marginTop: 5, fontSize: 11.5, color: '#4A6069', lineHeight: 1.45 }}>Prioritas Q1–Q4.</div>
          </div>
          <div style={cardStyle({ left: 340, top: 188, width: 240, height: 104, padding: '14px 16px', transform: 'rotate(2deg)' })}>
            <div style={{ fontSize: 16, fontWeight: 700, color: '#14313C' }}>Peluncuran</div>
            <div style={{ marginTop: 5, fontSize: 11.5, color: '#4A6069', lineHeight: 1.45 }}>Momen go-live &amp; kampanye.</div>
          </div>
        </div>
      </div>

      <div style={{ position: 'absolute', right: 14, top: 14, background: 'rgba(13,36,46,0.85)', border: '1px solid var(--panel-border)', borderRadius: 99, padding: '6px 14px', fontSize: 11.5, color: 'var(--muted)', pointerEvents: 'none', backdropFilter: 'blur(6px)' }}>
        Seret untuk menggeser · gulir untuk zoom
      </div>

      <div style={{ position: 'absolute', left: '50%', bottom: 16, transform: 'translateX(-50%)', display: 'flex', alignItems: 'center', gap: 8, background: 'rgba(13,36,46,0.92)', border: '1px solid var(--panel-border)', borderRadius: 99, padding: '7px 10px', backdropFilter: 'blur(8px)', boxShadow: '0 14px 40px rgba(0,0,0,0.45)' }}>
        <button onClick={() => goStep(step - 1, true)} title="Langkah sebelumnya" className="hv" style={{ width: 32, height: 32, border: '1px solid var(--panel-border)', borderRadius: '50%', background: 'var(--row)', color: 'var(--ink)', fontSize: 14, cursor: 'pointer', padding: 0 }}>←</button>
        <div style={{ minWidth: 130, textAlign: 'center', padding: '0 4px' }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--amber-ink)', whiteSpace: 'nowrap' }}>{STEPS[step].name}</div>
          <div style={{ fontSize: 10, color: 'var(--muted)', marginTop: 1 }}>{step + 1} / {STEPS.length} · jalur presentasi</div>
        </div>
        <button onClick={() => goStep(step + 1, true)} title="Langkah berikutnya" className="hv-bright" style={{ width: 32, height: 32, border: 'none', borderRadius: '50%', background: 'var(--ac)', color: '#16303A', fontSize: 14, fontWeight: 700, cursor: 'pointer', padding: 0 }}>→</button>
      </div>
    </div>
  );
}

const featureCard: CSSProperties = {
  display: 'flex', flexDirection: 'column', gap: 10, background: 'var(--panel)',
  border: '1px solid var(--panel-border)', borderRadius: 16, padding: 20,
};
const featureIcon: CSSProperties = {
  width: 38, height: 38, borderRadius: 11, background: 'rgba(232,163,61,0.12)',
  display: 'flex', alignItems: 'center', justifyContent: 'center',
};
const featureTitle: CSSProperties = { fontSize: 15, fontWeight: 700, color: 'var(--ink)' };
const featureBody: CSSProperties = { fontSize: 13, lineHeight: 1.6, color: 'var(--muted)', textWrap: 'pretty' };

const stepCard: CSSProperties = {
  display: 'flex', flexDirection: 'column', gap: 10, background: 'var(--row)',
  border: '1px solid var(--row-bd)', borderRadius: 16, padding: 22,
};
const stepNum: CSSProperties = {
  width: 30, height: 30, borderRadius: 9, background: 'rgba(232,163,61,0.15)', color: 'var(--amber-ink)',
  display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 700,
};

export default function Landing() {
  return (
    <div className="force-dark" style={{ minHeight: '100vh', background: 'var(--bg)', color: 'var(--text)', fontFamily: "'Instrument Sans',system-ui,sans-serif", overflowX: 'hidden' }}>
      <div style={{ maxWidth: 1120, margin: '0 auto', padding: '0 28px' }}>

        <div style={{ display: 'flex', alignItems: 'center', gap: 26, padding: '22px 0' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ width: 10, height: 10, flex: 'none', borderRadius: '50%', background: 'var(--ac)', boxShadow: '0 0 12px rgba(232,163,61,0.6)' }} />
            <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--ink)', letterSpacing: '0.01em' }}>Kanvas Presentasi</div>
          </div>
          <div style={{ flex: 1 }} />
          <a href="#fitur" className="hv-ink" style={{ color: 'var(--muted)', textDecoration: 'none', fontSize: 13.5, fontWeight: 500 }}>Fitur</a>
          <a href="#cara" className="hv-ink" style={{ color: 'var(--muted)', textDecoration: 'none', fontSize: 13.5, fontWeight: 500 }}>Cara kerja</a>
          <Link href="/dashboard" className="hv-nav" style={{ height: 36, display: 'inline-flex', alignItems: 'center', padding: '0 16px', border: '1px solid var(--panel-border)', borderRadius: 99, background: 'var(--panel)', color: 'var(--ink)', textDecoration: 'none', fontSize: 13, fontWeight: 600 }}>Buka dasbor</Link>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', padding: '72px 0 64px' }}>
          <h1 style={{ margin: '22px 0 0', maxWidth: 760, fontFamily: "'Lora',serif", fontSize: 54, lineHeight: 1.12, fontWeight: 600, color: 'var(--ink)', letterSpacing: '-0.01em', textWrap: 'pretty' }}>
            Presentasi yang bergerak, bukan sekadar berganti slide.
          </h1>
          <div style={{ display: 'flex', gap: 12, marginTop: 32, flexWrap: 'wrap', justifyContent: 'center' }}>
            <Link href="/dashboard" className="hv-bright" style={{ height: 46, display: 'inline-flex', alignItems: 'center', padding: '0 26px', borderRadius: 99, background: 'var(--ac)', color: '#16303A', textDecoration: 'none', fontSize: 14.5, fontWeight: 700, boxShadow: '0 10px 28px rgba(232,163,61,0.25)' }}>Mulai membuat — gratis</Link>
            <a href="#fitur" className="hv" style={{ height: 46, display: 'inline-flex', alignItems: 'center', padding: '0 24px', borderRadius: 99, border: '1px solid var(--panel-border)', background: 'transparent', color: 'var(--text)', textDecoration: 'none', fontSize: 14.5, fontWeight: 600 }}>Coba demonya ↓</a>
          </div>
        </div>

        <div id="fitur" style={{ padding: '40px 0 30px', display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, alignItems: 'center', textAlign: 'center' }}>
            <div style={{ fontSize: 11.5, fontWeight: 700, letterSpacing: '0.14em', textTransform: 'uppercase', color: 'var(--amber-ink)' }}>Fitur utama</div>
            <h2 style={{ margin: 0, fontFamily: "'Lora',serif", fontSize: 34, fontWeight: 600, color: 'var(--ink)', letterSpacing: '-0.01em' }}>Kamera yang ikut bercerita</h2>
            <p style={{ margin: 0, maxWidth: 560, fontSize: 14.5, lineHeight: 1.6, color: 'var(--muted)', textWrap: 'pretty' }}>Seret kanvasnya, zoom dengan scroll, atau ikuti jalur presentasi dengan tombol panah.</p>
          </div>

          <DemoCanvas />

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(230px,1fr))', gap: 14, marginTop: 14 }}>
            <div style={featureCard}>
              <div style={featureIcon}>
                <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="#E8A33D" strokeWidth="1.7" strokeLinecap="round"><path d="M6.5 2.5 H4 A1.5 1.5 0 0 0 2.5 4 V6.5" /><path d="M11.5 2.5 H14 A1.5 1.5 0 0 1 15.5 4 V6.5" /><path d="M6.5 15.5 H4 A1.5 1.5 0 0 1 2.5 14 V11.5" /><path d="M11.5 15.5 H14 A1.5 1.5 0 0 0 15.5 14 V11.5" /></svg>
              </div>
              <div style={featureTitle}>Kanvas tak terbatas</div>
              <div style={featureBody}>Geser dan zoom sebebasnya — tata ide seperti di papan tulis raksasa, bukan di kotak 16:9.</div>
            </div>
            <div style={featureCard}>
              <div style={featureIcon}>
                <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="#E8A33D" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><circle cx="4" cy="4" r="2" /><circle cx="14" cy="9" r="2" /><circle cx="6" cy="14.5" r="2" /><path d="M6 4.5 L12 8" /><path d="M12.5 10.5 L8 13.5" /></svg>
              </div>
              <div style={featureTitle}>Jalur presentasi</div>
              <div style={featureBody}>Simpan sudut pandang sebagai langkah; saat tampil, kamera meluncur mulus dari langkah ke langkah.</div>
            </div>
            <div style={featureCard}>
              <div style={{ ...featureIcon, background: 'rgba(229,72,60,0.12)' }}>
                <span style={{ width: 12, height: 12, borderRadius: '50%', background: '#E5483C', animation: 'recPulse 1.4s ease infinite' }} />
              </div>
              <div style={featureTitle}>Rekam &amp; unduh MP4</div>
              <div style={featureBody}>Rekam presentasi + narasi dari mikrofon dalam Full HD 1080p, lalu unduh langsung sebagai video.</div>
            </div>
            <div style={featureCard}>
              <div style={featureIcon}>
                <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="#E8A33D" strokeWidth="1.7" strokeLinecap="round"><rect x="2.5" y="2.5" width="5.5" height="5.5" rx="1.5" /><rect x="10" y="2.5" width="5.5" height="5.5" rx="1.5" /><rect x="2.5" y="10" width="5.5" height="5.5" rx="1.5" /><rect x="10" y="10" width="5.5" height="5.5" rx="1.5" /></svg>
              </div>
              <div style={featureTitle}>Dasbor &amp; simpan otomatis</div>
              <div style={featureBody}>Setiap kanvas tersimpan otomatis. Kelola semuanya — yang selesai maupun yang masih dikerjakan — dari satu dasbor.</div>
            </div>
          </div>
        </div>

        <div id="cara" style={{ padding: '70px 0 30px', display: 'flex', flexDirection: 'column', gap: 26 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, alignItems: 'center', textAlign: 'center' }}>
            <div style={{ fontSize: 11.5, fontWeight: 700, letterSpacing: '0.14em', textTransform: 'uppercase', color: 'var(--amber-ink)' }}>Cara kerja</div>
            <h2 style={{ margin: 0, fontFamily: "'Lora',serif", fontSize: 34, fontWeight: 600, color: 'var(--ink)', letterSpacing: '-0.01em' }}>Tiga langkah menuju panggung</h2>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(250px,1fr))', gap: 14 }}>
            <div style={stepCard}>
              <div style={stepNum}>1</div>
              <div style={featureTitle}>Tata idemu</div>
              <div style={featureBody}>Tambahkan teks, bentuk, dan gambar di mana saja. Hubungkan dengan panah berlabel agar alurnya terlihat.</div>
            </div>
            <div style={stepCard}>
              <div style={stepNum}>2</div>
              <div style={featureTitle}>Rancang jalurnya</div>
              <div style={featureBody}>Bingkai momen-momen penting sebagai langkah. Urutannya bebas diubah dengan seret-lepas.</div>
            </div>
            <div style={stepCard}>
              <div style={stepNum}>3</div>
              <div style={featureTitle}>Presentasikan &amp; rekam</div>
              <div style={featureBody}>Tampil dengan transisi sinematik, rekam layar beserta suaramu, dan bagikan hasilnya sebagai MP4.</div>
            </div>
          </div>
        </div>

        <div style={{ margin: '60px 0 0', background: 'var(--panel)', border: '1px solid var(--panel-border)', borderRadius: 22, padding: '52px 30px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 20, textAlign: 'center' }}>
          <h2 style={{ margin: 0, maxWidth: 560, fontFamily: "'Lora',serif", fontSize: 32, fontWeight: 600, color: 'var(--ink)', letterSpacing: '-0.01em', textWrap: 'pretty' }}>Siap membuat presentasi yang tidak terlupakan?</h2>
          <Link href="/dashboard" className="hv-bright" style={{ height: 46, display: 'inline-flex', alignItems: 'center', padding: '0 26px', borderRadius: 99, background: 'var(--ac)', color: '#16303A', textDecoration: 'none', fontSize: 14.5, fontWeight: 700, boxShadow: '0 10px 28px rgba(232,163,61,0.25)' }}>Buka dasbor kanvas</Link>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '34px 0 40px', marginTop: 24, borderTop: '1px solid var(--divider)', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--ac)' }} />
            <div style={{ fontSize: 12.5, color: 'var(--muted)' }}>© 2026 Kanvas Presentasi</div>
          </div>
          <div style={{ flex: 1 }} />
          <Link href="/dashboard" className="hv-ink" style={{ fontSize: 12.5, color: 'var(--muted)', textDecoration: 'none' }}>Dasbor</Link>
          <Link href="/kanvas" className="hv-ink" style={{ fontSize: 12.5, color: 'var(--muted)', textDecoration: 'none' }}>Editor</Link>
        </div>

      </div>
    </div>
  );
}
