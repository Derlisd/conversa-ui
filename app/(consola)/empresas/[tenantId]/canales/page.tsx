import { IdentidadEmpresa } from "@/componentes/identidad-empresa";
import Link from "next/link";
import { Plus, Radio } from "lucide-react";
import { Button, Card, EmptyState, Etiqueta, Nota, PageHeader } from "@/components/ui";
import { ChipCanal } from "@/componentes/chip-canal";
import { nombreDeCanal } from "@/lib/alertas";
import { formatearFecha } from "@/lib/formato";
import { leerCanales, leerEmpresa, leerFilaTablero, leerPlantillasAviso, type EstadoCanales } from "@/lib/operador";
import { DATO, FICHA, LISTA_FICHAS } from "../../../estilos";
import { Migas } from "../../../migas";
import { PestanasEmpresa } from "../pestanas";
import { BajaDeCanal } from "./baja";
import { esProveedor } from "./campos";
import { PlantillasAviso } from "./plantillas-aviso";
import { RenovarCredenciales } from "./renovar";
import { VerifyToken } from "./verify-token";

export const metadata = { title: "Canales de la empresa — Novasis Conecta" };

/** Un dato de la ficha: rótulo en eyebrow arriba, valor abajo. */
function Dato({ rotulo, children, mono = false }: { rotulo: string; children: React.ReactNode; mono?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="font-mono text-[11px] font-medium tracking-[0.12em] text-muted-foreground uppercase">{rotulo}</dt>
      <dd className={mono ? `${DATO} mt-0.5 text-[12.5px] break-all text-ink` : "mt-0.5 text-sm text-ink"}>{children}</dd>
    </div>
  );
}

/**
 * Los canales de UNA empresa. Nada de lo que se renderiza acá puede contener una credencial: la
 * API no las devuelve (`CanalPublicoFila` no las lleva) y esta pantalla no las pide. El verify
 * token tampoco: se pide con un botón (`verify-token.tsx`), nunca al cargar.
 *
 * El nombre de la empresa sale de la lista de empresas del operador (no hay endpoint por id): una
 * empresa que no está ahí —un id inventado o ajeno— da 404, nunca otra cosa.
 */
