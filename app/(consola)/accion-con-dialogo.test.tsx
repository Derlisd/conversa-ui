import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({ default: ({ children, ...p }: { children: React.ReactNode }) => <a {...p}>{children}</a> }));

import { AccionConDialogo } from "./accion-con-dialogo";
import { PestanasEmpresa } from "./empresas/[tenantId]/pestanas";

const accion = async () => ({ ok: true });

describe("AccionConDialogo antes de hidratar", () => {
  it("ofrece un formulario real en un <details>, con el contexto en el nombre y el motivo obligatorio", () => {
    const h = renderToStaticMarkup(
      <AccionConDialogo accion={accion} boton="Suspender" contexto="Acme" titulo="Suspender" mensaje="Se corta el acceso." confirmar="Suspender la empresa" enCurso="…" motivo destructivo />,
    );
    expect(h).toContain("<details");
    expect(h).toContain("<form");
    expect(h).toContain("Suspender<span class=\"sr-only\"> (Acme)</span>");
    expect(h).toMatch(/<input[^>]*required=""[^>]*name="motivo"/);
    expect(h).toContain("Se corta el acceso.");
  });

  it("sin motivo no pide ninguno", () => {
    const h = renderToStaticMarkup(<AccionConDialogo accion={accion} boton="Reactivar" titulo="R" mensaje="m" confirmar="Reactivar" enCurso="…" />);
    expect(h).not.toContain('name="motivo"');
  });
});

describe("PestanasEmpresa", () => {
  const T = "11111111-1111-4111-8111-111111111111";
  it("enlaza las seis secciones y marca la actual", () => {
    const h = renderToStaticMarkup(<PestanasEmpresa tenantId={T} actual="canales" />);
    for (const nombre of ["Personas", "Canales", "Consumo", "Webhooks", "Entregas", "Bandeja"]) expect(h).toContain(nombre);
    expect(h).toContain(`href="/empresas/${T}"`);
    expect(h).toMatch(new RegExp(`<a[^>]*href="/empresas/${T}/canales"[^>]*aria-current="page"|<a[^>]*aria-current="page"[^>]*href="/empresas/${T}/canales"`));
    expect(h.match(/aria-current="page"/g)).toHaveLength(1);
    expect(h).toContain(`href="/consumo?empresa=${T}"`);
  });
});
