"""Genera las pistas de audio propias de Radio Sol Andino (sin derechos de terceros).

Cada pista se sintetiza nota por nota: quena (melodía), charango o guitarra (acordes rasgueados),
bajo y percusión, con el ritmo de su género (huayno 2/4, vals criollo 3/4, cumbia 4/4, andina instrumental).
Uso:  python database/generar_audios.py   → public/audio/*.mp3 + database/audios.json
Requiere numpy, scipy y ffmpeg.
"""
import json, os, subprocess, sys
import numpy as np
from scipy.signal import fftconvolve, butter, lfilter

SR = 22050
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SALIDA = os.path.join(RAIZ, 'public', 'audio')
os.makedirs(SALIDA, exist_ok=True)

def hz(midi): return 440.0 * 2 ** ((midi - 69) / 12)

def env(n, a=0.01, r=0.3):
    t = np.arange(n) / SR
    e = np.minimum(1, t / max(a, 1e-4)) * np.exp(-t / max(r, 1e-3))
    return e

def quena(f, dur, rng):
    n = int(dur * SR); t = np.arange(n) / SR
    vib = 1 + 0.006 * np.sin(2 * np.pi * 5.2 * t) * np.minimum(1, t / 0.25)
    ph = 2 * np.pi * np.cumsum(f * vib) / SR
    s = np.sin(ph) + 0.28 * np.sin(2 * ph) + 0.08 * np.sin(3 * ph)
    soplo = lfilter(*butter(2, [min(f * 1.5, SR / 2 - 100) / (SR / 2), min(f * 3, SR / 2 - 50) / (SR / 2)], 'band'), rng.standard_normal(n)) * 0.12
    a = np.minimum(1, t / 0.045); r = np.minimum(1, (dur - t) / 0.06).clip(0, 1)
    return (s + soplo) * a * r * 0.9

def pulsada(f, dur, brillo=1.0, decae=0.9):
    n = int(dur * SR); t = np.arange(n) / SR
    s = sum((brillo ** (k - 1)) / k * np.sin(2 * np.pi * f * k * t) * np.exp(-t * (1.2 + k * 0.9) / decae) for k in range(1, 9))
    return s * np.minimum(1, t / 0.003)

def bajo(f, dur):
    n = int(dur * SR); t = np.arange(n) / SR
    s = np.sin(2 * np.pi * f * t) + 0.3 * np.sin(4 * np.pi * f * t)
    return s * env(n, 0.006, dur * 0.7) * 0.9

def bombo(dur=0.35):
    n = int(dur * SR); t = np.arange(n) / SR
    f = 55 + 70 * np.exp(-t * 30)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 9)

def ruido(dur, lo, hi, dec, rng):
    n = int(dur * SR); t = np.arange(n) / SR
    b = lfilter(*butter(2, [lo / (SR / 2), min(hi, SR / 2 - 100) / (SR / 2)], 'band'), rng.standard_normal(n))
    return b * np.exp(-t * dec)

def poner(pista, s, t0, g=1.0):
    i = int(t0 * SR)
    if i >= len(pista): return
    s = s[: len(pista) - i]
    pista[i:i + len(s)] += s * g

def reverb(x, rng, seg=1.6, mezcla=0.22):
    n = int(seg * SR); t = np.arange(n) / SR
    ir = rng.standard_normal(n) * np.exp(-t * 4.2); ir[0] = 0
    ir = lfilter(*butter(1, 5000 / (SR / 2)), ir)
    w = fftconvolve(x, ir)[: len(x)]
    w /= np.max(np.abs(w)) + 1e-9
    return x + mezcla * w * np.max(np.abs(x))

# Escalas (semitonos sobre la tónica) y progresiones de cada género
MENOR_PENT = [0, 3, 5, 7, 10]
MAYOR = [0, 2, 4, 5, 7, 9, 11]
MENOR = [0, 2, 3, 5, 7, 8, 10]
GEN = {
    'Huayno':   dict(compas=2, sub=4, escala=MENOR_PENT, modo='m', bpm=(108, 126), prog=[[0, 'm'], [3, 'M'], [10, 'M'], [0, 'm']]),
    'Criolla':  dict(compas=3, sub=2, escala=MAYOR, modo='M', bpm=(132, 150), prog=[[0, 'M'], [7, 'M'], [7, 'M'], [0, 'M'], [5, 'M'], [0, 'M'], [7, 'M'], [0, 'M']]),
    'Cumbia':   dict(compas=4, sub=2, escala=MENOR, modo='m', bpm=(92, 102), prog=[[0, 'm'], [5, 'm'], [10, 'M'], [3, 'M']]),
    'Andina':   dict(compas=2, sub=4, escala=MENOR_PENT, modo='m', bpm=(80, 96), prog=[[0, 'm'], [10, 'M'], [3, 'M'], [7, 'm']]),
}

