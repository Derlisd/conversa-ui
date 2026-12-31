"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Sparkles } from "lucide-react";
import { Button, Card, CardContent, EmptyState, Etiqueta, Nota } from "@/components/ui";
import { Aviso } from "@/componentes/aviso-de-accion";
import { type AprenderPanel, type Aprendizaje, enConversaciones, preguntas } from "@/lib/aprender";
import type { EquiposParaReglas } from "@/lib/reglas-bot";
import { usePersona } from "../../persona";
import { agregarVariasAction, analizarAction, recuperarTemaAction, type EstadoAprenderAccion } from "./acciones";
import { Cambios } from "./cambios";
import { Materiales } from "./materiales";
import { TarjetaTema } from "./tarjeta-tema";

const ESPERA_MS = 4_000;
const VUELTAS = 90;

export function PantallaAprender({ datos, equipos }: { datos: AprenderPanel; equipos: EquiposParaReglas }) {
  const persona = usePersona();
  const router = useRouter();
  const [aviso, setAviso] = useState<EstadoAprenderAccion>({});
  const [enviando, iniciar] = useTransition();
  const analizando = datos.estado === "ANALIZANDO";
  const esperando = analizando || datos.fuentes.some((f) => f.estado === "LEYENDO");
  useEffect(() => {
    if (!esperando) return;
    let vueltas = 0;
    const reloj = setInterval(() => {
      if (++vueltas >= VUELTAS) clearInterval(reloj);
      router.refresh();
    }, ESPERA_MS);
    return () => clearInterval(reloj);
  }, [esperando, router]);

  const [avisoVarias, setAvisoVarias] = useState<EstadoAprenderAccion>({});
  const [agregando, agregar] = useTransition();

  const { nuevas, pendientes, resueltos, cambios, fuentes, informacion } = datos;
  const listas = pendientes.filter((t) => t.tipo === "DATO" && t.respuesta).map((t) => t.id);
  const casiLleno = informacion.usados > informacion.maximo * 0.85;
  return (
    <div className="flex min-w-0 flex-col gap-6">
      <Cambios cambios={cambios} />
      <Card>
        <CardContent className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <p className="min-w-0 flex-1 basis-56 text-sm">
              {nuevas > 0 ? (
                <>
                  Hay <strong>{enConversaciones(nuevas)}</strong> sin revisar de los últimos 30 días. La IA las agrupa por tema y propone qué agregar.
                </>
              ) : (
                "No hay conversaciones nuevas sin revisar."
              )}
            </p>
            <Button
              type="button"
              disabled={analizando || enviando || nuevas === 0}
              onClick={() => {
                setAviso({});
                iniciar(async () => setAviso(await analizarAction(persona)));
              }}
            >
              <Sparkles aria-hidden />
              {analizando ? "Revisando…" : "Revisar con IA"}
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">El bot no cambia solo: usa únicamente lo que agregás. La respuesta sugerida sale de lo que contestó tu equipo.</p>
          {analizando && (
            <div role="status">
              <Nota>La IA está revisando las conversaciones. Puede tardar un par de minutos.</Nota>
            </div>
          )}
          {datos.estado === "SIN_PRESUPUESTO" && (
            <Nota tono="warn">
              No queda presupuesto de IA este mes. Revisá el tope en{" "}
              <Link href="/costos" className="font-medium underline">
                Costos
              </Link>
              .
            </Nota>
          )}
          {datos.estado === "NO_DISPONIBLE" && <Nota tono="warn">La última revisión no se completó. Probá de nuevo en unos minutos.</Nota>}
          <Aviso estado={aviso} />
        </CardContent>
      </Card>

      <Materiales materiales={fuentes} />

      <section aria-labelledby="aprender-pendientes" className="flex min-w-0 flex-col gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h2 id="aprender-pendientes" className="min-w-0 flex-1 basis-48 font-display text-lg font-semibold">
            Para resolver{pendientes.length ? ` (${pendientes.length})` : ""}
          </h2>
          {listas.length > 1 && (
            <Button
              type="button"
              variant="outline"
              disabled={agregando}
              onClick={() => {
                setAvisoVarias({});
                agregar(async () => setAvisoVarias(await agregarVariasAction(persona, listas)));
              }}
            >
              {agregando ? "Agregando…" : `Agregar las ${preguntas(listas.length)} con respuesta`}
            </Button>
          )}
        </div>
        {listas.length > 1 && <p className="text-xs text-muted-foreground">Se agregan como las sugirió la IA. Si corregiste alguna, agregala primero desde su tarjeta.</p>}
        <Aviso estado={avisoVarias} />
        {casiLleno && (
          <Nota tono="warn">
            «Información del negocio» está casi llena ({informacion.usados} de {informacion.maximo} caracteres). Podés acortarla en{" "}
            <Link href="/bot" className="font-medium underline">
              Bot
            </Link>
            .
          </Nota>
        )}
        {pendientes.length ? (
          pendientes.map((t) => <TarjetaTema key={`${t.id}-${t.respuesta ? 1 : 0}`} tema={t} equipos={equipos} />)
        ) : (
          <EmptyState titulo="Nada para resolver" descripcion={nuevas > 0 ? "Tocá «Revisar con IA» para ver qué le faltó al bot." : "Cuando el bot no sepa algo, vas a poder verlo acá. También podés enseñarle con tu página o tus documentos."} />
        )}
      </section>

      {resueltos.length > 0 && (
        <details className="rounded-xl border border-line bg-card p-4">
          <summary className="cursor-pointer text-sm font-semibold">Ya resueltos ({resueltos.length})</summary>
          <ul className="mt-3 flex flex-col divide-y divide-line">
            {resueltos.map((t) => (
              <Resuelto key={t.id} tema={t} />
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function Resuelto({ tema }: { tema: Aprendizaje }) {
  const persona = usePersona();
  const [aviso, setAviso] = useState<EstadoAprenderAccion>({});
  const [ocupado, iniciar] = useTransition();
  const aplicado = tema.estado === "APLICADO";
  return (
    <li className="flex flex-col gap-2 py-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <p className="min-w-0 flex-1 basis-56 break-words">{tema.regla ? `Cuando el cliente ${tema.regla.cuando}` : tema.pregunta}</p>
        <Etiqueta tono={aplicado ? "ok" : "neutro"}>{aplicado ? (tema.regla ? "Regla agregada" : "Respuesta agregada") : "Descartado"}</Etiqueta>
        {!aplicado && (
          <Button type="button" size="sm" variant="ghost" aria-label={`Recuperar: ${tema.pregunta}`} disabled={ocupado} onClick={() => iniciar(async () => setAviso(await recuperarTemaAction(persona, tema.id)))}>
            Recuperar
          </Button>
        )}
      </div>
      {/* Con una regla de pasar a una persona es lo esperado: solo avisa cuando el bot tendría que haber respondido. */}
      {aplicado && tema.casos_despues > 0 && tema.regla?.accion !== "PERSONA" && (
        <Nota tono="warn">
          Volvió a pasar en {enConversaciones(tema.casos_despues)} después de agregarlo. Revisá cómo quedó escrito en{" "}
          <Link href="/bot" className="font-medium underline">
            Bot
          </Link>
          .
        </Nota>
      )}
      <Aviso estado={aviso} />
    </li>
  );
}
