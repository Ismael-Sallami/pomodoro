import { INICIAL, LIMITES, RITMOS, acota, limpia, tipo, minutos, tramos, caben, falta, reloj, duracion, ajusta } from "./core.js";

const $ = id => document.getElementById(id);
const MIN = 60000;
const NOMBRE = { foco: "Concentración", corto: "Descanso", largo: "Descanso largo" };
const CAMPOS = { foco: "Concentración (min)", corto: "Descanso (min)", largo: "Descanso largo (min)", cada: "Descanso largo cada (bloques)", bloques: "Bloques de la sesión" };

const lee = (k, d) => { try { return JSON.parse(localStorage.getItem("pomo-" + k)) ?? d; } catch { return d; } };
const pon = (k, v) => { try { localStorage.setItem("pomo-" + k, JSON.stringify(v)); } catch { /* sin almacenamiento: sigue funcionando hasta cerrar */ } };
const h = (t, p = {}, ...hijos) => {
  const e = document.createElement(t);
  for (const [k, v] of Object.entries(p)) k.startsWith("on") ? e.addEventListener(k.slice(2), v) : v != null && v !== false && e.setAttribute(k, v === true ? "" : v);
  e.append(...hijos.filter(x => x != null));
  return e;
};
const hora = t => new Date(t).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });

// cfg: tiempos. op: opciones. run: tramo actual; `fin` es la hora de fin si está en marcha y `queda`, lo que falta si está en pausa.
let cfg, op, run, hechos;
const nuevo = i => ({ i, dur: minutos(i, cfg) * MIN, queda: minutos(i, cfg) * MIN, fin: null, tocado: false });
const carga = () => {
  cfg = limpia(lee("cfg", INICIAL));
  op = { auto: false, sonido: true, avisos: false, pantalla: true, tarea: "", ...lee("op", {}) };
  hechos = lee("hechos", []);
  run = lee("run", null);
  if (!run || !Number.isInteger(run.i) || !(run.dur > 0)) run = nuevo(0);
};
const guarda = () => { pon("cfg", cfg); pon("op", op); pon("run", run); };
const queda = () => (run.fin ? run.fin - Date.now() : run.queda);
const sinEmpezar = () => !run.fin && run.dur - run.queda < 5000;

/* Avisos */
let audio;
const prepara = () => { try { audio ??= new AudioContext(); audio.resume(); } catch { /* sin audio */ } };
const suena = () => {
  if (!audio) return;
  [0, .28, .56, 1.3, 1.58, 1.86].forEach((t, n) => {
    const o = audio.createOscillator(), g = audio.createGain(), a = audio.currentTime + t;
    o.frequency.value = [523.25, 659.25, 783.99][n % 3];
    g.gain.setValueAtTime(0, a); g.gain.linearRampToValueAtTime(.32, a + .02); g.gain.exponentialRampToValueAtTime(.001, a + .6);
    o.connect(g).connect(audio.destination); o.start(a); o.stop(a + .65);
  });
};
const notifica = async texto => {
  if (!op.avisos || !("Notification" in window) || Notification.permission !== "granted") return;
  try {
    const r = await navigator.serviceWorker?.getRegistration();
    r ? await r.showNotification("Pomodoro", { body: texto, tag: "pomodoro", icon: "icon-192.png" }) : new Notification("Pomodoro", { body: texto });
  } catch { /* el navegador no lo permite */ }
};
let bloqueo = null;
const pantalla = async () => {
  const quiero = op.pantalla && run.fin && !document.hidden;
  if (!quiero) { const b = bloqueo; bloqueo = null; b?.release().catch(() => {}); return; }
  if (bloqueo && !bloqueo.released) return;
  try { bloqueo = await navigator.wakeLock?.request("screen"); } catch { bloqueo = null; }
};
const avisa = (texto, ...botones) => { $("aviso").hidden = !texto; $("aviso").replaceChildren(...(texto ? [h("p", {}, texto), ...botones] : [])); };

