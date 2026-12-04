// Transmisión en vivo con el backend (WebSocket /api/vivo, servidor Node del puerto 3001).
//  · Locutor: «Hablar al aire» abre el micrófono, lo pasa a 16 kHz mono y envía trozos de 100 ms al backend.
//  · Oyentes (/escuchar y el monitor de la cabina): reciben esa voz y la reproducen encima de la música,
//    que baja de volumen mientras el micrófono está abierto (como la consola de una radio).
//  · Pautas: cuando la cabina lanza una cuña, el backend avisa a todos y cada oyente la reproduce.
import { atenuar, escuchando, actual } from './emisora';
import { api } from './api';

type Pieza = string;
type Mensaje =
  | { t: 'estado'; mic: boolean; quien: string | null; stream?: boolean; pauta: { piezas: Pieza[]; nombre: string; inicio: number; dur: number } | null }
  | { t: 'mic'; on: boolean; quien: string | null; stream?: boolean }
  | { t: 'pauta'; piezas: Pieza[]; nombre: string; inicio: number; dur: number }
  | { t: 'saludo'; id: number; oyente: string; ciudad: string | null; canal: string; mensaje: string; cancion_id: number | null };

const TASA = 16000;
let ws: WebSocket | null = null, abierto = false, reintento = 0;
let micAlAire = false, quienHabla: string | null = null, hablandoYo = false;
/** true = la voz del locutor va DENTRO del stream de AzuraCast (Web DJ): no se reproduce aparte ni se baja la música */
let micEnStream = false;
const avisar = (detalle: Record<string, unknown>) => document.dispatchEvent(new CustomEvent('vivo', { detail: detalle }));

/* ---------- Conexión (se reconecta sola) ---------- */
function urlVivo() { return `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/vivo`; }
export function iniciarVivo() {
  if (ws || typeof WebSocket === 'undefined') return;
  const s = new WebSocket(urlVivo());
  s.binaryType = 'arraybuffer';
  ws = s;
  s.onopen = () => { abierto = true; reintento = 0; };
  s.onclose = () => {
    abierto = false; ws = null;
    if (micAlAire) { micAlAire = false; quienHabla = null; atenuarSegun(); avisar({ mic: false }); }
    setTimeout(iniciarVivo, Math.min(15000, 1000 * 2 ** reintento++));
  };
  s.onmessage = (e) => {
    if (e.data instanceof ArrayBuffer) { reproducirVoz(e.data); return; }
    const m = JSON.parse(e.data) as Mensaje;
    if (m.t === 'saludo') { document.dispatchEvent(new CustomEvent('saludo', { detail: m })); return; }
    if (m.t === 'estado' || m.t === 'mic') {
      micAlAire = m.t === 'estado' ? m.mic : m.on; quienHabla = m.quien; micEnStream = !!m.stream;
      if (!micAlAire) nextT = 0;
      atenuarSegun(); avisar({ mic: micAlAire, quien: quienHabla });
    }
    if (m.t === 'pauta' || (m.t === 'estado' && m.pauta)) {
      const p = m.t === 'pauta' ? m : m.pauta!;
      if (Date.now() - p.inicio < p.dur * 1000) sonarPauta(p.piezas, p.nombre);
    }
  };
}

/* ---------- Volumen de la música: baja con el micrófono y casi desaparece con una pauta ---------- */
let pautaSonando = false;
function atenuarSegun() { atenuar(pautaSonando ? 0.06 : micAlAire && !micEnStream && !hablandoYo ? 0.25 : micAlAire && !micEnStream ? 0.35 : 1); }

