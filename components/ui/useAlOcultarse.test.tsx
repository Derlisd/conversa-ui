// @vitest-environment jsdom
import { Activity, useState } from "react";
import { render, screen, act } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useRemontarAlOcultarse } from "./useAlOcultarse";

function Guarda() {
  const ronda = useRemontarAlOcultarse();
  return <Interior key={ronda} />;
}
function Interior() {
  const [texto, setTexto] = useState("secreto");
  return <button onClick={() => setTexto("")}>{texto || "vacío"}</button>;
}

describe("useRemontarAlOcultarse", () => {
  it("al ocultar la pantalla (Activity) descarta el estado de adentro", async () => {
    const { rerender } = render(
      <Activity mode="visible">
        <Guarda />
      </Activity>,
    );
    expect(screen.getByRole("button")).toHaveTextContent("secreto");
    act(() => {
      screen.getByRole("button").click();
    });
    expect(screen.getByRole("button")).toHaveTextContent("vacío");
    rerender(
      <Activity mode="hidden">
        <Guarda />
      </Activity>,
    );
    await act(async () => {}); // el cleanup difiere `fn` una microtarea (para ignorar el desmontaje simulado de StrictMode)
    rerender(
      <Activity mode="visible">
        <Guarda />
      </Activity>,
    );
    expect(screen.getByRole("button")).toHaveTextContent("secreto"); // remontado: arranca de cero
  });
});
