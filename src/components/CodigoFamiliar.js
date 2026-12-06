import { useState } from "react";
import { unirseConCodigo } from "../acceso";
import { IconoCorona, IconoAlerta } from "./Iconos";
import "../styles/Login.css";

// Pantalla que se ve una sola vez por dispositivo: pide el código familiar
// (y, si hace falta, el de administrador) antes de dejar ver nada.
function CodigoFamiliar({ onAcceso, soloAdmin = false, onCancelar }) {
  const [codigo, setCodigo] = useState("");
  const [codigoAdmin, setCodigoAdmin] = useState("");
  const [verAdmin, setVerAdmin] = useState(soloAdmin);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState("");

  const enviar = async (e) => {
    e.preventDefault();
    if (!codigo.trim()) {
      setError("Escribe el código familiar.");
      return;
    }
    setEnviando(true);
    setError("");
    try {
      const miembro = await unirseConCodigo(codigo, verAdmin ? codigoAdmin : "");
      onAcceso(miembro);
    } catch (err) {
      setError(err.message);
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="login-container">
      <div className="login-box">
        <div className="login-header">
          <div className="login-marca"><IconoCorona size={26} /></div>
          <h2>{soloAdmin ? "Acceso de administrador" : "Concurso de Tapas"}</h2>
          <p>
            {soloAdmin
              ? "Escribe los dos códigos para activar el modo administrador en este dispositivo."
              : "Escribe el código familiar. Solo hay que hacerlo una vez en cada móvil."}
          </p>
        </div>

        <form onSubmit={enviar} className="login-form">
          <div className="form-group">
            <label htmlFor="codigo">Código familiar</label>
            <input
              id="codigo"
              className="input-codigo"
              type="password"
              autoComplete="off"
              value={codigo}
              onChange={(e) => setCodigo(e.target.value)}
              disabled={enviando}
            />
          </div>

          {verAdmin && (
            <div className="form-group">
              <label htmlFor="codigo-admin">Código de administrador</label>
              <input
                id="codigo-admin"
                className="input-codigo"
                type="password"
                autoComplete="off"
                value={codigoAdmin}
                onChange={(e) => setCodigoAdmin(e.target.value)}
                disabled={enviando}
              />
            </div>
          )}

          {error && (
            <div className="error-message" role="alert">
              <IconoAlerta size={18} />
              <span>{error}</span>
            </div>
          )}

          <button type="submit" className="btn-login" disabled={enviando}>
            {enviando ? "Comprobando..." : "Entrar"}
          </button>
        </form>

        <div className="login-footer">
          {soloAdmin ? (
            <button type="button" className="enlace-discreto" onClick={onCancelar}>
              Volver
            </button>
          ) : (
            !verAdmin && (
              <button type="button" className="enlace-discreto" onClick={() => setVerAdmin(true)}>
                Soy administrador/a
              </button>
            )
          )}
          <p className="login-note">
            Solo se guarda que este dispositivo es de la familia. Para borrar tus datos, habla con la organizadora.
          </p>
        </div>
      </div>
    </div>
  );
}

export default CodigoFamiliar;
