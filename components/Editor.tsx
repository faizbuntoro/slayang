'use client';

/* Editor Kanvas Presentasi — port setia dari prototipe desain
   (project/Kanvas Presentasi.dc.html) ke React. Ditulis sebagai class
   component karena logika prototipe memang bergaya class + setState. */

import Link from 'next/link';
import React, { type CSSProperties, type PointerEvent as RPointerEvent, type MouseEvent as RMouseEvent } from 'react';
import {
  CURRENT_DOC_KEY, applyTheme, docKey, getTheme, newId, readIndex, readSettings,
  saveIndex, saveSettings, type Theme,
} from '@/lib/storage';
import type { AnimKind, Camera, CanvasObj, Conn, DocData, EditorSettings, Step } from '@/lib/types';
import { KiteLogo } from '@/components/Logo';

interface Props { docId: string; }

interface Guide { type: 'v' | 'h'; pos: number; a: number; b: number; }
interface Tip { label: string; left: number; top: number; tf: string; }
interface Marquee { x1: number; y1: number; x2: number; y2: number; }
interface StepDrag { from: number; over: number; dy: number; step: number; }

interface EditorState {
  objects: CanvasObj[];
  connections: Conn[];
  steps: Step[];
  camera: Camera;
  vpW: number;
  vpH: number;
  selectedId: string | null;
  selectedIds: string[];
  marquee: Marquee | null;
  selectedConnId: string | null;
  editingId: string | null;
  connectMode: boolean;
  connectFrom: string | null;
  editingConnId: string | null;
  mode: 'edit' | 'present';
  presentIdx: number;
  subIdx: number;
  animMenu: boolean;
  presenterOn: boolean;
  presenterSec: number;
  activeStepId: string | null;
  tip: Tip | null;
  theme: Theme;
  showSettings: boolean;
  settings: EditorSettings;
  stepDrag: StepDrag | null;
  saveStatus: string;
  loaded: boolean;
  docName: string;
  recOn: boolean;
  recSec: number;
  recError: string;
  guides: Guide[];
}

type Drag =
  | { type: 'pan'; lastX: number; lastY: number; hist?: boolean }
  | {
      type: 'move'; id: string; groupIds: string[]; orig: Record<string, { x: number; y: number }>;
      offX: number; offY: number; hist?: boolean; moved: boolean; wasSelected: boolean;
      pressField: string | null; startClientX: number; startClientY: number;
    }
  | { type: 'resize'; id: string; startPt: { x: number; y: number }; o0: CanvasObj; hist?: boolean }
  | { type: 'rotate'; id: string; hist?: boolean }
  | { type: 'marquee'; start: { x: number; y: number }; hist?: boolean };

interface FontDef { key: string; name: string; ff: string; previewSize: number; }

const FONTS: FontDef[] = [
  { key: 'sans', name: 'Instrument', ff: "'Instrument Sans',sans-serif", previewSize: 13.5 },
  { key: 'serif', name: 'Lora', ff: "'Lora',serif", previewSize: 13.5 },
  { key: 'grotesk', name: 'Grotesk', ff: "'Space Grotesk',sans-serif", previewSize: 13.5 },
  { key: 'hand', name: 'Caveat', ff: "'Caveat',cursive", previewSize: 17 },
];

const SHAPE_COLORS = ['#4E93A8', '#E8A33D', '#E2725B', '#6FA877', '#8F86C9', '#8FA9B2'];
const CARD_COLORS = ['#FBF8F0', '#FFFFFF', '#FBEDD3', '#E7F0EA', '#E8EEF6', '#F6E7E1'];