def acorde(raiz, tipo): return [raiz, raiz + (3 if tipo == 'm' else 4), raiz + 7]

def frase(rng, escala, compases, sub, compas):
    """Melodía por grados con saltos cortos, ritmos del género y cierre en la tónica."""
    notas, grado, pasos = [], 0, compases * compas * sub
    t = 0
    while t < pasos:
        largo = rng.choice([1, 1, 2, 2, 3, 4]) if sub == 4 else rng.choice([1, 1, 2, 2, 3])
        largo = min(largo, pasos - t)
        grado = int(np.clip(grado + rng.choice([-2, -1, -1, 0, 1, 1, 2]), -3, len(escala) + 3))
        notas.append((t, largo, grado))
        t += largo
    notas[-1] = (notas[-1][0], notas[-1][1], 0)
    return notas

def grado_a_midi(g, escala, tonica):
    o, k = divmod(g, len(escala))
    return tonica + 12 * o + escala[k]

def pista(genero, semilla, minutos):
    rng = np.random.default_rng(semilla)
    G = GEN[genero]
    bpm = int(rng.integers(*G['bpm']))
    negra = 60 / bpm
    paso = negra / G['sub'] if G['compas'] != 3 else negra / 2
    compas = G['compas']
    tonica = int(rng.choice([69, 71, 72, 74, 76])) if genero != 'Criolla' else int(rng.choice([67, 69, 70, 72]))
    prog = G['prog']
    dur_ciclo = len(prog) * compas * negra
    ciclos = max(4, int(round(minutos * 60 / dur_ciclo)))
    total = ciclos * dur_ciclo + 2.5
    mel = np.zeros(int(total * SR)); acom = np.zeros_like(mel); perc = np.zeros_like(mel); bj = np.zeros_like(mel)
    A = frase(rng, G['escala'], len(prog), G['sub'] if compas != 3 else 2, compas)
    B = frase(rng, G['escala'], len(prog), G['sub'] if compas != 3 else 2, compas)
    forma = ['I', 'A', 'A', 'B', 'A'] + ['A', 'B', 'A', 'B'] * 4
    inst_mel = 'quena' if genero in ('Huayno', 'Andina') else ('guitarra' if genero == 'Criolla' else 'teclado')
    for c in range(ciclos):
        t0 = c * dur_ciclo
        parte = forma[c] if c < len(forma) else 'A'
        if c == ciclos - 1: parte = 'A'
        # Acompañamiento por compás
        for k, (gr, tipo) in enumerate(prog):
            tc = t0 + k * compas * negra
            notas = [tonica - 24 + 12 + x for x in acorde(gr, tipo)]
            if genero == 'Criolla':  # vals: bajo – acorde – acorde
                poner(bj, bajo(hz(tonica - 24 + gr), negra * 0.9), tc, 0.55)
                for b in (1, 2):
                    for j, m in enumerate(notas): poner(acom, pulsada(hz(m + 12), negra * 0.8, 0.55, 0.5), tc + b * negra + j * 0.012, 0.22)
            elif genero == 'Cumbia':
                for b in range(4):
                    poner(bj, bajo(hz(tonica - 24 + gr + (7 if b % 2 else 0)), negra * 0.7), tc + b * negra, 0.5)
                    for j, m in enumerate(notas): poner(acom, pulsada(hz(m + 12), negra * 0.35, 0.6, 0.25), tc + b * negra + negra / 2 + j * 0.008, 0.2)
                    poner(perc, ruido(0.09, 2500, 7000, 40, rng), tc + b * negra, 0.10)                      # güiro
                    poner(perc, ruido(0.09, 2500, 7000, 40, rng), tc + b * negra + negra * 0.5, 0.07)
                    poner(perc, ruido(0.06, 2500, 7000, 50, rng), tc + b * negra + negra * 0.75, 0.06)
                    if b in (1, 3): poner(perc, ruido(0.15, 180, 900, 18, rng), tc + b * negra, 0.35)       # timbal
            else:  # huayno / andina: charango rasgueado en corchea con puntillo + semicorchea, bombo en el pulso
                for b in range(compas):
                    tb = tc + b * negra
                    for off, g in ((0, 1.0), (0.75, 0.7)):
                        for j, m in enumerate(notas + [notas[0] + 12]):
                            poner(acom, pulsada(hz(m + 12), negra * 0.5, 0.75, 0.35), tb + off * negra + j * 0.011, 0.16 * g)
                    poner(bj, bajo(hz(tonica - 24 + gr), negra * 0.85), tb, 0.3)
                    if parte != 'I': poner(perc, bombo(), tb, 0.34 if b == 0 else 0.24)
                    if genero == 'Huayno' and parte != 'I': poner(perc, ruido(0.05, 3000, 8000, 60, rng), tb + negra * 0.5, 0.05)
        # Melodía (la introducción deja solo el acompañamiento)
        if parte == 'I': continue
        F = A if parte == 'A' else B
        for (ts, largo, g) in F:
            m = grado_a_midi(g, G['escala'], tonica)
            d = largo * paso * 0.96
            tn = t0 + ts * paso
            if inst_mel == 'quena': s = quena(hz(m), d, rng)
            elif inst_mel == 'guitarra': s = pulsada(hz(m), d + 0.25, 0.7, 0.9)
            else: s = pulsada(hz(m), d, 0.85, 0.6) * 0.8 + quena(hz(m), d, rng) * 0.25
            poner(mel, s, tn, 0.32)
    mezcla = mel * 1.0 + acom * 0.9 + bj * 0.8 + perc * 0.8
    mezcla = reverb(mezcla, rng)
    n_fin = int(2.0 * SR)
    mezcla[-n_fin:] *= np.linspace(1, 0, n_fin)
    mezcla[: int(0.05 * SR)] *= np.linspace(0, 1, int(0.05 * SR))
    rms = np.sqrt(np.mean(mezcla ** 2)) + 1e-9
    mezcla *= 10 ** (-15 / 20) / rms                       # ≈ −15 dBFS RMS (cerca del objetivo −16 LUFS)
    pico = np.max(np.abs(mezcla))
    if pico > 0.98: mezcla *= 0.98 / pico
    lufs = round(20 * np.log10(np.sqrt(np.mean(mezcla ** 2)) + 1e-9) - 0.7, 1)
    return mezcla.astype(np.float32), bpm, lufs

