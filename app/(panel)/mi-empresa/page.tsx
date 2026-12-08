import Link from "next/link";
import { connection } from "next/server";
import { BarraDeTecho } from "@/componentes/barra-techo";
import { AvisoDeExceso } from "@/componentes/aviso-de-exceso";
import { AvisoDeSuspension } from "@/componentes/aviso-de-suspension";
import { Card, CardContent, CardHeader, CardTitle, PageHeader } from "@/components/ui";
import { leerMiEmpresa } from "@/lib/panel";

export const metadata = { title: "Mi empresa — Novasis Conecta" };

const ENLACE = "font-medium text-primary underline-offset-4 hover:underline";

/**
 * El panel del tenant: ¿cómo está mi empresa? Una sola lectura (`GET /mi-empresa`); el consumo y el techo salen
 * de ella con `BarraDeTecho`, que ya sabe que `null` y `0` son "Sin techo". Error y carga: `../error.tsx` y `loading.tsx`.
 */
export default async function MiEmpresa() {
  await connection();
  const empresa = await leerMiEmpresa();
  return (
    <div className="flex flex-col gap-5">
      <PageHeader titulo={empresa.nombre} descripcion="El panel de tu empresa." />
      <AvisoDeSuspension empresa={empresa} />
      <Card className="gap-4 py-5" role="region" aria-label="Consumo del mes">
        <CardHeader>
          <CardTitle>
            <h2 className="font-display text-base font-semibold">Consumo de este mes</h2>
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <BarraDeTecho nombre={empresa.nombre} enviados={empresa.consumo_del_mes} techo={empresa.techo_mensual} />
          <AvisoDeExceso empresa={empresa} />
        </CardContent>
      </Card>
      {/* Suspendida, estas secciones no se abren (la API sólo le deja leer esta pantalla): ofrecerlas sería mandarla a un
          enlace que la trae de vuelta acá. */}
      {empresa.estado === "SUSPENDIDO" ? null : (
        <Card className="gap-3 py-5 text-sm">
          <CardContent className="flex flex-col gap-2">
            <p>
              <Link href="/canales" className={ENLACE}>
                Ver los canales de tu empresa
              </Link>
            </p>
            <p className="text-muted-foreground">
              Quién puede mandar en tu nombre:{" "}
              <Link href="/llaves" className={ENLACE}>
                llaves de API
              </Link>
              ,{" "}
              <Link href="/hosts" className={ENLACE}>
                hosts permitidos
              </Link>{" "}
              y{" "}
              <Link href="/webhooks" className={ENLACE}>
                webhooks
              </Link>
              .
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