/* ---------- Oyente: reproduce la voz del locutor ---------- */
let ctxSalida: AudioContext | null = null, nextT = 0;
function salida() {
  ctxSalida ??= new AudioContext();
  if (ctxSalida.state === 'suspended') ctxSalida.resume().catch(() => {});
  return ctxSalida;
}
document.addEventListener('escuchando', (e) => { if ((e as CustomEvent).detail) salida(); }); // se crea con el toque del usuario
function reproducirVoz(buf: ArrayBuffer) {
  if (!escuchando() || hablandoYo || micEnStream) return; // el propio locutor no se escucha (evita el eco); con Web DJ la voz ya viene en el stream
  const ctx = salida(), pcm = new Int16Array(buf);
  const b = ctx.createBuffer(1, pcm.length, TASA), d = b.getChannelData(0);
  for (let i = 0; i < pcm.length; i++) d[i] = pcm[i] / 32768;
  const src = ctx.createBufferSource(); src.buffer = b; src.connect(ctx.destination);
  // pequeño colchón de 250 ms para que la voz no se entrecorte con la red
  if (nextT < ctx.currentTime + 0.05 || nextT > ctx.currentTime + 1.5) nextT = ctx.currentTime + 0.25;
  src.start(nextT); nextT += b.duration;
}

/* ---------- Pautas (cuñas, avisos, hora exacta) para todos los oyentes ---------- */
let colaPauta: HTMLAudioElement | null = null;
async function sonarPauta(piezas: Pieza[], nombre: string) {
  avisar({ pauta: nombre });
  if (!escuchando()) return;
  colaPauta?.pause();
  pautaSonando = true; atenuarSegun();
  for (const p of piezas) {
    const a = new Audio(`/audio/${p}`); colaPauta = a;
    const fin = new Promise<void>((r) => { a.onended = () => r(); a.onerror = () => r(); });
    try { await a.play(); await fin; } catch { break; }
    if (colaPauta !== a) return; // llegó otra pauta encima
  }
  colaPauta = null; pautaSonando = false; atenuarSegun(); avisar({ pauta: null });
}

/* ---------- Locutor: captura del micrófono ---------- */
const WORKLET = `
class Captura extends AudioWorkletProcessor {
  constructor() { super(); this.paso = sampleRate / ${TASA}; this.p = 0; this.prev = 0; this.buf = new Int16Array(1600); this.n = 0; this.e = 0; this.k = 0; }
  process(entradas) {
    const x = entradas[0] && entradas[0][0];
    if (!x) return true;
    let p = this.p;
    while (p < x.length - 1) {
      const i = Math.floor(p), f = p - i, a = i < 0 ? this.prev : x[i], b = x[i + 1];
      const v = Math.max(-1, Math.min(1, a + (b - a) * f));
      this.buf[this.n++] = v * 32767; this.e += v * v; this.k++;
      if (this.n === this.buf.length) {
        this.port.postMessage({ pcm: this.buf.buffer, nivel: Math.sqrt(this.e / this.k) }, [this.buf.buffer]);
        this.buf = new Int16Array(1600); this.n = 0; this.e = 0; this.k = 0;
      }
      p += this.paso;
    }
    this.p = p - x.length; this.prev = x[x.length - 1];
    return true;
  }
}
registerProcessor('captura', Captura);`;

let flujo: MediaStream | null = null, ctxMic: AudioContext | null = null;

/* ---------- Locutor → stream de AzuraCast (Web DJ, protocolo «webcast» de Liquidsoap) ----------
   Mientras el locutor habla, AzuraCast pone su voz al aire en lugar del AutoDJ (como en una radio real:
   se abre el micrófono y la música se detiene); al cerrarlo, vuelve la música. */
