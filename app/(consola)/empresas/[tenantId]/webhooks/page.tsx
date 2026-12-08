import Link from "next/link";
import { Webhook } from "lucide-react";
import { Button, Card, EmptyState, Etiqueta, Nota, PageHeader } from "@/components/ui";
import { formatearFecha, formatearNumero } from "@/lib/formato";
import { leerEmpresa, leerWebhooksSalientes } from "@/lib/operador";
import { DATO, FICHA, LISTA_FICHAS } from "../../../estilos";
import { Migas } from "../../../migas";
import { PestanasEmpresa } from "../pestanas";
import { DarDeBaja } from "./baja";
import { RegistroDeBaja } from "./registro-de-baja";
import { avisoDeBaja } from "./motivo";

export const metadata = { title: "Webhooks de la empresa — Conversa" };

/** Sólo origen y ruta: la consulta o el usuario de una URL pueden llevar un token, y para decidir una baja no hacen falta. */
function destino(url: string): string {
  try {
    const u = new URL(url);
    return `${u.origin}${u.pathname === "/" ? "" : u.pathname}`;
  } catch {
    return "(dirección ilegible)";
  }
}

function Cuenta({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="font-mono text-[11px] font-medium tracking-[0.12em] text-muted-foreground uppercase">{rotulo}</dt>
      <dd className={`${DATO} mt-0.5 text-sm text-ink`}>{children}</dd>
    </div>
  );
}

/**
 * Los endpoints de webhooks salientes de UNA empresa, con cuántas entregas tiene cada uno, y la baja de los que ya
 * no sirven. La API no manda ningún secreto y esta pantalla no lo pide.
 *
 * El nombre de la empresa sale de la lista de empresas del operador (no hay endpoint por id): una empresa que no
 * está ahí —un id inventado o ajeno— da 404, nunca otra cosa.
 */
export default async function WebhooksDeEmpresa({
  params,
  searchParams,
}: {
  params: Promise<{ tenantId: string }>;
  searchParams: Promise<{ baja?: string }>;
}) {
  const { tenantId } = await params;
  const { baja } = await searchParams;
  const empresa = await leerEmpresa(tenantId);
  const webhooks = await leerWebhooksSalientes(empresa.id);
  const aviso = avisoDeBaja(baja);

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow={<Migas href="/empresas">Empresas</Migas>}
        titulo="Webhooks"
        descripcion={
          <>
            de <b>{empresa.nombre}</b>
          </>
        }
        acciones={
          <Button asChild variant="outline">
            <Link href={`/empresas/${empresa.id}/entregas`}>Ver entregas</Link>
          </Button>
        }
      />
      <PestanasEmpresa tenantId={empresa.id} actual="webhooks" />
      <Nota tono="info">
        Dar de baja un endpoint desactiva el endpoint y cancela sus entregas pendientes y rendidas. Queda registrado quién lo hizo, cuándo y por qué. Las entregas que ya llegaron no se tocan.
      </Nota>
      {aviso ? (
        <div role="status">
          <Nota tono="ok">{aviso}</Nota>
        </div>
      ) : null}

      {webhooks.length === 0 ? (
        <Card className={FICHA}>
          <EmptyState icono={<Webhook className="size-5" aria-hidden />} titulo="Esta empresa no tiene ningún endpoint de webhooks." descripcion="Los endpoints los da de alta la propia empresa desde su panel." />
        </Card>
      ) : (
        <ul className={LISTA_FICHAS} aria-label="Endpoints">
          {webhooks.map((w) => (
            <li key={w.id} data-webhook={w.id} data-activo={w.activo ? "si" : "no"}>
              <Card className={FICHA}>
                <div className="flex flex-wrap items-baseline justify-between gap-3">
                  <span className="font-mono text-[13.5px] break-all text-ink">{destino(w.url)}</span>
                  <Etiqueta tono={w.activo ? "ok" : "neutro"}>{w.activo ? "Activo" : "Dado de baja"}</Etiqueta>
                </div>
                <dl className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,9rem),1fr))] gap-x-4 gap-y-3">
                  <Cuenta rotulo="Pendientes">{formatearNumero(w.entregas.pendientes)}</Cuenta>
                  <Cuenta rotulo="Rendidas">{formatearNumero(w.entregas.rendidas)}</Cuenta>
                  <Cuenta rotulo="Canceladas">{formatearNumero(w.entregas.canceladas)}</Cuenta>
                  <Cuenta rotulo="Alta">{formatearFecha(w.creado_en)}</Cuenta>
                </dl>
                {!w.activo ? <RegistroDeBaja baja_por={w.baja_por} baja_en={w.baja_en} baja_motivo={w.baja_motivo} /> : null}
                {w.activo || w.entregas.pendientes + w.entregas.rendidas > 0 ? (
                  <DarDeBaja tenantId={empresa.id} webhookId={w.id} destino={destino(w.url)} activo={w.activo} pendientes={w.entregas.pendientes} rendidas={w.entregas.rendidas} />
                ) : null}
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
