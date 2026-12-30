"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useOptimistic, useState, useTransition } from "react";
import { Sparkles } from "lucide-react";
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, EmptyState, Input, Label, Nota, Switch, cn } from "@/components/ui";
import { Aviso } from "@/componentes/aviso-de-accion";
import { FILTROS, plano, sinConfigurar, type EstadoGuia, type FiltroGuia, type Guia, type GuiaDeVenta } from "@/lib/guia-venta";
import { usePersona } from "../../persona";
import { activarGuiaDeVentaAction, sugerirGuiaAction, type EstadoGuiaAccion } from "./acciones";
import { Ajustes } from "./ajustes";
import { TarjetaGuia } from "./tarjeta-guia";

/** Cada cuánto se vuelve a mirar mientras la IA arma sugerencias, y cuántas veces. */
const ESPERA_MS = 5_000;
const VUELTAS = 60;
const DE_A = 20;

function AvisoDeEstado({ estado }: { estado: EstadoGuia }) {
  if (estado === "LISTA") return null;
  if (estado === "SUGIRIENDO")
    return (
      <div role="status">
        <Nota>La IA está armando las sugerencias. Puede tardar un par de minutos: van a aparecer acá como borradores.</Nota>
      </div>
    );
  if (estado === "SIN_TIENDA")
    return (
      <Nota tono="warn">
        Todavía no podemos ver las categorías de tu tienda. Hace falta tener la tienda del ERP vinculada: revisá{" "}
        <Link href="/integracion-crm" className="font-medium underline">
          Integración CRM
        </Link>{" "}
        o pedinos ayuda.
      </Nota>
    );
  if (estado === "SIN_PRESUPUESTO")
    return (
      <Nota tono="warn">
        No queda presupuesto de IA este mes, así que no podemos sugerir. Podés configurar todo a mano, o revisar el tope en{" "}
        <Link href="/costos" className="font-medium underline">
          Costos
        </Link>
        .
      </Nota>
    );
  return <Nota tono="warn">Ahora no pudimos consultar tu catálogo, así que la lista puede estar incompleta. Recargá la página en unos minutos.</Nota>;
}

