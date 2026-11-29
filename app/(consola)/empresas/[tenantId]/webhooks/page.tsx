import Link from "next/link";
import { notFound } from "next/navigation";
import { formatearFecha, formatearNumero } from "@/lib/formato";
import { leerEmpresas, leerWebhooksSalientes } from "@/lib/operador";
import estilos from "../../empresas.module.css";
import { DarDeBaja } from "./baja";
import { RegistroDeBaja } from "./registro-de-baja";
import { avisoDeBaja } from "./motivo";
import propios from "./webhooks.module.css";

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
  const empresa = (await leerEmpresas()).find((e) => e.id === tenantId);
  if (!empresa) notFound();
  const webhooks = await leerWebhooksSalientes(empresa.id);
  const aviso = avisoDeBaja(baja);

  return (
    <>
      <Link href="/empresas" className={estilos.atras}>
        ← Empresas
      </Link>
      <div className={estilos.encabezado}>
        <div>
          <h1>Webhooks</h1>
          <p className={estilos.sub}>
            de <b>{empresa.nombre}</b>
          </p>
        </div>
        <Link href={`/empresas/${empresa.id}/entregas`} className={estilos.secundario}>
          Ver entregas
        </Link>
      </div>
      <p className={propios.nota}>
        Dar de baja un endpoint desactiva el endpoint y cancela sus entregas pendientes y rendidas. Queda registrado quién lo hizo, cuándo y por qué. Las entregas que ya llegaron no se tocan.
      </p>
      {aviso ? (
        <p role="status" className={`${estilos.aviso} ${estilos.bien}`}>
          {aviso}
        </p>
      ) : null}

      {webhooks.length === 0 ? (
        <p className={propios.vacio}>Esta empresa no tiene ningún endpoint de webhooks.</p>
      ) : (
        <ul className={propios.lista} aria-label="Endpoints">
          {webhooks.map((w) => (
            <li key={w.id} className={propios.ficha} data-webhook={w.id} data-activo={w.activo ? "si" : "no"}>
              <div className={propios.cabeza}>
                <span className={propios.url}>{destino(w.url)}</span>
                <span className={propios.estado} data-activo={w.activo ? "si" : "no"}>
                  {w.activo ? "Activo" : "Dado de baja"}
                </span>
              </div>
              <dl className={propios.cuentas}>
                <div>
                  <dt>Pendientes</dt>
                  <dd>{formatearNumero(w.entregas.pendientes)}</dd>
                </div>
                <div>
                  <dt>Rendidas</dt>
                  <dd>{formatearNumero(w.entregas.rendidas)}</dd>
                </div>
                <div>
                  <dt>Canceladas</dt>
                  <dd>{formatearNumero(w.entregas.canceladas)}</dd>
                </div>
                <div>
                  <dt>Alta</dt>
                  <dd>{formatearFecha(w.creado_en)}</dd>
                </div>
              </dl>
              {/* `undefined`: la API todavía no manda el registro; `null`: lo mandó y no hay nada. Sólo el segundo se dice. */}
              {!w.activo && w.baja_por !== undefined ? (
                <RegistroDeBaja baja_por={w.baja_por} baja_en={w.baja_en ?? null} baja_motivo={w.baja_motivo ?? null} />
              ) : null}
              {w.activo || w.entregas.pendientes + w.entregas.rendidas > 0 ? (
                <DarDeBaja tenantId={empresa.id} webhookId={w.id} destino={destino(w.url)} activo={w.activo} pendientes={w.entregas.pendientes} rendidas={w.entregas.rendidas} />
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
