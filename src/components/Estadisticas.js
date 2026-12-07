import { useEffect, useMemo, useState } from "react";
import { collection, doc, getDoc, getDocs, query, orderBy } from "firebase/firestore";
import { db } from "../firebase";
import { EDICIONES, EDICION_ACTIVA } from "../ediciones";
import { IconoRefrescar } from "./Iconos";
import "../styles/Estadisticas.css";

// Panel de estadísticas para administradores. Todo sale de la colección
// "accesos": cada documento es una visita (al elegir nombre o al volver a
// abrir la app). No usa servicios externos ni cuesta nada.

const DIA_MS = 24 * 60 * 60 * 1000;

const fechaDe = (a) => {
  const t = a.timestamp ?? a.fechaAcceso;
  if (!t) return null;
  return new Date(t.seconds ? t.seconds * 1000 : t);
};

const claveDia = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const fmtDia = (d) => d.toLocaleDateString("es-ES", { day: "numeric", month: "short" });

// 75 -> "1 min 15 s", 1500 -> "25 min", 4500 -> "1 h 15 min"
const fmtDuracion = (seg) => {
  const s = Math.round(seg);
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  if (m < 10) return s % 60 ? `${m} min ${s % 60} s` : `${m} min`;
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return m % 60 ? `${h} h ${m % 60} min` : `${h} h`;
};

const TRAMOS = [
  { clave: "t1", etiqueta: "< 1 min", etiquetaLarga: "menos de 1 minuto", max: 60 },
  { clave: "t2", etiqueta: "1-5 min", etiquetaLarga: "de 1 a 5 minutos", max: 300 },
  { clave: "t3", etiqueta: "5-15 min", etiquetaLarga: "de 5 a 15 minutos", max: 900 },
  { clave: "t4", etiqueta: "15-30 min", etiquetaLarga: "de 15 a 30 minutos", max: 1800 },
  { clave: "t5", etiqueta: "+30 min", etiquetaLarga: "más de 30 minutos", max: Infinity },
];

