// Sonidos generados en el navegador: ni archivos de audio ni licencias.

export const ALARMAS = [["campana", "Campana"], ["marimba", "Marimba"], ["gong", "Gong"], ["despertador", "Despertador"], ["timbre", "Timbre de clase"], ["pajaros", "Pajaritos"], ["ninguno", "Sin sonido"]];
export const FONDOS = [["ninguno", "Silencio"], ["lluvia", "Lluvia"], ["olas", "Olas"], ["marron", "Ruido marrón"], ["fuego", "Chimenea"], ["reloj", "Tictac"]];

/** Una nota: frecuencia, inicio y duración en segundos, volumen, forma y frecuencia final. */
const nota = (ctx, sal, f, t, d, v, forma = "sine", fin = f) => {
  const o = ctx.createOscillator(), g = ctx.createGain(), a = ctx.currentTime + t;
  o.type = forma;
  o.frequency.setValueAtTime(f, a);
  if (fin !== f) o.frequency.exponentialRampToValueAtTime(fin, a + d);
  g.gain.setValueAtTime(0, a);
  g.gain.linearRampToValueAtTime(v, a + Math.min(.012, d / 4));
  g.gain.exponentialRampToValueAtTime(.0008, a + d);
  o.connect(g).connect(sal);
  o.start(a);
  o.stop(a + d + .02);
};

const TOCA = {
  campana: n => [0, 1.1, 2.2].forEach(t => [[1, .4], [2, .2], [2.76, .14], [5.4, .06]].forEach(([k, v]) => n(620 * k, t, 1.9 / Math.sqrt(k), v))),
  marimba: n => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => { n(f, i * .17, .55, .5); n(f * 4, i * .17, .12, .12); }),
  gong: n => [[1, .4], [1.48, .22], [2.09, .16], [2.71, .1], [3.6, .05]].forEach(([k, v]) => n(98 * k, 0, 4.2 / Math.sqrt(k), v, "sine", 96 * k)),
  despertador: n => [0, .7, 1.4].forEach(t => [0, .12, .24, .36].forEach(u => n(1950, t + u, .09, .3, "square"))),
  timbre: n => { for (let i = 0; i < 40; i++) { n(i % 2 ? 1180 : 1420, i * .045, .09, .32, "triangle"); n(2900, i * .045, .04, .08); } },
  pajaros: n => [[0, 2600, 3900], [.16, 3700, 2700], [.34, 2800, 4200], [.9, 3300, 2500], [1.05, 2500, 4000], [1.22, 3900, 3000], [1.7, 2700, 4300]].forEach(([t, a, b]) => n(a, t, .15, .4, "sine", b)),
};

/** Toca un aviso. Devuelve el volumen del aviso, para poder cortarlo. */
export const toca = (ctx, id, volumen) => {
  if (!TOCA[id]) return null;
  const sal = ctx.createGain();
  sal.gain.value = volumen;
  sal.connect(ctx.destination);
  TOCA[id]((...x) => nota(ctx, sal, ...x));
  return sal;
};

const azar = () => Math.random() * 2 - 1;

/** Llena `x` con unos segundos de sonido de fondo. */
const LLENA = {
  marron: x => { let b = 0; for (let i = 0; i < x.length; i++) { b = (b + .02 * azar()) / 1.02; x[i] = b * 3; } },
  lluvia: (x, r) => {
    let b = 0, s = 0;
    for (let i = 0; i < x.length; i++) { const w = azar(); b = (b + .02 * w) / 1.02; s += .35 * (w - s); x[i] = s * .22 + b * .9; }
    for (let k = 0; k < x.length / r * 45; k++) {
      const p = Math.random() * x.length | 0, f = 1500 + Math.random() * 3500, v = .04 + Math.random() * .12;
      for (let j = 0; j < r * .012; j++) x[(p + j) % x.length] += v * Math.sin(2 * Math.PI * f * j / r) * Math.exp(-j / (r * .003));
    }
  },
  olas: (x, r) => {
    let b = 0, s = 0;
    // Dos olas de distinta fuerza por vuelta: el ciclo encaja con el bucle.
    for (let i = 0; i < x.length; i++) {
      const w = azar(), c = i / x.length, u = Math.sin(Math.PI * ((c * 2) % 1)) ** 3 * (c < .5 ? 1 : .7);
      b = (b + .02 * w) / 1.02; s += .25 * (w - s);
      x[i] = b * (.7 + 1.7 * u) + s * .3 * u;
    }
  },
  fuego: (x, r) => {
    let b = 0;
    for (let i = 0; i < x.length; i++) { b = (b + .012 * azar()) / 1.012; x[i] = b * 2.6; }
    for (let k = 0; k < x.length / r * 7; k++) {
      const p = Math.random() * x.length | 0, v = .1 + Math.random() ** 3 * .5, d = r * (.001 + Math.random() * .005);
      for (let j = 0; j < d * 6; j++) x[(p + j) % x.length] += v * azar() * Math.exp(-j / d);
    }
  },
  reloj: (x, r) => {
    for (let s = 0; s < x.length / r; s++) for (let j = 0; j < r * .03; j++)
      x[Math.round(s * r) + j] += .5 * Math.exp(-j / (r * .004)) * Math.sin(2 * Math.PI * (s % 2 ? 1700 : 2300) * j / r);
  },
};
const SEGUNDOS = { olas: 20, reloj: 2 };

export const muestra = (id, r, seg = SEGUNDOS[id] ?? 12) => {
  // Se genera algo de más y se funde el final con el principio, para que el bucle no se note.
  const n = Math.round(r * seg), f = id === "reloj" ? 0 : Math.round(r * .5), x = new Float32Array(n + f);
  LLENA[id](x, r);
  for (let i = 0; i < f; i++) { const a = i / f; x[i] = x[i] * Math.sqrt(a) + x[n + i] * Math.sqrt(1 - a); }
  const y = x.subarray(0, n);
  for (let i = 0; i < n; i++) y[i] = Math.tanh(y[i]);
  return y;
};

/** Pone un fondo en bucle. Devuelve cómo cambiar su volumen y cómo pararlo. */
export const fondo = (ctx, id, volumen) => {
  const y = muestra(id, ctx.sampleRate), buf = ctx.createBuffer(1, y.length, ctx.sampleRate), src = ctx.createBufferSource(), g = ctx.createGain();
  buf.copyToChannel(y, 0);
  src.buffer = buf; src.loop = true;
  g.gain.setValueAtTime(0, ctx.currentTime);
  g.gain.linearRampToValueAtTime(volumen, ctx.currentTime + 1);
  src.connect(g).connect(ctx.destination);
  src.start();
  return {
    id,
    volumen: v => g.gain.setTargetAtTime(v, ctx.currentTime + 0, .1),
    para: () => { g.gain.cancelScheduledValues(ctx.currentTime); g.gain.setTargetAtTime(0, ctx.currentTime, .2); src.stop(ctx.currentTime + 1.2); },
  };
};
