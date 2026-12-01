// Órdenes por voz en TODA la aplicación (Act. 16 llevada a todos los módulos).
// Dos caminos para lo mismo: decir la orden o escribirla. Si la voz falla (sin permiso, sin
// micrófono, ruido o navegador sin reconocimiento) la ventana pasa sola al teclado y conserva lo dicho.
// Cada orden entendida responde por dos sentidos a la vez (aviso visual + sonido/vibración).
import { sonar } from './sonidos';
import { hablar } from './retro';

type Deps = {
  toast: (t: string, d?: string, tono?: string) => void;
  alternarMic: () => void;
  estadoMic: () => string;
};

const sinTildes = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[¿?¡!.,;:]/g, ' ').replace(/\s+/g, ' ').trim();
const visible = (el: Element | null): el is HTMLElement => !!el && (el as HTMLElement).offsetParent !== null;
const clic = (sel: string) => { const b = [...document.querySelectorAll<HTMLElement>(sel)].find(visible) ?? document.querySelector<HTMLElement>(sel); b?.click(); return !!b; };

const MODULOS: [RegExp, string, string][] = [
  [/\b(cabina|inicio|al aire)\b/, '/', 'Cabina'],
  [/\b(musica|biblioteca|canciones|listas)\b/, '/musica', 'Música'],
  [/\b(parrilla|programacion|horario|calendario)\b/, '/parrilla', 'Parrilla'],
  [/\b(sonido|ecualizador|audio)\b/, '/sonido', 'Sonido'],
  [/\b(oyentes|estadisticas|audiencia)\b/, '/oyentes', 'Oyentes'],
  [/\b(pedido|pedidos|dedicatoria|saludo)\b/, '/pedido', 'Pedidos'],
  [/\b(estados|firmas)\b/, '/estados', 'Estados del sistema'],
];

export { EJEMPLOS } from '../data/atajos';