/* Marcha */
const apunta = (ms, t) => {
  const min = Math.round(ms / MIN);
  if (tipo(run.i, cfg) !== "foco" || min < 1) return false;
  hechos = lee("hechos", []);
  // Con dos pestañas abiertas, las dos ven acabar el mismo bloque a la misma hora: se apunta una vez.
  if (hechos.some(x => x.at === t)) return true;
  hechos = [{ at: t, min, t: op.tarea.trim() }, ...hechos].slice(0, 500);
  pon("hechos", hechos);
  return true;
};
const pregunta = previo => {
  const b = (txt, op2) => h("button", { onclick: () => {
    const f = ajusta(cfg.foco, op2);
    cambia("foco", f);
    avisa(op2 === "justo" ? "Seguimos igual, con bloques de " + f + " minutos." : "Los siguientes bloques serán de " + f + " minutos.");
  } }, txt);
  avisa(previo + " ¿Qué tal los " + cfg.foco + " minutos?", b("Se me hizo largo", "largo"), b("Justo", "justo"), b("Quería seguir", "corto"));
};
const pasa = (t, arranca) => {
  const era = tipo(run.i, cfg), ultimo = era === "foco" && run.i + 1 >= 2 * cfg.bloques - 1;
  run = nuevo(ultimo ? 0 : run.i + 1);
  if (arranca && !ultimo) run.fin = t + run.dur;
  guarda();
  return { era, ultimo };
};
const termina = () => {
  // Otra pestaña puede haberlo cerrado ya: se relee antes de apuntar nada.
  const mio = run; carga();
  if (run.fin !== mio.fin || !run.fin || run.fin > Date.now()) return pinta();
  const t = run.fin, tarde = Date.now() - t > MIN;
  const min = Math.round(run.dur / MIN);
  apunta(run.dur, t);
  const { era, ultimo } = pasa(t, op.auto && !tarde);
  const sig = tipo(run.i, cfg);
  const texto = ultimo ? "Sesión terminada." : era === "foco" ? "Bloque de " + min + " min hecho. Toca descansar " + minutos(run.i, cfg) + " min." : "Se acabó el descanso. Toca un bloque de " + cfg.foco + " min.";
  if (op.sonido && !tarde) suena();
  if (!tarde) notifica(texto);
  const previo = (tarde ? "Terminó a las " + hora(t) + ", mientras no estabas. " : "") + texto;
  era === "foco" && min === cfg.foco ? pregunta(previo) : avisa(previo);
  if (sig === "foco" && !run.fin && !ultimo) $("marcha").focus({ preventScroll: true });
  pinta();
};
const marcha = () => {
  prepara();
  if (run.fin) { run.queda = Math.max(1000, queda()); run.fin = null; } else { run.fin = Date.now() + run.queda; avisa(""); }
  guarda(); pinta();
};
const suma = n => {
  const q = queda() + n * MIN;
  if (q < 1000 || run.dur + n * MIN > 240 * MIN) return;
  const limpio = sinEmpezar();
  run.dur = Math.max(run.dur + n * MIN, q); run.tocado = true;
  if (run.fin) run.fin += n * MIN; else run.queda = limpio ? run.dur : q;
  guarda(); pinta();
};
const cambia = (k, v) => {
  const antes = tipo(run.i, cfg);
  cfg = { ...cfg, [k]: acota(k, v) };
  // El tramo en curso no se toca; si aún no ha empezado, toma el tiempo nuevo.
  if (sinEmpezar() && (!run.tocado || k === antes || tipo(run.i, cfg) !== antes)) run = nuevo(run.i);
  guarda(); pinta();
};