def jingle(semilla, dur=10):
    rng = np.random.default_rng(semilla)
    x = np.zeros(int(dur * SR)); ton = 72
    for i, g in enumerate([0, 4, 7, 12, 7, 12, 16]):
        poner(x, pulsada(hz(ton + g), 1.2, 0.8, 0.8), 0.25 + i * 0.32, 0.5)
        poner(x, quena(hz(ton + g + 12), 0.3, rng), 0.25 + i * 0.32, 0.2)
    poner(x, pulsada(hz(ton), 3.5, 0.6, 2) + pulsada(hz(ton + 4), 3.5, 0.6, 2) + pulsada(hz(ton + 7), 3.5, 0.6, 2), 2.6, 0.35)
    x = reverb(x, rng, 2.0, 0.3); x *= 10 ** (-15 / 20) / (np.sqrt(np.mean(x ** 2)) + 1e-9)
    x *= min(1, 0.98 / np.max(np.abs(x)))
    return x.astype(np.float32), 0, round(20 * np.log10(np.sqrt(np.mean(x ** 2))) - 0.7, 1)

def guardar(nombre, x):
    ruta = os.path.join(SALIDA, nombre)
    p = subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-',
                        '-ac', '2', '-c:a', 'libmp3lame', '-b:a', '64k', ruta], input=x.tobytes())
    if p.returncode: sys.exit('ffmpeg falló con ' + nombre)

if __name__ == '__main__':
    plan = [('Huayno', 14), ('Criolla', 9), ('Cumbia', 9), ('Andina', 6)]
    meta, n = [], 0
    for genero, cuantas in plan:
        for k in range(cuantas):
            n += 1
            minutos = 1.6 + (k % 4) * 0.25
            x, bpm, lufs = pista(genero, 1000 + n, minutos)
            nombre = f'{genero.lower()}_{k + 1:02d}.mp3'
            guardar(nombre, x)
            meta.append(dict(archivo=nombre, genero=genero, duracion_s=int(len(x) / SR), bpm=bpm, lufs=lufs))
            print(nombre, meta[-1]['duracion_s'], 's', bpm, 'bpm', lufs, 'LUFS', flush=True)
    for k in range(3):
        x, bpm, lufs = jingle(5000 + k)
        nombre = f'jingle_{k + 1:02d}.mp3'
        guardar(nombre, x)
        meta.append(dict(archivo=nombre, genero='Jingles', duracion_s=int(len(x) / SR), bpm=0, lufs=lufs))
    json.dump(meta, open(os.path.join(RAIZ, 'database', 'audios.json'), 'w'), ensure_ascii=False, indent=1)
    print('Listo:', len(meta), 'pistas')