export function iniciarOrdenes({ toast, alternarMic, estadoMic }: Deps) {
  const dlg = document.getElementById('d-voz') as HTMLDialogElement | null;
  if (!dlg) return;
  const estado = dlg.querySelector<HTMLElement>('#voz-estado')!;
  const oido = dlg.querySelector<HTMLElement>('#voz-oido')!;
  const campo = dlg.querySelector<HTMLInputElement>('#voz-texto')!;
  const bMic = dlg.querySelector<HTMLButtonElement>('#voz-mic')!;
  const duda = dlg.querySelector<HTMLElement>('#voz-duda')!;

  const SR: any = (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition;
  let rec: any = null, escuchando = false;

  const decir = (texto: string, tono: 'normal' | 'error' | 'ok' = 'normal') => {
    estado.textContent = texto;
    estado.dataset.tono = tono;
  };
  const aTeclado = (motivo: string) => {
    // Degradación grácil: no se pierde lo dicho; el teclado toma el control con el texto ya puesto
    pararEscucha();
    bMic.disabled = !SR;
    decir(`${motivo} Escribe la orden y pulsa Enter.`, 'error');
    sonar('aviso');
    hablar(motivo, true);
    campo.focus();
  };

  function ejecutar(texto: string) {
    const n = sinTildes(texto);
    duda.hidden = true;
    if (!n) return;
    const hecho = (titulo: string, detalle = '') => { dlg!.close(); toast(titulo, detalle || `Orden: «${texto}»`); };

    if (/\b(ayuda|que puedo decir|comandos|ordenes)\b/.test(n)) { decir('Estas son las órdenes que entiendo (abajo).', 'ok'); sonar('abrir'); return; }
    if (/\batajos\b/.test(n)) { dlg!.close(); (document.getElementById('atajos') as HTMLDialogElement | null)?.showModal(); return; }

    if (/\b(siguiente|pasa|cambia)\b.*\b(cancion|tema)\b|^siguiente$/.test(n)) {
      if (location.pathname !== '/') { hecho('Te llevo a la cabina', 'Ahí está «Siguiente canción»'); location.href = '/'; return; }
      dlg!.close(); clic('.b-siguiente'); return;
    }
    if (/\b(cerrar|apagar|callar)\b.*\bmicrofono\b/.test(n)) {
      if (estadoMic() === 'abierto') { dlg!.close(); alternarMic(); } else hecho('El micrófono ya estaba cerrado');
      return;
    }
    if (/\b(abrir|abre|activar|prender)\b.*\bmicrofono\b|\bhablar al aire\b/.test(n)) {
      if (estadoMic() !== 'abierto') { dlg!.close(); alternarMic(); } else hecho('El micrófono ya está abierto');
      return;
    }
    const niv = n.match(/\b(basico|intermedio|avanzado)\b/);
    if (niv && (/\b(nivel|modo)\b/.test(n) || n.split(' ').length <= 2)) { dlg!.close(); clic(`[data-nivel-op="${niv[1]}"]`); return; }
    if (/\bcontraste\b/.test(n)) { dlg!.close(); clic('#btn-contraste'); return; }
    const tema = n.match(/\bmodo (claro|oscuro)\b/);
    if (tema) {
      const claro = document.documentElement.dataset.tema === 'claro';
      if ((tema[1] === 'claro') !== claro) { dlg!.close(); clic('#btn-tema'); } else hecho(`Ya estás en modo ${tema[1]}`);
      return;
    }
    if (/\b(silencio|silenciar|sin sonido|quitar sonido)\b/.test(n)) { dlg!.close(); clic('#sw-sonido[aria-checked="true"]') || toast('Los sonidos ya estaban silenciados'); return; }
    if (/\b(activar|poner|con) sonido\b/.test(n)) { dlg!.close(); clic('#sw-sonido[aria-checked="false"]') || toast('Los sonidos ya estaban activados'); return; }
    if (/\b(dejar de leer|no leas|sin voz|callate)\b/.test(n)) { dlg!.close(); clic('#sw-voz[aria-checked="true"]') || toast('La lectura por voz ya estaba apagada'); return; }
    if (/\b(leer|lee|lectura)\b/.test(n)) { dlg!.close(); clic('#sw-voz[aria-checked="false"]') || toast('La lectura por voz ya estaba activada'); return; }
    if (/\b(quechua|runasimi|runa simi)\b/.test(n)) { dlg!.close(); clic('[data-idioma-op="qu"]'); return; }
    if (/\b(espanol|castellano)\b/.test(n)) { dlg!.close(); clic('[data-idioma-op="es"]'); return; }

    const mod = MODULOS.find(([re]) => re.test(n));
    if (mod) {
      if (location.pathname === mod[1]) { hecho(`Ya estás en ${mod[2]}`); return; }
      dlg!.close();
      document.getElementById('barra-carga')?.setAttribute('data-estado', 'yendo');
      sonar('ok');
      location.href = mod[1];
      return;
    }
    // No se entendió: aviso (no error) y la ventana sigue abierta con lo dicho para corregirlo
    campo.value = texto;
    decir(`No entendí «${texto}». Prueba con una de las órdenes de abajo o corrígela aquí.`, 'error');
    sonar('aviso');
    hablar(`No entendí ${texto}`, true);
    campo.select();
  }

  function pararEscucha() {
    escuchando = false;
    bMic.setAttribute('aria-pressed', 'false');
    bMic.classList.remove('escuchando');
    try { rec?.abort(); } catch {}
  }

  function escuchar() {
    if (!SR) return aTeclado('Este navegador no reconoce la voz.');
    if (escuchando) { pararEscucha(); decir('Escucha detenida. Puedes escribir la orden.'); return; }
    try {
      rec = new SR();
      rec.lang = 'es-PE';
      rec.interimResults = true;
      rec.maxAlternatives = 1;
    } catch { return aTeclado('No se pudo iniciar el reconocimiento de voz.'); }
    let final = '';
    rec.onresult = (ev: any) => {
      let parcial = '';
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const r = ev.results[i];
        if (r.isFinal) {
          final = r[0].transcript.trim();
          campo.value = final;
          // Confianza baja: se pide confirmar en un paso en lugar de ejecutar algo equivocado
          if (r[0].confidence && r[0].confidence < 0.55) {
            duda.hidden = false;
            duda.querySelector('b')!.textContent = final;
            decir('No estoy seguro de haber oído bien.', 'error');
            sonar('aviso');
          } else ejecutar(final);
        } else parcial += r[0].transcript;
      }
      oido.textContent = parcial || final;
    };
    rec.onerror = (ev: any) => {
      const m: Record<string, string> = {
        'not-allowed': 'No hay permiso para usar el micrófono.',
        'service-not-allowed': 'El navegador no permite el reconocimiento de voz.',
        'audio-capture': 'No se encontró un micrófono.',
        network: 'El reconocimiento de voz necesita internet.',
        'no-speech': 'No te escuché.',
      };
      if (ev.error === 'aborted') return;
      if (ev.error === 'no-speech') { pararEscucha(); decir('No te escuché. Pulsa el micrófono y habla, o escribe la orden.'); sonar('aviso'); return; }
      sonar('fallo');
      aTeclado(m[ev.error] ?? 'La voz falló.');
    };
    rec.onend = () => { if (escuchando) pararEscucha(); };
    try {
      rec.start();
      escuchando = true;
      bMic.setAttribute('aria-pressed', 'true');
      bMic.classList.add('escuchando');
      oido.textContent = '';
      decir('Te escucho… di la orden.', 'ok');
      sonar('abrir');
    } catch { aTeclado('No se pudo iniciar el reconocimiento de voz.'); }
  }

  const abrirVentana = (conVoz = true) => {
    const dd = document.getElementById('dd-sonido');
    if (dd && !dd.classList.contains('hidden')) document.getElementById('btn-sonido')?.click(); // cierra el panel de sonido
    if (!dlg.open) dlg.showModal();
    duda.hidden = true;
    campo.value = '';
    oido.textContent = '';
    bMic.disabled = !SR;
    if (!SR) aTeclado('Este navegador no reconoce la voz.');
    else if (conVoz) escuchar();
    else { decir('Pulsa el micrófono o escribe la orden.'); campo.focus(); }
  };

  bMic.addEventListener('click', escuchar);
  dlg.querySelector('#voz-form')!.addEventListener('submit', (e) => { e.preventDefault(); pararEscucha(); ejecutar(campo.value); });
  dlg.querySelector('#voz-si')!.addEventListener('click', () => ejecutar(campo.value));
  dlg.querySelector('#voz-no')!.addEventListener('click', () => { duda.hidden = true; campo.select(); decir('Corrige la orden y pulsa Enter, o vuelve a hablar.'); });
  dlg.addEventListener('close', pararEscucha);
  document.querySelectorAll('[data-abrir-voz]').forEach((b) => b.addEventListener('click', () => abrirVentana(true)));
  // Alt + V abre la ventana desde cualquier pantalla (también mientras se escribe)
  document.addEventListener('keydown', (e) => {
    if (e.altKey && !e.ctrlKey && !e.metaKey && e.code === 'KeyV') { e.preventDefault(); dlg.open ? dlg.close() : abrirVentana(true); }
  });
}