/* Pintar */
const actual = i => RITMOS.find(r => r.id === i);
const igual = r => ["foco", "corto", "largo", "cada"].every(k => cfg[k] === r[k]);
const pulso = () => {
  if (run.fin && Date.now() >= run.fin) return termina();
  const q = queda(), txt = reloj(q), t = tipo(run.i, cfg);
  $("reloj").textContent = txt; $("reloj").classList.toggle("tres", txt.length > 5);
  const p = Math.min(1, Math.max(0, 1 - q / run.dur));
  $("lleno").style.transform = "scaleX(" + p + ")";
  document.querySelector(".ya i")?.style.setProperty("--p", p);
  document.title = sinEmpezar() ? "Pomodoro a tu medida" : txt + " " + NOMBRE[t] + (run.fin ? "" : " (en pausa)");
  document.querySelectorAll("[data-suma]").forEach(b => { b.disabled = q + b.dataset.suma * MIN < 1000; });
  horas();
};
// Horas de cada tramo: cambian cada minuto si el reloj está parado.
let sello = "";
const horas = () => {
  const L = tramos(cfg, run.i), ini = Date.now() + queda() - run.dur;
  const nuevoSello = JSON.stringify([cfg, run.i, run.dur, Math.floor(ini / 5000)]);
  if (sello === nuevoSello) return;
  sello = nuevoSello;
  let t = ini, previa = -99;
  const total = L.slice(run.i).reduce((s, x) => s + (x.i === run.i ? run.dur / MIN : x.min), 0);
  $("tira").replaceChildren(...L.map(x => {
    const min = x.i === run.i ? run.dur / MIN : x.min, li = h("li", { "data-tipo": x.tipo, style: "--m:" + min });
    if (x.i === run.i) li.append(h("i", { class: "" }));
    else li.append(h("i", { style: "--p:" + (x.i < run.i ? 1 : 0) }));
    if (x.i === run.i) li.classList.add("ya");
    let etiqueta = " ";
    if (x.i >= run.i) {
      // Solo se escribe la hora de los bloques que dejan sitio a la etiqueta anterior.
      const pos = (t - ini) / MIN / total * 100;
      if (x.tipo === "foco" && pos - previa > 17 && pos < 86) { etiqueta = hora(t); previa = pos; li.classList.add("hora"); }
      t += min * MIN;
    }
    li.title = NOMBRE[x.tipo] + ", " + Math.round(min) + " min";
    li.setAttribute("aria-label", li.title);
    li.append(h("span", {}, etiqueta));
    return li;
  }));
  const n = cfg.bloques, foco = L.filter(x => x.tipo === "foco").reduce((s, x) => s + (x.i === run.i ? run.dur / MIN : x.min), 0);
  $("acaba").textContent = (sinEmpezar() && run.i === 0 ? "Si empiezas ahora, acabas a las " : "Acabas a las ") + hora(t) + ". " + (n === 1 ? "Un bloque" : n + " bloques") + ", " + duracion(foco) + " de concentración.";
};
const pinta = () => {
  const t = tipo(run.i, cfg);
  document.body.dataset.tipo = t;
  $("fase").textContent = NOMBRE[t] + (t === "foco" ? ", bloque " + (run.i / 2 + 1) + " de " + Math.max(cfg.bloques, run.i / 2 + 1) : "");
  $("marcha").textContent = run.fin ? "Pausar" : sinEmpezar() ? (t === "foco" ? "Empezar" : "Descansar") : "Seguir";
  $("salta").textContent = t === "foco" ? "Terminar ya" : "Saltar descanso";
  for (const k of Object.keys(CAMPOS)) if (document.activeElement !== $("c-" + k)) $("c-" + k).value = cfg[k];
  for (const k of ["auto", "sonido", "avisos", "pantalla"]) $(k).checked = op[k];
  if (document.activeElement !== $("tarea")) $("tarea").value = op.tarea;
  document.querySelectorAll(".ritmo").forEach(b => b.setAttribute("aria-pressed", String(igual(actual(b.dataset.id)))));
  const hoy = new Date().toDateString(), semana = Date.now() - 7 * 864e5;
  const dia = hechos.filter(x => new Date(x.at).toDateString() === hoy), sum = l => l.reduce((s, x) => s + x.min, 0);
  $("suma").textContent = hechos.length ? "Hoy, " + duracion(sum(dia)) + " de concentración. En los últimos 7 días, " + duracion(sum(hechos.filter(x => x.at > semana))) + "." : "Aquí verás los bloques que termines.";
  $("hechos").replaceChildren(...dia.map(x => h("li", {}, h("span", {}, hora(x.at)), h("span", {}, x.t || "Sin tarea"), h("b", {}, x.min + " min"),
    h("button", { "aria-label": "Quitar el bloque de las " + hora(x.at), onclick: () => { hechos = lee("hechos", []).filter(y => y.at !== x.at); pon("hechos", hechos); pinta(); } }, "×"))));
  $("borra").hidden = !hechos.length; $("borra").textContent = "Borrar historial";
  pantalla(); pulso();
};

