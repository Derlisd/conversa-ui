import type { MiEmpresa } from "@/lib/panel";
import estilos from "./aviso-de-exceso.module.css"; // el mismo estilo de aviso, a propósito: no hay un segundo

/**
 * "Tu empresa está suspendida", o nada. No habla de consumo, así que NO va dentro de la sección "Consumo del mes".
 *
 * Se ve de verdad desde la deuda 33: una empresa suspendida entra al panel, pero su sesión sólo abre `GET /mi-empresa`. Por
 * eso el aviso dice las dos consecuencias que la persona va a encontrar: las llaves de API no funcionan (`ApiKeyGuard`
 * rechaza el tenant suspendido) y las demás secciones del panel no se abren (las manda de vuelta acá).
 *
 * No promete un canal de contacto ("escribinos a…"): el panel no tiene ninguno, y inventarlo sería prometer algo que no existe.
 */
export function AvisoDeSuspension({ empresa }: { empresa: Pick<MiEmpresa, "estado"> }) {
  if (empresa.estado !== "SUSPENDIDO") return null;
  return (
    <div className={estilos.aviso} role="status">
      <p>Tu empresa está suspendida.</p>
      <p>Mientras lo esté, tus llaves de API no funcionan, y de este panel sólo podés ver esta pantalla.</p>
    </div>
  );
}
