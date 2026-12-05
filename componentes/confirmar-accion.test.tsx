import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { EstadoAccion } from "@/lib/formulario";

/** `useActionState` en el servidor sólo devuelve el estado inicial: se lo sustituye para ver cómo se pinta cada resultado. */
const estadoActual = vi.hoisted(() => ({ valor: {} as EstadoAccion }));
vi.mock("react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react")>()),
  useActionState: () => [estadoActual.valor, () => {}],
}));

import { ConfirmarAccion } from "./confirmar-accion";

const render = (terminada = false) =>
  renderToStaticMarkup(<ConfirmarAccion etiqueta="Quitar" consecuencia="Se borra." confirmar="Sí" enCurso="…" accion={async () => ({})} terminada={terminada} />);

beforeEach(() => {
  estadoActual.valor = {};
});

describe("ConfirmarAccion", () => {
  it("sin resultado: el resumen y la consecuencia, y ninguna región viva vacía", () => {
    const html = render();
    expect(html).toContain("<summary>Quitar</summary>");
    expect(html).toContain("Se borra.");
    expect(html).not.toContain('role="status"');
    expect(html).not.toContain('role="alert"');
  });
  it("un error se dice en un role=alert, en la ficha, y el botón sigue ahí para reintentar", () => {
    estadoActual.valor = { error: "Demasiados intentos seguidos." };
    const html = render();
    expect(html).toMatch(/<p[^>]*role="alert"[^>]*>Demasiados intentos seguidos\.<\/p>/);
    expect(html).toContain("<summary>Quitar</summary>");
  });
  it("lo que se anuncia puede recibir el foco: el error y el resultado llevan tabindex=-1", () => {
    estadoActual.valor = { error: "Falló." };
    expect(render()).toMatch(/<p[^>]*tabindex="-1"[^>]*role="alert"|<p[^>]*role="alert"[^>]*tabindex="-1"/);
    estadoActual.valor = { hecho: "Hecho." };
    expect(render(true)).toMatch(/<p[^>]*tabindex="-1"[^>]*role="status"|<p[^>]*role="status"[^>]*tabindex="-1"/);
  });
  it("un resultado bueno se anuncia en el role=status", () => {
    estadoActual.valor = { hecho: "Revocaste la llave." };
    expect(render()).toMatch(/<p[^>]*role="status"[^>]*>Revocaste la llave\.<\/p>/);
  });
  it("terminada: sin botón, pero la región del resultado sigue (el mensaje no se desmonta con él)", () => {
    estadoActual.valor = { hecho: "Revocaste la llave." };
    const html = render(true);
    expect(html).not.toContain("<details");
    expect(html).toContain("Revocaste la llave.");
  });
});
