// @vitest-environment node
/**
 * El envío antes de que la página termine de cargar, con el servidor de React de verdad: al volver, `useActionState` espera a los
 * argumentos ligados y vuelve a dibujar el componente. Si ahí se liga de nuevo, espera otra vez y la respuesta no termina nunca.
 */
import { useActionState } from "react";
import { renderToReadableStream } from "react-dom/server.edge";
import { describe, expect, it, vi } from "vitest";
import { ProveedorPersona, useAccionDeLaPersona } from "./persona";

const { createServerReference } = (await import("next/dist/compiled/react-server-dom-webpack/client.node" as string)) as {
  createServerReference(id: string, llamar: () => unknown): (persona: string, id: string, previo: string, datos: FormData) => Promise<string>;
};

const accion = createServerReference("accion", vi.fn());

let vueltas = 0;
function Formulario() {
  // El bucle no suelta el hilo: sin este corte colgaría la prueba en vez de fallar.
  if (++vueltas > 20) throw new Error("se vuelve a dibujar sin fin");
  const [estado, enviar] = useActionState<string, FormData>(useAccionDeLaPersona(accion, "id-1"), "sin enviar");
  return (
    <form action={enviar}>
      <p>{estado}</p>
    </form>
  );
}

async function dibujar(formState?: unknown): Promise<string> {
  vueltas = 0;
  const pagina = await renderToReadableStream(
    <ProveedorPersona persona="e:u">
      <Formulario />
    </ProveedorPersona>,
    { formState: formState as never, onError: () => undefined },
  );
  await pagina.allReady;
  return new Response(pagina).text();
}

describe("useAccionDeLaPersona", () => {
  it("la respuesta a un envío sin JavaScript termina y trae el resultado", async () => {
    const primera = await dibujar();
    expect(primera).toContain("sin enviar");
    const clave = /name="\$ACTION_KEY" value="([^"]+)"/.exec(primera)?.[1];
    expect(clave).toBeTruthy();
    // Lo que Next le pasa a React al volver: el resultado, la clave del formulario, la acción y cuántos argumentos tenía ligados.
    expect(await dibujar(["creada", clave, "accion", 2])).toContain("creada");
  });
});
