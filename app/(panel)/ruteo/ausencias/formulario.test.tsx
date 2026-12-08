// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { FormularioAusencia } from "./formulario";

afterEach(cleanup);
const personas = [{ usuario_id: "11111111-1111-4111-8111-111111111111", email: "ana@x.co" }];

describe("FormularioAusencia", () => {
  it("el AGENTE no ve el selector de otras personas ni el de respaldo", () => {
    render(<FormularioAusencia personas={null} accion={vi.fn()} />);
    expect(screen.queryByText("Persona")).toBeNull();
    expect(screen.queryByText("Quién lo cubre")).toBeNull();
    expect(screen.getByLabelText(/Desde el día/)).toBeTruthy();
  });
  it("el ADMIN elige persona y quién cubre", () => {
    render(<FormularioAusencia personas={personas} accion={vi.fn()} />);
    expect(screen.getByText("Persona")).toBeTruthy();
    expect(screen.getByText("Quién lo cubre")).toBeTruthy();
  });
});