export default async function CanalesDeEmpresa({
  params,
  searchParams,
}: {
  params: Promise<{ tenantId: string }>;
  searchParams: Promise<{ alta?: string; estado?: string; aviso?: string }>;
}) {
  const { tenantId } = await params;
  const { alta, estado: estadoCrudo, aviso } = await searchParams;
  const estado: EstadoCanales = estadoCrudo === "baja" || estadoCrudo === "todos" ? estadoCrudo : "activos";
  const empresa = await leerEmpresa(tenantId);
  const canales = await leerCanales(empresa.id, estado);
  const plantillas = new Map(
    await Promise.all(canales.filter((c) => c.proveedor === "META_CLOUD").map(async (c) => [c.id, await leerPlantillasAviso(empresa.id, c.id)] as const)),
  );
  // Cuál canal falla lo dice el tablero (`canales[].fallando`), el MISMO dato que dibuja el chip roto en "Hoy" y que
  // dispara la alerta "Ver canales": se lee acá, fresco, no se arrastra por la URL (que podría quedar vieja o mentir).
  // Sólo la fila de ESTA empresa (`tenant_id`): pedir el tablero de todas costaba lo mismo que "Hoy" en cada visita.
  const delTablero = new Map(((await leerFilaTablero(empresa.id))?.canales ?? []).map((c) => [c.id, c]));
  const fallando = new Set([...delTablero.values()].filter((c) => c.fallando).map((c) => c.id));
  // El estado de la sesión sale del MISMO tablero que el chip de "Hoy": las dos pantallas dicen lo mismo. Un canal que el
  // tablero no trae (recién creado) no está medido: "no se puede saber", nunca "sano".
  const SIN_MEDIR = { estado: null, en: null, desde: null, rancio: true } as const;

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow={<Migas href="/empresas">Empresas</Migas>}
        titulo="Canales"
        descripcion={
          <>
            de <b>{empresa.nombre}</b>
            <IdentidadEmpresa slug={empresa.slug} ruc={empresa.ruc} />
          </>
        }
        acciones={
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline">
              <Link href={`/empresas/${empresa.id}/canales/redes`}>Conectar Instagram y Facebook</Link>
            </Button>
            <Button asChild>
              <Link href={`/empresas/${empresa.id}/canales/nuevo`}>
                <Plus aria-hidden />
                Dar de alta un canal
              </Link>
            </Button>
          </div>
        }
      />
      <PestanasEmpresa tenantId={empresa.id} actual="canales" />
      {alta === "1" ? (
        <div role="status">
          <Nota tono="ok">Canal dado de alta. Si es de Meta, pedí abajo su verify token para terminar de conectarlo.</Nota>
        </div>
      ) : null}

      {aviso === "sin-suscripcion" ? (
        <div role="status">
          <Nota tono="warn">El canal quedó activo, pero Meta no aceptó volver a avisarnos de los mensajes de la página. Renová el token del canal para reponerlo.</Nota>
        </div>
      ) : null}

      <nav aria-label="Filtrar canales" className="flex flex-wrap gap-1.5">
        {(["activos", "baja", "todos"] as const).map((f) => (
          <Button key={f} asChild size="sm" variant={f === estado ? "default" : "outline"}>
            <Link href={f === "activos" ? `/empresas/${empresa.id}/canales` : `/empresas/${empresa.id}/canales?estado=${f}`} aria-current={f === estado ? "page" : undefined}>
              {f === "activos" ? "Activos" : f === "baja" ? "De baja" : "Todos"}
            </Link>
          </Button>
        ))}
      </nav>

      {canales.length === 0 ? (
        <Card className={FICHA}>
          <EmptyState
            icono={<Radio className="size-5" aria-hidden />}
            titulo={estado === "baja" ? "Esta empresa no tiene canales dados de baja." : estado === "activos" ? "Esta empresa no tiene canales activos." : "Esta empresa todavía no tiene ningún canal."}
            descripcion={estado === "baja" ? undefined : "Dá de alta uno para que pueda recibir y enviar mensajes; los dados de baja están en «De baja»."}
          />
        </Card>
      ) : (
        <ul className={LISTA_FICHAS} aria-label="Canales">
          {canales.map((c) => (
            <li key={c.id} data-fallando={fallando.has(c.id) ? "si" : "no"}>
              <Card className={FICHA}>
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="font-display text-base font-semibold text-ink">{nombreDeCanal(c.tipo, c.proveedor)}</h2>
                  {c.dado_de_baja ? <Etiqueta tono="warn">Dado de baja</Etiqueta> : null}
                  <ChipCanal tipo={c.tipo} fallando={fallando.has(c.id)} chequeo={delTablero.get(c.id)?.chequeo ?? SIN_MEDIR} />
                </div>
                {c.dado_de_baja ? (
                  <Nota tono="warn">
                    Este canal está dado de baja{c.baja_en ? ` desde el ${formatearFecha(c.baja_en)}` : ""}: no recibe ni envía mensajes.
                    {c.baja_motivo ? <> Motivo: {c.baja_motivo}</> : null}
                  </Nota>
                ) : null}
                {fallando.has(c.id) ? <Nota tono="bad">Este canal tiene mensajes fallidos en las últimas 24 horas.</Nota> : null}
                <dl className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,13rem),1fr))] gap-x-4 gap-y-3">
                  <Dato rotulo="Identificador" mono>
                    {c.identificador}
                  </Dato>
                  <Dato rotulo="Identificador externo" mono>
                    {c.identificador_externo ?? <span className="text-muted-foreground">—</span>}
                  </Dato>
                  <Dato rotulo="Credenciales">{c.credencial_modo === "TENANT" ? "De la empresa" : "De la plataforma"}</Dato>
                  <Dato rotulo="Alta" mono>
                    {formatearFecha(c.creado_en)}
                  </Dato>
                  <Dato rotulo="Id" mono>
                    {c.id}
                  </Dato>
                </dl>
                <div className="flex flex-wrap gap-2 border-t border-line pt-3">
                  <BajaDeCanal tenantId={empresa.id} canalId={c.id} identificador={c.identificador} dadoDeBaja={c.dado_de_baja} />
                </div>
                {esProveedor(c.proveedor) && !c.dado_de_baja ? (
                  <div className="flex flex-col gap-3 border-t border-line pt-3">
                    {c.proveedor === "META_CLOUD" ? <VerifyToken tenantId={empresa.id} canalId={c.id} /> : null}
                    {c.proveedor === "META_CLOUD" ? <PlantillasAviso tenantId={empresa.id} canalId={c.id} iniciales={plantillas.get(c.id) ?? null} /> : null}
                    <RenovarCredenciales tenantId={empresa.id} canalId={c.id} proveedor={c.proveedor} />
                  </div>
                ) : null}
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