function hexA(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

const toolBtn: CSSProperties = {
  width: 40, height: 40, border: 'none', borderRadius: 10, background: 'transparent',
  color: 'var(--text)', cursor: 'pointer', display: 'flex', alignItems: 'center',
  justifyContent: 'center', padding: 0,
};
const topBtn: CSSProperties = {
  width: 36, height: 36, border: 'none', borderRadius: 9, background: 'transparent',
  color: 'var(--text)', cursor: 'pointer', display: 'flex', alignItems: 'center',
  justifyContent: 'center', padding: 0,
};
const toolDivider: CSSProperties = { height: 1, background: 'var(--divider)', margin: '4px 6px' };

export default class Editor extends React.Component<Props, EditorState> {
  state: EditorState = {
    objects: [], connections: [], steps: [],
    camera: { cx: 0, cy: 80, z: 0.5 },
    vpW: 1200, vpH: 700,
    selectedId: null, selectedIds: [], marquee: null, selectedConnId: null, editingId: null,
    connectMode: false, connectFrom: null, editingConnId: null,
    mode: 'edit', presentIdx: 0, subIdx: 0, animMenu: false, presenterOn: false, presenterSec: 0, activeStepId: null, tip: null, theme: 'dark',
    showSettings: false, settings: {}, stepDrag: null,
    saveStatus: '', loaded: false, docName: 'Slayang',
    recOn: false, recSec: 0, recError: '',
    guides: [],
  };

  drag: Drag | null = null;
  past: Pick<EditorState, 'objects' | 'connections' | 'steps'>[] = [];
  future: Pick<EditorState, 'objects' | 'connections' | 'steps'>[] = [];

  vpEl: HTMLDivElement | null = null;
  imgEl: HTMLInputElement | null = null;
  importEl: HTMLInputElement | null = null;

  private _ro: ResizeObserver | null = null;
  private _anim: object | null = null;
  private _presenterTick: ReturnType<typeof setInterval> | undefined;
  private _presenterT0 = 0;
  private _saveT: ReturnType<typeof setTimeout> | undefined;
  private _thumbRaf: number | null = null;
  private _thumbEls: Record<string, HTMLCanvasElement> = {};
  private _imgCache: Record<string, HTMLImageElement> = {};
  private _clipboard: { objects: CanvasObj[]; connections: Conn[] } | null = null;
  private _mouse: { x: number; y: number } | null = null;
  private _lastTag: string | null = null;
  private _lastTagT = 0;
  private _focusField: string | null = null;
  private _editFocusPending = false;
  private _focusLabel = false;
  private _onKey = (e: KeyboardEvent) => this.handleKey(e);
  private _onMove = (e: PointerEvent) => this.handleMove(e);
  private _onUp = () => {
    const d = this.drag;
    this.drag = null;
    if ((this.state.guides || []).length) this.setState({ guides: [] });
    if (this.state.marquee) this.setState({ marquee: null });
    if (d && d.type === 'move' && !d.moved && d.wasSelected && this.state.editingId !== d.id) {
      const o = this.state.objects.find((x) => x.id === d.id);
      if (o && (o.type === 'text' || o.type === 'label')) {
        this._focusField = d.pressField || (o.type === 'label' ? 'text' : 'title');
        this._editFocusPending = true;
        this.setState({ editingId: d.id });
      }
    }
  };

  // ---- Rekaman layar + mikrofon (output tetap 1080p / 16:9) ----
  private _recorder: MediaRecorder | null = null;
  private _recStreams: MediaStream[] | null = null;
  private _recChunks: Blob[] = [];
  private _recT0 = 0;
  private _recTick: ReturnType<typeof setInterval> | undefined;
  private _recErrT: ReturnType<typeof setTimeout> | undefined;
  private _recDrawTick: ReturnType<typeof setInterval> | undefined;
  private _gridPat: { step: number; light: boolean; pat: CanvasPattern } | null = null;
  // Waktu reveal tiap objek beranimasi selama merekam — untuk memutar efek
  // pop/slide di frame rekaman (DOM CSS transition tidak terekam canvas).
  private _recReveal: Record<string, number> = {};
  private _recFirstFrame = false;

  startRec = async () => {
    if (this._recorder) return;
    this.setState({ recError: '' });
    if (!window.MediaRecorder || typeof HTMLCanvasElement.prototype.captureStream !== 'function') {
      this.recFail('Browser ini tidak mendukung perekaman.'); return;
    }
    let mic: MediaStream;
    try {
      mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch {
      this.recFail('Izin mikrofon ditolak — rekaman dibatalkan.');
      return;
    }
    // Isi presentasi digambar ulang langsung ke canvas 1920×1080 (Full HD
    // 16:9) lalu canvas-nya yang direkam — kontrol presentasi dan indikator
    // REC tidak ikut terekam karena hanya ada di DOM, bukan di frame canvas.
    const REC_W = 1920, REC_H = 1080, REC_FPS = 30;
    const canvas = document.createElement('canvas');
    canvas.width = REC_W; canvas.height = REC_H;
    const cctx = canvas.getContext('2d');
    if (!cctx) {
      mic.getTracks().forEach((t) => t.stop());
      this.recFail('Gagal menyiapkan kanvas perekaman.');
      return;
    }
    this._recReveal = {};
    this._recFirstFrame = true;
    const drawFrame = () => this.drawRecFrame(cctx, REC_W, REC_H);
    drawFrame();
    clearInterval(this._recDrawTick);
    this._recDrawTick = setInterval(drawFrame, 1000 / REC_FPS);
    const canvasStream = canvas.captureStream(REC_FPS);
    const stream = new MediaStream([...canvasStream.getVideoTracks(), ...mic.getAudioTracks()]);
    const types = [
      'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
      'video/mp4',
      'video/webm;codecs=vp9,opus',
      'video/webm',
    ];
    const mime = types.find((t) => MediaRecorder.isTypeSupported(t)) || '';
    let rec: MediaRecorder;
    try {
      rec = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 8000000 } : undefined);
    } catch {
      clearInterval(this._recDrawTick);
      [mic, canvasStream].forEach((s) => s.getTracks().forEach((t) => t.stop()));
      this.recFail('Gagal memulai perekam video.');
      return;
    }
    this._recChunks = [];
    rec.ondataavailable = (e) => { if (e.data && e.data.size) this._recChunks.push(e.data); };
    rec.onstop = () => this.finishRec();
    this._recorder = rec;
    this._recStreams = [mic, canvasStream];
    rec.start(1000);
    this._recT0 = Date.now();
    clearInterval(this._recTick);
    this._recTick = setInterval(() => this.setState({ recSec: Math.floor((Date.now() - this._recT0) / 1000) }), 500);
    this.setState({ recOn: true, recSec: 0 });
  };

  stopRec = () => {
    if (this._recorder && this._recorder.state !== 'inactive') this._recorder.stop();
  };

  finishRec() {
    clearInterval(this._recTick);
    clearInterval(this._recDrawTick);
    const rec = this._recorder;
    this._recorder = null;
    (this._recStreams || []).forEach((s) => s.getTracks().forEach((t) => t.stop()));
    this._recStreams = null;
    const chunks = this._recChunks || [];
    this._recChunks = [];
    if (chunks.length) {
      const mime = (rec && rec.mimeType) || 'video/webm';
      const isMp4 = mime.indexOf('mp4') !== -1;
      const blob = new Blob(chunks, { type: mime });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'rekaman-presentasi.' + (isMp4 ? 'mp4' : 'webm');
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    }
    this.setState({ recOn: false, recSec: 0 });
  }

  recFail(msg: string) {
    this.setState({ recError: msg });
    clearTimeout(this._recErrT);
    this._recErrT = setTimeout(() => this.setState({ recError: '' }), 6000);
  }

  wrapText(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
    const out: string[] = [];
    String(text || '').split('\n').forEach((par) => {
      const words = par.split(/\s+/).filter(Boolean);
      if (!words.length) { out.push(''); return; }
      let line = words[0];
      for (let i = 1; i < words.length; i++) {
        const t = line + ' ' + words[i];
        if (ctx.measureText(t).width <= maxW) line = t;
        else { out.push(line); line = words[i]; }
      }
      out.push(line);
    });
    return out;
  }

  gridPattern(ctx: CanvasRenderingContext2D, step: number, light: boolean): CanvasPattern | null {
    const g = this._gridPat;
    if (g && Math.abs(g.step - step) < 0.01 && g.light === light) return g.pat;
    const T = 64;
    const tile = document.createElement('canvas');
    tile.width = T; tile.height = T;
    const tc = tile.getContext('2d');
    if (!tc) return null;
    tc.fillStyle = light ? 'rgba(13,42,53,0.16)' : 'rgba(255,255,255,0.09)';
    // Titik di keempat sudut tile agar pola berulang menghasilkan titik utuh
    // tepat di setiap kelipatan grid
    const r = Math.max(0.6, 1.4 * (T / step));
    [[0, 0], [T, 0], [0, T], [T, T]].forEach(([x, y]) => {
      tc.beginPath(); tc.arc(x, y, r, 0, Math.PI * 2); tc.fill();
    });
    const pat = ctx.createPattern(tile, 'repeat');
    if (!pat) return null;
    pat.setTransform(new DOMMatrix([step / T, 0, 0, step / T, 0, 0]));
    this._gridPat = { step, light, pat };
    return pat;
  }

  // Menggambar isi presentasi (dunia kanvas, tanpa UI apa pun) ke frame
  // rekaman — kamera mengikuti state.camera sehingga animasi ikut terekam
  drawRecFrame(ctx: CanvasRenderingContext2D, W: number, H: number) {
    const s = this.state;
    const cam = s.camera;
    const light = s.theme === 'light';
    const pref = this.settingsVals();
    const curved = pref.connStyle === 'lengkung';
    const k = cam.z * Math.min(W / s.vpW, H / s.vpH);
    const X = (x: number) => (x - cam.cx) * k + W / 2;
    const Y = (y: number) => (y - cam.cy) * k + H / 2;
    const ink = light ? '#14313C' : '#EAF2F4';
    const panel = light ? '#FFFFFF' : '#0F2B36';
    const divider = light ? 'rgba(13,42,53,0.12)' : 'rgba(255,255,255,0.1)';
    const textCol = light ? '#2C4650' : '#D8E4E8';

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = light ? '#EDF1F0' : '#0B1E27';
    ctx.fillRect(0, 0, W, H);

    const step = 26 * k;
    if (pref.showGrid && step > 9) {
      const pat = this.gridPattern(ctx, step, light);
      if (pat) {
        const ox = ((W / 2 - cam.cx * k) % step + step) % step;
        const oy = ((H / 2 - cam.cy * k) % step + step) % step;
        ctx.save();
        ctx.translate(ox, oy);
        ctx.fillStyle = pat;
        ctx.fillRect(-step * 2, -step * 2, W + step * 4, H + step * 4);
        ctx.restore();
      }
    }

    const byId: Record<string, CanvasObj> = {};
    s.objects.forEach((o) => { byId[o.id] = o; });

    const stroke = light ? 'rgba(47,86,97,0.6)' : 'rgba(165,198,206,0.75)';
    s.connections.forEach((cn) => {
      const a = byId[cn.from], b = byId[cn.to];
      if (!a || !b) return;
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      let qx = mx, qy = my;
      if (curved) {
        const ddx = b.x - a.x, ddy = b.y - a.y;
        qx = mx - ddy * 0.10;
        qy = my + ddx * 0.10;
      }
      const p1 = this.edgePoint(a, { x: qx, y: qy });
      const p2 = this.edgePoint(b, { x: qx, y: qy });
      let ux = p2.x - qx, uy = p2.y - qy;
      const ul = Math.hypot(ux, uy) || 1;
      ux /= ul; uy /= ul;
      const ex = p2.x - ux * 5, ey = p2.y - uy * 5;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2.5 * k;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(X(p1.x), Y(p1.y));
      if (curved) ctx.quadraticCurveTo(X(qx), Y(qy), X(ex), Y(ey));
      else ctx.lineTo(X(ex), Y(ey));
      ctx.stroke();
      const bx2 = p2.x - ux * 13, by2 = p2.y - uy * 13;
      const px = -uy, py = ux;
      ctx.fillStyle = stroke;
      ctx.beginPath();
      ctx.moveTo(X(p2.x), Y(p2.y));
      ctx.lineTo(X(bx2 + px * 5.5), Y(by2 + py * 5.5));
      ctx.lineTo(X(bx2 - px * 5.5), Y(by2 - py * 5.5));
      ctx.closePath();
      ctx.fill();
      if (cn.label) {
        const lx = curved ? (p1.x + p2.x) * 0.25 + qx * 0.5 : (p1.x + p2.x) / 2;
        const ly = curved ? (p1.y + p2.y) * 0.25 + qy * 0.5 : (p1.y + p2.y) / 2;
        ctx.save();
        ctx.translate(X(lx), Y(ly));
        ctx.scale(k, k);
        ctx.font = "500 12.5px 'Instrument Sans',sans-serif";
        const tw = ctx.measureText(cn.label).width;
        const pw = tw + 22, ph = 23;
        ctx.fillStyle = panel;
        ctx.strokeStyle = divider;
        ctx.lineWidth = 1;
        this.trRect(ctx, -pw / 2, -ph / 2, pw, ph, ph / 2);
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = textCol;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(cn.label, 0, 1);
        ctx.restore();
      }
    });

    // Status reveal objek beranimasi: belum muncul = dilewati; baru muncul =
    // digambar dengan efek pop/slide berbasis waktu (paralel dengan CSS di DOM).
    const nowMs = performance.now();
    const stepIdxById: Record<string, number> = {};
    s.steps.forEach((st, i) => { stepIdxById[st.id] = i; });
    const revealPos: Record<string, number> = {};
    s.steps.forEach((st) => this.revealsForStep(st.id).forEach((o, p) => { revealPos[o.id] = p; }));
    const revealDraw = (o: CanvasObj): { alpha: number; sc: number; ty: number } | 'hidden' | null => {
      if (s.mode !== 'present' || !o.anim || !o.animStep || stepIdxById[o.animStep] == null) return null;
      const j = stepIdxById[o.animStep];
      const p = revealPos[o.id] ?? 0;
      const shown = s.presentIdx > j || (s.presentIdx === j && s.subIdx > p);
      if (!shown) { delete this._recReveal[o.id]; return 'hidden'; }
      if (this._recReveal[o.id] == null) this._recReveal[o.id] = this._recFirstFrame ? -1e9 : nowMs;
      const t = nowMs - this._recReveal[o.id];
      const D = 460;
      if (t >= D) return null;
      const pr = Math.max(0, t / D);
      const alpha = Math.min(1, t / 300);
      if (o.anim === 'pop') {
        const c1 = 1.70158, c3 = c1 + 1;
        const e = 1 + c3 * Math.pow(pr - 1, 3) + c1 * Math.pow(pr - 1, 2); // easeOutBack — sedikit memantul
        return { alpha, sc: 0.55 + 0.45 * e, ty: 0 };
      }
      const e = 1 - Math.pow(1 - pr, 3); // easeOutCubic
      return { alpha, sc: 1, ty: o.h * 0.18 * (1 - e) };
    };

    s.objects.forEach((o) => {
      if (o.type === 'frame') return;
      const rv = revealDraw(o);
      if (rv === 'hidden') return;
      const fs = o.fs || 1;
      const w = o.w, h = o.h;
      ctx.save();
      ctx.translate(X(o.x), Y(o.y));
      if (o.rot) ctx.rotate((o.rot * Math.PI) / 180);
      ctx.scale(k, k);
      if (rv) {
        ctx.globalAlpha = rv.alpha;
        if (rv.ty) ctx.translate(0, rv.ty);
        if (rv.sc !== 1) ctx.scale(rv.sc, rv.sc);
      }
      if (o.type === 'text') {
        ctx.fillStyle = o.color || '#FBF8F0';
        this.trRect(ctx, -w / 2, -h / 2, w, h, 10);
        ctx.fill();
        ctx.save();
        ctx.beginPath(); ctx.rect(-w / 2, -h / 2, w, h); ctx.clip();
        const ffT = (FONTS.find((f) => f.key === (o.fontTitle || o.font)) || FONTS[0]).ff;
        const ffB = (FONTS.find((f) => f.key === (o.fontBody || o.font)) || FONTS[0]).ff;
        const fsT = 20 * fs, fsB = 14 * fs;
        const padX = 18 * fs + 6, padY = 14 * fs + 2;
        const maxW = w - 2 * padX;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.font = `700 ${fsT}px ${ffT}`;
        ctx.fillStyle = '#14313C';
        let y = -h / 2 + padY;
        for (const ln of this.wrapText(ctx, o.title || '', maxW)) { ctx.fillText(ln, -w / 2 + padX, y); y += fsT * 1.25; }
        y += 6 * fs;
        ctx.font = `400 ${fsB}px ${ffB}`;
        ctx.fillStyle = '#4A6069';
        for (const ln of this.wrapText(ctx, o.body || '', maxW)) { ctx.fillText(ln, -w / 2 + padX, y); y += fsB * 1.45; }
        ctx.restore();
      } else if (o.type === 'label') {
        const ff = (FONTS.find((f) => f.key === o.font) || FONTS[0]).ff;
        const fsL = 28 * fs;
        ctx.font = `600 ${fsL}px ${ff}`;
        ctx.fillStyle = o.color || ink;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const lines = this.wrapText(ctx, o.text || '', w);
        let ly = -((lines.length - 1) * fsL * 1.3) / 2;
        for (const ln of lines) { ctx.fillText(ln, 0, ly); ly += fsL * 1.3; }
      } else if (o.type === 'rect') {
        ctx.fillStyle = o.color ? hexA(o.color, 0.4) : 'rgba(35,93,106,0.55)';
        ctx.strokeStyle = o.color ? hexA(o.color, 0.85) : 'rgba(150,196,204,0.7)';
        ctx.lineWidth = 1.5;
        this.trRect(ctx, -w / 2, -h / 2, w, h, 10);
        ctx.fill(); ctx.stroke();
      } else if (o.type === 'ellipse') {
        ctx.fillStyle = o.color ? hexA(o.color, 0.16) : 'rgba(232,163,61,0.14)';
        ctx.strokeStyle = o.color ? hexA(o.color, 0.65) : 'rgba(232,163,61,0.6)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2);
        ctx.fill(); ctx.stroke();
      } else if (o.type === 'image' && o.src) {
        const img = this.thumbImg(o.src);
        if (img.complete && (img.naturalWidth || img.width)) {
          ctx.save();
          this.trRect(ctx, -w / 2, -h / 2, w, h, 10);
          ctx.clip();
          const nw = img.naturalWidth || w, nh = img.naturalHeight || h;
          const sc = Math.max(w / nw, h / nh);
          const dw = nw * sc, dh = nh * sc;
          try { ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh); } catch {}
          ctx.restore();
        }
      }
      ctx.restore();
    });
    this._recFirstFrame = false;
  }

  // ---- Persistensi ----
  get KEY(): string { return docKey(this.props.docId); }

  touchIndex() {
    const id = this.props.docId;
    const ix = readIndex();
    let en = ix.find((x) => x.id === id);
    if (!en) {
      en = { id, name: id === 'utama' ? 'Slayang' : 'Kanvas tanpa judul', status: 'proses', createdAt: Date.now() };
      ix.unshift(en);
    }
    en.updatedAt = Date.now();
    en.objCount = this.state.objects.length;
    en.stepCount = this.state.steps.length;
    saveIndex(ix);
    if (en.name && en.name !== this.state.docName) this.setState({ docName: en.name });
  }

  settingsVals() {
    const s = this.state.settings || {};
    return {
      showGrid: s.showGrid ?? true,
      connStyle: s.connStyle ?? 'lengkung',
      speed: s.speed ?? 1,
    };
  }

  setSetting(patch: Partial<EditorSettings>) {
    const settings = { ...(this.state.settings || {}), ...patch };
    this.setState({ settings });
    saveSettings(settings);
  }

  componentDidMount() {
    const theme = getTheme();
    document.documentElement.setAttribute('data-theme', theme);
    if (theme !== this.state.theme) this.setState({ theme });
    const st = readSettings();
    if (st && Object.keys(st).length) this.setState({ settings: st });
    try { localStorage.setItem(CURRENT_DOC_KEY, this.props.docId); } catch {}
    const en = readIndex().find((x) => x.id === this.props.docId);
    if (en && en.name) this.setState({ docName: en.name });
    let doc: DocData | null = null;
    try { doc = JSON.parse(localStorage.getItem(this.KEY) || 'null'); } catch {}
    if (doc && Array.isArray(doc.objects) && (doc.objects.length || this.props.docId !== 'utama')) {
      this.setState({
        objects: doc.objects, connections: doc.connections || [], steps: doc.steps || [],
        camera: doc.camera || this.state.camera, saveStatus: 'Tersimpan', loaded: true,
      });
    } else if (this.props.docId !== 'utama') {
      this.setState({ loaded: true });
    } else {
      this.seed();
    }
    window.addEventListener('keydown', this._onKey);
    window.addEventListener('pointermove', this._onMove);
    window.addEventListener('pointerup', this._onUp);
  }

  componentWillUnmount() {
    window.removeEventListener('keydown', this._onKey);
    window.removeEventListener('pointermove', this._onMove);
    window.removeEventListener('pointerup', this._onUp);
    if (this._ro) this._ro.disconnect();
    if (this._thumbRaf) cancelAnimationFrame(this._thumbRaf);
    clearTimeout(this._saveT);
    clearInterval(this._recTick);
    clearInterval(this._recDrawTick);
    clearTimeout(this._recErrT);
    clearInterval(this._presenterTick);
    if (this._recorder && this._recorder.state !== 'inactive') { try { this._recorder.stop(); } catch {} }
    (this._recStreams || []).forEach((s) => s.getTracks().forEach((t) => t.stop()));
  }

  componentDidUpdate(_prevProps: Props, prev: EditorState) {
    const s = this.state;
    if (s.loaded && (prev.objects !== s.objects || prev.connections !== s.connections || prev.steps !== s.steps)) {
      this.queueSave();
    }
    if (prev.objects !== s.objects || prev.connections !== s.connections || prev.steps !== s.steps || prev.theme !== s.theme || prev.vpW !== s.vpW) {
      this.scheduleThumbs();
    }
  }

  seed() {
    const objects: CanvasObj[] = [
      { id: 't1', type: 'text', x: 0, y: 0, w: 400, h: 150, rot: 0, title: 'Strategi Produk 2026', body: 'Contoh kanvas — geser, zoom, lalu buat jalur presentasimu sendiri.' },
      { id: 't2', type: 'text', x: -620, y: 320, w: 300, h: 140, rot: -2, title: 'Riset Pengguna', body: 'Wawancara, survei, dan analisis kompetitor.' },
      { id: 't3', type: 'text', x: 40, y: 480, w: 300, h: 140, rot: 0, title: 'Roadmap Fitur', body: 'Prioritas Q1–Q4 berdasarkan dampak & usaha.' },
      { id: 't4', type: 'text', x: 660, y: 300, w: 300, h: 140, rot: 2, title: 'Peluncuran', body: 'Kampanye, materi pers, dan onboarding.' },
      { id: 's1', type: 'ellipse', x: -700, y: -260, w: 170, h: 170, rot: 0 },
      { id: 's2', type: 'rect', x: 700, y: -260, w: 220, h: 130, rot: 6 },
    ];
    const connections: Conn[] = [
      { id: 'c1', from: 't1', to: 't2' }, { id: 'c2', from: 't1', to: 't3' }, { id: 'c3', from: 't1', to: 't4' },
      { id: 'c4', from: 't2', to: 't3' }, { id: 'c5', from: 't3', to: 't4' },
    ];
    const steps: Step[] = [
      { id: 'st1', name: 'Pembuka — semua', cx: 0, cy: 80, z: 0.5 },
      { id: 'st2', name: 'Judul', cx: 0, cy: 0, z: 1.5 },
      { id: 'st3', name: 'Riset Pengguna', cx: -620, cy: 320, z: 1.8 },
      { id: 'st4', name: 'Roadmap', cx: 40, cy: 480, z: 1.8 },
      { id: 'st5', name: 'Peluncuran', cx: 660, cy: 300, z: 1.8 },
    ];
    this.setState({ objects, connections, steps, camera: { cx: 0, cy: 80, z: 0.5 }, loaded: true });
  }

  // ---- Seleksi & clipboard ----
  setSelection(ids: string[], extra?: Partial<EditorState>) {
    this.setState({
      selectedIds: ids,
      selectedId: ids.length === 1 ? ids[0] : null,
      selectedConnId: null,
      ...(extra || {}),
    } as EditorState);
  }

  selIds(): string[] {
    const s = this.state;
    if (s.selectedIds && s.selectedIds.length) return s.selectedIds;
    return s.selectedId ? [s.selectedId] : [];
  }

  cloneSelected(ids: string[], dx: number, dy: number) {
    const set = new Set(ids);
    const idMap: Record<string, string> = {};
    const copies = this.state.objects.filter((o) => set.has(o.id)).map((o) => {
      const nid = newId();
      idMap[o.id] = nid;
      return { ...o, id: nid, x: o.x + dx, y: o.y + dy };
    });
    const newConns = this.state.connections
      .filter((cn) => set.has(cn.from) && set.has(cn.to))
      .map((cn) => ({ ...cn, id: newId(), from: idMap[cn.from], to: idMap[cn.to] }));
    return { copies, newConns, idMap };
  }

  duplicateSelected = () => {
    const ids = this.selIds();
    if (!ids.length) return;
    this.pushHistory();
    const off = Math.min(240, 24 / this.state.camera.z);
    const { copies, newConns } = this.cloneSelected(ids, off, off);
    this.setState({
      objects: [...this.state.objects, ...copies],
      connections: [...this.state.connections, ...newConns],
      selectedIds: copies.map((o) => o.id),
      selectedId: copies.length === 1 ? copies[0].id : null,
      selectedConnId: null, editingId: null,
    });
  };

  copySelection = () => {
    const ids = this.selIds();
    if (!ids.length) return;
    const set = new Set(ids);
    this._clipboard = {
      objects: this.state.objects.filter((o) => set.has(o.id)).map((o) => ({ ...o })),
      connections: this.state.connections.filter((c) => set.has(c.from) && set.has(c.to)).map((c) => ({ ...c })),
    };
  };

  pasteClipboard = () => {
    const cb = this._clipboard;
    if (!cb || !cb.objects.length) return;
    this.pushHistory();
    let tx = this.state.camera.cx, ty = this.state.camera.cy;
    const m = this._mouse;
    const r = this.vpEl && this.vpEl.getBoundingClientRect();
    if (m && r && m.x >= r.left && m.x <= r.right && m.y >= r.top && m.y <= r.bottom) {
      const p = this.screenToWorld(m.x, m.y); tx = p.x; ty = p.y;
    }
    let cx = 0, cy = 0;
    cb.objects.forEach((o) => { cx += o.x; cy += o.y; });
    cx /= cb.objects.length; cy /= cb.objects.length;
    const idMap: Record<string, string> = {};
    const copies = cb.objects.map((o) => { const nid = newId(); idMap[o.id] = nid; return { ...o, id: nid, x: o.x + tx - cx, y: o.y + ty - cy }; });
    const conns = cb.connections.map((c) => ({ ...c, id: newId(), from: idMap[c.from], to: idMap[c.to] }));
    this.setState({
      objects: [...this.state.objects, ...copies],
      connections: [...this.state.connections, ...conns],
      selectedIds: copies.map((o) => o.id),
      selectedId: copies.length === 1 ? copies[0].id : null,
      selectedConnId: null,
    });
  };

  deleteSelected = () => {
    const ids = this.selIds();
    if (!ids.length) return;
    const set = new Set(ids);
    this.pushHistory();
    this.setState({
      objects: this.state.objects.filter((o) => !set.has(o.id)),
      connections: this.state.connections.filter((c) => !set.has(c.from) && !set.has(c.to)),
      steps: this.state.steps.filter((st) => !st.frameId || !set.has(st.frameId)),
      selectedIds: [], selectedId: null, editingId: null, tip: null,
    });
  };

  // ---- Riwayat (undo/redo) ----
  pushHistory(tag?: string) {
    const now = Date.now();
    if (tag && this._lastTag === tag && now - this._lastTagT < 900) { this._lastTagT = now; return; }
    this._lastTag = tag || null; this._lastTagT = now;
    const s = this.state;
    this.past.push({ objects: s.objects, connections: s.connections, steps: s.steps });
    if (this.past.length > 80) this.past.shift();
    this.future = [];
  }

  undo = () => {
    if (!this.past.length) return;
    const s = this.state;
    this.future.push({ objects: s.objects, connections: s.connections, steps: s.steps });
    this._lastTag = null;
    this.setState({ ...this.past.pop()!, selectedId: null, selectedIds: [], selectedConnId: null, editingId: null, editingConnId: null });
  };

  redo = () => {
    if (!this.future.length) return;
    const s = this.state;
    this.past.push({ objects: s.objects, connections: s.connections, steps: s.steps });
    this._lastTag = null;
    this.setState({ ...this.future.pop()!, selectedId: null, selectedIds: [], selectedConnId: null, editingId: null, editingConnId: null });
  };

  queueSave() {
    clearTimeout(this._saveT);
    if (this.state.saveStatus !== 'Menyimpan…') this.setState({ saveStatus: 'Menyimpan…' });
    this._saveT = setTimeout(() => {
      const { objects, connections, steps, camera } = this.state;
      try { localStorage.setItem(this.KEY, JSON.stringify({ objects, connections, steps, camera })); } catch {}
      this.touchIndex();
      this.setState({ saveStatus: 'Tersimpan' });
    }, 600);
  }

  toggleTheme = () => {
    const t: Theme = this.state.theme === 'dark' ? 'light' : 'dark';
    applyTheme(t);
    this.setState({ theme: t, tip: null });
  };

  // ---- Tooltip ----
  tipShow = (e: RMouseEvent<HTMLElement>) => {
    const el = e.currentTarget;
    const label = el.getAttribute('data-tip');
    if (!label) return;
    const r = el.getBoundingClientRect();
    const tip: Tip = r.left < 120
      ? { label, left: r.right + 12, top: r.top + r.height / 2, tf: 'translateY(-50%)' }
      : { label, left: r.left + r.width / 2, top: r.bottom + 10, tf: 'translateX(-50%)' };
    this.setState({ tip });
  };

  tipHide = () => { if (this.state.tip) this.setState({ tip: null }); };

  // ---- Viewport & kamera ----
  vpRef = (el: HTMLDivElement | null) => {
    if (el === this.vpEl) return;
    this.vpEl = el;
    if (!el) return;
    el.addEventListener('wheel', (e) => this.handleWheel(e), { passive: false });
    if (this._ro) this._ro.disconnect();
    this._ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      if (r.width) this.setState({ vpW: r.width, vpH: r.height });
    });
    this._ro.observe(el);
  };

  screenToWorld(cx: number, cy: number) {
    const r = this.vpEl!.getBoundingClientRect();
    const { camera, vpW, vpH } = this.state;
    return {
      x: camera.cx + (cx - r.left - vpW / 2) / camera.z,
      y: camera.cy + (cy - r.top - vpH / 2) / camera.z,
    };
  }

  handleWheel(e: WheelEvent) {
    e.preventDefault();
    this.cancelAnim();
    const c = this.state.camera;
    const factor = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016));
    const z2 = Math.min(8, Math.max(0.04, c.z * factor));
    const r = this.vpEl!.getBoundingClientRect();
    const sx = e.clientX - r.left - this.state.vpW / 2;
    const sy = e.clientY - r.top - this.state.vpH / 2;
    const wx = c.cx + sx / c.z, wy = c.cy + sy / c.z;
    this.setState({ camera: { cx: wx - sx / z2, cy: wy - sy / z2, z: z2 } });
  }

  handleKey(e: KeyboardEvent) {
    const t = e.target as HTMLElement | null;
    const typing = !!(t && (t.tagName === 'TEXTAREA' || t.tagName === 'INPUT'));
    if (e.key === 'Escape') {
      if (typing) { (t as HTMLElement).blur(); return; }
      if (this.state.mode === 'present') { if (this.state.presenterOn) this.exitPresenterView(); else this.exitPresent(); return; }
      this.setState({ connectMode: false, connectFrom: null, selectedId: null, selectedIds: [], marquee: null, selectedConnId: null, editingId: null, editingConnId: null });
      return;
    }
    if (typing) return;
    if (this.state.mode === 'present') {
      if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown') { e.preventDefault(); this.nextStep(); }
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); this.prevStep(); }
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) this.redo(); else this.undo(); return; }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); this.redo(); return; }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') { e.preventDefault(); if (this.selIds().length) this.duplicateSelected(); return; }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') { if (this.selIds().length) { e.preventDefault(); this.copySelection(); } return; }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'x') { if (this.selIds().length) { e.preventDefault(); this.copySelection(); this.deleteSelected(); } return; }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v') { if (this._clipboard) { e.preventDefault(); this.pasteClipboard(); } return; }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') { e.preventDefault(); this.setSelection(this.state.objects.map((o) => o.id)); return; }
    if (e.key === ']' || e.key === '[') {
      if (this.selIds().length) {
        e.preventDefault();
        const meta = e.ctrlKey || e.metaKey;
        this.reorderObj(this.selIds(), e.key === ']' ? (meta ? 'front' : 'up') : (meta ? 'back' : 'down'));
      }
      return;
    }
    if (e.key === 'Delete' || e.key === 'Backspace') {
      if (this.selIds().length) { e.preventDefault(); this.deleteSelected(); }
      else if (this.state.selectedConnId) {
        e.preventDefault();
        this.pushHistory();
        this.setState({ connections: this.state.connections.filter((c) => c.id !== this.state.selectedConnId), selectedConnId: null });
      }
    }
  }

  handleMove(e: PointerEvent) {
    this._mouse = { x: e.clientX, y: e.clientY };
    const d = this.drag;
    if (!d) return;
    if (d.hist) { d.hist = false; this.pushHistory(); }
    const s = this.state;
    if (d.type === 'pan') {
      const dx = e.clientX - d.lastX, dy = e.clientY - d.lastY;
      d.lastX = e.clientX; d.lastY = e.clientY;
      const c = s.camera;
      this.setState({ camera: { cx: c.cx - dx / c.z, cy: c.cy - dy / c.z, z: c.z } });
      return;
    }
    const pt = this.screenToWorld(e.clientX, e.clientY);
    if (d.type === 'move') {
      if (!d.moved && Math.hypot(e.clientX - d.startClientX, e.clientY - d.startClientY) < 3) return;
      d.moved = true;
      const mo = s.objects.find((x) => x.id === d.id);
      if (!mo) return;
      const gset = new Set(d.groupIds || [d.id]);
      let nx = pt.x - d.offX, ny = pt.y - d.offY;
      let guides: Guide[] = [];
      if (!e.ctrlKey && !e.metaKey) {
        const sn = this.computeSnap(mo, nx, ny, gset);
        nx = sn.x; ny = sn.y; guides = sn.guides;
      }
      const o0 = (d.orig && d.orig[d.id]) || { x: mo.x, y: mo.y };
      const dx = nx - o0.x, dy = ny - o0.y;
      this.setState({
        objects: s.objects.map((x) => {
          if (!gset.has(x.id)) return x;
          const org = (d.orig && d.orig[x.id]) || { x: x.x, y: x.y };
          return { ...x, x: org.x + dx, y: org.y + dy };
        }),
        guides,
      });
    } else if (d.type === 'resize') {
      const o0 = d.o0;
      const dx = pt.x - d.startPt.x, dy = pt.y - d.startPt.y;
      const th = ((o0.rot || 0) * Math.PI) / 180;
      const cos = Math.cos(th), sin = Math.sin(th);
      const ldx = dx * cos + dy * sin;
      const ldy = -dx * sin + dy * cos;
      let w = Math.max(36, o0.w + ldx), h = Math.max(36, o0.h + ldy);
      let fs: number | null = null;
      if (o0.type === 'ellipse') { w = h = Math.max(w, h); }
      else if (o0.type === 'frame') {
        const k = Math.max(Math.max(120, o0.w + ldx) / o0.w, Math.max(80, o0.h + ldy) / o0.h);
        w = o0.w * k; h = o0.h * k;
      } else if (o0.type === 'text' || o0.type === 'label') {
        const k = Math.max(Math.max(24, o0.w + ldx) / o0.w, Math.max(24, o0.h + ldy) / o0.h);
        w = o0.w * k; h = o0.h * k;
        fs = Math.max(0.2, Math.min(20, (o0.fs || 1) * k));
      }
      const adx = (w - o0.w) / 2, ady = (h - o0.h) / 2;
      const patch: Partial<CanvasObj> = { w, h, x: o0.x + adx * cos - ady * sin, y: o0.y + adx * sin + ady * cos };
      if (fs !== null) patch.fs = fs;
      this.updateObj(d.id, patch);
    } else if (d.type === 'rotate') {
      const o = s.objects.find((x) => x.id === d.id);
      if (!o) return;
      let deg = (Math.atan2(pt.y - o.y, pt.x - o.x) * 180) / Math.PI + 90;
      if (e.shiftKey) deg = Math.round(deg / 15) * 15;
      deg = ((deg + 180) % 360 + 360) % 360 - 180;
      this.updateObj(d.id, { rot: deg });
    } else if (d.type === 'marquee') {
      const x1 = Math.min(d.start.x, pt.x), x2 = Math.max(d.start.x, pt.x);
      const y1 = Math.min(d.start.y, pt.y), y2 = Math.max(d.start.y, pt.y);
      const ids = s.objects.filter((o) => {
        const b = this.aabb(o);
        return o.x + b.hw > x1 && o.x - b.hw < x2 && o.y + b.hh > y1 && o.y - b.hh < y2;
      }).map((o) => o.id);
      this.setState({ marquee: { x1, y1, x2, y2 }, selectedIds: ids, selectedId: ids.length === 1 ? ids[0] : null });
    }
  }

  updateObj(id: string, patch: Partial<CanvasObj>) {
    this.setState({ objects: this.state.objects.map((o) => (o.id === id ? { ...o, ...patch } : o)) });
  }

  reorderObj(ids: string[] | string, dir: 'front' | 'back' | 'up' | 'down') {
    const objects = this.state.objects;
    const set = new Set(Array.isArray(ids) ? ids : [ids]);
    const sel = objects.filter((o) => set.has(o.id));
    const others = objects.filter((o) => !set.has(o.id));
    if (!sel.length) return;
    const firstIdx = objects.findIndex((o) => set.has(o.id));
    const before = objects.slice(0, firstIdx).filter((o) => !set.has(o.id)).length;
    let k: number;
    if (dir === 'front') k = others.length;
    else if (dir === 'back') k = 0;
    else if (dir === 'up') k = Math.min(others.length, before + 1);
    else k = Math.max(0, before - 1);
    const next = [...others.slice(0, k), ...sel, ...others.slice(k)];
    if (next.every((o, i) => o === objects[i])) return;
    this.pushHistory();
    this.setState({ objects: next });
  }

  aabb(o: CanvasObj) {
    const th = ((o.rot || 0) * Math.PI) / 180;
    return {
      hw: (Math.abs(o.w * Math.cos(th)) + Math.abs(o.h * Math.sin(th))) / 2,
      hh: (Math.abs(o.w * Math.sin(th)) + Math.abs(o.h * Math.cos(th))) / 2,
    };
  }

  computeSnap(o: CanvasObj, nx: number, ny: number, exclude?: Set<string>) {
    const s = this.state;
    const tol = 7 / s.camera.z;
    const me = this.aabb(o);
    const myX = [0, -me.hw, me.hw];
    const myY = [0, -me.hh, me.hh];
    type Best = { d: number; line: number; t: CanvasObj; tb: { hw: number; hh: number } } | null;
    let bx: Best = null, by: Best = null;
    s.objects.forEach((t) => {
      if (t.id === o.id || (exclude && exclude.has(t.id))) return;
      const tb = this.aabb(t);
      const txs = [t.x, t.x - tb.hw, t.x + tb.hw];
      const tys = [t.y, t.y - tb.hh, t.y + tb.hh];
      myX.forEach((off) => txs.forEach((line) => {
        const dlt = line - (nx + off);
        if (Math.abs(dlt) <= tol && (!bx || Math.abs(dlt) < Math.abs(bx.d))) bx = { d: dlt, line, t, tb };
      }));
      myY.forEach((off) => tys.forEach((line) => {
        const dlt = line - (ny + off);
        if (Math.abs(dlt) <= tol && (!by || Math.abs(dlt) < Math.abs(by.d))) by = { d: dlt, line, t, tb };
      }));
    });
    const guides: Guide[] = [];
    if (bx) {
      const b = bx as NonNullable<Best>;
      nx += b.d;
      guides.push({ type: 'v', pos: b.line, a: Math.min(ny - me.hh, b.t.y - b.tb.hh) - 24, b: Math.max(ny + me.hh, b.t.y + b.tb.hh) + 24 });
    }
    if (by) {
      const b = by as NonNullable<Best>;
      ny += b.d;
      guides.push({ type: 'h', pos: b.line, a: Math.min(nx - me.hw, b.t.x - b.tb.hw) - 24, b: Math.max(nx + me.hw, b.t.x + b.tb.hw) + 24 });
    }
    return { x: nx, y: ny, guides };
  }

  onCanvasDown = (e: RPointerEvent<HTMLDivElement>) => {
    if (this.state.mode === 'present') { this.nextStep(); return; }
    const t = e.target as HTMLElement;
    if (t.closest('button,input,textarea,[data-ui]')) return;
    if (this.state.animMenu) this.setState({ animMenu: false });
    this.cancelAnim();
    const handleEl = t.closest('[data-handle]');
    const objEl = t.closest('[data-obj-id]');
    const connEl = t.closest('[data-conn-id]');
    if (handleEl && objEl) {
      e.preventDefault();
      const id = objEl.getAttribute('data-obj-id')!;
      const o = this.state.objects.find((x) => x.id === id);
      if (!o) return;
      if (handleEl.getAttribute('data-handle') === 'resize') {
        this.drag = { type: 'resize', id, startPt: this.screenToWorld(e.clientX, e.clientY), o0: { ...o }, hist: true };
      } else {
        this.drag = { type: 'rotate', id, hist: true };
      }
      return;
    }
    if (objEl) {
      e.preventDefault();
      let id = objEl.getAttribute('data-obj-id')!;
      if (this.state.connectMode) { this.handleConnectClick(id); return; }
      let o = this.state.objects.find((x) => x.id === id);
      if (!o) return;
      if (e.shiftKey) {
        const ids = this.selIds();
        this.setSelection(ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id], { editingId: null });
        return;
      }
      let groupIds = this.selIds();
      if (!groupIds.includes(id)) groupIds = [id];
      let groupObjs = this.state.objects.filter((x) => groupIds.includes(x.id));
      let dupped = false;
      if (e.altKey) {
        this.pushHistory();
        const { copies, newConns, idMap } = this.cloneSelected(groupIds, 0, 0);
        this.setState({
          objects: [...this.state.objects, ...copies],
          connections: [...this.state.connections, ...newConns],
        });
        id = idMap[id];
        o = copies.find((x) => x.id === id);
        groupIds = copies.map((x) => x.id);
        groupObjs = copies;
        dupped = true;
      }
      if (!o) return;
      const pt = this.screenToWorld(e.clientX, e.clientY);
      const fEl = t.closest('[data-field]');
      const orig: Record<string, { x: number; y: number }> = {};
      groupObjs.forEach((x) => { orig[x.id] = { x: x.x, y: x.y }; });
      this.drag = {
        type: 'move', id, groupIds, orig, offX: pt.x - o.x, offY: pt.y - o.y, hist: !dupped,
        moved: false, wasSelected: !dupped && this.state.selectedId === id,
        pressField: fEl ? fEl.getAttribute('data-field') : null,
        startClientX: e.clientX, startClientY: e.clientY,
      };
      const patch: Partial<EditorState> = { selectedIds: groupIds, selectedId: groupIds.length === 1 ? groupIds[0] : null, selectedConnId: null };
      if (this.state.editingId && this.state.editingId !== id) patch.editingId = null;
      this.setState(patch as EditorState);
      return;
    }
    if (connEl) {
      this.setState({ selectedConnId: connEl.getAttribute('data-conn-id'), selectedId: null, selectedIds: [], editingId: null });
      return;
    }
    e.preventDefault();
    if (e.shiftKey) {
      const pt = this.screenToWorld(e.clientX, e.clientY);
      this.drag = { type: 'marquee', start: pt };
      this.setState({ marquee: { x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y }, selectedConnId: null, editingId: null, editingConnId: null, connectFrom: null });
      return;
    }
    this.drag = { type: 'pan', lastX: e.clientX, lastY: e.clientY };
    this.setState({ selectedId: null, selectedIds: [], selectedConnId: null, editingId: null, editingConnId: null, connectFrom: null });
  };

  onCanvasDbl = (e: RMouseEvent<HTMLDivElement>) => {
    if (this.state.mode === 'present') return;
    const t = e.target as HTMLElement;
    if (t.closest('button,input,textarea,[data-ui]')) return;
    const objEl = t.closest('[data-obj-id]');
    if (objEl) {
      const id = objEl.getAttribute('data-obj-id')!;
      const o = this.state.objects.find((x) => x.id === id);
      if (o && (o.type === 'text' || o.type === 'label')) {
        const fEl = t.closest('[data-field]');
        this._focusField = fEl ? fEl.getAttribute('data-field') : (o.type === 'label' ? 'text' : 'title');
        this._editFocusPending = true;
        this.setState({ editingId: id, selectedId: id, selectedIds: [id] });
      }
      return;
    }
    const connEl = t.closest('[data-conn-id]');
    if (connEl) {
      this._focusLabel = true;
      const cid = connEl.getAttribute('data-conn-id');
      this.setState({ editingConnId: cid, selectedConnId: cid, selectedId: null });
      return;
    }
    this.pushHistory();
    const pt = this.screenToWorld(e.clientX, e.clientY);
    const id = newId();
    this.setState({
      objects: [...this.state.objects, { id, type: 'text', x: pt.x, y: pt.y, w: 300, h: 130, rot: 0, title: 'Judul baru', body: '' }],
      selectedId: id, selectedIds: [id], editingId: id,
    });
  };

  handleConnectClick(id: string) {
    const cf = this.state.connectFrom;
    if (!cf) { this.setState({ connectFrom: id }); return; }
    if (cf === id) { this.setState({ connectFrom: null }); return; }
    const dup = this.state.connections.some((c) => c.from === cf && c.to === id);
    if (!dup) this.pushHistory();
    const connections = dup ? this.state.connections : [...this.state.connections, { id: newId(), from: cf, to: id }];
    this.setState({ connections, connectFrom: null });
  }

  // ---- Menambah objek ----
  addAt(type: CanvasObj['type'], extra: Partial<CanvasObj>) {
    this.pushHistory();
    const c = this.state.camera;
    const id = newId();
    const jx = (Math.random() - 0.5) * 80, jy = (Math.random() - 0.5) * 60;
    this.setState({
      objects: [...this.state.objects, { id, type, x: c.cx + jx, y: c.cy + jy, rot: 0, w: 100, h: 100, ...extra }],
      selectedId: id, selectedIds: [id], selectedConnId: null,
    });
    return id;
  }

  addText = () => {
    const id = this.addAt('text', { w: 300, h: 130, title: 'Judul', body: 'Klik dua kali untuk mengedit teks.' });
    this._focusField = 'title'; this._editFocusPending = true;
    setTimeout(() => this.setState({ editingId: id }), 50);
  };
  addLabel = () => {
    const id = this.addAt('label', { w: 280, h: 56, text: 'Teks baru' });
    this._focusField = 'text'; this._editFocusPending = true;
    setTimeout(() => this.setState({ editingId: id }), 50);
  };

  editFocusRef = (el: HTMLTextAreaElement | null) => {
    if (!el || !this._editFocusPending) return;
    if (el.getAttribute('data-field') !== this._focusField) return;
    this._editFocusPending = false;
    setTimeout(() => {
      el.focus();
      const defaults = ['Judul', 'Klik dua kali untuk mengedit teks.', 'Teks baru'];
      if (defaults.includes(el.value)) el.select();
      else { el.selectionStart = el.selectionEnd = el.value.length; }
    }, 0);
  };

  onTitleKey = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const wrap = (e.target as HTMLElement).closest('[data-obj-id]');
      const body = wrap && wrap.querySelector<HTMLTextAreaElement>('textarea[data-field="body"]');
      if (body) body.focus();
    }
  };
  addRect = () => this.addAt('rect', { w: 240, h: 140 });
  addEllipse = () => this.addAt('ellipse', { w: 170, h: 170 });

  addFrame = () => {
    this.pushHistory();
    const c = this.state.camera;
    const w = this.state.vpW / c.z;
    const h = this.state.vpH / c.z;
    const id = newId();
    const stId = newId();
    const name = 'Bingkai ' + (this.state.objects.filter((o) => o.type === 'frame').length + 1);
    this.setState({
      objects: [{ id, type: 'frame', x: c.cx, y: c.cy, w, h, rot: 0, name }, ...this.state.objects],
      steps: [...this.state.steps, { id: stId, name, frameId: id }],
      selectedId: id, selectedIds: [id], selectedConnId: null, editingId: null, activeStepId: stId,
    });
  };

  frameCamera(f: CanvasObj): Camera {
    const { vpW, vpH } = this.state;
    const z = Math.max(0.04, Math.min(8, Math.min(vpW / f.w, vpH / f.h)));
    return { cx: f.x, cy: f.y, z };
  }

  stepCamera(st: Step): Camera {
    if (st.frameId) {
      const f = this.state.objects.find((o) => o.id === st.frameId);
      if (f) return this.frameCamera(f);
    }
    return { cx: st.cx || 0, cy: st.cy || 0, z: st.z || 0.6 };
  }

  // ---- Thumbnail langkah (canvas 2D) ----
  scheduleThumbs() {
    if (this._thumbRaf) return;
    this._thumbRaf = requestAnimationFrame(() => { this._thumbRaf = null; this.drawThumbs(); });
  }

  thumbImg(src: string): HTMLImageElement {
    let img = this._imgCache[src];
    if (!img) {
      img = new Image();
      img.onload = () => this.scheduleThumbs();
      img.src = src;
      this._imgCache[src] = img;
    }
    return img;
  }

  trRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
    ctx.beginPath();
    if (ctx.roundRect) { ctx.roundRect(x, y, w, h, r); return; }
    ctx.rect(x, y, w, h);
  }

  drawThumbs() {
    const s = this.state;
    const els = this._thumbEls;
    const light = s.theme === 'light';
    const byId: Record<string, CanvasObj> = {};
    s.objects.forEach((o) => { byId[o.id] = o; });
    s.steps.forEach((st) => {
      const el = els[st.id];
      if (!el || !el.isConnected) { delete els[st.id]; return; }
      const ctx = el.getContext('2d');
      if (!ctx) return;
      const cw = el.width, ch = el.height;
      const cam = this.stepCamera(st);
      ctx.clearRect(0, 0, cw, ch);
      ctx.fillStyle = light ? '#EDF1F0' : '#0B1E27';
      ctx.fillRect(0, 0, cw, ch);
      const k = Math.min(cw / (s.vpW / cam.z), ch / (s.vpH / cam.z));
      const X = (x: number) => (x - cam.cx) * k + cw / 2;
      const Y = (y: number) => (y - cam.cy) * k + ch / 2;
      ctx.strokeStyle = light ? 'rgba(47,86,97,0.45)' : 'rgba(165,198,206,0.4)';
      ctx.lineWidth = 1;
      s.connections.forEach((cn) => {
        const a = byId[cn.from], b = byId[cn.to];
        if (!a || !b) return;
        ctx.beginPath(); ctx.moveTo(X(a.x), Y(a.y)); ctx.lineTo(X(b.x), Y(b.y)); ctx.stroke();
      });
      s.objects.forEach((o) => {
        if (o.type === 'frame') return;
        const w = Math.max(1, o.w * k), h = Math.max(1, o.h * k);
        ctx.save();
        ctx.translate(X(o.x), Y(o.y));
        if (o.rot) ctx.rotate((o.rot * Math.PI) / 180);
        if (o.type === 'text') {
          ctx.fillStyle = o.color || '#FBF8F0';
          this.trRect(ctx, -w / 2, -h / 2, w, h, Math.min(4, w * 0.08));
          ctx.fill();
          const fs1 = 20 * (o.fs || 1) * k, fs2 = 14 * (o.fs || 1) * k;
          const px = 18 * (o.fs || 1) * k, py = 14 * (o.fs || 1) * k;
          ctx.save();
          ctx.beginPath(); ctx.rect(-w / 2, -h / 2, w, h); ctx.clip();
          ctx.fillStyle = '#14313C';
          ctx.font = '700 ' + fs1 + 'px "Instrument Sans",sans-serif';
          ctx.textBaseline = 'top';
          ctx.fillText((o.title || '').split('\n')[0], -w / 2 + px, -h / 2 + py);
          ctx.fillStyle = 'rgba(74,96,105,0.9)';
          ctx.font = '400 ' + fs2 + 'px "Instrument Sans",sans-serif';
          const lines = (o.body || '').split('\n');
          for (let i = 0; i < Math.min(3, lines.length); i++) ctx.fillText(lines[i], -w / 2 + px, -h / 2 + py + fs1 * 1.4 + i * fs2 * 1.45);
          ctx.restore();
        } else if (o.type === 'label') {
          ctx.fillStyle = o.color || (light ? '#14313C' : '#EAF2F4');
          ctx.font = '600 ' + 28 * (o.fs || 1) * k + 'px "Instrument Sans",sans-serif';
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText((o.text || '').split('\n')[0], 0, 0);
        } else if (o.type === 'rect') {
          ctx.fillStyle = o.color ? hexA(o.color, 0.4) : 'rgba(35,93,106,0.55)';
          ctx.strokeStyle = o.color ? hexA(o.color, 0.85) : 'rgba(150,196,204,0.7)';
          this.trRect(ctx, -w / 2, -h / 2, w, h, Math.min(4, w * 0.08));
          ctx.fill(); ctx.stroke();
        } else if (o.type === 'ellipse') {
          ctx.fillStyle = o.color ? hexA(o.color, 0.16) : 'rgba(232,163,61,0.14)';
          ctx.strokeStyle = o.color ? hexA(o.color, 0.65) : 'rgba(232,163,61,0.6)';
          ctx.beginPath(); ctx.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2);
          ctx.fill(); ctx.stroke();
        } else if (o.type === 'image' && o.src) {
          const img = this.thumbImg(o.src);
          if (img.complete && (img.naturalWidth || img.width)) { try { ctx.drawImage(img, -w / 2, -h / 2, w, h); } catch {} }
          else { ctx.fillStyle = light ? 'rgba(13,42,53,0.12)' : 'rgba(255,255,255,0.1)'; ctx.fillRect(-w / 2, -h / 2, w, h); }
        }
        ctx.restore();
      });
    });
  }

  makeStepFromFrame = () => {
    const o = this.state.objects.find((x) => x.id === this.state.selectedId);
    if (!o || o.type !== 'frame') return;
    this.pushHistory();
    const stId = newId();
    this.setState({ steps: [...this.state.steps, { id: stId, name: o.name || 'Bingkai', frameId: o.id }], activeStepId: stId, tip: null });
  };

  // ---- File: gambar, impor, ekspor ----
  // Bangun data URL SVG (utf-8) — tetap vektor sehingga tajam di zoom & rekaman berapa pun
  svgDataUrl(text: string): string {
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(text);
  }

  // Pastikan SVG punya ukuran intrinsik + viewBox agar bisa digambar ke canvas dengan tajam
  normalizeSvg(text: string): string {
    try {
      const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
      const svg = doc.documentElement;
      if (!svg || svg.nodeName.toLowerCase() !== 'svg' || doc.getElementsByTagName('parsererror').length) return this.svgDataUrl(text);
      if (!svg.getAttribute('xmlns')) svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      const len = (v: string | null) => { if (!v || /%/.test(v)) return NaN; const n = parseFloat(v); return isFinite(n) ? n : NaN; };
      const vb = (svg.getAttribute('viewBox') || '').split(/[\s,]+/).map(Number).filter((n) => !isNaN(n));
      let w = len(svg.getAttribute('width')), h = len(svg.getAttribute('height'));
      if ((!w || !h) && vb.length === 4) { w = w || vb[2]; h = h || vb[3]; }
      if (!w || !h) { w = w || 300; h = h || 200; }
      if (vb.length !== 4) svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
      svg.setAttribute('width', String(w));
      svg.setAttribute('height', String(h));
      return this.svgDataUrl(new XMLSerializer().serializeToString(svg));
    } catch {
      return this.svgDataUrl(text);
    }
  }

  onImgFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    const isSvg = f.type === 'image/svg+xml' || /\.svg$/i.test(f.name);
    const rd = new FileReader();
    rd.onload = () => {
      const src = isSvg ? this.normalizeSvg(rd.result as string) : (rd.result as string);
      const img = new Image();
      img.onload = () => {
        const w = Math.min(380, img.width || 380);
        const h = Math.max(60, w * ((img.height || 260) / (img.width || 380)));
        this.pushHistory();
        const c = this.state.camera;
        const id = newId();
        this.setState({
          objects: [...this.state.objects, { id, type: 'image', x: c.cx, y: c.cy, w, h, rot: 0, src }],
          selectedId: id, selectedIds: [id],
        });
      };
      img.onerror = () => alert('Gambar tidak bisa dimuat — coba format lain.');
      img.src = src;
    };
    if (isSvg) rd.readAsText(f); else rd.readAsDataURL(f);
    e.target.value = '';
  };

  onImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    const rd = new FileReader();
    rd.onload = () => {
      try {
        const doc = JSON.parse(rd.result as string);
        if (!doc || !Array.isArray(doc.objects)) throw new Error('format');
        this.pushHistory();
        this.setState({
          objects: doc.objects, connections: doc.connections || [], steps: doc.steps || [],
          camera: doc.camera || { cx: 0, cy: 0, z: 0.6 },
          selectedId: null, selectedIds: [], selectedConnId: null, editingId: null,
        });
      } catch { alert('File tidak valid — pilih file JSON hasil Ekspor.'); }
    };
    rd.readAsText(f);
    e.target.value = '';
  };

  exportDoc = () => {
    const { objects, connections, steps, camera } = this.state;
    const blob = new Blob([JSON.stringify({ objects, connections, steps, camera }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'presentasi-kanvas.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };

  // ---- Edit teks in-place ----
  onEditInput = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const el = (e.target as HTMLElement).closest('[data-obj-id]');
    if (!el) return;
    const field = e.target.getAttribute('data-field')!;
    const id = el.getAttribute('data-obj-id')!;
    this.pushHistory('txt:' + id + ':' + field);
    this.updateObj(id, { [field]: e.target.value });
  };

  onEditBlur = () => {
    setTimeout(() => {
      const ae = document.activeElement;
      if (!(ae && ae.tagName === 'TEXTAREA' && ae.closest('[data-obj-id]'))) this.setState({ editingId: null });
    }, 0);
  };

  // ---- Langkah presentasi ----
  addStep = () => {
    this.pushHistory();
    const c = this.state.camera;
    const id = newId();
    this.setState({
      steps: [...this.state.steps, { id, name: 'Langkah ' + (this.state.steps.length + 1), cx: c.cx, cy: c.cy, z: c.z }],
      activeStepId: id,
    });
  };

  startStepDrag(e: RPointerEvent<HTMLDivElement>, i: number) {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    const row = (e.currentTarget as HTMLElement).closest('[data-step-row]') as HTMLElement | null;
    const step = (row ? row.offsetHeight : 38) + 6;
    const startY = e.clientY;
    const n = this.state.steps.length;
    this.setState({ stepDrag: { from: i, over: i, dy: 0, step } });
    const move = (ev: PointerEvent) => {
      const dy = ev.clientY - startY;
      const over = Math.max(0, Math.min(n - 1, i + Math.round(dy / step)));
      this.setState({ stepDrag: { from: i, over, dy, step } });
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      const d = this.state.stepDrag;
      this.setState({ stepDrag: null });
      if (d && d.over !== d.from) {
        this.pushHistory();
        const steps = [...this.state.steps];
        const [it] = steps.splice(d.from, 1);
        steps.splice(d.over, 0, it);
        this.setState({ steps });
      }
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }

  // ---- Animasi kamera ----
  animateTo(t: Camera) {
    this.cancelAnim();
    const from = { ...this.state.camera };
    const to = { cx: t.cx, cy: t.cy, z: t.z };
    const zAvg = Math.min(from.z, to.z);
    const pan = Math.hypot(to.cx - from.cx, to.cy - from.cy) * zAvg;
    const zr = Math.abs(Math.log(to.z / from.z));
    const speed = this.settingsVals().speed;
    const dur = Math.min(1800, Math.max(550, 450 + pan * 0.45 + zr * 420)) / speed;
    const token = (this._anim = {});
    const t0 = performance.now();
    const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
    const tick = (now: number) => {
      if (this._anim !== token) return;
      const p = Math.min(1, (now - t0) / dur);
      const k = ease(p);
      const z = Math.exp(Math.log(from.z) + (Math.log(to.z) - Math.log(from.z)) * k);
      this.setState({ camera: { cx: from.cx + (to.cx - from.cx) * k, cy: from.cy + (to.cy - from.cy) * k, z } });
      if (p < 1) requestAnimationFrame(tick); else this._anim = null;
    };
    requestAnimationFrame(tick);
  }

  cancelAnim() { this._anim = null; }

  fitAll = () => {
    const os = this.state.objects;
    if (!os.length) { this.animateTo({ cx: 0, cy: 0, z: 0.6 }); return; }
    let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
    os.forEach((o) => {
      const th = ((o.rot || 0) * Math.PI) / 180;
      const hw = (Math.abs(o.w * Math.cos(th)) + Math.abs(o.h * Math.sin(th))) / 2;
      const hh = (Math.abs(o.w * Math.sin(th)) + Math.abs(o.h * Math.cos(th))) / 2;
      x1 = Math.min(x1, o.x - hw); x2 = Math.max(x2, o.x + hw);
      y1 = Math.min(y1, o.y - hh); y2 = Math.max(y2, o.y + hh);
    });
    const { vpW, vpH } = this.state;
    const z = Math.max(0.05, Math.min(2, Math.min(vpW / (x2 - x1 + 160), vpH / (y2 - y1 + 160))));
    this.animateTo({ cx: (x1 + x2) / 2, cy: (y1 + y2) / 2, z });
  };

  // Zoom di sekitar tengah viewport (untuk tombol indikator zoom)
  zoomStep = (factor: number) => {
    const c = this.state.camera;
    const z = Math.min(8, Math.max(0.04, c.z * factor));
    this.animateTo({ cx: c.cx, cy: c.cy, z });
  };
  resetZoom = () => {
    const c = this.state.camera;
    this.animateTo({ cx: c.cx, cy: c.cy, z: 1 });
  };

  // Objek beranimasi yang muncul dalam sebuah langkah, terurut sesuai animOrder
  revealsForStep(stepId: string | undefined): CanvasObj[] {
    if (!stepId) return [];
    return this.state.objects
      .filter((o) => o.anim && o.animStep === stepId)
      .sort((a, b) => (a.animOrder ?? 0) - (b.animOrder ?? 0));
  }

  startPresent = () => {
    if (!this.state.steps.length) return;
    this.setState({ mode: 'present', presentIdx: 0, subIdx: 0, animMenu: false, selectedId: null, selectedIds: [], selectedConnId: null, editingId: null, connectMode: false, connectFrom: null });
    this.animateTo(this.stepCamera(this.state.steps[0]));
  };
  exitPresent = () => this.setState({ mode: 'edit' });
  nextStep = () => {
    const { presentIdx, subIdx, steps } = this.state;
    // Munculkan objek beranimasi berikutnya dulu; setelah habis, baru pindah kamera.
    const reveals = this.revealsForStep(steps[presentIdx]?.id);
    if (subIdx < reveals.length) { this.setState({ subIdx: subIdx + 1 }); return; }
    if (presentIdx < steps.length - 1) {
      this.setState({ presentIdx: presentIdx + 1, subIdx: 0 });
      this.animateTo(this.stepCamera(steps[presentIdx + 1]));
    }
  };
  prevStep = () => {
    const { presentIdx, subIdx, steps } = this.state;
    if (subIdx > 0) { this.setState({ subIdx: subIdx - 1 }); return; }
    if (presentIdx > 0) {
      const prevReveals = this.revealsForStep(steps[presentIdx - 1]?.id);
      this.setState({ presentIdx: presentIdx - 1, subIdx: prevReveals.length });
      this.animateTo(this.stepCamera(steps[presentIdx - 1]));
    }
  };

  // ---- Presenter view (jendela ini sendiri jadi konsol: kanvas + catatan + kontrol) ----
  startPresenterView = () => {
    if (!this.state.steps.length) return;
    this.setState({
      mode: 'present', presentIdx: 0, subIdx: 0, presenterOn: true, presenterSec: 0, animMenu: false,
      selectedId: null, selectedIds: [], selectedConnId: null, editingId: null, connectMode: false, connectFrom: null,
    });
    this.animateTo(this.stepCamera(this.state.steps[0]));
    clearInterval(this._presenterTick);
    this._presenterT0 = Date.now();
    this._presenterTick = setInterval(() => {
      this.setState({ presenterSec: Math.floor((Date.now() - this._presenterT0) / 1000) });
    }, 500);
  };

  exitPresenterView = () => {
    clearInterval(this._presenterTick);
    this.setState({ presenterOn: false, mode: 'edit' });
  };

  // Set / hapus animasi objek terpilih (ditautkan ke langkah aktif)
  setObjAnim = (id: string, kind: AnimKind | null) => {
    this.pushHistory('anim:' + id);
    if (!kind) {
      this.setState({ objects: this.state.objects.map((o) => (o.id === id ? { ...o, anim: undefined, animStep: undefined, animOrder: undefined } : o)) });
      return;
    }
    const obj = this.state.objects.find((o) => o.id === id);
    const stepId = (obj?.anim && obj.animStep) ? obj.animStep : (this.state.activeStepId || this.state.steps[0]?.id);
    let order = obj?.animOrder;
    if (order == null || obj?.animStep !== stepId) {
      order = this.state.objects.filter((o) => o.anim && o.animStep === stepId && o.id !== id).length;
    }
    this.setState({ objects: this.state.objects.map((o) => (o.id === id ? { ...o, anim: kind, animStep: stepId, animOrder: order } : o)) });
  };

  // Geser urutan reveal objek dalam langkahnya
  moveObjAnim = (id: string, dir: -1 | 1) => {
    const obj = this.state.objects.find((o) => o.id === id);
    if (!obj || !obj.anim || !obj.animStep) return;
    const list = this.revealsForStep(obj.animStep);
    const idx = list.findIndex((o) => o.id === id);
    const j = idx + dir;
    if (j < 0 || j >= list.length) return;
    const other = list[j];
    this.pushHistory('animorder:' + id);
    const oa = obj.animOrder ?? idx, ob = other.animOrder ?? j;
    this.setState({ objects: this.state.objects.map((o) => (o.id === id ? { ...o, animOrder: ob } : (o.id === other.id ? { ...o, animOrder: oa } : o))) });
  };

  edgePoint(o: CanvasObj, tgt: { x: number; y: number }) {
    const th = ((o.rot || 0) * Math.PI) / 180;
    const dx = tgt.x - o.x, dy = tgt.y - o.y;
    const cos = Math.cos(th), sin = Math.sin(th);
    const lx = dx * cos + dy * sin, ly = -dx * sin + dy * cos;
    const hw = o.w / 2, hh = o.h / 2;
    let t: number;
    if (o.type === 'ellipse') {
      const q = Math.sqrt((lx / hw) * (lx / hw) + (ly / hh) * (ly / hh)) || 1;
      t = 1 / q;
    } else {
      t = Math.min(hw / Math.max(1e-6, Math.abs(lx)), hh / Math.max(1e-6, Math.abs(ly)));
    }
    t = Math.min(t, 1);
    const ex = lx * t, ey = ly * t;
    return { x: o.x + ex * cos - ey * sin, y: o.y + ex * sin + ey * cos };
  }

  // ---- Render ----
  render() {
    const s = this.state;
    const c = s.camera, vpW = s.vpW, vpH = s.vpH;
    const pref = this.settingsVals();
    const curved = pref.connStyle === 'lengkung';
    const worldT = `translate(${vpW / 2}px, ${vpH / 2}px) scale(${c.z}) translate(${-c.cx}px, ${-c.cy}px)`;
    const gs = 26 * c.z;
    const gridOn = pref.showGrid && gs > 9;
    const bw = Math.min(7, 2 / c.z);
    // Ukuran layar tetap untuk gagang objek — dirender lewat counter-scale (1/c.z)
    // sehingga tampak sama besar (seperti pil toolbar melayang) di zoom berapa pun.
    const HS = 24;      // px layar
    const ROT_GAP = 34; // jarak gagang putar di atas objek (px layar)

    const byId: Record<string, CanvasObj> = {};
    s.objects.forEach((o) => { byId[o.id] = o; });
    const selSet = new Set(s.selectedIds || []);

    const frameStepNum: Record<string, number> = {};
    s.steps.forEach((st, i) => { if (st.frameId && frameStepNum[st.frameId] == null) frameStepNum[st.frameId] = i + 1; });
    const cf = Math.min(120, Math.max(9, 13.5 / c.z));

    // Animasi reveal: peta indeks langkah + posisi reveal tiap objek dalam langkahnya
    const stepIndexById: Record<string, number> = {};
    s.steps.forEach((st, i) => { stepIndexById[st.id] = i; });
    const revealPos: Record<string, number> = {};
    s.steps.forEach((st) => { this.revealsForStep(st.id).forEach((o, p) => { revealPos[o.id] = p; }); });

    const isEdit = s.mode === 'edit';
    const isPresent = s.mode === 'present';
    const selObj = s.selectedId ? s.objects.find((o) => o.id === s.selectedId) : null;
    const showFontBar = isEdit && !!selObj && selObj.type !== 'image' && selObj.type !== 'frame';
    const showMakeStep = isEdit && !!selObj && selObj.type === 'frame' && !s.steps.some((st) => st.frameId === selObj.id);
    const hasObjSelection = isEdit && (s.selectedIds || []).length > 0;
    const cur = s.steps[s.presentIdx];
    const nextStepObj = s.steps[s.presentIdx + 1] || null;
    const sd = s.stepDrag;
    const gw = 1.6 / c.z;

    const fontRows: { label: string; cur: string; prop: keyof CanvasObj }[] = [];
    if (showFontBar && selObj) {
      if (selObj.type === 'text') {
        fontRows.push({ label: 'Judul', cur: selObj.fontTitle || selObj.font || 'sans', prop: 'fontTitle' });
        fontRows.push({ label: 'Isi', cur: selObj.fontBody || selObj.font || 'sans', prop: 'fontBody' });
      } else if (selObj.type === 'label') {
        fontRows.push({ label: 'Teks', cur: selObj.font || 'sans', prop: 'font' });
      }
    }
    const colorPal = showFontBar && selObj ? (selObj.type === 'text' ? CARD_COLORS : SHAPE_COLORS) : [];

    return (
      <div style={{ position: 'fixed', inset: 0, display: 'flex', flexDirection: 'column', background: 'var(--bg)', color: 'var(--text)', fontFamily: "'Instrument Sans',system-ui,sans-serif", userSelect: 'none' }}>

        {isEdit && (
          <>
            {/* Pil dokumen kiri-atas */}
            <div data-ui="1" style={{ position: 'absolute', left: 14, top: 14, zIndex: 30, display: 'flex', alignItems: 'center', gap: 8, background: 'var(--panel)', border: '1px solid var(--panel-border)', borderRadius: 99, padding: '8px 16px', boxShadow: 'var(--shadow-ui)' }}>
              <Link href="/dashboard" title="Kembali ke dasbor" className="hv" style={{ width: 26, height: 26, flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: '50%', color: 'var(--text)', textDecoration: 'none', fontSize: 15, marginLeft: -6 }}>←</Link>
              <KiteLogo size={18} />
              <div style={{ fontSize: 13.5, fontWeight: 700, letterSpacing: '0.01em', color: 'var(--ink)', whiteSpace: 'nowrap' }}>{s.docName}</div>
            </div>

            {/* Bilah alat kiri */}
            <div data-ui="1" style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', zIndex: 30, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 2, background: 'var(--panel)', border: '1px solid var(--panel-border)', borderRadius: 12, padding: 6, boxShadow: 'var(--shadow-ui-lg)' }}>
                <button onClick={this.addLabel} data-tip="Teks" onMouseEnter={this.tipShow} onMouseLeave={this.tipHide} className="hv" style={toolBtn}><span style={{ fontWeight: 700, fontSize: 17 }}>T</span></button>
                <button onClick={this.addText} data-tip="Kotak teks" onMouseEnter={this.tipShow} onMouseLeave={this.tipHide} className="hv" style={toolBtn}>
                  <svg width="18" height="18" viewBox="0 0 18 18" fill="none"><rect x="1.5" y="2.5" width="15" height="13" rx="2" stroke="currentColor" strokeWidth="1.6" /><text x="9" y="12.5" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="currentColor" fontFamily="'Instrument Sans',sans-serif">T</text></svg>
                </button>
                <button onClick={this.addRect} data-tip="Kotak" onMouseEnter={this.tipShow} onMouseLeave={this.tipHide} className="hv" style={toolBtn}><span style={{ display: 'inline-block', width: 16, height: 12, border: '1.8px solid currentColor', borderRadius: 3 }} /></button>
                <button onClick={this.addEllipse} data-tip="Lingkaran" onMouseEnter={this.tipShow} onMouseLeave={this.tipHide} className="hv" style={toolBtn}><span style={{ display: 'inline-block', width: 15, height: 15, border: '1.8px solid currentColor', borderRadius: '50%' }} /></button>
                <button onClick={() => this.imgEl && this.imgEl.click()} data-tip="Unggah gambar" onMouseEnter={this.tipShow} onMouseLeave={this.tipHide} className="hv" style={toolBtn}>
                  <svg width="18" height="18" viewBox="0 0 18 18" fill="none"><rect x="1.5" y="2.5" width="15" height="13" rx="2" stroke="currentColor" strokeWidth="1.6" /><circle cx="6" cy="7" r="1.4" fill="currentColor" /><path d="M3 13.5 L7.5 9 L10.5 12 L12.5 10 L15 12.8" stroke="currentColor" strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
                </button>
                <button onClick={this.addFrame} data-tip="Bingkai — area yang jadi langkah presentasi" onMouseEnter={this.tipShow} onMouseLeave={this.tipHide} className="hv" style={toolBtn}>
                  <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"><path d="M2.5 6 V4 A1.5 1.5 0 0 1 4 2.5 H6" /><path d="M12 2.5 H14 A1.5 1.5 0 0 1 15.5 4 V6" /><path d="M15.5 12 V14 A1.5 1.5 0 0 1 14 15.5 H12" /><path d="M6 15.5 H4 A1.5 1.5 0 0 1 2.5 14 V12" /></svg>
                </button>
                <div style={toolDivider} />
                <button onClick={() => this.setState({ connectMode: !s.connectMode, connectFrom: null })} data-tip="Hubungkan — gambar panah antar objek" onMouseEnter={this.tipShow} onMouseLeave={this.tipHide}
                  style={{ ...toolBtn, background: s.connectMode ? 'var(--ac)' : 'transparent', color: s.connectMode ? '#16303A' : 'var(--text)' }}>
                  <svg width="18" height="18" viewBox="0 0 18 18" fill="none"><path d="M3 15 L13 5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /><path d="M7.5 4.5 H13.5 V10.5" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
                </button>
                <button onClick={this.fitAll} data-tip="Lihat semua" onMouseEnter={this.tipShow} onMouseLeave={this.tipHide} className="hv" style={toolBtn}>
                  <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"><path d="M6.5 2.5 H4 A1.5 1.5 0 0 0 2.5 4 V6.5" /><path d="M11.5 2.5 H14 A1.5 1.5 0 0 1 15.5 4 V6.5" /><path d="M6.5 15.5 H4 A1.5 1.5 0 0 1 2.5 14 V11.5" /><path d="M11.5 15.5 H14 A1.5 1.5 0 0 0 15.5 14 V11.5" /></svg>
                </button>
                {!!s.selectedConnId && (
                  <>
                    <div style={toolDivider} />
                    <button
                      onClick={() => { this.pushHistory(); this.setState({ connections: s.connections.filter((x) => x.id !== s.selectedConnId), selectedConnId: null, tip: null }); }}
                      data-tip="Hapus koneksi terpilih — Delete" onMouseEnter={this.tipShow} onMouseLeave={this.tipHide} className="hv-del" style={{ ...toolBtn, color: '#F0A493' }}>
                      <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><path d="M3 5 H15" /><path d="M7 5 V3.5 A1 1 0 0 1 8 2.5 H10 A1 1 0 0 1 11 3.5 V5" /><path d="M4.5 5 L5.3 14 A1.5 1.5 0 0 0 6.8 15.4 H11.2 A1.5 1.5 0 0 0 12.7 14 L13.5 5" /></svg>
                    </button>
                  </>
                )}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 2, background: 'var(--panel)', border: '1px solid var(--panel-border)', borderRadius: 12, padding: 6, boxShadow: 'var(--shadow-ui-lg)' }}>
                <button onClick={this.undo} data-tip="Urungkan — Ctrl+Z" onMouseEnter={this.tipShow} onMouseLeave={this.tipHide} className="hv" style={{ ...toolBtn, fontSize: 17, opacity: this.past.length ? 1 : 0.4 }}>↶</button>
                <button onClick={this.redo} data-tip="Ulangi — Ctrl+Shift+Z" onMouseEnter={this.tipShow} onMouseLeave={this.tipHide} className="hv" style={{ ...toolBtn, fontSize: 17, opacity: this.future.length ? 1 : 0.4 }}>↷</button>
              </div>
            </div>

            {/* Kontrol kanan-atas */}
            <div data-ui="1" style={{ position: 'absolute', right: 294, top: 14, zIndex: 30, display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ fontSize: 11.5, color: 'var(--faint)' }}>{s.saveStatus}</div>
              <div style={{ display: 'flex', gap: 2, background: 'var(--panel)', border: '1px solid var(--panel-border)', borderRadius: 12, padding: 4, boxShadow: 'var(--shadow-ui)' }}>
                <button onClick={this.exportDoc} data-tip="Ekspor — unduh file JSON" onMouseEnter={this.tipShow} onMouseLeave={this.tipHide} className="hv" style={topBtn}>
                  <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M9 2.5 V11" /><path d="M5.5 8 L9 11.5 L12.5 8" /><path d="M3 12.5 V14 A1.5 1.5 0 0 0 4.5 15.5 H13.5 A1.5 1.5 0 0 0 15 14 V12.5" /></svg>
                </button>
                <button onClick={() => this.importEl && this.importEl.click()} data-tip="Impor — buka file JSON" onMouseEnter={this.tipShow} onMouseLeave={this.tipHide} className="hv" style={topBtn}>
                  <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M9 11.5 V3" /><path d="M5.5 6.5 L9 3 L12.5 6.5" /><path d="M3 12.5 V14 A1.5 1.5 0 0 0 4.5 15.5 H13.5 A1.5 1.5 0 0 0 15 14 V12.5" /></svg>
                </button>
                <button onClick={this.toggleTheme} data-tip={s.theme === 'dark' ? 'Tema terang' : 'Tema gelap'} onMouseEnter={this.tipShow} onMouseLeave={this.tipHide} className="hv" style={{ ...topBtn, fontSize: 15 }}>
                  {s.theme === 'dark' ? (
                    <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="12" r="5" /><g stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M12 1.5 V4" /><path d="M12 20 V22.5" /><path d="M1.5 12 H4" /><path d="M20 12 H22.5" /><path d="M4.6 4.6 L6.3 6.3" /><path d="M17.7 17.7 L19.4 19.4" /><path d="M4.6 19.4 L6.3 17.7" /><path d="M17.7 6.3 L19.4 4.6" /></g></svg>
                  ) : (
                    <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor"><path d="M12 3 a6 6 0 0 0 9 9 9 9 0 1 1 -9 -9 Z" /></svg>
                  )}
                </button>
                <button onClick={() => this.setState({ showSettings: !s.showSettings })} data-tip="Pengaturan tampilan" onMouseEnter={this.tipShow} onMouseLeave={this.tipHide} className="hv" style={{ ...topBtn, background: s.showSettings ? 'var(--hover)' : 'transparent' }}>
                  <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"><path d="M3 5 H15" /><circle cx="7" cy="5" r="1.9" fill="var(--panel)" /><path d="M3 9 H15" /><circle cx="11.5" cy="9" r="1.9" fill="var(--panel)" /><path d="M3 13 H15" /><circle cx="6" cy="13" r="1.9" fill="var(--panel)" /></svg>
                </button>
              </div>
              <button onClick={this.startPresenterView} title="Presenter view — presentasi dengan catatan, pratinjau langkah berikutnya & timer" className="hv"
                style={{ height: 36, padding: '0 14px', border: '1px solid var(--panel-border)', borderRadius: 99, background: 'transparent', color: 'var(--text)', font: "600 13px 'Instrument Sans',sans-serif", cursor: 'pointer', opacity: s.steps.length ? 1 : 0.45 }}>
                Presenter view
              </button>
              <button onClick={this.startPresent} title="Mulai mode presentasi" className="hv-bright"
                style={{ height: 36, padding: '0 16px', border: 'none', borderRadius: 99, background: 'var(--ac)', color: '#16303A', font: "700 13px 'Instrument Sans',sans-serif", cursor: 'pointer', boxShadow: 'var(--shadow-ui)', opacity: s.steps.length ? 1 : 0.45 }}>
                ▶ Presentasikan
              </button>
            </div>

            {/* Panel pengaturan */}
            {s.showSettings && (
              <div data-ui="1" style={{ position: 'absolute', right: 294, top: 62, zIndex: 31, width: 248, display: 'flex', flexDirection: 'column', gap: 14, background: 'var(--panel)', border: '1px solid var(--panel-border)', borderRadius: 14, padding: 16, boxShadow: 'var(--shadow-ui-lg)' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                  <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink)' }}>Tampilkan grid</div>
                  <button onClick={() => this.setSetting({ showGrid: !pref.showGrid })} title="Tampilkan / sembunyikan grid"
                    style={{ width: 38, height: 22, flex: 'none', border: 'none', borderRadius: 99, background: pref.showGrid ? 'var(--ac)' : (s.theme === 'light' ? 'rgba(13,42,53,0.18)' : 'rgba(255,255,255,0.18)'), cursor: 'pointer', position: 'relative', padding: 0 }}>
                    <div style={{ position: 'absolute', top: 3, left: pref.showGrid ? 19 : 3, width: 16, height: 16, borderRadius: '50%', background: '#FFFFFF', transition: 'left 0.15s' }} />
                  </button>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                  <div style={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.07em', textTransform: 'uppercase', color: 'var(--muted)' }}>Gaya garis koneksi</div>
                  <div style={{ display: 'flex', gap: 3, background: 'var(--row)', border: '1px solid var(--row-bd)', borderRadius: 10, padding: 3 }}>
                    {(['lengkung', 'lurus'] as const).map((v) => (
                      <button key={v} onClick={() => this.setSetting({ connStyle: v })}
                        style={{ flex: 1, height: 28, border: 'none', borderRadius: 7, background: pref.connStyle === v ? 'var(--ac)' : 'transparent', color: pref.connStyle === v ? '#16303A' : 'var(--text)', font: "600 12px 'Instrument Sans',sans-serif", cursor: 'pointer' }}>
                        {v === 'lengkung' ? 'Lengkung' : 'Lurus'}
                      </button>
                    ))}
                  </div>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                  <div style={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.07em', textTransform: 'uppercase', color: 'var(--muted)' }}>Kecepatan transisi</div>
                  <div style={{ display: 'flex', gap: 3, background: 'var(--row)', border: '1px solid var(--row-bd)', borderRadius: 10, padding: 3 }}>
                    {[0.5, 1, 1.5, 2].map((v) => (
                      <button key={v} onClick={() => this.setSetting({ speed: v })}
                        style={{ flex: 1, height: 28, border: 'none', borderRadius: 7, background: Math.abs(pref.speed - v) < 0.01 ? 'var(--ac)' : 'transparent', color: Math.abs(pref.speed - v) < 0.01 ? '#16303A' : 'var(--text)', font: "600 12px 'Instrument Sans',sans-serif", cursor: 'pointer' }}>
                        {(v + '×').replace('.', ',')}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Bilah font & warna */}
            {showFontBar && selObj && (
              <div data-ui="1" style={{ position: 'absolute', left: '50%', bottom: 14, transform: 'translateX(-50%)', zIndex: 30, display: 'flex', flexDirection: 'column', gap: 2, background: 'var(--panel)', border: '1px solid var(--panel-border)', borderRadius: 12, padding: 4, boxShadow: 'var(--shadow-ui)' }}>
                {fontRows.map((r) => (
                  <div key={r.label} style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                    <div style={{ width: 52, flex: 'none', fontSize: 11, fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--muted)', padding: '0 10px', whiteSpace: 'nowrap' }}>{r.label}</div>
                    {FONTS.map((f) => {
                      const active = r.cur === f.key;
                      return (
                        <button key={f.key} onClick={() => { this.pushHistory(); this.updateObj(selObj.id, { [r.prop]: f.key }); }} className="hv"
                          style={{ height: 32, padding: '0 13px', border: 'none', borderRadius: 8, background: active ? 'rgba(232,163,61,0.15)' : 'transparent', color: active ? 'var(--amber-ink)' : 'var(--text)', fontFamily: f.ff, fontSize: f.previewSize, cursor: 'pointer', whiteSpace: 'nowrap' }}>
                          {f.name}
                        </button>
                      );
                    })}
                  </div>
                ))}
                <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                  <div style={{ width: 52, flex: 'none', fontSize: 11, fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--muted)', padding: '0 10px', whiteSpace: 'nowrap' }}>Warna</div>
                  <div style={{ display: 'flex', gap: 7, alignItems: 'center', padding: '5px 10px' }}>
                    {colorPal.map((hex) => (
                      <button key={hex} onClick={() => { this.pushHistory(); this.updateObj(selObj.id, { color: hex }); }} title="Ganti warna"
                        style={{ width: 22, height: 22, borderRadius: '50%', background: hex, border: selObj.color === hex ? '2px solid var(--ac)' : '1px solid var(--panel-border)', cursor: 'pointer', padding: 0 }} />
                    ))}
                  </div>
                </div>
              </div>
            )}
          </>
        )}

        <div style={{ flex: 1, display: 'flex', minHeight: 0 }}>
          {/* Viewport kanvas */}
          <div
            ref={this.vpRef}
            onPointerDown={this.onCanvasDown}
            onDoubleClick={this.onCanvasDbl}
            style={{
              flex: 1, position: 'relative', overflow: 'hidden',
              cursor: isPresent ? 'default' : (s.connectMode ? 'crosshair' : 'grab'),
              backgroundColor: 'var(--bg)',
              backgroundImage: gridOn ? `radial-gradient(${s.theme === 'light' ? 'rgba(13,42,53,0.16)' : 'rgba(255,255,255,0.09)'} 1px, transparent 1.4px)` : 'none',
              backgroundSize: `${gs}px ${gs}px`,
              backgroundPosition: `${vpW / 2 - c.cx * c.z}px ${vpH / 2 - c.cy * c.z}px`,
              touchAction: 'none',
            }}
          >
            <div style={{ position: 'absolute', left: 0, top: 0, transform: worldT, transformOrigin: '0 0' }}>
              {/* Garis koneksi */}
              <svg style={{ position: 'absolute', left: 0, top: 0, width: 1, height: 1, overflow: 'visible', pointerEvents: 'none' }}>
                {s.connections.map((cn) => {
                  const a = byId[cn.from], b = byId[cn.to];
                  if (!a || !b) return null;
                  const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
                  let qx = mx, qy = my;
                  if (curved) {
                    const ddx = b.x - a.x, ddy = b.y - a.y;
                    qx = mx - ddy * 0.10;
                    qy = my + ddx * 0.10;
                  }
                  const p1 = this.edgePoint(a, { x: qx, y: qy });
                  const p2 = this.edgePoint(b, { x: qx, y: qy });
                  let ux = p2.x - qx, uy = p2.y - qy;
                  const ul = Math.hypot(ux, uy) || 1;
                  ux /= ul; uy /= ul;
                  const ex = p2.x - ux * 5, ey = p2.y - uy * 5;
                  const d = curved
                    ? `M ${p1.x} ${p1.y} Q ${qx} ${qy} ${ex} ${ey}`
                    : `M ${p1.x} ${p1.y} L ${ex} ${ey}`;
                  const bx2 = p2.x - ux * 13, by2 = p2.y - uy * 13;
                  const px = -uy, py = ux;
                  const arrowD = `M ${p2.x} ${p2.y} L ${bx2 + px * 5.5} ${by2 + py * 5.5} L ${bx2 - px * 5.5} ${by2 - py * 5.5} Z`;
                  const stroke = cn.id === s.selectedConnId ? 'var(--ac)' : (s.theme === 'light' ? 'rgba(47,86,97,0.6)' : 'rgba(165,198,206,0.75)');
                  return (
                    <g key={cn.id}>
                      <path d={d} data-conn-id={cn.id} style={{ fill: 'none', stroke: 'transparent', strokeWidth: 18, pointerEvents: 'stroke', cursor: 'pointer' }} />
                      <path d={d} style={{ fill: 'none', stroke, strokeWidth: 2.5, strokeLinecap: 'round' }} />
                      <path d={arrowD} style={{ fill: stroke }} />
                    </g>
                  );
                })}
              </svg>

              {/* Label koneksi */}
              {s.connections.map((cn) => {
                const a = byId[cn.from], b = byId[cn.to];
                if (!a || !b) return null;
                const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
                let qx = mx, qy = my;
                if (curved) {
                  const ddx = b.x - a.x, ddy = b.y - a.y;
                  qx = mx - ddy * 0.10;
                  qy = my + ddx * 0.10;
                }
                const p1 = this.edgePoint(a, { x: qx, y: qy });
                const p2 = this.edgePoint(b, { x: qx, y: qy });
                const lx = curved ? (p1.x + p2.x) * 0.25 + qx * 0.5 : (p1.x + p2.x) / 2;
                const ly = curved ? (p1.y + p2.y) * 0.25 + qy * 0.5 : (p1.y + p2.y) / 2;
                const selc = cn.id === s.selectedConnId;
                const showLabel = !!cn.label && s.editingConnId !== cn.id;
                const editingLabel = s.editingConnId === cn.id && isEdit;
                return (
                  <div key={cn.id}>
                    {showLabel && (
                      <div data-conn-id={cn.id} title="Klik dua kali untuk mengedit label"
                        style={{ position: 'absolute', left: lx, top: ly, transform: 'translate(-50%,-50%)', background: 'var(--panel)', border: `1px solid ${selc ? 'var(--ac)' : 'var(--divider)'}`, color: 'var(--text)', padding: '3px 11px', borderRadius: 99, fontSize: 12.5, fontWeight: 500, boxShadow: 'var(--shadow-sm)', whiteSpace: 'nowrap', cursor: 'pointer' }}>
                        {cn.label}
                      </div>
                    )}
                    {editingLabel && (
                      <div style={{ position: 'absolute', left: lx, top: ly, transform: 'translate(-50%,-50%)' }}>
                        <input
                          ref={(el) => { if (el && this._focusLabel) { this._focusLabel = false; setTimeout(() => { el.focus(); el.select(); }, 0); } }}
                          value={cn.label || ''}
                          onChange={(e) => {
                            const v = e.target.value;
                            this.pushHistory('clabel:' + cn.id);
                            this.setState({ connections: this.state.connections.map((x) => (x.id === cn.id ? { ...x, label: v } : x)) });
                          }}
                          onBlur={() => this.setState({ editingConnId: null })}
                          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === 'Escape') (e.target as HTMLInputElement).blur(); }}
                          placeholder="Tulis label…" spellCheck={false}
                          style={{ background: 'var(--panel)', border: '1.5px solid var(--ac)', color: 'var(--ink)', padding: '4px 11px', borderRadius: 99, font: "500 12.5px 'Instrument Sans',sans-serif", outline: 'none', width: 150, textAlign: 'center', boxShadow: 'var(--shadow-sm)' }}
                        />
                      </div>
                    )}
                  </div>
                );
              })}

              {/* Objek */}
              {s.objects.map((o) => {
                const sel = selSet.has(o.id) && isEdit;
                const single = sel && selSet.size === 1;
                const pending = s.connectFrom === o.id;
                const isFrame = o.type === 'frame';
                const editing = s.editingId === o.id;
                const ff = (FONTS.find((f) => f.key === o.font) || FONTS[0]).ff;
                const ffTitle = (FONTS.find((f) => f.key === (o.fontTitle || o.font)) || FONTS[0]).ff;
                const ffBody = (FONTS.find((f) => f.key === (o.fontBody || o.font)) || FONTS[0]).ff;
                const fsTitle = 20 * (o.fs || 1), fsBody = 14 * (o.fs || 1), fsText = 28 * (o.fs || 1);
                const padY = 14 * (o.fs || 1), padX = 18 * (o.fs || 1), gapPx = 6 * (o.fs || 1);
                const frameBd = isPresent ? 'transparent' : (sel ? 'var(--ac)' : (s.theme === 'light' ? 'rgba(13,42,53,0.38)' : 'rgba(165,198,206,0.45)'));
                const shapeBg = o.type === 'ellipse' ? (o.color ? hexA(o.color, 0.16) : 'rgba(232,163,61,0.14)') : (o.color ? hexA(o.color, 0.4) : 'rgba(35,93,106,0.55)');
                const shapeBd = o.type === 'ellipse' ? (o.color ? hexA(o.color, 0.65) : 'rgba(232,163,61,0.6)') : (o.color ? hexA(o.color, 0.85) : 'rgba(150,196,204,0.7)');
                // Animasi masuk saat presentasi
                const rotCss = `rotate(${o.rot || 0}deg)`;
                const animActive = !!o.anim && !!o.animStep && stepIndexById[o.animStep] != null;
                let animTf = rotCss, animOpacity: number | undefined, animTransition: string | undefined;
                if (isPresent && animActive) {
                  const j = stepIndexById[o.animStep!];
                  const p = revealPos[o.id] ?? 0;
                  const shown = s.presentIdx > j || (s.presentIdx === j && s.subIdx > p);
                  animTransition = o.anim === 'pop'
                    ? 'transform 460ms cubic-bezier(0.34,1.5,0.5,1), opacity 300ms ease'
                    : 'transform 440ms cubic-bezier(0.22,1,0.36,1), opacity 320ms ease';
                  if (!shown) {
                    animOpacity = 0;
                    animTf = o.anim === 'pop' ? `${rotCss} scale(0.55)` : `${rotCss} translateY(18%)`;
                  }
                }
                return (
                  <div key={o.id} data-obj-id={o.id}
                    style={{
                      position: 'absolute', left: o.x - o.w / 2, top: o.y - o.h / 2, width: o.w, height: o.h,
                      transform: animTf, opacity: animOpacity, transition: animTransition, cursor: 'move',
                      pointerEvents: isPresent && isFrame ? 'none' : 'auto',
                      outline: sel ? `${bw}px solid var(--ac)` : (pending ? `${bw}px dashed var(--ac)` : 'none'),
                      outlineOffset: 3,
                      borderRadius: o.type === 'ellipse' ? '50%' : 10,
                    }}>
                    {isEdit && animActive && (
                      <div title={`Animasi: ${o.anim === 'pop' ? 'Pop' : 'Slide naik'} — urutan ${(revealPos[o.id] ?? 0) + 1}`}
                        style={{ position: 'absolute', left: 0, top: 0, transform: `translate(-45%,-45%) scale(${1 / c.z})`, transformOrigin: 'center', display: 'flex', alignItems: 'center', gap: 3, background: 'var(--ac)', color: '#16303A', borderRadius: 99, padding: '2px 7px', font: "700 12px 'Instrument Sans',sans-serif", boxShadow: 'var(--shadow-sm)', pointerEvents: 'none', whiteSpace: 'nowrap', zIndex: 2 }}>
                        <svg width="9" height="9" viewBox="0 0 12 12" fill="currentColor"><path d="M2 1.5 L10.5 6 L2 10.5 Z" /></svg>
                        {(revealPos[o.id] ?? 0) + 1}
                      </div>
                    )}
                    {isFrame && (
                      <>
                        <div style={{ position: 'absolute', inset: 0, border: `${Math.min(14, Math.max(1.2, 2 / c.z))}px dashed ${frameBd}`, borderRadius: Math.min(60, 18 / c.z), background: isFrame && sel ? 'rgba(232,163,61,0.05)' : 'transparent' }} />
                        {isEdit && (
                          <div title="Bingkai — seret untuk memindahkan"
                            style={{ position: 'absolute', left: 0, top: 0, transform: 'translateY(-118%)', pointerEvents: 'auto', cursor: 'move', display: 'flex', alignItems: 'center', background: 'var(--panel)', border: `1px solid ${frameBd}`, color: 'var(--text)', borderRadius: 99, padding: `${cf * 0.3}px ${cf * 0.9}px`, fontWeight: 600, fontSize: cf, whiteSpace: 'nowrap', boxShadow: 'var(--shadow-sm)' }}>
                            {(frameStepNum[o.id] ? frameStepNum[o.id] + ' · ' : '') + (o.name || 'Bingkai')}
                          </div>
                        )}
                      </>
                    )}
                    {o.type === 'text' && (
                      <div style={{ position: 'absolute', inset: 0, background: o.color || '#FBF8F0', borderRadius: 10, boxShadow: 'var(--shadow-obj)', padding: `${padY}px ${padX}px`, display: 'flex', flexDirection: 'column', gap: gapPx, overflow: 'hidden' }}>
                        {editing ? (
                          <>
                            <textarea data-field="title" ref={this.editFocusRef} value={o.title || ''} onChange={this.onEditInput} onBlur={this.onEditBlur} onKeyDown={this.onTitleKey} rows={1} spellCheck={false} placeholder="Judul"
                              style={{ width: '100%', resize: 'none', border: 'none', outline: 'none', background: 'rgba(232,163,61,0.10)', borderRadius: 6, padding: '2px 6px', font: `700 ${fsTitle}px/1.25 ${ffTitle}`, color: '#14313C' }} />
                            <textarea data-field="body" ref={this.editFocusRef} value={o.body || ''} onChange={this.onEditInput} onBlur={this.onEditBlur} spellCheck={false} placeholder="Tulis isi di sini…"
                              style={{ width: '100%', flex: 1, resize: 'none', border: 'none', outline: 'none', background: 'rgba(232,163,61,0.10)', borderRadius: 6, padding: '2px 6px', font: `400 ${fsBody}px/1.45 ${ffBody}`, color: '#4A6069' }} />
                          </>
                        ) : (
                          <>
                            <div data-field="title" style={{ fontFamily: ffTitle, fontSize: fsTitle, fontWeight: 700, color: '#14313C', lineHeight: 1.25, padding: '2px 6px' }}>{o.title}</div>
                            <div data-field="body" style={{ fontFamily: ffBody, fontSize: fsBody, color: '#4A6069', lineHeight: 1.45, whiteSpace: 'pre-wrap', padding: '0 6px' }}>{o.body}</div>
                          </>
                        )}
                      </div>
                    )}
                    {o.type === 'label' && (
                      <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        {editing ? (
                          <textarea data-field="text" ref={this.editFocusRef} value={o.text || ''} onChange={this.onEditInput} onBlur={this.onEditBlur} spellCheck={false} placeholder="Teks"
                            style={{ width: '100%', height: '100%', resize: 'none', border: 'none', outline: 'none', background: 'rgba(232,163,61,0.10)', borderRadius: 8, padding: '4px 8px', font: `600 ${fsText}px/1.3 ${ff}`, color: o.color || 'var(--ink)', textAlign: 'center' }} />
                        ) : (
                          <div data-field="text" style={{ width: '100%', font: `600 ${fsText}px/1.3 ${ff}`, color: o.color || 'var(--ink)', textAlign: 'center', whiteSpace: 'pre-wrap', textShadow: 'var(--shadow-text)' }}>{o.text}</div>
                        )}
                      </div>
                    )}
                    {o.type === 'rect' && (
                      <div style={{ position: 'absolute', inset: 0, background: shapeBg, border: `1.5px solid ${shapeBd}`, borderRadius: 10, boxShadow: 'var(--shadow-obj)' }} />
                    )}
                    {o.type === 'ellipse' && (
                      <div style={{ position: 'absolute', inset: 0, background: shapeBg, border: `1.5px solid ${shapeBd}`, borderRadius: '50%', boxShadow: 'var(--shadow-obj)' }} />
                    )}
                    {o.type === 'image' && !!o.src && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={o.src} draggable={false} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', borderRadius: 10, boxShadow: 'var(--shadow-obj)' }} />
                    )}
                    {single && (
                      <>
                        <div data-handle="resize" title="Ubah ukuran"
                          style={{ position: 'absolute', left: '100%', top: '100%', width: HS, height: HS, transform: `translate(-50%, -50%) scale(${1 / c.z})`, display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#FFFFFF', border: '2px solid var(--ac)', borderRadius: '30%', cursor: 'nwse-resize', boxShadow: 'var(--shadow-handle)', pointerEvents: 'auto' }}>
                          <svg width="60%" height="60%" viewBox="0 0 24 24" fill="none" stroke="var(--ac)" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" style={{ pointerEvents: 'none' }}>
                            <path d="M9 4H4v5" />
                            <path d="M15 20h5v-5" />
                            <path d="M4 4l16 16" />
                          </svg>
                        </div>
                        {!isFrame && (
                          <div data-handle="rotate" title="Putar (tahan Shift: kelipatan 15°)"
                            style={{ position: 'absolute', left: '50%', top: 0, width: HS, height: HS, transform: `translate(-50%, -50%) translateY(${-ROT_GAP / c.z}px) scale(${1 / c.z})`, display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#FFFFFF', border: '2px solid var(--ac)', borderRadius: '50%', cursor: 'grab', boxShadow: 'var(--shadow-handle)', pointerEvents: 'auto' }}>
                            <svg width="62%" height="62%" viewBox="0 0 24 24" fill="none" stroke="var(--ac)" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" style={{ pointerEvents: 'none' }}>
                              <path d="M21 2v6h-6" />
                              <path d="M21 13a9 9 0 1 1-3-7.7L21 8" />
                            </svg>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                );
              })}

              {/* Garis bantu snap */}
              {(s.guides || []).map((g, i) => (
                <div key={i} style={g.type === 'v'
                  ? { position: 'absolute', left: g.pos - gw / 2, top: g.a, width: gw, height: g.b - g.a, background: '#E2725B', pointerEvents: 'none' }
                  : { position: 'absolute', left: g.a, top: g.pos - gw / 2, width: g.b - g.a, height: gw, background: '#E2725B', pointerEvents: 'none' }} />
              ))}

              {/* Marquee */}
              {s.marquee && (
                <div style={{
                  position: 'absolute',
                  left: Math.min(s.marquee.x1, s.marquee.x2),
                  top: Math.min(s.marquee.y1, s.marquee.y2),
                  width: Math.abs(s.marquee.x2 - s.marquee.x1),
                  height: Math.abs(s.marquee.y2 - s.marquee.y1),
                  border: `${1.5 / c.z}px solid rgba(232,163,61,0.75)`,
                  background: 'rgba(232,163,61,0.07)',
                  pointerEvents: 'none',
                }} />
              )}
            </div>

            {s.connectMode && (
              <div style={{ position: 'absolute', left: '50%', bottom: 18, transform: 'translate(-50%,0)', background: 'var(--panel)', border: '1px solid rgba(232,163,61,0.5)', color: 'var(--amber-ink)', padding: '8px 18px', borderRadius: 99, fontSize: 13, fontWeight: 500, animation: 'fadeUp .25s ease', boxShadow: 'var(--shadow-float)', pointerEvents: 'none', whiteSpace: 'nowrap' }}>
                {s.connectFrom ? 'Sekarang klik objek tujuan panah' : 'Klik objek asal panah — Esc untuk selesai'}
              </div>
            )}

            {/* Toolbar kontekstual melayang — mengikuti objek terpilih */}
            {hasObjSelection && (() => {
              const selObjs = s.objects.filter((o) => selSet.has(o.id));
              if (!selObjs.length) return null;
              let bx1 = Infinity, by1 = Infinity, bx2 = -Infinity, by2 = -Infinity;
              selObjs.forEach((o) => {
                const b = this.aabb(o);
                bx1 = Math.min(bx1, o.x - b.hw); bx2 = Math.max(bx2, o.x + b.hw);
                by1 = Math.min(by1, o.y - b.hh); by2 = Math.max(by2, o.y + b.hh);
              });
              const sx = Math.min(vpW - 130, Math.max(130, ((bx1 + bx2) / 2 - c.cx) * c.z + vpW / 2));
              const syTop = (by1 - c.cy) * c.z + vpH / 2;
              const syBot = (by2 - c.cy) * c.z + vpH / 2;
              const above = syTop - 104 > 10;
              const top = above ? syTop - 54 : Math.max(10, Math.min(vpH - 54, syBot + 20));
              const fBtn: CSSProperties = { width: 32, height: 32, border: 'none', borderRadius: 8, background: 'transparent', color: 'var(--text)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0 };
              return (
                <div data-ui="1" style={{ position: 'absolute', left: sx, top, transform: above ? 'translate(-50%,-100%)' : 'translate(-50%,0)', zIndex: 25, display: 'flex', alignItems: 'center', gap: 2, background: 'var(--panel)', border: '1px solid var(--panel-border)', borderRadius: 99, padding: 4, boxShadow: 'var(--shadow-ui)' }}>
                  <button onClick={this.duplicateSelected} data-tip="Duplikat — Ctrl+D / Alt+seret" onMouseEnter={this.tipShow} onMouseLeave={this.tipHide} className="hv" style={fBtn}>
                    <svg width="16" height="16" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><rect x="5.5" y="5.5" width="10" height="10" rx="2" /><path d="M12.5 2.5 H4.5 A2 2 0 0 0 2.5 4.5 V12.5" /></svg>
                  </button>
                  <button onClick={() => this.reorderObj(this.selIds(), 'up')} data-tip="Maju selapis — ] (Ctrl+]: paling depan)" onMouseEnter={this.tipShow} onMouseLeave={this.tipHide} className="hv" style={fBtn}>
                    <svg width="16" height="16" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.6"><rect x="2.5" y="6.5" width="9" height="9" rx="1.5" /><rect x="6.5" y="2.5" width="9" height="9" rx="1.5" fill="var(--panel)" /></svg>
                  </button>
                  <button onClick={() => this.reorderObj(this.selIds(), 'down')} data-tip="Mundur selapis — [ (Ctrl+[: paling belakang)" onMouseEnter={this.tipShow} onMouseLeave={this.tipHide} className="hv" style={fBtn}>
                    <svg width="16" height="16" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.6"><rect x="6.5" y="2.5" width="9" height="9" rx="1.5" /><rect x="2.5" y="6.5" width="9" height="9" rx="1.5" fill="var(--panel)" /></svg>
                  </button>
                  {showMakeStep && (
                    <button onClick={this.makeStepFromFrame} data-tip="Jadikan langkah presentasi" onMouseEnter={this.tipShow} onMouseLeave={this.tipHide} className="hv-amber-soft" style={{ ...fBtn, color: 'var(--amber-ink)' }}>
                      <svg width="16" height="16" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M4.5 15.5 V2.8" /><path d="M4.5 3 H13.5 L10.8 6.2 L13.5 9.4 H4.5" /></svg>
                    </button>
                  )}
                  {selObjs.length === 1 && selObjs[0].type !== 'frame' && (
                    <button onClick={() => this.setState({ animMenu: !s.animMenu })} data-tip="Animasi masuk saat presentasi" onMouseEnter={this.tipShow} onMouseLeave={this.tipHide}
                      className="hv" style={{ ...fBtn, background: (s.animMenu || selObjs[0].anim) ? 'rgba(232,163,61,0.16)' : 'transparent', color: selObjs[0].anim ? 'var(--amber-ink)' : 'var(--text)' }}>
                      <svg width="16" height="16" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M9 2 L10.4 6 L14.5 7.1 L11.4 10 L12 14.2 L9 12.1 L6 14.2 L6.6 10 L3.5 7.1 L7.6 6 Z" /></svg>
                    </button>
                  )}
                  <div style={{ width: 1, height: 18, background: 'var(--divider)', margin: '0 2px' }} />
                  <button onClick={this.deleteSelected} data-tip="Hapus yang terpilih — Delete" onMouseEnter={this.tipShow} onMouseLeave={this.tipHide} className="hv-del" style={{ ...fBtn, color: '#F0A493' }}>
                    <svg width="16" height="16" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><path d="M3 5 H15" /><path d="M7 5 V3.5 A1 1 0 0 1 8 2.5 H10 A1 1 0 0 1 11 3.5 V5" /><path d="M4.5 5 L5.3 14 A1.5 1.5 0 0 0 6.8 15.4 H11.2 A1.5 1.5 0 0 0 12.7 14 L13.5 5" /></svg>
                  </button>
                  {s.animMenu && selObjs.length === 1 && selObjs[0].type !== 'frame' && (() => {
                    const ao = selObjs[0];
                    const list = ao.anim && ao.animStep ? this.revealsForStep(ao.animStep) : [];
                    const pos = list.findIndex((x) => x.id === ao.id);
                    const stepName = ao.animStep ? (s.steps.find((x) => x.id === ao.animStep)?.name || '') : '';
                    const opt = (kind: AnimKind | null, label: string) => (
                      <button onClick={() => this.setObjAnim(ao.id, kind)} className="hv"
                        style={{ flex: 1, height: 30, border: `1px solid ${((ao.anim || null) === kind) ? 'var(--ac)' : 'var(--panel-border)'}`, borderRadius: 8, background: ((ao.anim || null) === kind) ? 'rgba(232,163,61,0.16)' : 'transparent', color: 'var(--text)', font: "600 12px 'Instrument Sans',sans-serif", cursor: 'pointer' }}>{label}</button>
                    );
                    return (
                      <div data-ui="1" onPointerDown={(e) => e.stopPropagation()} style={{ position: 'absolute', left: '50%', top: above ? 'auto' : 'calc(100% + 8px)', bottom: above ? 'calc(100% + 8px)' : 'auto', transform: 'translateX(-50%)', width: 240, background: 'var(--panel)', border: '1px solid var(--panel-border)', borderRadius: 12, padding: 12, boxShadow: 'var(--shadow-float)', display: 'flex', flexDirection: 'column', gap: 9, zIndex: 40, cursor: 'default' }}>
                        <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.08em', color: 'var(--muted)', textTransform: 'uppercase' }}>Animasi masuk</div>
                        {s.steps.length === 0 ? (
                          <div style={{ fontSize: 12, color: 'var(--muted)', lineHeight: 1.5 }}>Buat langkah presentasi dulu agar animasi bisa muncul berurutan.</div>
                        ) : (
                          <>
                            <div style={{ display: 'flex', gap: 6 }}>{opt(null, 'Tidak ada')}{opt('pop', 'Pop')}{opt('slideup', 'Slide naik')}</div>
                            {ao.anim && ao.animStep && (
                              <>
                                <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>Muncul di langkah: <b style={{ color: 'var(--text)' }}>{stepName || (stepIndexById[ao.animStep] + 1)}</b></div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                  <span style={{ fontSize: 11.5, color: 'var(--muted)' }}>Urutan reveal</span>
                                  <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 4 }}>
                                    <button onClick={() => this.moveObjAnim(ao.id, -1)} disabled={pos <= 0} className="hv" style={{ width: 26, height: 26, border: '1px solid var(--panel-border)', borderRadius: 7, background: 'transparent', color: 'var(--text)', cursor: pos <= 0 ? 'default' : 'pointer', opacity: pos <= 0 ? 0.4 : 1, padding: 0 }}>◀</button>
                                    <span style={{ minWidth: 36, textAlign: 'center', font: "700 13px 'Instrument Sans',sans-serif" }}>{pos + 1}/{list.length}</span>
                                    <button onClick={() => this.moveObjAnim(ao.id, 1)} disabled={pos >= list.length - 1} className="hv" style={{ width: 26, height: 26, border: '1px solid var(--panel-border)', borderRadius: 7, background: 'transparent', color: 'var(--text)', cursor: pos >= list.length - 1 ? 'default' : 'pointer', opacity: pos >= list.length - 1 ? 0.4 : 1, padding: 0 }}>▶</button>
                                  </div>
                                </div>
                              </>
                            )}
                            <div style={{ fontSize: 11, color: 'var(--muted)', lineHeight: 1.45 }}>Ditautkan ke <b>langkah aktif</b>. Saat presentasi, objek muncul satu per satu tiap tekan panah/klik.</div>
                          </>
                        )}
                      </div>
                    );
                  })()}
                </div>
              );
            })()}
          </div>

          {/* Panel jalur presentasi */}
          {isEdit && (
            <div style={{ width: 280, flex: 'none', background: 'var(--panel)', borderLeft: '1px solid var(--divider)', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
              <div style={{ padding: '14px 14px 10px' }}>
                <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.12em', color: 'var(--muted)', textTransform: 'uppercase' }}>Jalur Presentasi</div>
                <button onClick={this.addStep} className="hv-bright"
                  style={{ marginTop: 10, width: '100%', height: 38, border: 'none', borderRadius: 9, background: 'var(--ac)', color: '#16303A', font: "700 13px 'Instrument Sans',sans-serif", cursor: 'pointer' }}>
                  + Simpan tampilan sebagai langkah
                </button>
                <div style={{ marginTop: 8, fontSize: 11.5, color: 'var(--muted)', lineHeight: 1.5 }}>
                  Atur posisi &amp; zoom lalu simpan, atau tambah <b>Bingkai</b> dari bilah alat — langkah bingkai selalu mengikuti bingkainya.
                </div>
              </div>
              <div style={{ flex: 1, overflowY: 'auto', padding: '4px 10px 14px', display: 'flex', flexDirection: 'column', gap: 6 }}>
                {s.steps.map((st, i) => {
                  const active = isPresent ? i === s.presentIdx : st.id === s.activeStepId;
                  let ty = 0, held = false;
                  if (sd) {
                    if (i === sd.from) { ty = sd.dy; held = true; }
                    else if (sd.from < sd.over && i > sd.from && i <= sd.over) ty = -sd.step;
                    else if (sd.from > sd.over && i >= sd.over && i < sd.from) ty = sd.step;
                  }
                  return (
                    <div key={st.id} data-step-row="1"
                      style={{
                        display: 'flex', flexDirection: 'column', gap: 6, padding: '8px 10px 8px 6px', borderRadius: 9,
                        background: active ? 'rgba(232,163,61,0.10)' : 'var(--row)',
                        border: `1px solid ${held || active ? 'rgba(232,163,61,0.45)' : 'var(--row-bd)'}`,
                        position: 'relative', zIndex: held ? 5 : 1,
                        transform: ty ? `translateY(${ty}px)` : 'none',
                        transition: held ? 'none' : (sd ? 'transform 0.15s' : 'none'),
                        boxShadow: held ? 'var(--shadow-sm)' : 'none',
                      }}>
                      <div
                        onClick={() => { this.setState({ activeStepId: st.id }); this.animateTo(this.stepCamera(st)); }}
                        title="Klik untuk melompat ke tampilan ini"
                        style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                        <div onPointerDown={(e) => this.startStepDrag(e, i)} onClick={(e) => e.stopPropagation()} title="Seret untuk mengubah urutan" className="hv-ink"
                          style={{ width: 16, height: 22, flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--muted)', cursor: held ? 'grabbing' : 'grab', touchAction: 'none' }}>
                          <svg width="10" height="16" viewBox="0 0 10 16" fill="currentColor"><circle cx="3" cy="3" r="1.3" /><circle cx="7" cy="3" r="1.3" /><circle cx="3" cy="8" r="1.3" /><circle cx="7" cy="8" r="1.3" /><circle cx="3" cy="13" r="1.3" /><circle cx="7" cy="13" r="1.3" /></svg>
                        </div>
                        <div style={{ position: 'relative', width: 72, height: 40, flex: 'none', borderRadius: 6, overflow: 'hidden', border: '1px solid var(--row-bd)', background: 'var(--bg)' }}>
                          <canvas ref={(el) => { if (el) { this._thumbEls[st.id] = el; this.scheduleThumbs(); } }} width={144} height={80} style={{ width: '100%', height: '100%', display: 'block' }} />
                          <div style={{ position: 'absolute', left: 3, top: 3, minWidth: 14, height: 14, padding: '0 3px', borderRadius: 4, background: 'rgba(8,23,32,0.72)', color: '#F2CE8B', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 9, fontWeight: 700 }}>{i + 1}</div>
                        </div>
                        <input value={st.name} onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()} spellCheck={false}
                          onChange={(e) => {
                            const v = e.target.value;
                            this.pushHistory('sname:' + st.id);
                            this.setState({
                              steps: this.state.steps.map((x) => (x.id === st.id ? { ...x, name: v } : x)),
                              objects: st.frameId ? this.state.objects.map((o) => (o.id === st.frameId ? { ...o, name: v } : o)) : this.state.objects,
                            });
                          }}
                          style={{ flex: 1, minWidth: 0, background: 'transparent', border: 'none', outline: 'none', color: 'var(--text)', font: "500 13px 'Instrument Sans',sans-serif", padding: '2px 0' }} />
                        {!!st.frameId && (
                          <div title="Langkah bingkai — kamera mengikuti bingkai di kanvas" style={{ flex: 'none', color: 'var(--muted)', display: 'flex', alignItems: 'center' }}>
                            <svg width="12" height="12" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M2.5 6 V4 A1.5 1.5 0 0 1 4 2.5 H6" /><path d="M12 2.5 H14 A1.5 1.5 0 0 1 15.5 4 V6" /><path d="M15.5 12 V14 A1.5 1.5 0 0 1 14 15.5 H12" /><path d="M6 15.5 H4 A1.5 1.5 0 0 1 2.5 14 V12" /></svg>
                          </div>
                        )}
                        <div style={{ display: 'flex', gap: 1, flex: 'none' }}>
                          {!st.frameId && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                this.pushHistory();
                                const cam = this.state.camera;
                                this.setState({ steps: this.state.steps.map((x) => (x.id === st.id ? { ...x, cx: cam.cx, cy: cam.cy, z: cam.z } : x)), activeStepId: st.id });
                              }}
                              title="Perbarui langkah ini ke tampilan saat ini" className="hv-amber"
                              style={{ width: 22, height: 22, border: 'none', borderRadius: 6, background: 'transparent', color: 'var(--muted)', cursor: 'pointer', fontSize: 12, padding: 0 }}>⟳</button>
                          )}
                          <button
                            onClick={(e) => { e.stopPropagation(); this.pushHistory(); this.setState({ steps: this.state.steps.filter((x) => x.id !== st.id) }); }}
                            title="Hapus langkah" className="hv-del-step"
                            style={{ width: 22, height: 22, border: 'none', borderRadius: 6, background: 'transparent', color: 'var(--muted)', cursor: 'pointer', fontSize: 12, padding: 0 }}>✕</button>
                        </div>
                      </div>
                      <textarea
                        value={st.notes || ''}
                        onClick={(e) => e.stopPropagation()}
                        onPointerDown={(e) => e.stopPropagation()}
                        spellCheck={false}
                        rows={1}
                        placeholder="Catatan presenter (opsional)…"
                        onChange={(e) => {
                          const v = e.target.value;
                          this.pushHistory('snotes:' + st.id);
                          this.setState({ steps: this.state.steps.map((x) => (x.id === st.id ? { ...x, notes: v } : x)) });
                        }}
                        style={{ width: '100%', minHeight: 26, resize: 'vertical', background: 'var(--bg)', border: '1px solid var(--row-bd)', borderRadius: 7, padding: '5px 8px', color: 'var(--text)', font: "400 11.5px 'Instrument Sans',sans-serif", outline: 'none' }} />
                    </div>
                  );
                })}
                {s.steps.length === 0 && (
                  <div style={{ padding: '16px 10px', fontSize: 12.5, color: 'var(--faint)', lineHeight: 1.65 }}>
                    Belum ada langkah. Geser &amp; zoom kanvas ke area yang ingin disorot, lalu tekan tombol di atas. Langkah bisa mencakup satu objek, sekelompok objek, atau sudut mana pun dari diagram.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Presenter view — konsol host: catatan, langkah berikutnya, timer, kontrol */}
          {s.presenterOn && (
            <div style={{ width: 360, flex: 'none', background: 'var(--panel)', borderLeft: '1px solid var(--divider)', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '14px 16px', borderBottom: '1px solid var(--divider)' }}>
                <div style={{ width: 7, height: 7, flex: 'none', borderRadius: '50%', background: '#5ED9A6' }} />
                <div style={{ fontVariantNumeric: 'tabular-nums', font: "700 15px 'Instrument Sans',sans-serif", color: 'var(--ink)' }}>
                  {String(Math.floor(s.presenterSec / 60)).padStart(2, '0')}:{String(s.presenterSec % 60).padStart(2, '0')}
                </div>
                <div style={{ flex: 1 }} />
                <div style={{ fontSize: 12, color: 'var(--muted)' }}>{s.presentIdx + 1} / {s.steps.length}</div>
                <button onClick={this.exitPresenterView} title="Keluar presenter view (Esc)" className="hv"
                  style={{ height: 28, padding: '0 12px', border: '1px solid var(--panel-border)', borderRadius: 99, background: 'transparent', color: 'var(--text)', font: "600 12px 'Instrument Sans',sans-serif", cursor: 'pointer' }}>
                  Keluar
                </button>
              </div>
              <div style={{ padding: 16, flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 18 }}>
                {nextStepObj && (
                  <div>
                    <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--muted)', marginBottom: 8 }}>Langkah berikutnya</div>
                    <div style={{ position: 'relative', width: '100%', aspectRatio: '16/9', borderRadius: 8, overflow: 'hidden', border: '1px solid var(--row-bd)', background: 'var(--bg)' }}>
                      <canvas ref={(el) => { if (el) { this._thumbEls[nextStepObj.id] = el; this.scheduleThumbs(); } }} width={288} height={162} style={{ width: '100%', height: '100%', display: 'block' }} />
                    </div>
                    <div style={{ marginTop: 7, fontSize: 12.5, fontWeight: 600, color: 'var(--ink)' }}>{nextStepObj.name}</div>
                  </div>
                )}
                <div>
                  <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--muted)', marginBottom: 8 }}>Catatan</div>
                  <div style={{ fontSize: 14, lineHeight: 1.6, color: 'var(--text)', whiteSpace: 'pre-wrap' }}>
                    {cur?.notes || <span style={{ color: 'var(--faint)' }}>Tidak ada catatan untuk langkah ini.</span>}
                  </div>
                </div>
              </div>
              {!s.recOn && (
                <div style={{ padding: '12px 16px 0', borderTop: '1px solid var(--divider)' }}>
                  <button onClick={this.startRec} title="Rekam presentasi + narasi mikrofon, unduh sebagai video 1080p — panel catatan ini tidak ikut terekam" className="hv-rec"
                    style={{ width: '100%', height: 34, border: '1px solid rgba(229,72,60,0.55)', borderRadius: 99, background: 'transparent', color: '#F0A493', font: "600 12.5px 'Instrument Sans',sans-serif", cursor: 'pointer' }}>
                    ● Rekam presentasi
                  </button>
                </div>
              )}
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '14px 16px', borderTop: s.recOn ? '1px solid var(--divider)' : 'none' }}>
                <button onClick={this.prevStep} title="Langkah sebelumnya (←)" className="hv" style={{ width: 38, height: 38, flex: 'none', border: '1px solid var(--panel-border)', borderRadius: '50%', background: 'var(--row)', color: 'var(--ink)', fontSize: 16, cursor: 'pointer', padding: 0 }}>←</button>
                <div style={{ flex: 1, textAlign: 'center', fontSize: 11.5, color: 'var(--muted)' }}>spasi / panah untuk lanjut</div>
                <button onClick={this.nextStep} title="Langkah berikutnya (→ / spasi)" className="hv-bright" style={{ width: 38, height: 38, flex: 'none', border: 'none', borderRadius: '50%', background: 'var(--ac)', color: '#16303A', fontSize: 16, fontWeight: 700, cursor: 'pointer', padding: 0 }}>→</button>
              </div>
            </div>
          )}
        </div>

        {/* Bilah kendali presentasi */}
        {isPresent && !s.presenterOn && (
          <div style={{ position: 'fixed', left: '50%', bottom: 22, transform: 'translate(-50%,0)', display: 'flex', alignItems: 'center', gap: 8, background: 'var(--overlay)', border: '1px solid var(--panel-border)', borderRadius: 99, padding: '8px 12px', zIndex: 50, animation: 'fadeUp .3s ease', boxShadow: 'var(--shadow-float)', backdropFilter: 'blur(8px)' }}>
            <button onClick={this.prevStep} title="Langkah sebelumnya (←)" className="hv" style={{ width: 34, height: 34, border: '1px solid var(--panel-border)', borderRadius: '50%', background: 'var(--row)', color: 'var(--ink)', fontSize: 15, cursor: 'pointer', padding: 0 }}>←</button>
            <div style={{ minWidth: 150, textAlign: 'center', padding: '0 6px' }}>
              <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--amber-ink)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 220 }}>{cur ? cur.name : ''}</div>
              <div style={{ fontSize: 10.5, color: 'var(--muted)', marginTop: 1 }}>
                {s.presentIdx + 1} / {s.steps.length}
                {(() => { const rc = this.revealsForStep(cur?.id).length; return rc > 0 ? ` · objek ${s.subIdx}/${rc}` : ''; })()}
                {' · spasi / panah'}
              </div>
            </div>
            <button onClick={this.nextStep} title="Langkah berikutnya (→ / spasi)" className="hv-bright" style={{ width: 34, height: 34, border: 'none', borderRadius: '50%', background: 'var(--ac)', color: '#16303A', fontSize: 15, fontWeight: 700, cursor: 'pointer', padding: 0 }}>→</button>
            <div style={{ width: 1, height: 20, background: 'rgba(255,255,255,0.12)', margin: '0 2px' }} />
            {!s.recOn && (
              <button onClick={this.startRec} title="Rekam presentasi + narasi mikrofon, unduh sebagai video 1080p" className="hv-rec"
                style={{ height: 30, padding: '0 12px', border: '1px solid rgba(229,72,60,0.55)', borderRadius: 99, background: 'transparent', color: '#F0A493', font: "600 12px 'Instrument Sans',sans-serif", cursor: 'pointer', whiteSpace: 'nowrap' }}>
                ● Rekam
              </button>
            )}
            <button onClick={this.fitAll} title="Zoom ke seluruh kanvas" className="hv" style={{ height: 30, padding: '0 12px', border: '1px solid var(--panel-border)', borderRadius: 99, background: 'transparent', color: 'var(--text)', font: "500 12px 'Instrument Sans',sans-serif", cursor: 'pointer' }}>Lihat semua</button>
            <button onClick={this.exitPresent} title="Keluar (Esc)" className="hv" style={{ height: 30, padding: '0 12px', border: '1px solid var(--panel-border)', borderRadius: 99, background: 'transparent', color: 'var(--text)', font: "500 12px 'Instrument Sans',sans-serif", cursor: 'pointer' }}>Keluar</button>
          </div>
        )}

        {/* Indikator & kendali zoom kanvas */}
        {isEdit && (
          <div data-ui="1" style={{ position: 'fixed', right: 294, bottom: 14, zIndex: 30, display: 'flex', alignItems: 'center', gap: 1, background: 'var(--panel)', border: '1px solid var(--panel-border)', borderRadius: 99, padding: 4, boxShadow: 'var(--shadow-ui)' }}>
            <button onClick={() => this.zoomStep(1 / 1.25)} disabled={c.z <= 0.041} className="hv"
              style={{ width: 28, height: 28, border: 'none', borderRadius: '50%', background: 'transparent', color: 'var(--text)', cursor: c.z <= 0.041 ? 'default' : 'pointer', opacity: c.z <= 0.041 ? 0.4 : 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0 }}>
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M3 7 H11" /></svg>
            </button>
            <button onClick={this.resetZoom} title="Setel ulang ke 100%" className="hv"
              style={{ minWidth: 50, height: 28, border: 'none', borderRadius: 99, background: 'transparent', color: 'var(--ink)', font: "600 12.5px 'Instrument Sans',sans-serif", cursor: 'pointer', fontVariantNumeric: 'tabular-nums', padding: '0 4px' }}>
              {Math.round(c.z * 100)}%
            </button>
            <button onClick={() => this.zoomStep(1.25)} disabled={c.z >= 7.99} className="hv"
              style={{ width: 28, height: 28, border: 'none', borderRadius: '50%', background: 'transparent', color: 'var(--text)', cursor: c.z >= 7.99 ? 'default' : 'pointer', opacity: c.z >= 7.99 ? 0.4 : 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0 }}>
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M7 3 V11" /><path d="M3 7 H11" /></svg>
            </button>
          </div>
        )}

        {/* Indikator merekam */}
        {s.recOn && (
          <div style={{ position: 'fixed', left: '50%', top: 14, transform: 'translateX(-50%)', zIndex: 60, display: 'flex', alignItems: 'center', gap: 10, background: 'var(--overlay)', border: '1px solid rgba(229,72,60,0.55)', borderRadius: 99, padding: '6px 6px 6px 14px', boxShadow: 'var(--shadow-float)', backdropFilter: 'blur(8px)' }}>
            <div style={{ width: 10, height: 10, flex: 'none', borderRadius: '50%', background: '#E5483C', animation: 'recPulse 1.2s ease infinite' }} />
            <div style={{ font: "600 13px 'Instrument Sans',sans-serif", color: 'var(--ink)', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
              REC {Math.floor(s.recSec / 60)}:{String(s.recSec % 60).padStart(2, '0')}
            </div>
            <button onClick={this.stopRec} title="Berhenti merekam dan unduh video" className="hv-bright"
              style={{ height: 28, padding: '0 12px', border: 'none', borderRadius: 99, background: '#E5483C', color: '#FFFFFF', font: "700 12px 'Instrument Sans',sans-serif", cursor: 'pointer', whiteSpace: 'nowrap' }}>
              ■ Selesai &amp; unduh
            </button>
          </div>
        )}
        {!!s.recError && (
          <div style={{ position: 'fixed', left: '50%', top: 14, transform: 'translateX(-50%)', zIndex: 60, background: 'var(--overlay)', border: '1px solid rgba(229,72,60,0.55)', color: '#F0A493', padding: '9px 18px', borderRadius: 12, font: "500 13px 'Instrument Sans',sans-serif", boxShadow: 'var(--shadow-float)', backdropFilter: 'blur(8px)', maxWidth: '70vw', textAlign: 'center' }}>
            {s.recError}
          </div>
        )}

        {/* Tooltip */}
        {s.tip && (
          <div style={{ position: 'fixed', left: s.tip.left, top: s.tip.top, transform: s.tip.tf, background: '#081720', border: '1px solid rgba(255,255,255,0.16)', color: '#F2F6F7', padding: '6px 12px', borderRadius: 8, fontSize: 12.5, fontWeight: 500, whiteSpace: 'nowrap', zIndex: 80, pointerEvents: 'none', boxShadow: '0 8px 20px rgba(0,0,0,0.5)' }}>
            {s.tip.label}
          </div>
        )}

        <input type="file" accept="image/*,.svg,image/svg+xml" ref={(el) => { this.imgEl = el; }} onChange={this.onImgFile} style={{ display: 'none' }} />
        <input type="file" accept="application/json,.json" ref={(el) => { this.importEl = el; }} onChange={this.onImportFile} style={{ display: 'none' }} />
      </div>
    );
  }
}
