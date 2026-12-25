import { IdentidadEmpresa } from "@/componentes/identidad-empresa";
import { Inbox, Users } from "lucide-react";
import { Card, EmptyState, Nota, PageHeader } from "@/components/ui";
import { leerBandeja, leerEmpresa, leerModoBandeja } from "@/lib/operador";
import { FICHA } from "../../../estilos";
import { Migas } from "../../../migas";
import { PestanasEmpresa } from "../pestanas";
import { ListaAdministradores } from "./lista-administradores";
import { ModoDeLaBandeja } from "./modo";
import { ModoSinLeer } from "./modo-sin-leer";

export const metadata = { title: "Bandeja de la empresa — Novasis Conecta" };

/**
 * La bandeja de UNA empresa: dónde atiende (Chatwoot o la bandeja propia) y, aparte, la conexión con Chatwoot: si su cuenta existe, quiénes son sus ADMIN y, por cada uno que ya está en
 * Chatwoot, el enlace de ingreso (se muestra una vez). La lectura es sólo de la base de Novasis Conecta: con Chatwoot caído
 * esta pantalla carga igual; el error aparece recién al pedir un enlace, y sólo ahí.
 *
 * El nombre de la empresa sale de la lista de empresas del operador: un id inventado o ajeno da 404.
 */
export default async function BandejaDeEmpresa({ params }: { params: Promise<{ tenantId: string }> }) {
  const { tenantId } = await params;
  const empresa = await leerEmpresa(tenantId);
  const [bandeja, modo] = await Promise.all([leerBandeja(empresa.id), leerModoBandeja(empresa.id)]);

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

      {modo && (
        <>
          {modo === "NO_SE_PUDO_LEER" ? <ModoSinLeer /> : <ModoDeLaBandeja tenantId={empresa.id} empresa={empresa.nombre} actual={modo} />}
          <h2 className="mt-2 font-display text-base font-semibold text-ink">Conexión con Chatwoot</h2>
        </>
      )}
      {!bandeja.habilitada ? (
        <Card className={FICHA}>
          <EmptyState icono={<Inbox className="size-5" aria-hidden />} titulo={modo ? "La conexión con Chatwoot no está habilitada en este servidor." : "La bandeja no está habilitada en este servidor."} />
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
            <ListaAdministradores tenantId={empresa.id} administradores={bandeja.administradores} cuentaCreada={bandeja.cuenta_creada} />
          )}
        </>
      )}
    </div>
  );
}
