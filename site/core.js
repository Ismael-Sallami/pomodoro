// Cálculo de la sesión, sin nada del navegador. Una sesión alterna bloque y descanso:
// los tramos pares son concentración y los impares, descanso.

export const LIMITES = { foco: [1, 180], corto: [1, 60], largo: [1, 90], cada: [2, 8], bloques: [1, 16] };
export const INICIAL = { foco: 25, corto: 5, largo: 20, cada: 4, bloques: 4 };

export const RITMOS = [
  { id: "empezar", nombre: "Me cuesta empezar", foco: 15, corto: 3, largo: 15, cada: 4, por: "Quince minutos no asustan. Cuando arranques, alarga." },
  { id: "clasico", nombre: "Memorizar, test y repaso", foco: 25, corto: 5, largo: 20, cada: 4, por: "El pomodoro clásico. Va bien con tareas que se cortan sin perder el hilo." },
  { id: "leer", nombre: "Leer teoría densa", foco: 35, corto: 7, largo: 20, cada: 3, por: "Da para un apartado entero con sus apuntes." },
  { id: "problemas", nombre: "Problemas, programar o escribir", foco: 50, corto: 10, largo: 25, cada: 2, por: "Entrar en materia cuesta; con bloques cortos te cortas a mitad." },
  { id: "simulacro", nombre: "Simulacro de examen", foco: 90, corto: 20, largo: 30, cada: 2, por: "Sin parar, como en el examen. Cambia los 90 por lo que dure el tuyo." },
];

export const acota = (campo, v) => {
  const [a, b] = LIMITES[campo];
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(b, Math.max(a, n)) : INICIAL[campo];
};

export const limpia = c => Object.fromEntries(Object.keys(INICIAL).map(k => [k, acota(k, c?.[k] ?? INICIAL[k])]));

export const tipo = (i, c) => (i % 2 === 0 ? "foco" : ((i + 1) / 2) % c.cada === 0 ? "largo" : "corto");

export const minutos = (i, c) => c[tipo(i, c)];

/** Tramos de la sesión. Termina en un bloque, porque el último descanso no hace falta. */
export const tramos = (c, desde = 0) => {
  const total = Math.max(2 * c.bloques - 1, desde + 1);
  return Array.from({ length: total }, (_, i) => ({ i, tipo: tipo(i, c), min: minutos(i, c) }));
};

/** Cuántos bloques caben en `disponible` minutos si estoy en el tramo `i` y me quedan `queda` minutos de él. */
export const caben = (c, disponible, i = 0, queda = minutos(i, c)) => {
  let t = queda, j = i, bloques = Math.floor(i / 2) + 1;
  if (t > disponible) return i % 2 === 0 ? bloques - 1 : bloques;
  const tope = LIMITES.bloques[1];
  for (;;) {
    let extra = 0, k = j;
    do extra += minutos(++k, c); while (tipo(k, c) !== "foco");
    if (t + extra > disponible || bloques >= tope) return Math.min(bloques, tope);
    t += extra; j = k; bloques++;
  }
};

/** Minutos que faltan para acabar la sesión de `c.bloques` bloques. */
export const falta = (c, i = 0, queda = minutos(i, c)) => queda + tramos(c, i).slice(i + 1).reduce((s, x) => s + x.min, 0);

export const reloj = ms => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0");
};

export const duracion = min => {
  const h = Math.floor(min / 60), m = Math.round(min % 60);
  return h ? h + " h" + (m ? " " + m + " min" : "") : m + " min";
};

/** Tras un bloque: «largo» lo acorta 5 minutos y «corto» lo alarga 5. */
export const ajusta = (foco, opinion) =>
  opinion === "largo" ? Math.max(10, foco - 5) : opinion === "corto" ? Math.min(90, foco + 5) : foco;
