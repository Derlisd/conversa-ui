// @vitest-environment jsdom
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { expect, it } from "vitest";
import { BotonEnviar } from "./BotonEnviar";

const formulario = (
  <form action={() => undefined}>
    <BotonEnviar enCurso="Creando…">Crear llave</BotonEnviar>
  </form>
);

it("no se puede enviar hasta que la página termina de cargar", () => {
  expect(renderToString(formulario)).toMatch(/<button[^>]* disabled=""/);
  render(formulario);
  expect(screen.getByRole("button", { name: "Crear llave" })).toBeEnabled();
});

it("si el formulario lo pide, queda deshabilitado", () => {
  render(<BotonEnviar disabled>Guardar</BotonEnviar>);
  expect(screen.getByRole("button", { name: "Guardar" })).toBeDisabled();
});

const archivos = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? archivos(join(dir, e.name)) : e.name.endsWith(".tsx") && !e.name.includes(".test.") ? [join(dir, e.name)] : []));

/** Enviar sin terminar de cargar no pierde nada: salir no manda datos, y a elegir empresa se llega con la página ya cargada. */
const SIN_ESPERA = ["app/entrar/salir.tsx", "app/entrar/elegir-empresa.tsx"];

it("todo formulario que guarda usa este botón", () => {
  const raiz = process.cwd();
  // Cada formulario entero, sin los de filtros (GET), que no mandan datos.
  const guardan = ["app", "components", "componentes"]
    .flatMap((d) => archivos(join(raiz, d)))
    .flatMap((r) => (readFileSync(r, "utf8").match(/<form[^>]* action=\{[\s\S]*?<\/form>/g) ?? []).map((f) => [relative(raiz, r), f]))
    .filter(([, f]) => !/^<form[^>]* method="get"/.test(f));
  expect(guardan.length).toBeGreaterThan(30);
  const conOtro = guardan.filter(([, f]) => /<[Bb]utton[^>]* type="submit"(?![^>]*!hidratado)/.test(f)).map(([r]) => r);
  expect(conOtro.filter((r) => !SIN_ESPERA.includes(r))).toEqual([]);
});
