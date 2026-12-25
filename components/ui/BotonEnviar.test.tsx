// @vitest-environment jsdom
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { expect, it } from "vitest";
import { BotonEnviar } from "./BotonEnviar";
import { Textarea } from "./textarea";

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

function Controlado() {
  const [nombre, setNombre] = useState("");
  const [permisos, setPermisos] = useState<string[]>(["enviar"]);
  const [plan, setPlan] = useState("a");
  const [tope, setTope] = useState("no");
  // Con la lista de este dibujo, como lo hacen varios formularios: dos avisos juntos se pisarían.
  const alternar = (p: string) => setPermisos(permisos.includes(p) ? permisos.filter((x) => x !== p) : [...permisos, p]);
  return (
    <form action={() => undefined}>
      <input aria-label="Nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} />
      {["leer", "enviar", "ver"].map((p) => (
        <input key={p} type="checkbox" aria-label={p} checked={permisos.includes(p)} onChange={() => alternar(p)} />
      ))}
      <select aria-label="Plan" value={plan} onChange={(e) => setPlan(e.target.value)}>
        <option>a</option>
        <option>b</option>
      </select>
      {["no", "si"].map((t) => (
        <input key={t} type="radio" name="tope" aria-label={`tope ${t}`} checked={tope === t} onChange={() => setTope(t)} />
      ))}
      <textarea aria-label="Libre" defaultValue="" />
      <output>{[nombre, permisos.join("+"), plan, tope].join("|")}</output>
      <BotonEnviar>Uno</BotonEnviar>
      <BotonEnviar>Dos</BotonEnviar>
    </form>
  );
}

it("lo que se escribió antes de que la página cargue no se pierde al seguir", async () => {
  const caja = document.body.appendChild(document.createElement("div"));
  caja.innerHTML = renderToString(<Controlado />);
  const campo = <T extends HTMLElement>(n: string) => screen.getByLabelText<T>(n);
  campo<HTMLInputElement>("Nombre").value = "Caja";
  campo<HTMLInputElement>("leer").checked = true;
  campo<HTMLInputElement>("enviar").checked = false;
  campo<HTMLInputElement>("ver").checked = true;
  campo<HTMLSelectElement>("Plan").value = "b";
  campo<HTMLInputElement>("tope si").checked = true;
  campo<HTMLTextAreaElement>("Libre").value = "nota";
  const raiz = await act(async () => hydrateRoot(caja, <Controlado />));
  expect(screen.getByRole("status")).toHaveTextContent("Caja|leer+ver|b|si");
  fireEvent.click(campo("enviar"));
  expect(screen.getByRole("status")).toHaveTextContent("Caja|leer+ver+enviar|b|si");
  expect(campo("Nombre")).toHaveValue("Caja");
  expect(campo("leer")).toBeChecked();
  expect(campo("Libre")).toHaveValue("nota");
  await act(async () => raiz.unmount());
  caja.remove();
});

it("un texto largo ya guardado no se puede cambiar hasta que la página carga: React repondría el guardado", () => {
  const guardado = <Textarea aria-label="Instrucciones" defaultValue="Hola" />;
  expect(renderToString(guardado)).toMatch(/readonly/i);
  expect(renderToString(<Textarea defaultValue="" />)).not.toMatch(/readonly/i);
  render(guardado);
  expect(screen.getByLabelText("Instrucciones")).not.toHaveAttribute("readonly");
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
  const conOtro = guardan.filter(([, f]) => /<[Bb]utton[^>]* type="submit"/.test(f)).map(([r]) => r);
  expect(conOtro.filter((r) => !SIN_ESPERA.includes(r))).toEqual([]);
});
