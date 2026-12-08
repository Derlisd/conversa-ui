import { ErrorApi, apiFetch } from "@/lib/api";
import { leerSesion } from "@/lib/sesion";
import { UUID } from "@/lib/formulario";

/** Descarga los datos de un contacto como JSON (`GET /operador/empresas/:id/contactos/:id/exportar`). Sin sesión, 401; cualquier fallo de la API, sin detalle. */
export async function GET(_req: Request, { params }: { params: Promise<{ tenantId: string; contactoId: string }> }) {
  const { tenantId, contactoId } = await params;
  if (!(await leerSesion())) return new Response(null, { status: 401 });
  if (!UUID.test(tenantId) || !UUID.test(contactoId)) return new Response(null, { status: 404 });
  try {
    const datos = await apiFetch<unknown>(`/operador/empresas/${tenantId}/contactos/${contactoId}/exportar`);
    return new Response(JSON.stringify(datos, null, 2), {
      headers: { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": `attachment; filename="contacto-${contactoId}.json"`, "Cache-Control": "no-store" },
    });
  } catch (error) {
    return new Response(null, { status: error instanceof ErrorApi && error.status === 404 ? 404 : 502 });
  }
}
