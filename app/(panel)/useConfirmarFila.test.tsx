// @vitest-environment jsdom
import { Activity } from "react";
import { render, screen, act } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useConfirmarFila } from "./useConfirmarFila";

function Lista() {
  const c = useConfirmarFila<{ id: string }>(async () => ({ hecho: "Revocaste la llave." }), "listo");
  return (
    <>
      <button onClick={() => c.abrir({ id: "1" })}>abrir</button>
      <button onClick={() => c.confirmar()}>confirmar</button>
      <p data-testid="res">{c.resultado ?? "nada"}</p>
    </>
  );
}

describe("useConfirmarFila", () => {
  it("el resultado no reaparece al volver a la pantalla oculta (Atrás)", async () => {
    const { rerender } = render(
      <Activity mode="visible">
        <Lista />
      </Activity>,
    );
    await act(async () => {
      screen.getByText("abrir").click();
    });
    await act(async () => {
      screen.getByText("confirmar").click();
    });
    expect(screen.getByTestId("res")).toHaveTextContent("Revocaste la llave.");
    rerender(
      <Activity mode="hidden">
        <Lista />
      </Activity>,
    );
    await act(async () => {});
    rerender(
      <Activity mode="visible">
        <Lista />
      </Activity>,
    );
    expect(screen.getByTestId("res")).toHaveTextContent("nada");
  });
});
