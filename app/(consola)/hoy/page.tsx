import { Alertas } from "@/componentes/alerta";
import { TablaEmpresas } from "@/componentes/tabla-empresas";
import { calcularAlertas } from "@/lib/alertas";
import { cantidadEnPalabras, formatearDiaLargo, formatearHora } from "@/lib/formato";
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
  const filas = await leerTablero();
  const alertas = calcularAlertas(filas);
  const conAlerta = new Set(alertas.map((a) => a.empresaId));
  // Las que necesitan algo van primero en la tabla (el resto sigue por nombre,
  // el orden del API): con decenas de empresas, la que está mal no puede quedar
  // en la página dos de un scroll. `sort` es estable.
  const ordenadas = [...filas].sort((a, b) => Number(conAlerta.has(b.id)) - Number(conAlerta.has(a.id)));
  const ahora = new Date();

  return (
    <>
      <div className={estilos.encabezado}>
        <div>
          <h1>Hoy</h1>
          <p className={estilos.sub}>{resumen(filas.length, conAlerta.size)}</p>
        </div>
        <p className={estilos.reloj}>
          {formatearDiaLargo(ahora)}
          <br />
          {formatearHora(ahora)} — datos de este momento
        </p>
      </div>

      <p className={estilos.ojo}>Necesita tu atención</p>
      <Alertas alertas={alertas} />

      <TablaEmpresas filas={ordenadas} />
    </>
  );
}

function resumen(empresas: number, conAlerta: number): string {
  if (empresas === 0) return "Todavía no hay ninguna empresa dada de alta.";
  const total = empresas === 1 ? "Una empresa conectada." : `${cantidadEnPalabras(empresas)} empresas conectadas.`;
  if (conAlerta === 0) return `${total} Ninguna necesita que hagas algo.`;
  if (conAlerta === 1) return `${total} Una necesita que hagas algo.`;
  return `${total} ${cantidadEnPalabras(conAlerta)} necesitan que hagas algo.`;
}
