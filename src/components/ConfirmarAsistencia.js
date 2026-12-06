import { useState, useEffect } from "react";
import { collection, doc, setDoc, getDoc, getDocs, deleteDoc, serverTimestamp, query, where } from "firebase/firestore";
import { db } from "../firebase";
import { EDICION_ACTIVA, EDICIONES } from "../ediciones.js";
import { Aviso, limpiarMensaje, tipoMensaje, IconoCalendario, IconoCheck, IconoReloj, IconoUbicacion } from "./Iconos";
import "../styles/ConfirmarAsistencia.css";

const idAsistencia = (nombre) => `${EDICION_ACTIVA}_${nombre}`;

function ConfirmarAsistencia({ usuario, onActualizarEstadisticas }) {
  const [confirmados, setConfirmados] = useState([]);
  const [miEstado, setMiEstado] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [procesando, setProcesando] = useState(false);
  const [mensaje, setMensaje] = useState("");
  const [lugar, setLugar] = useState("");

  useEffect(() => {
    cargarAsistencias();
    cargarLugar();
  }, []);

  // La dirección no va en el código público: se lee de Firestore
  const cargarLugar = async () => {
    try {
      const snap = await getDoc(doc(db, "configuracion", "evento"));
      setLugar(snap.exists() ? snap.data().lugares?.[EDICION_ACTIVA] || "" : "");
    } catch (error) {
      console.error("Error al cargar el lugar:", error);
    }
  };

  const cargarAsistencias = async () => {
    try {
      const asistenciasQuery = query(
        collection(db, "asistencias"),
        where("edicion", "==", EDICION_ACTIVA)
      );
      const snapshot = await getDocs(asistenciasQuery);
      const asistenciasData = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      
      setConfirmados(asistenciasData);
      
      // Verificar si el usuario actual ya confirmó
      const miConfirmacion = asistenciasData.find(a => a.nombre === usuario.nombre);
      setMiEstado(miConfirmacion || null);
      
    } catch (error) {
      console.error("Error al cargar asistencias:", error);
    } finally {
      setCargando(false);
    }
  };

  const confirmarAsistencia = async () => {
    setProcesando(true);
    setMensaje("");

    try {
      // Crear documento con ID compuesto edición+nombre, para no chocar
      // con la confirmación del mismo nombre en otras ediciones
      const docRef = doc(db, "asistencias", idAsistencia(usuario.nombre));

      await setDoc(docRef, {
        nombre: usuario.nombre,
        confirmado: true,
        fecha: serverTimestamp(),
        timestamp: Date.now(),
        edicion: EDICION_ACTIVA
      });

      setMensaje("✅ ¡Asistencia confirmada! Nos vemos en el concurso");
      await cargarAsistencias();
      
      // Notificar al componente padre para actualizar estadísticas
      if (onActualizarEstadisticas) {
        onActualizarEstadisticas();
      }
      
    } catch (error) {
      console.error("Error al confirmar:", error);
      setMensaje("❌ Error al confirmar. Inténtalo de nuevo.");
    } finally {
      setProcesando(false);
      setTimeout(() => setMensaje(""), 5000);
    }
  };

  const cancelarAsistencia = async () => {
    if (!window.confirm("¿Seguro que quieres cancelar tu asistencia?")) {
      return;
    }

    setProcesando(true);
    setMensaje("");

    try {
      const docRef = doc(db, "asistencias", idAsistencia(usuario.nombre));
      await deleteDoc(docRef);

      setMensaje("ℹ️ Asistencia cancelada");
      await cargarAsistencias();
      
      // Notificar al componente padre para actualizar estadísticas
      if (onActualizarEstadisticas) {
        onActualizarEstadisticas();
      }
      
    } catch (error) {
      console.error("Error al cancelar:", error);
      setMensaje("❌ Error al cancelar. Inténtalo de nuevo.");
    } finally {
      setProcesando(false);
      setTimeout(() => setMensaje(""), 5000);
    }
  };

  const formatearFecha = (timestamp) => {
    if (!timestamp) return "";
    
    let fecha;
    if (timestamp.seconds) {
      fecha = new Date(timestamp.seconds * 1000);
    } else {
      fecha = new Date(timestamp);
    }
    
    return fecha.toLocaleString("es-ES", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    });
  };

  if (cargando) {
    return (
      <div className="confirmar-asistencia" role="status" aria-label="Cargando asistencias">
        <div className="sk-cabecera">
          <div className="sk sk-titulo"></div>
          <div className="sk sk-sub"></div>
        </div>
        <div className="sk" style={{ height: 210, borderRadius: 20, marginBottom: 20 }}></div>
        <div className="sk-filas">
          <div className="sk sk-fila"></div>
          <div className="sk sk-fila"></div>
          <div className="sk sk-fila"></div>
        </div>
      </div>
    );
  }

  const edicion = EDICIONES[EDICION_ACTIVA];
  const totalConfirmados = confirmados.length;
  const porcentaje = confirmados.length > 0 ? Math.round((confirmados.length / edicion.aforoEsperado) * 100) : 0;

  return (
    <div className="confirmar-asistencia">
      <div className="header-asistencia">
        <h2>Confirmar asistencia</h2>
        <p className="subtitulo">Confirma tu asistencia al {edicion.titulo}</p>
      </div>

      {mensaje && (
        <div className="mensaje-asistencia">
          <Aviso tipo={tipoMensaje(mensaje)}>{limpiarMensaje(mensaje)}</Aviso>
        </div>
      )}

      {/* Mi confirmación */}
      <div className="mi-confirmacion">
        {!miEstado ? (
          <div className="confirmacion-pendiente">
            <div className="icono-grande"><IconoCalendario size={28} /></div>
            <h3>¿Vas a venir?</h3>
            <p>Confirma tu asistencia para que sepamos cuántos seremos</p>
            <button 
              className="btn-confirmar"
              onClick={confirmarAsistencia}
              disabled={procesando}
            >
              {procesando ? "Confirmando..." : "Sí, voy a asistir"}
            </button>
          </div>
        ) : (
          <div className="confirmacion-ok">
            <div className="icono-grande"><IconoCheck size={28} /></div>
            <h3>¡Ya has confirmado!</h3>
            <p>Confirmaste tu asistencia el {formatearFecha(miEstado.fecha || miEstado.timestamp)}</p>
            <button 
              className="btn-cancelar"
              onClick={cancelarAsistencia}
              disabled={procesando}
            >
              {procesando ? "Cancelando..." : "Cancelar asistencia"}
            </button>
          </div>
        )}
      </div>

      {/* Estadísticas */}
      <div className="estadisticas-asistencia">
        <div className="stat-box">
          <div className="stat-numero-grande">{totalConfirmados}</div>
          <div className="stat-label">Confirmados</div>
        </div>
        <div className="stat-box">
          <div className="barra-progreso">
            <div className="barra-fill" style={{ width: `${Math.min(porcentaje, 100)}%` }}>
              <span className="barra-texto">{porcentaje}%</span>
            </div>
          </div>
          <div className="stat-label">Participación</div>
        </div>
      </div>

      {/* Lista de confirmados */}
      <div className="lista-confirmados">
        <h3>Personas que asistirán <span className="contador">{totalConfirmados}</span></h3>
        
        {confirmados.length === 0 ? (
          <div className="sin-confirmados">
            <p>Aún no hay nadie confirmado</p>
            <p className="texto-secundario">¡Sé el primero en confirmar!</p>
          </div>
        ) : (
          <div className="grid-confirmados">
            {confirmados
              .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0))
              .map((persona, index) => (
                <div key={persona.id} className={`persona-card ${persona.nombre === usuario.nombre ? 'mi-card' : ''}`}>
                  <div className="persona-avatar">
                    {persona.nombre.charAt(0).toUpperCase()}
                  </div>
                  <div className="persona-info">
                    <div className="persona-nombre">
                      {persona.nombre}
                      {persona.nombre === usuario.nombre && <span className="badge-tu">Tú</span>}
                    </div>
                    <div className="persona-fecha">
                      {formatearFecha(persona.fecha || persona.timestamp)}
                    </div>
                  </div>
                  {index === 0 && (
                    <div className="badge-primero">Primero</div>
                  )}
                </div>
              ))}
          </div>
        )}
      </div>

      {/* Información adicional */}
      <div className="info-evento">
        <h4>Detalles del evento</h4>
        <div className="detalles">
          <p><IconoCalendario size={18} /><strong>Fecha:</strong> {edicion.fechaEvento}</p>
          <p><IconoReloj size={18} /><strong>Hora:</strong> {edicion.horaEvento}</p>
          <p><IconoUbicacion size={18} /><strong>Lugar:</strong> {lugar || "Pendiente de confirmar"}</p>
        </div>
        <p className="nota-info">
          La confirmación de asistencia es importante para organizar mejor el evento
        </p>
      </div>
    </div>
  );
}

export default ConfirmarAsistencia;