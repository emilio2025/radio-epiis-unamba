// Registro de emisión (Cabina, nivel avanzado): lo que salió al aire, leído de MySQL (tabla emisiones).
// Las canciones las anota el AutoDJ del servidor; pautas, pasos y silencios los anota la cabina al operar.
// El micrófono se muestra solo en esta sesión (no sale de la cabina). Exporta el CSV oficial del día.
import { $, toast, estadoMic } from './comun';
import { api } from './api';
import { alCambiar } from './emisora';

type Tipo = 'Canción' | 'Micrófono' | 'Pauta' | 'Control';
type Ev = { hora: string; tipo: Tipo; detalle: string; quien: string };
const TONO: Record<Tipo, string> = { Canción: 'mint', Micrófono: 'coral', Pauta: 'amber', Control: 'aqua' };
const DE_BD: Record<string, Tipo> = { cancion: 'Canción', pauta: 'Pauta', paso: 'Control', silencio: 'Control' };
const lista = $('#registro');
const filtro = $<HTMLSelectElement>('#reg-filtro');
const hoyPe = () => new Date(Date.now() - 5 * 3600e3).toISOString().slice(0, 10);

if (lista && filtro) {
  let delServidor: Ev[] = [];
  const locales: Ev[] = [];
  const pintar = () => {
    const f = filtro.value;
    const eventos = [...delServidor, ...locales].sort((a, b) => (a.hora < b.hora ? 1 : -1)).filter((e) => !f || e.tipo === f);
    lista.innerHTML = '';
    eventos.slice(0, 60).forEach((e) => {
      const li = document.createElement('li');
      li.className = 'flex items-center gap-3 py-2';
      li.dataset.tipo = e.tipo;
      li.innerHTML = '<span class="font-mono text-xs text-mint tabular-nums"></span><span class="min-w-0 flex-1"><b class="block truncate text-[13px] font-semibold text-hi" data-no-traducir></b><span class="block truncate text-[11.5px] text-muted"></span></span><span class="pill"></span>';
      li.children[0].textContent = e.hora.slice(11, 19);
      li.querySelector('b')!.textContent = e.detalle;
      li.querySelector('span span')!.textContent = e.quien;
      const p = li.querySelector('.pill')!;
      p.textContent = e.tipo;
      p.className = `pill c-${TONO[e.tipo]}`;
      lista.append(li);
    });
    if (!lista.children.length) lista.innerHTML = '<li class="py-3 text-xs text-muted">Nada de este tipo todavía.</li>';
  };
  const cargar = async () => {
    if (!delServidor.length) lista.innerHTML = Array.from({ length: 4 }, () => '<li class="esqueleto-fila"><span class="esqueleto-t w-16"></span><span class="esqueleto-t flex-1"></span><span class="esqueleto-t w-14"></span></li>').join('');
    try {
      const r = await api<{ items: any[] }>(`/api/emisiones?por=40&desde=${hoyPe()}&hasta=${hoyPe()}`);
      delServidor = r.items.map((e) => ({
        hora: e.hora, tipo: DE_BD[e.tipo] ?? 'Control',
        detalle: e.tipo === 'cancion' ? `${e.titulo} · ${e.artista}` : e.tipo === 'pauta' ? `Pauta: ${e.titulo}` : e.tipo === 'silencio' ? `Silencio al aire (${e.duracion_s} s)` : `Paso de programa${e.titulo ? `: ${e.titulo}` : ''}`,
        quien: e.operador ?? 'AutoDJ',
      }));
    } catch (e: any) { if (!delServidor.length) lista.innerHTML = `<li class="py-3 text-xs text-muted">${e.message}. ${e.detalle ?? ''}</li>`; return; }
    pintar();
  };
  filtro.addEventListener('change', pintar);
  document.addEventListener('formato', pintar);
  document.addEventListener('registro-cambio', () => setTimeout(cargar, 300));
  document.addEventListener('sincronizado', cargar);
  // Cada canción nueva del AutoDJ ya está en la base: se recarga cuando cambia la pista
  alCambiar((_, cambio) => { if (cambio) setTimeout(cargar, 400); });
  document.addEventListener('click', (ev) => {
    const b = (ev.target as HTMLElement).closest('#btn-paso-ok, #btn-terminar-ok, #btn-reanudar, .b-siguiente');
    if (b) setTimeout(cargar, 1500);
  });

  // Micrófono (solo en esta sesión): abre y cierra con la duración al aire
  let abierto = 0;
  const yo = (window as any).CABINA?.usuario ?? 'Cabina';
  const ahoraPe = () => new Date(Date.now() - 5 * 3600e3).toISOString().slice(0, 19).replace('T', ' ');
  document.addEventListener('mic', () => {
    const e = estadoMic();
    if (e === 'abierto' && !abierto) { abierto = Date.now(); locales.push({ hora: ahoraPe(), tipo: 'Micrófono', detalle: 'Micrófono abierto', quien: yo }); pintar(); }
    if (e === 'cerrado' && abierto) {
      const s = Math.round((Date.now() - abierto) / 1000); abierto = 0;
      locales.push({ hora: ahoraPe(), tipo: 'Micrófono', detalle: `Micrófono cerrado · ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} al aire`, quien: yo }); pintar();
    }
  });

  // Exportar: el CSV lo genera el servidor con todo el día (no solo lo que se ve en pantalla)
  $('#reg-exportar')!.addEventListener('click', () => {
    const a = document.createElement('a');
    a.href = `/api/emisiones?formato=csv&desde=${hoyPe()}&hasta=${hoyPe()}`;
    a.download = `registro-emision-${hoyPe()}.csv`;
    document.body.append(a); a.click(); a.remove();
    toast('Registro del día exportado', 'Archivo CSV con hora, tipo, título, programa y operador', 'mint');
  });
  cargar();
}
