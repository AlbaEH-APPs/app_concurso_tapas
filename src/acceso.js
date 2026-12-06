// Control de acceso de la familia.
//
// Cada dispositivo inicia una sesión anónima de Firebase (gratis, sin email
// ni contraseña) y, una sola vez, escribe el código familiar. Las reglas de
// Firestore (firestore.rules) comparan ese código con el que hay guardado en
// privado/codigos, un documento que nadie puede leer desde la web. Si
// coincide, se crea miembros/{uid} y ese dispositivo ya puede usar la app.
// Sin código correcto no se puede leer ni escribir nada.
//
// Ser administrador funciona igual, con un segundo código (el de admin).

import { onAuthStateChanged, signInAnonymously } from "firebase/auth";
import { doc, getDoc, setDoc, serverTimestamp } from "firebase/firestore";
import { auth, db } from "./firebase";

// Espera a que Firebase diga si ya hay sesión guardada en este navegador
const usuarioActual = () =>
  new Promise((resolve) => {
    const parar = onAuthStateChanged(auth, (user) => {
      parar();
      resolve(user);
    });
  });

// Devuelve { uid, admin } si este dispositivo ya es de la familia, o null
export async function obtenerMiembro() {
  const user = await usuarioActual();
  if (!user) return null;
  try {
    const snap = await getDoc(doc(db, "miembros", user.uid));
    return snap.exists() ? { uid: user.uid, admin: snap.data().admin === true } : null;
  } catch {
    return null;
  }
}

// Registra este dispositivo con el código familiar (y opcionalmente el de
// admin). Lanza un error con mensaje legible si el código no es válido.
export async function unirseConCodigo(codigo, codigoAdmin = "") {
  let user = auth.currentUser;
  if (!user) {
    try {
      user = (await signInAnonymously(auth)).user;
    } catch (err) {
      console.error("Error al iniciar sesión anónima:", err);
      throw new Error(
        "No se ha podido conectar. Si eres la administradora: activa el acceso Anónimo en Firebase > Authentication."
      );
    }
  }
  const esAdmin = codigoAdmin.trim() !== "";
  try {
    await setDoc(doc(db, "miembros", user.uid), {
      codigo: codigo.trim(),
      admin: esAdmin,
      codigoAdmin: codigoAdmin.trim(),
      creado: serverTimestamp(),
    });
  } catch (err) {
    if (err?.code === "permission-denied") {
      throw new Error(
        esAdmin
          ? "El código familiar o el de administrador no es correcto."
          : "El código familiar no es correcto."
      );
    }
    throw new Error("No se ha podido comprobar el código. Revisa la conexión.");
  }
  return { uid: user.uid, admin: esAdmin };
}

// Clave estable para un nombre, usada en los ID de votos
export const claveNombre = (nombre = "") =>
  nombre.trim().toLowerCase().replace(/[/\s]+/g, "-");
