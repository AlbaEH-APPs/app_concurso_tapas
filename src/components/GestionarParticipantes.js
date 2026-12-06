import { useState, useEffect } from "react";
import {doc, setDoc, getDoc} from "firebase/firestore";
import { db } from "../firebase";
import { Aviso, limpiarMensaje, tipoMensaje, IconoPapelera } from "./Iconos";
import "../styles/GestionarParticipantes.css";

function GestionarParticipantes() {
  const [participantes, setParticipantes] = useState([]);
  const [nuevoNombre, setNuevoNombre] = useState("");
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [mensaje, setMensaje] = useState("");

  useEffect(() => {
    cargarParticipantes();
  }, []);

  const cargarParticipantes = async () => {
    try {
      const docRef = doc(db, "configuracion", "participantes");
      const docSnap = await getDoc(docRef);
      
      if (docSnap.exists()) {
        setParticipantes(docSnap.data().lista || []);
      }
    } catch (error) {
      console.error("Error al cargar participantes:", error);
    } finally {
      setCargando(false);
    }
  };

  const guardarParticipantes = async (listaActualizada) => {
    try {
      const docRef = doc(db, "configuracion", "participantes");
      await setDoc(docRef, { lista: listaActualizada.map(({ nombre }) => ({ nombre })) });
      return true;
    } catch (error) {
      console.error("Error al guardar:", error);
      return false;
    }
  };

  const agregarParticipante = async () => {
    if (!nuevoNombre.trim()) {
      setMensaje("❌ Por favor, escribe un nombre");
      setTimeout(() => setMensaje(""), 3000);
      return;
    }

    // Verificar que no exista ya
    if (participantes.some(p => p.nombre.toLowerCase() === nuevoNombre.trim().toLowerCase())) {
      setMensaje("❌ Este nombre ya existe");
      setTimeout(() => setMensaje(""), 3000);
      return;
    }

    setGuardando(true);
    const nuevoParticipante = {
      nombre: nuevoNombre.trim(),
    };

    const nuevaLista = [...participantes, nuevoParticipante];
    
    if (await guardarParticipantes(nuevaLista)) {
      setParticipantes(nuevaLista);
      setNuevoNombre("");
      setMensaje("✅ Participante añadido correctamente");
    } else {
      setMensaje("❌ Error al guardar");
    }
    
    setGuardando(false);
    setTimeout(() => setMensaje(""), 3000);
  };

  const eliminarParticipante = async (index) => {
    if (!window.confirm(`¿Eliminar a ${participantes[index].nombre}?`)) {
      return;
    }

    setGuardando(true);
    const nuevaLista = participantes.filter((_, i) => i !== index);
    
    if (await guardarParticipantes(nuevaLista)) {
      setParticipantes(nuevaLista);
      setMensaje("✅ Participante eliminado");
    } else {
      setMensaje("❌ Error al eliminar");
    }
    
    setGuardando(false);
    setTimeout(() => setMensaje(""), 3000);
  };

  if (cargando) {
    return (
      <div className="gestionar-participantes" role="status" aria-label="Cargando participantes">
        <div className="sk-cabecera">
          <div className="sk sk-titulo"></div>
        </div>
        <div className="sk-filas">
          <div className="sk sk-fila" style={{ height: 88 }}></div>
          <div className="sk sk-fila"></div>
          <div className="sk sk-fila"></div>
          <div className="sk sk-fila"></div>
        </div>
      </div>
    );
  }

  return (
    <div className="gestionar-participantes">
      <h2>Gestionar participantes</h2>
      
      {mensaje && (
        <div className="mensaje">
          <Aviso tipo={tipoMensaje(mensaje) === "info" ? "error" : tipoMensaje(mensaje)}>{limpiarMensaje(mensaje)}</Aviso>
        </div>
      )}

      <div className="agregar-participante">
        <h3>Añadir nuevo participante</h3>
        <div className="form-agregar">
          <input
            type="text"
            placeholder="Nombre completo"
            aria-label="Nombre completo"
            value={nuevoNombre}
            onChange={(e) => setNuevoNombre(e.target.value)}
            onKeyPress={(e) => e.key === "Enter" && agregarParticipante()}
            disabled={guardando}
          />
          <button 
            onClick={agregarParticipante}
            disabled={guardando}
            className="btn-agregar"
          >
            {guardando ? "Guardando..." : "Añadir"}
          </button>
        </div>
      </div>

      <div className="lista-participantes">
        <h3>Lista actual <span className="contador">{participantes.length}</span></h3>
        
        {participantes.length === 0 ? (
          <p className="sin-participantes">
            No hay participantes. Añade el primero arriba.
          </p>
        ) : (
          <div className="tabla-participantes">
            {participantes.map((participante, index) => (
              <div key={index} className="participante-item">
                <div className="participante-info">
                  <span className="participante-nombre">
                    {participante.nombre}
                  </span>
                </div>
                <div className="participante-acciones">
                  <button
                    onClick={() => eliminarParticipante(index)}
                    disabled={guardando}
                    className="btn-eliminar"
                    aria-label={`Eliminar a ${participante.nombre}`}
                    title="Eliminar"
                  >
                    <IconoPapelera />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="info-importante">
        <h4>Información importante</h4>
        <ul>
          <li>Los participantes verán esta lista al iniciar sesión</li>
          <li>Para ser administrador hay que escribir el código de administrador en "Acceso de administrador" (pie de página)</li>
          <li>Los cambios se guardan automáticamente en Firebase</li>
        </ul>
      </div>
    </div>
  );
}

export default GestionarParticipantes;