import Link from "next/link";
import { connection } from "next/server";
import { Button, PageHeader } from "@/components/ui";
import { formatearFecha } from "@/lib/formato";
import { leerMisLlaves } from "@/lib/panel";
import { PantallaDeLaPersona } from "../pantalla-de-la-persona";
import { FILTROS_DE_LLAVES, estadoDeLlaves, etiquetaDePermiso, etiquetaDeTipo } from "./catalogo";
import { CrearLlave } from "./crear";
import { TablaLlaves, type FilaLlave } from "./tabla";

export const metadata = { title: "Llaves de API — Novasis Conecta" };

/**
 * Las llaves de API de MI empresa: quién puede mandar mensajes en mi nombre. Una lectura (`GET /api-keys`): la API no manda
 * el hash ni el secreto, sólo el comienzo de cada llave. Se listan las activas; el filtro muestra también las revocadas.
 *
 * A la tabla (Client Component) NO se le pasa la llave entera: se eligen a mano los campos que se pintan, ya formateados. Si
 * la API empezara a mandar un campo de más (el hash), no viajaría al navegador por acá.
 */
export default async function Llaves({ searchParams }: { searchParams: Promise<{ estado?: string | string[] }> }) {
  await connection();
  const estado = estadoDeLlaves((await searchParams).estado);
  const llaves = await leerMisLlaves(estado);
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
    <PantallaDeLaPersona>
      <div className="flex flex-col gap-6">
        <PageHeader
          eyebrow="Accesos"
          titulo="Llaves de API"
          descripcion="Con una llave, un sistema tuyo puede usar Novasis Conecta en nombre de tu empresa. Revocá la que ya no uses."
        />
        {/* Enlaces, no botones: el filtro vive en la URL (se comparte, anda con «Atrás» y no pide JavaScript). */}
        <nav aria-label="Filtrar llaves por estado" className="flex flex-wrap gap-2">
          {FILTROS_DE_LLAVES.map((f) => (
            <Button key={f.valor} asChild size="sm" variant={f.valor === estado ? "secondary" : "outline"}>
              <Link href={f.valor === "activas" ? "/llaves" : `/llaves?estado=${f.valor}`} aria-current={f.valor === estado ? "page" : undefined}>
                {f.etiqueta}
              </Link>
            </Button>
          ))}
        </nav>
        <TablaLlaves filas={filas} estado={estado} />
        <CrearLlave />
      </div>
    </PantallaDeLaPersona>
  );
}
