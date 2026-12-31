import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { connection } from "next/server";
import { BookOpenCheck, MessageCircleQuestion } from "lucide-react";
import { Button, PageHeader } from "@/components/ui";
import { leerCanalesSiSePuede, leerSiSePuede } from "@/lib/alcance-servidor";
import { leerPagosOpcionales } from "@/lib/bot-pagos";
import { cambiosPorDecidir, leerMiBot, leerPagosDelBot, leerPlantillasDelBot } from "@/lib/panel";
import { FormularioBot } from "@/componentes/formulario-bot";
import { leerPersona } from "@/lib/persona-del-panel";
import { PantallaDeLaPersona } from "../pantalla-de-la-persona";
import { esDiagnostico } from "@/lib/diagnostico-bot";
import { esAvisosBotPanel } from "@/lib/avisos-bot";
import { AjustesDeAvisos } from "./avisos";
import { DiagnosticoDelBot } from "./diagnostico";
import { guardarBotAction, probarBotAction } from "./acciones";

export const metadata = { title: "Bot — Novasis Conecta" };

/** Las plantillas son opcionales: si fallan, la pantalla sigue (un 401 o un redirect sí se propagan). */
async function leerPlantillasOpcionales(): Promise<Awaited<ReturnType<typeof leerPlantillasDelBot>>> {
  try {
    return await leerPlantillasDelBot();
  } catch (error) {
    unstable_rethrow(error);
    return {};
  }
}

/** El bot de MI empresa: si responde, de qué rubro, con qué información y herramientas y en qué horario. Una lectura (`GET /panel/bot`). */
export default async function Bot() {
  await connection();
  const persona = await leerPersona();
  const [bot, plantillas, pagos, cambios, canales, crm, diagnostico, avisos] = await Promise.all([
    leerMiBot(),
    leerPlantillasOpcionales(),
    leerPagosOpcionales(leerPagosDelBot),
    cambiosPorDecidir(),
    // Estas dos son solo para avisar qué opción hoy no tiene efecto.
    leerCanalesSiSePuede(),
    leerSiSePuede<{ captura_leads?: boolean }>("/panel/integracion-crm"),
    leerSiSePuede<unknown>("/panel/bot/diagnostico"),
    leerSiSePuede<unknown>("/panel/bot/avisos"),
  ]);
  return (
    <PantallaDeLaPersona>
        <div className="flex flex-col gap-6">
        <PageHeader eyebrow="Configuración" titulo="Bot" descripcion="Un asistente que responde las consultas de tus clientes y te pasa la conversación cuando hace falta una persona." />
        <DiagnosticoDelBot datos={esDiagnostico(diagnostico) ? diagnostico : null} />
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-card p-4">
          <BookOpenCheck aria-hidden className="size-5 shrink-0 text-primary" />
          <div className="min-w-0 flex-1 basis-56 text-sm">
            <p className="font-semibold">Guía de venta</p>
            <p className="text-muted-foreground">Qué pregunta el bot y qué ofrece primero en cada categoría de tu tienda.</p>
          </div>
          <Button asChild variant="outline">
            <Link href="/bot/guia">Configurar la guía</Link>
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-card p-4">
          <MessageCircleQuestion aria-hidden className="size-5 shrink-0 text-primary" />
          <div className="min-w-0 flex-1 basis-56 text-sm">
            <p className="font-semibold">Enseñale al bot</p>
            {cambios > 0 && <p className="font-medium text-warn-ink">Tu página cambió: {cambios === 1 ? "hay 1 respuesta" : `hay ${cambios} respuestas`} para actualizar.</p>}
            <p className="text-muted-foreground">Con tu página, un PDF o un TXT, y con las preguntas reales que no supo responder.</p>
          </div>
          <Button asChild variant="outline">
            <Link href="/bot/aprender">Enseñarle</Link>
          </Button>
        </div>
        {esAvisosBotPanel(avisos) && <AjustesDeAvisos datos={avisos} />}
        <FormularioBot bot={bot} plantillas={plantillas} pagos={pagos.pagos} avisoSinErp={pagos.sinErp} entregas={pagos.entregas} guardar={guardarBotAction.bind(null, persona)} probar={probarBotAction.bind(null, persona)} canales={canales} capturaLeads={crm?.captura_leads ?? null} />
        </div>
      </PantallaDeLaPersona>
  );
}