let webcast: WebSocket | null = null, grabador: MediaRecorder | null = null;
async function iniciarWebcast(m: MediaStream) {
  const dj = await api<{ url: string; usuario: string; clave: string }>('/api/azuracast/dj');
  const mime = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/webm'].find((x) => MediaRecorder.isTypeSupported(x));
  if (!mime) throw new Error('Este navegador no puede codificar audio para el stream');
  const s = new WebSocket(dj.url, 'webcast');
  s.binaryType = 'arraybuffer';
  await new Promise<void>((ok, mal) => {
    const t = setTimeout(() => mal(new Error('AzuraCast no respondió al Web DJ')), 6000);
    s.onopen = () => { clearTimeout(t); ok(); };
    s.onerror = () => { clearTimeout(t); mal(new Error('No se pudo conectar al Web DJ de AzuraCast')); };
  });
  s.send(JSON.stringify({ type: 'hello', data: { mime, user: dj.usuario, password: dj.clave } }));
  s.send(JSON.stringify({ type: 'metadata', data: { title: 'En vivo', artist: 'Radio EPIIS' } }));
  const g = new MediaRecorder(m, { mimeType: mime, audioBitsPerSecond: 128000 });
  g.ondataavailable = async (e) => { if (e.data.size && s.readyState === WebSocket.OPEN) s.send(await e.data.arrayBuffer()); };
  g.start(250);
  s.onclose = () => { if (hablandoYo && webcast === s) avisar({ error: 'Se cortó la transmisión al stream de AzuraCast' }); };
  webcast = s; grabador = g;
}
function cerrarWebcast() {
  try { grabador?.stop(); } catch { /* ya detenido */ }
  try { webcast?.close(); } catch { /* ya cerrado */ }
  grabador = null; webcast = null;
}
/** Abre el micrófono y empieza a transmitir. Lanza un Error con un mensaje claro si no se puede. */
export async function abrirMic() {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('Este navegador no permite usar el micrófono. Abre la cabina en Chrome o Edge (con https o en localhost).');
  if (!ws || !abierto) { iniciarVivo(); await new Promise((r) => setTimeout(r, 800)); }
  if (!ws || !abierto) throw new Error('No hay conexión con el servidor de transmisión. Revisa tu internet e inténtalo otra vez.');
  try {
    flujo = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
  } catch (e) {
    const n = (e as DOMException).name;
    throw new Error(n === 'NotAllowedError' ? 'Diste «Bloquear» al micrófono. Toca el candado de la barra de direcciones → Micrófono → Permitir, y vuelve a intentar.'
      : n === 'NotFoundError' ? 'No se encontró ningún micrófono conectado a esta computadora.' : 'No se pudo abrir el micrófono: lo está usando otro programa.');
  }
  ctxMic = new AudioContext();
  await ctxMic.audioWorklet.addModule(URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' })));
  const nodo = new AudioWorkletNode(ctxMic, 'captura');
  const mudo = ctxMic.createGain(); mudo.gain.value = 0;
  ctxMic.createMediaStreamSource(flujo).connect(nodo).connect(mudo).connect(ctxMic.destination);
  nodo.port.onmessage = (e) => {
    const { pcm, nivel } = e.data as { pcm: ArrayBuffer; nivel: number };
    if (!enStream && ws?.readyState === WebSocket.OPEN) ws.send(pcm); // con Web DJ la voz va por AzuraCast
    document.dispatchEvent(new CustomEvent('nivel-mic', { detail: nivel }));
  };
  hablandoYo = true;
  // Con AzuraCast al aire, la voz entra al stream (Web DJ); si no se puede, va por el WebSocket de la app como antes
  enStream = false;
  if (actual()?.motor === 'azuracast') { try { await iniciarWebcast(flujo); enStream = true; } catch (e) { console.warn('[Web DJ]', (e as Error).message); } }
  ws.send(JSON.stringify({ t: 'mic', on: true, stream: enStream }));
}
let enStream = false;
export function cerrarMic() {
  hablandoYo = false;
  cerrarWebcast(); enStream = false;
  flujo?.getTracks().forEach((t) => t.stop()); flujo = null;
  ctxMic?.close().catch(() => {}); ctxMic = null;
  if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ t: 'mic', on: false }));
  document.dispatchEvent(new CustomEvent('nivel-mic', { detail: 0 }));
}
export const estadoVivo = () => ({ micAlAire, quienHabla, hablandoYo });
