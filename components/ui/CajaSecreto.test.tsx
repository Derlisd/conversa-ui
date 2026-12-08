// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { BotonEnviar } from "./BotonEnviar";
import { CajaSecreto } from "./CajaSecreto";
import { UiNueva } from "./UiNueva";

const SECRETO = "convk_0123456789abcdef";
const caja = (alCerrar = vi.fn()) =>
  render(
    <UiNueva>
      <CajaSecreto titulo="Llave creada: X" aviso="Copiala ahora." valor={SECRETO} alCerrar={alCerrar} />
    </UiNueva>,
  );

describe("CajaSecreto", () => {
  it("muestra el secreto en un campo marcado y enfocado, y anuncia el evento sin el valor", () => {
    caja();
    const campo = screen.getByLabelText("Secreto, visible una sola vez");
    expect(campo).toHaveTextContent(SECRETO);
    expect(campo).toHaveAttribute("data-secreto");
    expect(campo).toHaveFocus();
    const aviso = screen.getByRole("status");
    expect(aviso).toHaveTextContent("se muestra una sola vez");
    expect(aviso.textContent).not.toContain(SECRETO);
  });

  it("Copiar escribe el secreto en el portapapeles y lo dice", async () => {
    const user = userEvent.setup();
    caja();
    // userEvent.setup() instala su propio portapapeles: se lee de ahí.
    await user.click(screen.getByRole("button", { name: "Copiar" }));
    expect(await navigator.clipboard.readText()).toBe(SECRETO);
    expect(screen.getByRole("button", { name: "Copiado" })).toBeInTheDocument();
  });

  it("'Ya la guardé' llama a alCerrar", async () => {
    const alCerrar = vi.fn();
    caja(alCerrar);
    await userEvent.click(screen.getByRole("button", { name: "Ya la guardé" }));
    expect(alCerrar).toHaveBeenCalledOnce();
  });
});

describe("BotonEnviar", () => {
  it("es un botón de envío con su texto", () => {
    render(
      <UiNueva>
        <form>
          <BotonEnviar enCurso="Creando…">Crear llave</BotonEnviar>
        </form>
      </UiNueva>,
    );
    const b = screen.getByRole("button", { name: "Crear llave" });
    expect(b).toHaveAttribute("type", "submit");
    expect(b).toBeEnabled();
  });

  it("admite el nombre del valor y el texto del botón de cerrar", async () => {
    const alCerrar = vi.fn();
    render(<CajaSecreto titulo="Enlace" aviso="Aviso." valor="v" alCerrar={alCerrar} etiquetaValor="Enlace de ingreso de a@b.c" etiquetaCerrar="Ya lo mandé" />);
    expect(screen.getByLabelText("Enlace de ingreso de a@b.c")).toHaveAttribute("data-secreto");
    await userEvent.click(screen.getByRole("button", { name: "Ya lo mandé" }));
    expect(alCerrar).toHaveBeenCalledTimes(1);
  });
});