/* Controles */
$("ritmos").append(...RITMOS.map(r => h("button", { class: "ritmo", "data-id": r.id, onclick: () => {
  const { foco, corto, largo, cada } = r;
  cfg = { ...cfg, foco, corto, largo, cada };
  if (sinEmpezar()) run = nuevo(run.i);
  else avisa("El tramo en marcha sigue igual. El ritmo nuevo empieza en el siguiente.");
  $("cabe").textContent = ""; guarda(); pinta();
} }, h("b", {}, r.nombre), h("span", { class: "t" }, r.foco + " / " + r.corto), h("small", {}, r.por))));
$("campos").append(...Object.entries(CAMPOS).map(([k, txt]) => {
  const paso = k === "foco" ? 5 : 1, corto = txt.replace(/ \(.*/, "");
  const mueve = s => cambia(k, s > 0 ? Math.floor(cfg[k] / paso) * paso + paso : Math.ceil(cfg[k] / paso) * paso - paso);
  return h("div", { class: "campo" }, h("label", { for: "c-" + k }, txt), h("button", { "aria-label": "Menos: " + corto, onclick: () => mueve(-1) }, "−"),
    h("input", { id: "c-" + k, type: "number", inputmode: "numeric", min: LIMITES[k][0], max: LIMITES[k][1], onchange: e => { cambia(k, e.target.value); e.target.value = cfg[k]; } }),
    h("button", { "aria-label": "Más: " + corto, onclick: () => mueve(1) }, "+"));
}));
$("marcha").onclick = marcha;
document.querySelectorAll("[data-suma]").forEach(b => { b.onclick = () => suma(Number(b.dataset.suma)); });
$("salta").onclick = () => {
  const foco = tipo(run.i, cfg) === "foco", ms = run.dur - queda(), si = apunta(ms, Date.now());
  const { ultimo } = pasa(Date.now(), op.auto && !!run.fin);
  avisa(foco ? (si ? "Apuntados " + Math.round(ms / MIN) + " min. " : "") + (ultimo ? "Sesión terminada." : "Toca descansar.") : "Descanso saltado.");
  pinta();
};
$("cero").onclick = () => { const ms = run.dur - queda(), si = apunta(ms, Date.now()); run = nuevo(0); guarda(); avisa(si ? "Sesión a cero. Los " + Math.round(ms / MIN) + " min que llevabas quedan apuntados." : ""); pinta(); };
$("tarea").oninput = e => { op.tarea = e.target.value; pon("op", op); };
for (const k of ["auto", "sonido", "pantalla"]) $(k).onchange = e => { op[k] = e.target.checked; prepara(); guarda(); pinta(); };
$("avisos").onchange = async e => {
  op.avisos = e.target.checked;
  if (op.avisos) {
    const p = "Notification" in window ? await Notification.requestPermission().catch(() => "denied") : "no";
    if (p !== "granted") { op.avisos = false; avisa(p === "no" ? "Este navegador no permite notificaciones. En el iPhone, añade antes la página a la pantalla de inicio." : "El navegador tiene bloqueadas las notificaciones de esta página. Se cambian en sus ajustes."); }
  }
  guarda(); pinta();
};
$("prueba").onclick = () => { prepara(); suena(); };
// Si uno más se pasa por poco, se dice: a menudo compensa.
const resto = (min, n) => {
  if (n >= LIMITES.bloques[1]) return "";
  const mas = Math.ceil(falta({ ...cfg, bloques: n + 1 }, run.i, queda() / MIN) - min);
  const libre = Math.floor(min - falta({ ...cfg, bloques: n }, run.i, queda() / MIN));
  return mas <= 15 ? " Con uno más acabarías " + mas + " min después." : libre >= 10 ? " Te sobran " + duracion(libre) + "." : "";
};
const encaja = min => {
  const n = caben(cfg, min, run.i, queda() / MIN);
  if (n < 1 || n < Math.ceil(run.i / 2)) { $("cabe").textContent = "En " + duracion(min) + " no cabe este bloque. Acórtalo o elige otro ritmo."; return; }
  cambia("bloques", n);
  $("cabe").textContent = "En " + duracion(min) + " caben " + (n === 1 ? "1 bloque" : n + " bloques") + (run.i ? " contando los hechos." : ".") + resto(min, n);
};
document.querySelectorAll("[data-horas]").forEach(b => { b.onclick = () => encaja(b.dataset.horas * 60); });
$("hasta").onchange = e => {
  if (!e.target.value) return;
  const [a, b] = e.target.value.split(":").map(Number), d = new Date(); d.setHours(a, b, 0, 0);
  if (d <= Date.now()) d.setDate(d.getDate() + 1);
  encaja((d - Date.now()) / MIN);
};
let seguro;
$("borra").onclick = e => {
  if (e.target.textContent === "Borrar historial") { e.target.textContent = "Pulsa otra vez para borrarlo todo"; clearTimeout(seguro); seguro = setTimeout(() => { $("borra").textContent = "Borrar historial"; }, 4000); return; }
  hechos = []; pon("hechos", hechos); pinta();
};
addEventListener("keydown", e => {
  if (e.key !== " " || e.ctrlKey || e.altKey || e.metaKey || /INPUT|BUTTON|A/.test(document.activeElement?.tagName)) return;
  e.preventDefault(); marcha();
});
addEventListener("storage", e => { if (e.key?.startsWith("pomo-")) { carga(); pinta(); } });
document.addEventListener("visibilitychange", () => { pantalla(); pulso(); });

carga(); pinta();
// El reloj va en un worker: en segundo plano los navegadores frenan los temporizadores de la página.
try {
  const w = new Worker(URL.createObjectURL(new Blob(["setInterval(()=>postMessage(0),250)"], { type: "text/javascript" })));
  w.onmessage = pulso; w.onerror = () => setInterval(pulso, 250);
} catch { setInterval(pulso, 250); }
if (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1") navigator.serviceWorker?.register("sw.js").catch(() => {});
