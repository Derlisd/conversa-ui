import Link from "next/link";
import { connection } from "next/server";
import { Radio } from "lucide-react";
import { ChipCanal } from "@/componentes/chip-canal";
import { Button, Card, CardContent, CardHeader, CardTitle, EmptyState, Nota, PageHeader } from "@/components/ui";
import { nombreDeCanal } from "@/lib/alertas";
import { formatearFecha } from "@/lib/formato";
import { etiquetaDeClave } from "@/lib/credenciales";
import { leerMisCanales, type CanalDelPanel } from "@/lib/panel";
import { PantallaDeLaPersona } from "../pantalla-de-la-persona";
import { RenovarCredenciales } from "./renovar";

export const metadata = { title: "Canales — Novasis Conecta" };

/** Lo que la persona puede hacer con SUS credenciales, dicho antes de que lo intente. */
function Renovacion({ canal }: { canal: CanalDelPanel }) {
  if (canal.credencial_modo === "PLATAFORMA") {
    return <p className="text-[13px] text-muted-foreground">Las credenciales de este canal las administra Novasis Conecta: no hay nada que renovar desde acá.</p>;
  }
  if (!canal.renovable) {
    return (
      <p className="text-[13px] text-muted-foreground">
        Las credenciales de este canal las renueva el equipo de Novasis Conecta: escribinos y las cambiamos. Hay que cambiarlas todas juntas (
        {canal.credenciales_requeridas.map(etiquetaDeClave).join(", ")}).
      </p>
    );
  }
  return <RenovarCredenciales canalId={canal.id} claves={canal.credenciales_requeridas} conservables={canal.credenciales_conservables} proveedor={canal.proveedor} />;
}

function Dato({ etiqueta, children }: { etiqueta: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="mb-1 font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">{etiqueta}</dt>
      <dd className="m-0 font-mono text-[12.5px] tabular-nums [overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}

/** Meta nunca confirmó la dirección de avisos y nunca llegó un mensaje. Los de la plataforma se marcan confirmados al conectarlos. */
const faltaRecibir = (c: CanalDelPanel) => c.proveedor === "META_CLOUD" && !c.webhook_verificado_en && !c.ultimo_entrante_en;

const ConectarWhatsapp = () => (
  <Button asChild>
    <Link href="/canales/conectar-whatsapp">Conectar WhatsApp</Link>
  </Button>
);

/**
 * Los canales de MI empresa, con el estado que midió la sonda (el mismo chip que ve el operador). Una sola lectura
 * (`GET /mi-empresa/canales`): ninguna credencial viaja en ella, y la empresa la pone la sesión, no la URL.
 * Cada canal es una tarjeta (no una fila de tabla): lleva su estado, sus datos y un formulario propio de renovación.
 * Si la lectura falla, `../error.tsx` muestra el estado de error con Reintentar; `loading.tsx` es el de carga.
 */
export default async function Canales() {
  await connection();
  const canales = await leerMisCanales();
  return (
    <PantallaDeLaPersona>
      <div className="flex flex-col gap-5">
        <PageHeader titulo="Canales" descripcion="Por dónde habla tu empresa, y cómo está cada uno según lo último que medimos." acciones={canales.length > 0 ? <ConectarWhatsapp /> : null} />
        {canales.length === 0 ? (
          <Card className="py-2">
            <EmptyState icono={<Radio className="size-5" aria-hidden />} titulo="Tu empresa todavía no tiene ningún canal." descripcion="Conectá el número de tu empresa y empezá a recibir los mensajes de tus clientes acá. Te guiamos de a un paso." />
            <div className="flex justify-center pb-6">
              <ConectarWhatsapp />
            </div>
          </Card>
        ) : (
          <ul className="grid gap-4" aria-label="Canales">
            {canales.map((c) => (
              <li key={c.id}>
                <Card className="gap-4 py-5">
                  <CardHeader>
                    <CardTitle className="flex flex-wrap items-center gap-x-3 gap-y-2">
                      <h2 className="font-display text-base font-semibold">{nombreDeCanal(c.tipo, c.proveedor)}</h2>
                      <ChipCanal tipo={c.tipo} fallando={c.fallando} chequeo={c.chequeo} />
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="flex flex-col gap-4">
                    {c.fallando ? <Nota tono="warn">Este canal tiene mensajes fallidos en las últimas 24 horas.</Nota> : null}
                    {faltaRecibir(c) ? (
                      <Nota tono="warn">
                        Meta todavía no nos avisa los mensajes de este número.{" "}
                        <Link className="font-semibold underline underline-offset-2" href={`/canales/${c.id}/recibir`}>Terminar de configurarlo</Link>
                      </Nota>
                    ) : null}
                    <dl className="m-0 grid grid-cols-[repeat(auto-fill,minmax(min(100%,11rem),1fr))] gap-x-6 gap-y-3">
                      <Dato etiqueta="Identificador">{c.identificador}</Dato>
                      <Dato etiqueta="Medido">{c.chequeo.en ? formatearFecha(c.chequeo.en) : "nunca"}</Dato>
                      {c.recibe_entrantes ? (
                        <Dato etiqueta="Último mensaje recibido">{c.ultimo_entrante_en ? formatearFecha(c.ultimo_entrante_en) : "ninguno todavía"}</Dato>
                      ) : null}
                      <Dato etiqueta="Alta">{formatearFecha(c.creado_en)}</Dato>
                    </dl>
                    <div className="border-t border-line pt-4">
                      <Renovacion canal={c} />
                    </div>
                  </CardContent>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </div>
    </PantallaDeLaPersona>
  );
}
