// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ crearPlantillasAviso: vi.fn() }));
vi.mock("./acciones", () => ({ crearPlantillasAviso: mocks.crearPlantillasAviso }));

import { PlantillasAviso } from "./plantillas-aviso";
import type { PlantillaAviso } from "@/lib/operador";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let contenedor: HTMLElement;
let raiz: Root;
const fila = (clave: string, estado: string, extra: Partial<PlantillaAviso> = {}): PlantillaAviso => ({
  clave,
  nombre: `conversa_pedido_${clave.toLowerCase()}`,
  estado,
  categoria: "UTILITY",
  motivo: null,
  ...extra,
});
const boton = (nombre: string) => [...contenedor.querySelectorAll("button")].find((b) => b.textContent === nombre);
const montar = (plantillas: PlantillaAviso[] | null) => act(() => raiz.render(<PlantillasAviso tenantId="t" canalId="c" iniciales={plantillas} />));

beforeEach(() => {
  mocks.crearPlantillasAviso.mockReset();
  contenedor = document.createElement("div");
  document.body.append(contenedor);
  raiz = createRoot(contenedor);
});
afterEach(() => {
  act(() => raiz.unmount());
  contenedor.remove();
});

describe("PlantillasAviso", () => {
  it("dice cada estado en palabras", () => {
    montar([
      fila("PAGADO", "APROBADA"),
      fila("VENCIDO", "PENDIENTE"),
      fila("PAGADO_TRAS_VENCER", "RECHAZADA", { motivo: "INVALID_FORMAT" }),
      fila("LISTO_RETIRO", "PAUSADA"),
      fila("EN_CAMINO", "DESACTIVADA"),
      fila("ENTREGADO", "ERROR_ALTA", { categoria: null, motivo: "error 400" }),
      fila("CANCELADO", "FALTA", { categoria: null }),
    ]);
    const t = contenedor.textContent ?? "";
    expect(t).toContain("Plantillas de avisos");
    for (const s of ["Aprobada", "En revisión en Meta", "Rechazada: INVALID_FORMAT", "Pausada", "Desactivada", "No se pudo crear: error 400", "Falta crear"]) {
      expect(t).toContain(s);
    }
    expect(contenedor.querySelectorAll("li")).toHaveLength(7);
  });

  it("marca las que Meta clasificó como marketing", () => {
    montar([fila("PAGADO", "APROBADA", { categoria: "MARKETING" })]);
    expect(contenedor.textContent).toContain("Meta la marcó como marketing: no se usa");
  });

  it("si falta alguna ofrece «Crear plantillas»", () => {
    montar([fila("PAGADO", "APROBADA"), fila("VENCIDO", "FALTA", { categoria: null })]);
    expect(boton("Crear plantillas")).toBeDefined();
    expect(boton("Reintentar")).toBeUndefined();
  });

  it("si hay rechazadas o con error ofrece «Reintentar»", () => {
    montar([fila("PAGADO", "APROBADA"), fila("VENCIDO", "RECHAZADA", { motivo: "x" })]);
    expect(boton("Reintentar")).toBeDefined();
    expect(boton("Crear plantillas")).toBeUndefined();
  });

  it("si está todo aprobado o en revisión no ofrece botón", () => {
    montar([fila("PAGADO", "APROBADA"), fila("VENCIDO", "PENDIENTE")]);
    expect(contenedor.querySelector("button")).toBeNull();
  });

  it("al crear muestra el resultado que devuelve la acción", async () => {
    montar([fila("PAGADO", "FALTA", { categoria: null })]);
    mocks.crearPlantillasAviso.mockResolvedValue({ plantillas: [fila("PAGADO", "PENDIENTE")] });
    await act(async () => boton("Crear plantillas")!.click());
    expect(mocks.crearPlantillasAviso).toHaveBeenCalledTimes(1);
    expect(contenedor.textContent).toContain("En revisión en Meta");
    expect(boton("Crear plantillas")).toBeUndefined();
  });

  it("si no se pudo leer el estado lo dice", () => {
    montar(null);
    expect(contenedor.textContent).toContain("No pudimos leer el estado de las plantillas.");
  });
});
