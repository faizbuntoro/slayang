export type ObjType = 'text' | 'label' | 'rect' | 'ellipse' | 'image' | 'frame';

// Gaya animasi masuk objek saat presentasi
export type AnimKind = 'pop' | 'slideup';

export interface CanvasObj {
  id: string;
  type: ObjType;
  x: number;
  y: number;
  w: number;
  h: number;
  rot?: number;
  // text card
  title?: string;
  body?: string;
  // label
  text?: string;
  // image
  src?: string;
  // frame
  name?: string;
  // styling
  color?: string;
  fs?: number;
  font?: string;
  fontTitle?: string;
  fontBody?: string;
  // animasi masuk saat presentasi
  anim?: AnimKind;      // gaya animasi (kosong = tampil langsung)
  animStep?: string;    // id langkah tempat objek muncul
  animOrder?: number;   // urutan reveal dalam langkah
}

export interface Conn {
  id: string;
  from: string;
  to: string;
  label?: string;
}

export interface Step {
  id: string;
  name: string;
  cx?: number;
  cy?: number;
  z?: number;
  frameId?: string;
  notes?: string; // catatan presenter, ditampilkan di presenter view
}

export interface Camera {
  cx: number;
  cy: number;
  z: number;
}

export interface DocData {
  objects: CanvasObj[];
  connections: Conn[];
  steps: Step[];
  camera: Camera;
}

export type DocStatus = 'proses' | 'selesai';

export interface IndexEntry {
  id: string;
  name: string;
  status: DocStatus;
  createdAt: number;
  updatedAt?: number;
  objCount?: number;
  stepCount?: number;
}

export interface EditorSettings {
  showGrid?: boolean;
  connStyle?: 'lengkung' | 'lurus';
  speed?: number;
}
