import type { MiEmpresa } from "@/lib/panel";
import estilos from "./aviso-de-exceso.module.css"; // el mismo estilo de aviso, a propósito: no hay un segundo

/**
 * "Tu empresa está suspendida", o nada. No habla de consumo, así que NO va dentro de la sección "Consumo del mes".
 *
 * **Hoy esta rama es inalcanzable**: `JwtStrategy` exige `estado: ACTIVO` en CADA request, así que una empresa suspendida da 401
 * antes de llegar a esta pantalla (la persona ve el login, no esto). La deuda está en la API: el día que se quiera que el
 * cliente suspendido vea su panel y SEPA por qué, la API tiene que dejarlo pasar a `GET /mi-empresa` y recién entonces este
 * aviso se ve. Mientras tanto queda, escrito y con test, para que ese cambio no se encuentre con una pantalla muda.
 *
 * No promete un canal de contacto ("escribinos a…"): el panel no tiene ninguno, y inventarlo sería prometer algo que no existe.
 */
export function AvisoDeSuspension({ empresa }: { empresa: Pick<MiEmpresa, "estado"> }) {
  if (empresa.estado !== "SUSPENDIDO") return null;
  return (
    <div className={estilos.aviso} role="status">
      <p>Tu empresa está suspendida.</p>
    </div>
  );
}
