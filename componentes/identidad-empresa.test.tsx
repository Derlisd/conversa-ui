// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { IdentidadEmpresa } from "./identidad-empresa";

describe("IdentidadEmpresa", () => {
  it("dice el slug y, si hay, el RUC", () => {
    const { rerender } = render(<IdentidadEmpresa slug="colas-2" ruc="80000001-9" />);
    expect(screen.getByText("colas-2 · RUC 80000001-9")).toBeTruthy();
    rerender(<IdentidadEmpresa slug="colas-3" ruc={null} />);
    expect(screen.getByText("colas-3")).toBeTruthy();
  });
});
