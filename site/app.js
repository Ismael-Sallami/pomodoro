import { INICIAL, LIMITES, RITMOS, acota, limpia, tipo, minutos, tramos, caben, falta, reloj, duracion, ajusta } from "./core.js";
import { ALARMAS, FONDOS, toca, fondo } from "./sounds.js";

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
  op = { auto: false, alarma: "campana", valarma: .7, fondo: "ninguno", vfondo: .4, avisos: false, pedido: false, pantalla: true, tarea: "", ...lee("op", {}) };
  if (op.sonido === false) op.alarma = "ninguno";
  delete op.sonido;
  hechos = lee("hechos", []);
  run = lee("run", null);
  if (!run || !Number.isInteger(run.i) || !(run.dur > 0)) run = nuevo(0);
};
const guarda = () => { pon("cfg", cfg); pon("op", op); pon("run", run); };
const queda = () => (run.fin ? run.fin - Date.now() : run.queda);
const sinEmpezar = () => !run.fin && run.dur - run.queda < 5000;

/* Avisos */
let audio;
const prepara = () => { try { audio ??= new AudioContext(); if (audio.state !== "running") audio.resume().then(() => pintaFondo()).catch(() => {}); } catch { /* sin audio */ } };
let sonando = null, ambiente = null, muestraHasta = 0;
const suena = () => { if (audio) sonando = toca(audio, op.alarma, op.valarma); };
const corta = () => { if (sonando) { sonando.gain.setTargetAtTime(0, audio.currentTime, .05); sonando = null; } };
// El fondo suena solo al concentrarse; con el reloj parado, unos segundos de muestra al elegirlo.
const pintaFondo = () => {
  const quiero = op.fondo !== "ninguno" && !alarma && ((run.fin && tipo(run.i, cfg) === "foco") || performance.now() < muestraHasta) ? op.fondo : null;
  if (ambiente && ambiente.id !== quiero) { ambiente.para(); ambiente = null; }
  if (quiero && !ambiente && audio?.state === "running") ambiente = fondo(audio, quiero, op.vfondo);
};
const notifica = async texto => {
  if (!op.avisos || !("Notification" in window) || Notification.permission !== "granted") return;
  try {
    const r = await navigator.serviceWorker?.getRegistration();
    r ? await r.showNotification("Pomodoro", { body: texto, tag: "pomodoro", icon: "icon-192.png", renotify: true, requireInteraction: true, vibrate: [400, 150, 400] }) : new Notification("Pomodoro", { body: texto });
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

// El permiso se pide al empezar el primer bloque, que es cuando se entiende para qué sirve.
const pide = async () => {
  if (op.pedido) return;
  op.pedido = true; pon("op", op);
  if (!("Notification" in window)) return avisa("Para que el aviso salte fuera de esta página en el iPhone o iPad, ábrela en Safari y usa Compartir, Añadir a pantalla de inicio.");
  const p = Notification.permission === "default" ? await Notification.requestPermission().catch(() => "denied") : Notification.permission;
  op.avisos = p === "granted"; pon("op", op);
  if (p !== "granted") avisa("Sin notificaciones, el aviso saldrá solo en esta página. Puedes activarlas más abajo.");
  pinta();
};

/* Alarma: la pantalla entera con el borde en rojo y lo que ha pasado desde el final */
let alarma = null, timbre;
const icono = document.querySelector('link[rel="icon"]');
const ROJO = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><circle cx="16" cy="16" r="16" fill="#d4001f"/><rect x="13" y="6" width="6" height="13" rx="3" fill="#fff"/><circle cx="16" cy="24" r="3.2" fill="#fff"/></svg>');
const llama = () => { suena(); try { navigator.vibrate?.([400, 150, 400]); } catch { /* sin vibración */ } };
const calla = () => {
  clearInterval(timbre); alarma = null; icono.href = "icon.svg"; corta();
  if ($("alarma").open) $("alarma").close();
  try { navigator.vibrate?.(0); } catch { /* sin vibración */ }
  navigator.serviceWorker?.getRegistration().then(r => r?.getNotifications?.({ tag: "pomodoro" })).then(l => l?.forEach(n => n.close())).catch(() => {});
  if (run) pinta();
};
const alerta = (a, callada) => {
  clearInterval(timbre); alarma = a; icono.href = ROJO;
  $("atit").textContent = a.titulo; $("atxt").textContent = a.texto; $("asig").textContent = a.boton;
  $("amas").hidden = $("apara").hidden = !a.previo;
  if (!$("alarma").open) $("alarma").showModal();
  if (callada) return;
  llama();
  // Insiste cada 5 segundos durante un minuto; el borde sigue hasta que se atiende.
  let n = 0; timbre = setInterval(() => { ++n >= 12 ? clearInterval(timbre) : llama(); }, 5000);
};
const destella = () => { $("mecha").classList.add("entera"); setTimeout(() => { $("mecha").classList.remove("entera"); pulso(); }, 8000); };

/* Ventana flotante: queda por encima de los apuntes (Chrome y Edge de escritorio) */
let mini = null;
const flota = async () => {
  if (mini) return mini.close();
  const w = await documentPictureInPicture.requestWindow({ width: 300, height: 180 });
  w.document.documentElement.lang = "es";
  w.document.head.append(...[...document.querySelectorAll('link[rel="stylesheet"]')].map(l => l.cloneNode()));
  w.document.body.className = "mini";
  w.document.body.append(h("div", { class: "lleno" }), h("p", { class: "mfase" }), h("p", { class: "mreloj" }), h("button", { onclick: () => alarma ? $("asig").click() : marcha() }));
  w.addEventListener("pagehide", () => { mini = null; $("flota").textContent = "Ventana flotante"; });
  mini = w; $("flota").textContent = "Cerrar flotante"; pinta();
};
const pintaMini = (p, txt, t) => {
  if (!mini) return;
  const b = mini.document.body, q = s => b.querySelector(s);
  b.dataset.tipo = t; b.classList.toggle("fin", !!alarma);
  q(".lleno").style.transform = "scaleX(" + (alarma ? 0 : p) + ")";
  q(".mfase").textContent = alarma ? alarma.titulo : NOMBRE[t];
  q(".mreloj").textContent = alarma ? "+" + reloj(Date.now() - alarma.t) : txt;
  q("button").textContent = alarma ? alarma.boton : $("marcha").textContent;
};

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
  const mio = run, previo0 = { ...run }; carga();
  if (run.fin !== mio.fin || !run.fin || run.fin > Date.now()) return pinta();
  const t = run.fin, tarde = Date.now() - t > MIN;
  const min = Math.round(run.dur / MIN);
  apunta(run.dur, t);
  const { era, ultimo } = pasa(t, op.auto && !tarde);
  const sig = tipo(run.i, cfg);
  const texto = ultimo ? "Sesión terminada." : era === "foco" ? "Bloque de " + min + " min hecho. Toca descansar " + minutos(run.i, cfg) + " min." : "Se acabó el descanso. Toca un bloque de " + cfg.foco + " min.";
  if (!tarde) notifica(texto);
  const previo = (tarde ? "Terminó a las " + hora(t) + ", mientras no estabas. " : "") + texto;
  era === "foco" && min === cfg.foco ? pregunta(previo) : avisa(previo);
  if (run.fin) { llama(); destella(); } else if (Date.now() - t < 180 * MIN) {
    const hoy = hechos.filter(x => new Date(x.at).toDateString() === new Date().toDateString()).reduce((s, x) => s + x.min, 0);
    alerta({
      t, previo: previo0, titulo: ultimo ? "Sesión terminada" : era === "foco" ? "¡Tiempo!" : "Se acabó el descanso",
      texto: ultimo ? "Hoy llevas " + duracion(hoy) + " de concentración." : era === "foco" ? "Suelta el boli. Has hecho " + min + " minutos" + (op.tarea.trim() ? " de «" + op.tarea.trim() + "»." : ".") : "Toca " + (op.tarea.trim() ? "«" + op.tarea.trim() + "»" : "concentrarse") + ", " + cfg.foco + " minutos.",
      boton: ultimo ? "Terminar" : sig === "foco" ? "Empezar bloque" : "Descansar " + minutos(run.i, cfg) + " min", sigue: !ultimo,
    }, tarde);
  }
  pinta();
};
const marcha = () => {
  prepara(); muestraHasta = 0;
  if (run.fin) { run.queda = Math.max(1000, queda()); run.fin = null; } else { run.fin = Date.now() + run.queda; if (tipo(run.i, cfg) === "foco") avisa(""); pide(); }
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
  // Último minuto: la mecha recorre el borde de la pantalla y se cierra al acabar.
  const tramo = Math.min(MIN, run.dur / 2), arde = !!run.fin && q <= tramo, m = $("mecha");
  m.toggleAttribute("hidden", !arde && !m.classList.contains("entera"));
  m.style.setProperty("--o", arde ? 100 * q / tramo : 100);
  pintaMini(p, txt, t);
  pintaFondo();
  if (alarma) {
    const pasa = "+" + reloj(Date.now() - alarma.t);
    $("apas").textContent = pasa; $("apas").classList.toggle("tres", pasa.length > 6);
    document.title = Math.floor(Date.now() / 1000) % 2 ? alarma.titulo : pasa + " " + alarma.titulo;
  } else document.title = sinEmpezar() ? "Pomodoro a tu medida" : txt + " " + NOMBRE[t] + (run.fin ? "" : " (en pausa)");
  document.querySelectorAll("[data-suma]").forEach(b => { b.disabled = q + b.dataset.suma * MIN < 1000; });
  horas();
};
// Horas de cada tramo: cambian cada minuto si el reloj está parado.
let sello = "";
const horas = () => {
  const L = tramos(cfg, run.i), ini = Date.now() + queda() - run.dur;
  const nuevoSello = JSON.stringify([cfg, run.i, run.dur, sinEmpezar(), Math.floor(ini / 5000)]);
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
  for (const k of ["auto", "avisos", "pantalla"]) $(k).checked = op[k];
  for (const k of ["alarma", "fondo"]) {
    document.querySelectorAll("#" + k + "s button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.id === op[k])));
    $("v" + k).value = op["v" + k];
  }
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
for (const k of ["auto", "pantalla"]) $(k).onchange = e => { op[k] = e.target.checked; prepara(); guarda(); pinta(); };
$("avisos").onchange = async e => {
  op.avisos = e.target.checked;
  if (op.avisos) {
    const p = "Notification" in window ? await Notification.requestPermission().catch(() => "denied") : "no";
    if (p !== "granted") { op.avisos = false; avisa(p === "no" ? "Este navegador no permite notificaciones. En el iPhone, añade antes la página a la pantalla de inicio." : "El navegador tiene bloqueadas las notificaciones de esta página. Se cambian en sus ajustes."); }
  }
  guarda(); pinta();
};
$("alarmas").append(...ALARMAS.map(([id, n]) => h("button", { "data-id": id, onclick: () => { op.alarma = id; prepara(); corta(); suena(); guarda(); pinta(); } }, n)));
$("fondos").append(...FONDOS.map(([id, n]) => h("button", { "data-id": id, onclick: () => { op.fondo = id; muestraHasta = run.fin ? 0 : performance.now() + 8000; prepara(); guarda(); pinta(); } }, n)));
$("valarma").oninput = e => { op.valarma = Number(e.target.value); pon("op", op); };
$("valarma").onchange = () => { prepara(); corta(); suena(); };
$("vfondo").oninput = e => { op.vfondo = Number(e.target.value); pon("op", op); prepara(); if (!run.fin) muestraHasta = performance.now() + 4000; ambiente?.volumen(op.vfondo); pulso(); };
$("prueba").onclick = () => { prepara(); notifica("Así te avisaré al terminar."); alerta({ t: Date.now(), titulo: "¡Tiempo!", texto: "Esto es una prueba. Tu reloj sigue como estaba.", boton: "Entendido" }); pulso(); };
$("asig").onclick = () => { const sigue = alarma?.sigue; calla(); if (sigue && !run.fin) marcha(); };
$("apara").onclick = calla;
$("alarma").addEventListener("close", () => { if (alarma) calla(); });
// Cinco minutos más: se deshace el final y el bloque sigue. Se volverá a apuntar entero al acabar.
$("amas").onclick = () => {
  const { previo, t } = alarma;
  hechos = lee("hechos", []).filter(x => x.at !== t); pon("hechos", hechos);
  run = { ...previo, dur: previo.dur + 5 * MIN, queda: 5 * MIN, fin: Date.now() + 5 * MIN, tocado: true };
  prepara(); avisa(""); guarda(); calla();
};
if ("documentPictureInPicture" in window) { $("flota").hidden = false; $("flota").onclick = () => flota().catch(() => avisa("El navegador no ha dejado abrir la ventana flotante.")); }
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
addEventListener("storage", e => { if (e.key?.startsWith("pomo-")) { carga(); if (alarma?.previo && run.fin) calla(); pinta(); } });
document.addEventListener("visibilitychange", () => { pantalla(); pulso(); });

carga(); pinta();
// Tras recargar, el navegador no deja sonar nada hasta que se toca la página.
if (run.fin && (op.alarma !== "ninguno" || op.fondo !== "ninguno")) {
  prepara();
  const texto = "Página recargada. Toca en cualquier sitio para recuperar el sonido.";
  setTimeout(() => { if (audio?.state !== "running" && !alarma) avisa(texto); }, 400);
  const toque = () => { prepara(); if ($("aviso").textContent === texto) avisa(""); };
  for (const x of ["pointerdown", "keydown"]) addEventListener(x, toque, { once: true });
}
// El reloj va en un worker: en segundo plano los navegadores frenan los temporizadores de la página.
try {
  const w = new Worker(URL.createObjectURL(new Blob(["setInterval(()=>postMessage(0),250)"], { type: "text/javascript" })));
  w.onmessage = pulso; w.onerror = () => setInterval(pulso, 250);
} catch { setInterval(pulso, 250); }
if (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1") navigator.serviceWorker?.register("sw.js").catch(() => {});
