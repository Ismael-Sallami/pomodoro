import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { INICIAL, RITMOS, LIMITES, acota, limpia, tipo, tramos, caben, falta, reloj, duracion, ajusta } from "../site/core.js";

import { ALARMAS, FONDOS, muestra } from "../site/sounds.js";

const total = c => tramos(c).reduce((s, x) => s + x.min, 0);

test("la sesión clásica alterna y acaba en un bloque", () => {
  assert.deepEqual(tramos(INICIAL).map(x => x.min), [25, 5, 25, 5, 25, 5, 25]);
});
test("el descanso largo llega cuando toca", () => {
  const c = { ...INICIAL, cada: 2, bloques: 5 };
  assert.deepEqual(tramos(c).map(x => x.tipo), ["foco", "corto", "foco", "largo", "foco", "corto", "foco", "largo", "foco"]);
});
test("los bloques que caben son los máximos posibles", () => {
  for (const r of RITMOS) for (let m = r.foco; m <= 600; m += 7) {
    const n = caben(r, m);
    assert.ok(total({ ...r, bloques: n }) <= m, r.id + " " + m);
    if (n < LIMITES.bloques[1]) assert.ok(total({ ...r, bloques: n + 1 }) > m, r.id + " " + m);
  }
  assert.equal(caben(INICIAL, 24), 0);
});
test("a mitad de sesión cuenta lo ya hecho", () => {
  assert.equal(caben(INICIAL, 10, 2, 10), 2);
  assert.equal(caben(INICIAL, 30, 1, 5), 2);
  assert.equal(caben(INICIAL, 20, 1, 5), 1);
  for (let i = 0; i < 8; i++) for (let m = 60; m < 300; m += 11) {
    const n = caben(INICIAL, m, i);
    assert.ok(falta({ ...INICIAL, bloques: n }, i) <= m);
    assert.ok(falta({ ...INICIAL, bloques: n + 1 }, i) > m);
  }
});
test("los valores raros no rompen nada", () => {
  assert.equal(acota("foco", "abc"), 25);
  assert.equal(acota("foco", 9999), 180);
  assert.equal(acota("cada", 0), 2);
  assert.deepEqual(limpia(null), INICIAL);
  assert.equal(tipo(1, INICIAL), "corto");
});
test("formatos y ajuste", () => {
  assert.equal(reloj(25 * 60000), "25:00");
  assert.equal(reloj(999), "00:01");
  assert.equal(reloj(-5), "00:00");
  assert.equal(reloj(120 * 60000), "120:00");
  assert.equal(duracion(100), "1 h 40 min");
  assert.equal(ajusta(25, "corto"), 30);
  assert.equal(ajusta(10, "largo"), 10);
});
test("los ritmos respetan los límites y los archivos enlazados existen", () => {
  for (const r of RITMOS) for (const k of ["foco", "corto", "largo", "cada"]) assert.equal(acota(k, r[k]), r[k]);
  const html = readFileSync(new URL("../site/index.html", import.meta.url), "utf8");
  for (const [, f] of html.matchAll(/(?:src|href)="([\w.-]+)"/g)) assert.ok(existsSync(new URL("../site/" + f, import.meta.url)), f);
});
test("los fondos suenan, no saturan y el bucle encaja", () => {
  const nivel = {};
  for (const [id] of FONDOS.filter(x => x[0] !== "ninguno")) {
    const y = muestra(id, 44100);
    let max = 0, sum = 0, salto = 0;
    for (let i = 0; i < y.length; i++) { max = Math.max(max, Math.abs(y[i])); sum += y[i] * y[i]; if (i) salto = Math.max(salto, Math.abs(y[i] - y[i - 1])); }
    nivel[id] = Math.sqrt(sum / y.length);
    assert.ok(max > .05 && max <= 1 && nivel[id] > .005, id + " " + max + " " + nivel[id]);
    assert.ok(Math.abs(y[0] - y.at(-1)) <= Math.max(salto, .02), id);
  }
  console.log(nivel);
});
test("hay opción sin sonido en las dos listas", () => {
  for (const l of [ALARMAS, FONDOS]) assert.ok(l.some(x => x[0] === "ninguno"));
});
