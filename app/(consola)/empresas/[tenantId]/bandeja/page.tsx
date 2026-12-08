import { IdentidadEmpresa } from "@/componentes/identidad-empresa";
import { Inbox, Users } from "lucide-react";
import { Card, EmptyState, Etiqueta, Nota, PageHeader } from "@/components/ui";
import { leerBandeja, leerEmpresa } from "@/lib/operador";
import { FICHA, LISTA_FICHAS } from "../../../estilos";
import { Migas } from "../../../migas";
import { PestanasEmpresa } from "../pestanas";
import { GenerarEnlace } from "./enlace";

export const metadata = { title: "Bandeja de la empresa — Conversa" };

/**
 * La bandeja (Chatwoot) de UNA empresa: si su cuenta existe, quiénes son sus ADMIN y, por cada uno que ya está en
 * Chatwoot, el enlace de ingreso (se muestra una vez). La lectura es sólo de la base de Conversa: con Chatwoot caído
 * esta pantalla carga igual; el error aparece recién al pedir un enlace, y sólo ahí.
 *
 * El nombre de la empresa sale de la lista de empresas del operador: un id inventado o ajeno da 404.
 */
export default async function BandejaDeEmpresa({ params }: { params: Promise<{ tenantId: string }> }) {
  const { tenantId } = await params;
  const empresa = await leerEmpresa(tenantId);
  const bandeja = await leerBandeja(empresa.id);

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow={<Migas href="/empresas">Empresas</Migas>}
        titulo="Bandeja"
        descripcion={
          <>
            de <b>{empresa.nombre}</b>
            <IdentidadEmpresa slug={empresa.slug} ruc={empresa.ruc} />
          </>
        }
      />
      <PestanasEmpresa tenantId={empresa.id} actual="bandeja" />

      {!bandeja.habilitada ? (
        <Card className={FICHA}>
          <EmptyState icono={<Inbox className="size-5" aria-hidden />} titulo="La bandeja no está habilitada en este servidor." />
        </Card>
      ) : (
        <>
          <div data-cuenta={bandeja.cuenta_creada ? "si" : "no"}>
            <Nota tono={bandeja.cuenta_creada ? "ok" : "info"}>
              {bandeja.cuenta_creada
                ? "La cuenta de la bandeja de esta empresa existe."
                : "La cuenta de la bandeja de esta empresa todavía no se creó: se crea sola cuando la empresa conecta su primer canal."}
            </Nota>
          </div>
          {bandeja.administradores.length === 0 ? (
            <Card className={FICHA}>
              <EmptyState icono={<Users className="size-5" aria-hidden />} titulo="Esta empresa no tiene administradores." />
            </Card>
          ) : (
            <ul className={LISTA_FICHAS} aria-label="Administradores">
              {bandeja.administradores.map((a) => (
                <li key={a.usuario_id} data-usuario={a.usuario_id}>
                  <Card className={FICHA}>
                    <div className="flex flex-wrap items-baseline justify-between gap-3">
                      <span className="font-mono text-[13.5px] break-all text-ink">{a.email}</span>
                      <span data-en={a.en_chatwoot ? "si" : "no"}>
                        <Etiqueta tono={a.en_chatwoot ? "ok" : "neutro"}>{a.en_chatwoot ? "En la bandeja" : "Sin acceso todavía"}</Etiqueta>
                      </span>
                    </div>
                    {a.en_chatwoot && bandeja.cuenta_creada ? <GenerarEnlace tenantId={empresa.id} usuarioId={a.usuario_id} email={a.email} /> : null}
                  </Card>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
