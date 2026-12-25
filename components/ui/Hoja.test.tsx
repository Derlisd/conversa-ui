// @vitest-environment jsdom
import { useState } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { Hoja } from "./Hoja";
import { UiNueva } from "./UiNueva";

function Prueba({ lado, conFoco }: { lado?: "izquierda" | "derecha"; conFoco?: boolean }) {
  const [abierta, setAbierta] = useState(false);
  return (
    <UiNueva>
      <button onClick={() => setAbierta(true)}>Abrir</button>
      <Hoja abierta={abierta} onCambio={setAbierta} titulo="Filtros" lado={lado}>
        <input aria-label="Dato" autoFocus={conFoco} />
      </Hoja>
    </UiNueva>
  );
}

describe("Hoja", () => {
  it("es un diálogo con el título como nombre y queda dentro del kit", async () => {
    const user = userEvent.setup();
    render(<Prueba />);
    await user.click(screen.getByRole("button", { name: "Abrir" }));
    const hoja = screen.getByRole("dialog", { name: "Filtros" });
    expect(hoja.closest('[data-ui="nueva"]')).not.toBeNull();
    expect(hoja).toContainElement(screen.getByLabelText("Dato"));
  });

  it.each([false, true])("se cierra con Escape y devuelve el foco (autofoco adentro: %s)", async (conFoco) => {
    const user = userEvent.setup();
    render(<Prueba conFoco={conFoco} />);
    const abrir = screen.getByRole("button", { name: "Abrir" });
    await user.click(abrir);
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(abrir).toHaveFocus());
  });

  it("se cierra con el botón Cerrar", async () => {
    const user = userEvent.setup();
    render(<Prueba />);
    await user.click(screen.getByRole("button", { name: "Abrir" }));
    await user.click(screen.getByRole("button", { name: "Cerrar" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it.each([
    ["izquierda", "left-0"],
    ["derecha", "right-0"],
  ] as const)("entra por la %s", async (lado, clase) => {
    const user = userEvent.setup();
    render(<Prueba lado={lado} />);
    await user.click(screen.getByRole("button", { name: "Abrir" }));
    expect(screen.getByRole("dialog")).toHaveClass(clase);
  });
});