export function PantallaGuia({ guia }: { guia: GuiaDeVenta }) {
  const persona = usePersona();
  const router = useRouter();
  const [aviso, setAviso] = useState<EstadoGuiaAccion>({});
  const [avisoLista, setAvisoLista] = useState<EstadoGuiaAccion>({});
  const [cambiando, cambiar] = useTransition();
  const [sugiriendo, sugerir] = useTransition();
  const [activa, setActiva] = useOptimistic(guia.activa);
  const [texto, setTexto] = useState("");
  const [filtro, setFiltro] = useState<FiltroGuia>("todas");
  const [tope, setTope] = useState(DE_A);

  const armando = guia.estado === "SUGIRIENDO";
  useEffect(() => {
    if (!armando) return;
    let vueltas = 0;
    const reloj = setInterval(() => {
      if (++vueltas >= VUELTAS) clearInterval(reloj);
      router.refresh();
    }, ESPERA_MS);
    return () => clearInterval(reloj);
  }, [armando, router]);

  const sinIa = armando || guia.estado === "SIN_TIENDA" || guia.estado === "NO_DISPONIBLE";
  const faltan = guia.categorias.filter((c) => sinConfigurar(c) && !c.sugerida).length;
  const buscado = plano(texto.trim());
  const pasa = FILTROS.find((f) => f.valor === filtro)!.pasa;
  const visibles = guia.categorias.filter((c) => pasa(c) && (!buscado || plano([c.nombre, ...c.preguntas].join(" ")).includes(buscado)));
  const generalEnUso = guia.general.activa;

  const tarjeta = (g: Guia) => <TarjetaGuia key={g.clave} guia={g} generalEnUso={generalEnUso} guiaEncendida={activa} puedeSugerir={!sinIa} />;

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <Card>
        <CardContent className="flex flex-col gap-3">
          <div className="flex items-start gap-3">
            <Switch
              id="guia-activa"
              checked={activa}
              disabled={cambiando}
              className="mt-0.5"
              aria-describedby="guia-activa-ayuda"
              onCheckedChange={(on) => {
                setAviso({});
                cambiar(async () => {
                  setActiva(on);
                  setAviso(await activarGuiaDeVentaAction(persona, on));
                });
              }}
            />
            <div className="flex min-w-0 flex-col gap-1">
              <Label variante="opcion" htmlFor="guia-activa" className="font-semibold">
                Usar la guía de venta
              </Label>
              <p id="guia-activa-ayuda" className="text-sm text-muted-foreground">
                {activa
                  ? "Encendida: el bot usa las guías que están encendidas."
                  : "Apagada: el bot no usa ninguna guía y responde como siempre. Igual podés dejar todo configurado antes de encenderla."}
              </p>
            </div>
          </div>
          <ol className="grid gap-2 text-sm sm:grid-cols-3">
            {[
              ["1. Escucha", "Si el cliente busca un producto, usa la guía de su categoría. Si no está claro qué busca, usa la general."],
              ["2. Pregunta", "Si le falta un dato para recomendar bien, hace una de tus preguntas, sin repetir lo que el cliente ya dijo."],
              ["3. Ofrece", "Muestra primero lo que encaja y, entre opciones parecidas, lo que hayas elegido priorizar."],
            ].map(([titulo, detalle]) => (
              <li key={titulo} className="rounded-lg bg-muted px-3 py-2">
                <span className="block font-medium">{titulo}</span>
                <span className="text-muted-foreground">{detalle}</span>
              </li>
            ))}
          </ol>
          <Aviso estado={aviso} />
        </CardContent>
      </Card>

      <AvisoDeEstado estado={guia.estado} />
      <Ajustes ajustes={guia.ajustes} />

      <section aria-labelledby="guia-general" className="flex flex-col gap-3">
        <div>
          <h2 id="guia-general" className="font-display text-lg font-semibold">
            Guía general
          </h2>
          <p className="text-sm text-muted-foreground">Para cuando el cliente no dice qué producto busca («algo para regalar», «¿qué tienen?») y para las categorías que no tienen su propia guía.</p>
        </div>
        {tarjeta(guia.general)}
      </section>

      <section aria-labelledby="guia-categorias" className="flex flex-col gap-3">
        <Card className="gap-3">
          <CardHeader>
            <CardTitle>
              <h2 id="guia-categorias">Categorías de tu tienda</h2>
            </CardTitle>
            <CardDescription>
              Configurá a mano o pedile una sugerencia a la IA (usa parte de tu presupuesto de IA). La sugerencia queda como borrador: el bot no la usa hasta que la aceptes.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <div>
              <Button
                type="button"
                variant="outline"
                disabled={sinIa || sugiriendo || faltan === 0}
                onClick={() => {
                  setAvisoLista({});
                  sugerir(async () => setAvisoLista(await sugerirGuiaAction(persona)));
                }}
              >
                <Sparkles aria-hidden />
                {sugiriendo ? "Pidiendo…" : "Sugerir con IA las que faltan"}
              </Button>
              <p className="mt-1 text-xs text-muted-foreground">
                {faltan === 0 ? "No queda ninguna categoría sin configurar ni sin borrador." : `${faltan} sin configurar. Se sugieren hasta 40 por vez, las de más productos primero.`}
              </p>
            </div>
            <Aviso estado={avisoLista} />
            <Input
              type="search"
              aria-label="Buscar categorías"
              placeholder="Buscar por categoría o pregunta"
              value={texto}
              onChange={(e) => {
                setTexto(e.target.value);
                setTope(DE_A);
              }}
              className="max-w-sm"
            />
            <div role="group" aria-label="Filtrar por estado" className="flex flex-wrap gap-2">
              {FILTROS.map((f) => (
                <Button
                  key={f.valor}
                  type="button"
                  size="sm"
                  variant={filtro === f.valor ? "default" : "outline"}
                  aria-pressed={filtro === f.valor}
                  className={cn("h-auto min-h-8 whitespace-normal")}
                  onClick={() => {
                    setFiltro(f.valor);
                    setTope(DE_A);
                  }}
                >
                  {f.nombre} ({guia.categorias.filter(f.pasa).length})
                </Button>
              ))}
            </div>
          </CardContent>
        </Card>
        <p role="status" className="sr-only">
          {visibles.length} {visibles.length === 1 ? "categoría" : "categorías"}
        </p>
        {guia.categorias.length === 0 ? (
          <EmptyState titulo="Todavía no hay categorías para mostrar." descripcion="Aparecen las categorías de tu tienda que tienen productos visibles y con stock. Mientras tanto podés configurar la guía general." />
        ) : visibles.length === 0 ? (
          <EmptyState
            titulo="Ninguna categoría coincide."
            descripcion="Probá con otra palabra u otro estado."
            accion={{
              etiqueta: "Ver todas",
              onClick: () => {
                setTexto("");
                setFiltro("todas");
              },
            }}
          />
        ) : (
          <>
            {visibles.slice(0, tope).map(tarjeta)}
            {visibles.length > tope && (
              <Button type="button" variant="outline" className="self-center" onClick={() => setTope((t) => t + DE_A)}>
                Mostrar más ({visibles.length - tope})
              </Button>
            )}
          </>
        )}
      </section>
    </div>
  );
}
