import { connection } from "next/server";
import { Alertas } from "@/componentes/alerta";
import { TablaEmpresas } from "@/componentes/tabla-empresas";
import { agruparPorEmpresa, calcularAlertas, empresasConAlerta } from "@/lib/alertas";
import { formatearDiaLargo, formatearHora, resumenDeHoy } from "@/lib/formato";
import { leerTablero } from "@/lib/operador";
import estilos from "./hoy.module.css";

export const metadata = { title: "Hoy — Conversa" };

/**
 * "Hoy": la pantalla por la que la consola existe. Avisa de un problema antes
 * de que suene el teléfono, así que lo que necesita acción va ARRIBA, con su
 * botón, y la tabla queda debajo como contexto.
 *
 * Server Component que llama a `apiFetch` (vía `leerTablero`) directo, sin capa
 * intermedia (Pattern 1 de Next para lecturas). Trae TODAS las empresas, sin
 * paginar y a propósito: las alertas no se pueden calcular sobre una página.
 *
 * Una falla de la API **lanza** (la atrapa `../error.tsx`); no se pinta "nada
 * necesita tu atención" sobre un tablero que no se pudo leer.
 */
export default async function Hoy() {
  // Con cacheComponents, leer la hora antes del dato dinámico es "valor inestable" al prerenderizar.
  await connection();
  const ahora = new Date();
  const filas = await leerTablero(ahora);
  const alertas = calcularAlertas(filas, ahora);
  const conAlerta = empresasConAlerta(alertas);
  // Las que necesitan algo van primero en la tabla (el resto sigue por nombre,
  // el orden del API): con decenas de empresas, la que está mal no puede quedar
  // en la página dos de un scroll. `sort` es estable.
  const ordenadas = [...filas].sort((a, b) => Number(conAlerta.has(b.id)) - Number(conAlerta.has(a.id)));

  return (
    <>
      <div className={estilos.encabezado}>
        <div>
          <h1>Hoy</h1>
          <p className={estilos.sub}>{resumenDeHoy(filas.length, conAlerta.size, alertas.some((a) => a.empresaId === null))}</p>
        </div>
        <p className={estilos.reloj}>
          {formatearDiaLargo(ahora)}
          <br />
          {formatearHora(ahora)} — datos de este momento
        </p>
      </div>

      <h2 id="titulo-alertas" className={estilos.ojo}>
        Necesita tu atención
      </h2>
      <Alertas grupos={agruparPorEmpresa(alertas, filas)} />

      <TablaEmpresas filas={ordenadas} />
    </>
  );
}
