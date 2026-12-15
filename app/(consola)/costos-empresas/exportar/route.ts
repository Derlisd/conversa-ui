import { ErrorApi, apiFetch } from "@/lib/api";
import { MES, esCsvParcial, nombreDeArchivo } from "@/lib/costos-operador";
import { leerSesion } from "@/lib/sesion";

/**
 * La exportación contable del mes (`GET /operador/costos/exportar.csv`). Pasa por acá para que la llamada salga del servidor con la
 * sesión: el token no llega nunca al navegador (que solo sigue un enlace común). Sin sesión, o con una sesión que no es de operador
 * (la API contesta 404), no devuelve dato alguno: la ruta se hace pasar por inexistente.
 *
 * `apiFetch` entrega el cuerpo como texto, sin los encabezados de la API: el BOM (que Excel necesita para los acentos) se repone
 * acá, y «parcial» se lee de la primera fila del propio archivo (`Parcial hasta …`).
 */
const BOM = "\uFEFF";
const NO_ENCONTRADO = () => new Response("No encontrado", { status: 404, headers: { "Cache-Control": "no-store" } });

export async function GET(request: Request) {
  if (!(await leerSesion())) return NO_ENCONTRADO();
  const mes = new URL(request.url).searchParams.get("mes") ?? "";
  if (!MES.test(mes)) return new Response("El mes tiene que ser AAAA-MM", { status: 400, headers: { "Cache-Control": "no-store" } });
  let cuerpo: unknown;
  try {
    cuerpo = await apiFetch<unknown>(`/operador/costos/exportar.csv?mes=${encodeURIComponent(mes)}`);
  } catch (error) {
    if (error instanceof ErrorApi && error.status === 429) return new Response("Demasiados pedidos seguidos. Esperá un momento.", { status: 429, headers: { "Cache-Control": "no-store" } });
    if (error instanceof ErrorApi && error.status === 400) return new Response("No se pudo armar esa exportación.", { status: 400, headers: { "Cache-Control": "no-store" } });
    // 404 (no es operador), 401 y todo lo demás: nada de datos y nada del motivo.
    return NO_ENCONTRADO();
  }
  if (typeof cuerpo !== "string") return NO_ENCONTRADO();
  const csv = cuerpo.startsWith(BOM) ? cuerpo : BOM + cuerpo;
  return new Response(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${nombreDeArchivo(mes)}"`,
      "Cache-Control": "no-store",
      "X-Parcial": esCsvParcial(csv) ? "true" : "false",
    },
  });
}
