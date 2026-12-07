// Registro de visitas para las estadísticas del panel de admin.
//
// Cuenta como visita:
//  1. Elegir nombre en el login (Login.js).
//  2. Volver a abrir la app con la sesión ya iniciada (una vez por sesión
//     del navegador, para que recargar la página no sume visitas).
//  3. Volver a la pestaña, o volver a usarla, tras más de 30 minutos sin
//     actividad (por ejemplo, dejarla abierta por la mañana y volver por
//     la tarde).
//
// Además mide el TIEMPO ACTIVO de cada visita (campo duracionSeg): suma 15 s
// por cada intervalo en que la pestaña está a la vista y la persona ha
// tocado, desplazado o tecleado en los últimos 5 minutos. Se guarda en
// Firestore cada minuto y al salir de la pestaña.

import { addDoc, collection, doc, serverTimestamp, updateDoc } from "firebase/firestore";
import { auth, db } from "./firebase";
import { EDICION_ACTIVA } from "./ediciones";

const CLAVE = "visitaRegistrada";
const ULTIMA = "ultimaActividad";
const PAUSA_MS = 30 * 60 * 1000; // 30 minutos sin actividad = visita nueva
const VISITA = "visitaActual"; // id del documento de la visita en curso
const SEGUNDOS = "segundosVisita"; // tiempo activo acumulado de esa visita
const TICK_MS = 15 * 1000;
const INACTIVO_MS = 5 * 60 * 1000; // sin tocar 5 min: deja de contar tiempo

const almacen = {
  leer(k) {
    try {
      return sessionStorage.getItem(k);
    } catch {
      return null;
    }
  },
  guardar(k, v) {
    try {
      sessionStorage.setItem(k, v);
    } catch {
      /* navegador sin almacenamiento: se ignora */
    }
  },
};

const anotarActividad = () => almacen.guardar(ULTIMA, String(Date.now()));

export const marcarVisitaRegistrada = () => {
  almacen.guardar(CLAVE, "1");
  anotarActividad();
};

// La visita en curso (a la que se suma el tiempo). Login.js la fija al
// elegir nombre; guardarVisita al crear una visita nueva.
let ultimoGuardado = 0;
export const establecerVisitaActual = (id) => {
  almacen.guardar(VISITA, id || "");
  almacen.guardar(SEGUNDOS, "0");
  ultimoGuardado = 0;
};

async function guardarDuracion() {
  const id = almacen.leer(VISITA);
  const segundos = Number(almacen.leer(SEGUNDOS) || 0);
  if (!id || !segundos || segundos === ultimoGuardado || !auth.currentUser) return;
  ultimoGuardado = segundos;
  try {
    await updateDoc(doc(db, "accesos", id), { duracionSeg: segundos });
  } catch (err) {
    console.error("No se pudo guardar el tiempo de la visita:", err);
  }
}

async function guardarVisita(nombre) {
  if (!nombre || !auth.currentUser) return;
  await guardarDuracion(); // cierra la visita anterior con su tiempo
  establecerVisitaActual(null);
  try {
    const ref = await addDoc(collection(db, "accesos"), {
      nombre,
      fechaAcceso: serverTimestamp(),
      timestamp: Date.now(),
      edicion: EDICION_ACTIVA,
      uid: auth.currentUser.uid,
    });
    almacen.guardar(VISITA, ref.id);
  } catch (err) {
    console.error("No se pudo registrar la visita:", err);
  }
}

// Al abrir la app con la sesión ya iniciada
export async function registrarVisita(nombre) {
  if (!nombre || !auth.currentUser || almacen.leer(CLAVE) === "1") return;
  marcarVisitaRegistrada();
  await guardarVisita(nombre);
}

// Vigila si la persona vuelve tras una pausa larga. Devuelve una función
// para dejar de vigilar (al cerrar sesión).
export function seguirVisitas(nombre) {
  if (!nombre) return () => {};
  let ultimaComprobacion = 0;
  let ultimaInteraccion = Date.now();
  let ticks = 0;

  // Cronómetro del tiempo activo
  const reloj = setInterval(() => {
    if (document.visibilityState !== "visible") return;
    if (Date.now() - ultimaInteraccion > INACTIVO_MS) return;
    const segundos = Number(almacen.leer(SEGUNDOS) || 0) + TICK_MS / 1000;
    almacen.guardar(SEGUNDOS, String(segundos));
    ticks += 1;
    if (ticks % 4 === 0) guardarDuracion(); // cada minuto
  }, TICK_MS);

  const alInteractuar = () => {
    ultimaInteraccion = Date.now();
  };

  const comprobar = () => {
    const ultima = Number(almacen.leer(ULTIMA) || 0);
    if (ultima && Date.now() - ultima >= PAUSA_MS) {
      guardarVisita(nombre);
    }
    anotarActividad();
  };

  const alCambiarVisibilidad = () => {
    if (document.visibilityState === "hidden") {
      anotarActividad(); // momento en que se fue
      guardarDuracion();
    } else {
      ultimaInteraccion = Date.now();
      comprobar(); // ha vuelto
    }
  };

  // Uso de la página (tocar, teclear): como mucho una comprobación cada 15 s
  const alUsar = () => {
    alInteractuar();
    const ahora = Date.now();
    if (ahora - ultimaComprobacion < 15000) return;
    ultimaComprobacion = ahora;
    comprobar();
  };

  document.addEventListener("visibilitychange", alCambiarVisibilidad);
  window.addEventListener("pointerdown", alUsar, { passive: true });
  window.addEventListener("keydown", alUsar, { passive: true });
  window.addEventListener("touchstart", alInteractuar, { passive: true });
  window.addEventListener("wheel", alInteractuar, { passive: true });
  document.addEventListener("scroll", alInteractuar, { passive: true, capture: true });

  return () => {
    clearInterval(reloj);
    guardarDuracion();
    document.removeEventListener("visibilitychange", alCambiarVisibilidad);
    window.removeEventListener("pointerdown", alUsar);
    window.removeEventListener("keydown", alUsar);
    window.removeEventListener("touchstart", alInteractuar);
    window.removeEventListener("wheel", alInteractuar);
    document.removeEventListener("scroll", alInteractuar, { capture: true });
  };
}