const fmtFechaHora = (d) =>
  d.toLocaleString("es-ES", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

// ---------------------------------------------------------------------------
// Gráfica de barras verticales (una sola serie). Accesible: cada barra es
// enfocable y muestra su valor en una etiqueta flotante al pasar o tocar.
// ---------------------------------------------------------------------------
function BarrasVerticales({ datos, etiquetaCada = 1, unidad = "visitas", titulo, categorias = false }) {
  const [activa, setActiva] = useState(null);
  const max = Math.max(1, ...datos.map((d) => d.valor));
  const tope = max <= 4 ? max : Math.ceil(max / 2) * 2;

  return (
    <figure className="grafica" aria-label={titulo}>
      <div className="grafica-cuerpo">
        <div className="grafica-eje-y" aria-hidden="true">
          <span>{tope}</span>
          <span>{Math.round(tope / 2)}</span>
          <span>0</span>
        </div>
        <div className="grafica-area" onPointerLeave={() => setActiva(null)}>
          <div className="grafica-rejilla" aria-hidden="true"><span /><span /><span /></div>
          {datos.map((d, i) => (
            <button
              key={d.clave}
              type="button"
              className={`barra-col${activa === i ? " activa" : ""}${d.destacada ? " destacada" : ""}`}
              onPointerEnter={() => setActiva(i)}
              onFocus={() => setActiva(i)}
              onBlur={() => setActiva(null)}
              onClick={() => setActiva(i)}
              aria-label={`${d.etiquetaLarga}: ${d.valor} ${unidad}`}
            >
              <span className="barra" style={{ height: `${(d.valor / tope) * 100}%` }} />
              {activa === i && (
                <span className={`tooltip${i > datos.length * 0.7 ? " izq" : ""}`} role="status">
                  <span><strong>{d.valor}</strong> {unidad}</span>
                  <small>{d.etiquetaLarga}</small>
                </span>
              )}
            </button>
          ))}
        </div>
      </div>
      <div className={`grafica-eje-x${categorias ? " eje-categorias" : ""}`} aria-hidden="true">
        {categorias && datos.map((d) => <span key={d.clave}>{d.etiqueta}</span>)}
        {!categorias && datos.map((d, i) => (
          <span
            key={d.clave}
            className={d.destacada ? "eje-hoy" : i % (etiquetaCada * 2) !== 0 ? "eje-secundaria" : undefined}
          >
            {d.destacada ? "Hoy" : i % etiquetaCada === 0 && i < datos.length - 2 ? d.etiqueta : ""}
          </span>
        ))}
      </div>
    </figure>
  );
}

function Estadisticas() {
  const [accesos, setAccesos] = useState([]);
  const [participantes, setParticipantes] = useState([]);
  const [edicion, setEdicion] = useState(EDICION_ACTIVA);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");

  const cargar = async () => {
    setCargando(true);
    setError("");
    try {
      const [snapAccesos, snapPart] = await Promise.all([
        getDocs(query(collection(db, "accesos"), orderBy("timestamp", "desc"))),
        getDoc(doc(db, "configuracion", "participantes")),
      ]);
      setAccesos(snapAccesos.docs.map((d) => ({ id: d.id, ...d.data() })));
      setParticipantes(snapPart.exists() ? (snapPart.data().lista || []).map((p) => p.nombre) : []);
    } catch (err) {
      console.error("Error al cargar estadísticas:", err);
      setError("No se han podido cargar las estadísticas.");
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    cargar();
  }, []);

  const ediciones = useMemo(() => {
    const set = new Set(Object.keys(EDICIONES));
    accesos.forEach((a) => a.edicion && set.add(a.edicion));
    return [...set].sort().reverse();
  }, [accesos]);

  const est = useMemo(() => {
    const lista = accesos
      .filter((a) => (edicion === "todas" ? true : a.edicion === edicion))
      .map((a) => ({ ...a, fecha: fechaDe(a) }))
      .filter((a) => a.fecha);

    const hoy = claveDia(new Date());
    const porPersona = new Map();
    const porDia = new Map();
    const porHora = Array(24).fill(0);
    const dispositivos = new Set();

    lista.forEach((a) => {
      const p = porPersona.get(a.nombre) || { nombre: a.nombre, visitas: 0, ultima: a.fecha, segundos: 0, conTiempo: 0 };
      p.visitas += 1;
      if (a.duracionSeg > 0) {
        p.segundos += a.duracionSeg;
        p.conTiempo += 1;
      }
      if (a.fecha > p.ultima) p.ultima = a.fecha;
      porPersona.set(a.nombre, p);
      const k = claveDia(a.fecha);
      porDia.set(k, (porDia.get(k) || 0) + 1);
      porHora[a.fecha.getHours()] += 1;
      if (a.uid) dispositivos.add(a.uid);
    });

    // Últimos 30 días hasta hoy (o hasta la última visita si la edición ya pasó)
    const ultima = lista.length ? lista.reduce((m, a) => (a.fecha > m ? a.fecha : m), lista[0].fecha) : new Date();
    const fin = edicion === EDICION_ACTIVA || edicion === "todas" ? new Date() : ultima;
    const dias = [];
    for (let i = 29; i >= 0; i--) {
      const d = new Date(fin.getTime() - i * DIA_MS);
      const k = claveDia(d);
      dias.push({
        clave: k,
        valor: porDia.get(k) || 0,
        etiqueta: fmtDia(d),
        etiquetaLarga: d.toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" }),
        destacada: k === hoy,
      });
    }

    const horas = porHora.map((v, h) => ({
      clave: `h${h}`,
      valor: v,
      etiqueta: `${h}h`,
      etiquetaLarga: `de ${h}:00 a ${h}:59`,
    }));

    const personas = [...porPersona.values()].sort((a, b) => b.visitas - a.visitas || a.nombre.localeCompare(b.nombre));
    const visitaron = new Set(personas.map((p) => p.nombre.toLowerCase()));
    const sinEntrar = participantes.filter((n) => !visitaron.has(n.toLowerCase()));

    // Tiempo activo (solo visitas que ya lo miden)
    const duraciones = lista.map((a) => a.duracionSeg).filter((d) => d > 0);
    const tiempoTotal = duraciones.reduce((acc, d) => acc + d, 0);
    const tramos = TRAMOS.map((t) => ({ ...t, valor: 0 }));
    duraciones.forEach((d) => {
      tramos.find((t) => d < t.max).valor += 1;
    });
    const porTiempo = personas
      .filter((p) => p.segundos > 0)
      .sort((a, b) => b.segundos - a.segundos);

    return {
      tiempo: {
        visitas: duraciones.length,
        total: tiempoTotal,
        media: duraciones.length ? tiempoTotal / duraciones.length : 0,
        maxima: duraciones.length ? Math.max(...duraciones) : 0,
        tramos,
        porTiempo,
      },
      total: lista.length,
      hoy: porDia.get(hoy) || 0,
      personas,
      dispositivos: dispositivos.size,
      dias,
      horas,
      sinEntrar,
      participantesQueEntraron: participantes.length - sinEntrar.length,
    };
  }, [accesos, participantes, edicion]);

  if (cargando) {
    return (
      <div className="estadisticas-panel" role="status" aria-label="Cargando estadísticas">
        <div className="sk sk-titulo" />
        <div className="kpis">
          {[0, 1, 2, 3].map((i) => <div key={i} className="sk kpi-sk" />)}
        </div>
        <div className="sk grafica-sk" />
      </div>
    );
  }

  const maxPersona = Math.max(1, ...est.personas.map((p) => p.visitas));

  return (
    <div className="estadisticas-panel">
      <div className="est-cabecera">
        <h2>Estadísticas</h2>
        <div className="est-filtros">
          <label htmlFor="est-edicion" className="sr-only">Edición</label>
          <select id="est-edicion" value={edicion} onChange={(e) => setEdicion(e.target.value)}>
            {ediciones.map((e) => <option key={e} value={e}>Edición {e}</option>)}
            <option value="todas">Todas las ediciones</option>
          </select>
          <button type="button" className="btn-refrescar" onClick={cargar}>
            <IconoRefrescar /> Refrescar
          </button>
        </div>
      </div>

      {error && <p className="est-error" role="alert">{error}</p>}

      <div className="kpis">
        <div className="kpi">
          <span className="kpi-valor">{est.total}</span>
          <span className="kpi-label">Visitas</span>
        </div>
        <div className="kpi">
          <span className="kpi-valor">{est.personas.length}</span>
          <span className="kpi-label">Personas distintas</span>
        </div>
        <div className="kpi">
          <span className="kpi-valor">
            {est.participantesQueEntraron}
            <small> / {participantes.length}</small>
          </span>
          <span className="kpi-label">Participantes que han entrado</span>
        </div>
        <div className="kpi">
          <span className="kpi-valor">{est.hoy}</span>
          <span className="kpi-label">Visitas hoy</span>
        </div>
      </div>

      {est.total === 0 ? (
        <p className="est-vacio">Todavía no hay visitas en esta edición. Aparecerán aquí en cuanto la familia entre en la app.</p>
      ) : (
        <>
          <section className="est-bloque">
            <h3>Visitas por día</h3>
            <p className="est-sub">Últimos 30 días</p>
            <BarrasVerticales datos={est.dias} etiquetaCada={5} titulo="Visitas por día, últimos 30 días" />
          </section>

          <section className="est-bloque">
            <h3>Visitas por persona</h3>
            <ul className="ranking-barras">
              {est.personas.map((p) => (
                <li key={p.nombre}>
                  <span className="rb-nombre">{p.nombre}</span>
                  <span className="rb-pista">
                    <span className="rb-barra" style={{ width: `${(p.visitas / maxPersona) * 100}%` }} />
                  </span>
                  <span className="rb-valor">{p.visitas}</span>
                  <span className="rb-ultima">Última: {fmtFechaHora(p.ultima)}</span>
                </li>
              ))}
            </ul>
          </section>

          <section className="est-bloque">
            <h3>Tiempo en la app</h3>
            {est.tiempo.visitas === 0 ? (
              <p className="est-sub">
                Todavía no hay datos de tiempo. Se mide desde el 7 de diciembre de 2026: aparecerán en cuanto alguien use la app.
              </p>
            ) : (
              <>
                <p className="est-sub">
                  Tiempo activo: con la app a la vista y usándola. Calculado con {est.tiempo.visitas}{" "}
                  {est.tiempo.visitas === 1 ? "visita" : "visitas"}.
                </p>
                <div className="kpis kpis-tiempo">
                  <div className="kpi">
                    <span className="kpi-valor">{fmtDuracion(est.tiempo.media)}</span>
                    <span className="kpi-label">Media por visita</span>
                  </div>
                  <div className="kpi">
                    <span className="kpi-valor">{fmtDuracion(est.tiempo.total)}</span>
                    <span className="kpi-label">Tiempo total</span>
                  </div>
                  <div className="kpi">
                    <span className="kpi-valor">{fmtDuracion(est.tiempo.maxima)}</span>
                    <span className="kpi-label">Visita más larga</span>
                  </div>
                </div>

                <h4 className="est-subtitulo">Cuánto dura cada visita</h4>
                <BarrasVerticales datos={est.tiempo.tramos} titulo="Visitas según su duración" categorias />

                <h4 className="est-subtitulo">Tiempo por persona</h4>
                <ul className="ranking-barras ranking-tiempo">
                  {est.tiempo.porTiempo.map((p) => (
                    <li key={p.nombre}>
                      <span className="rb-nombre">{p.nombre}</span>
                      <span className="rb-pista">
                        <span
                          className="rb-barra"
                          style={{ width: `${(p.segundos / est.tiempo.porTiempo[0].segundos) * 100}%` }}
                        />
                      </span>
                      <span className="rb-valor">{fmtDuracion(p.segundos)}</span>
                      <span className="rb-ultima">Media: {fmtDuracion(p.segundos / p.conTiempo)} por visita</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>

          <section className="est-bloque">
            <h3>A qué hora entran</h3>
            <BarrasVerticales datos={est.horas} etiquetaCada={6} titulo="Visitas por hora del día" />
          </section>
        </>
      )}

      {est.sinEntrar.length > 0 && (
        <section className="est-bloque">
          <h3>Aún no han entrado ({est.sinEntrar.length})</h3>
          <ul className="sin-entrar">
            {est.sinEntrar.map((n) => <li key={n}>{n}</li>)}
          </ul>
        </section>
      )}

      <p className="est-nota">
        Cuenta una visita cada vez que alguien elige su nombre, vuelve a abrir la app o vuelve a
        usarla tras más de 30 minutos sin actividad.
        Las visitas anteriores al 7 de diciembre de 2026 solo contaban al elegir nombre.
        {est.dispositivos > 0 && ` Dispositivos distintos: ${est.dispositivos}.`}
      </p>
    </div>
  );
}

export default Estadisticas;
