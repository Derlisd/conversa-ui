import { connection } from "next/server";
import { PageHeader } from "@/components/ui";
import { formatearFecha } from "@/lib/formato";
import { leerMisLlaves } from "@/lib/panel";
import { etiquetaDePermiso, etiquetaDeTipo } from "./catalogo";
import { CrearLlave } from "./crear";
import { TablaLlaves, type FilaLlave } from "./tabla";

export const metadata = { title: "Llaves de API — Conversa" };

/**
 * Las llaves de API de MI empresa: quién puede mandar mensajes en mi nombre. Una lectura (`GET /api-keys`): la API no manda
 * el hash ni el secreto, sólo el comienzo de cada llave. Las revocadas siguen a la vista, marcadas.
 *
 * A la tabla (Client Component) NO se le pasa la llave entera: se eligen a mano los campos que se pintan, ya formateados. Si
 * la API empezara a mandar un campo de más (el hash), no viajaría al navegador por acá.
 */
export default async function Llaves() {
  await connection();
  const llaves = await leerMisLlaves();
  const filas: FilaLlave[] = llaves.map((l) => ({
    id: l.id,
    nombre: l.nombre,
    prefijo: l.key_prefix,
    permisos: l.scopes.map(etiquetaDePermiso).join(", "),
    canales: l.tipos_canal.map(etiquetaDeTipo).join(", "),
    ultimoUso: l.ultimo_uso_en ? formatearFecha(l.ultimo_uso_en) : "nunca se usó",
    creada: formatearFecha(l.creado_en),
    revocada: l.revocada_en ? formatearFecha(l.revocada_en) : null,
  }));
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Accesos"
        titulo="Llaves de API"
        descripcion="Con una llave, un sistema tuyo puede usar Conversa en nombre de tu empresa. Revocá la que ya no uses."
      />
      <TablaLlaves filas={filas} />
      <CrearLlave />
    </div>
  );
}
