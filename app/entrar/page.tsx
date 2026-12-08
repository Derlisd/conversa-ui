import { Suspense } from "react";
import { AVISOS, type CodigoAviso } from "./avisos";
import { FormularioEntrar } from "./formulario";
import { Card, CardContent, CardDescription, CardHeader, Nota } from "@/components/ui";

export const metadata = { title: "Entrar — Novasis Conecta" };

/**
 * Leer `searchParams` es dato dinámico: con `cacheComponents` va dentro de un
 * `Suspense`, así el resto de la pantalla sigue estática. El código se traduce
 * con una tabla propia; un valor que no está en la tabla no muestra nada (el
 * texto nunca viene de la URL).
 */
async function Aviso({ buscar }: { buscar: Promise<{ [clave: string]: string | string[] | undefined }> }) {
  const { aviso } = await buscar;
  if (typeof aviso !== "string" || !Object.hasOwn(AVISOS, aviso)) return null;
  return <Nota tono="bad">{AVISOS[aviso as CodigoAviso]}</Nota>;
}

/** El destino de vuelta que pide el popup del copiloto (`?volver=/copiloto`): sólo ese valor, el resto se ignora. */
async function Volver({ buscar }: { buscar: Promise<{ [clave: string]: string | string[] | undefined }> }) {
  const { volver } = await buscar;
  return volver === "/copiloto" ? <input type="hidden" name="volver" value="/copiloto" /> : null;
}

export default function Entrar({ searchParams }: PageProps<"/entrar">) {
  return (
    <main className="grid min-h-dvh place-items-center px-4 py-10">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <span aria-hidden className="mb-2 grid size-10 place-items-center rounded-xl bg-primary font-display text-lg font-semibold text-primary-foreground">
            N
          </span>
          <p className="font-display text-sm font-semibold text-muted-foreground">Novasis Conecta</p>
          <h1 className="font-display text-xl leading-none font-semibold text-ink">Consola del operador</h1>
          <CardDescription>Entrá con tu email y tu contraseña.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <Suspense fallback={null}>
            <Aviso buscar={searchParams} />
          </Suspense>
          <FormularioEntrar>
            <Suspense fallback={null}>
              <Volver buscar={searchParams} />
            </Suspense>
          </FormularioEntrar>
        </CardContent>
      </Card>
    </main>
  );
}
