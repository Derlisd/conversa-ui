// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("./enlace", () => ({ GenerarEnlace: ({ email }: { email: string }) => <button type="button">Generar enlace ({email})</button> }));

import { ListaAdministradores, POR_PAGINA } from "./lista-administradores";

afterEach(cleanup);
const admins = Array.from({ length: POR_PAGINA + 5 }, (_, i) => ({ usuario_id: `u${i}`, email: `admin${String(i).padStart(2, "0")}@x.co`, en_chatwoot: true }));

describe("ListaAdministradores", () => {
  it("pagina de a POR_PAGINA y el siguiente muestra el resto", async () => {
    render(<ListaAdministradores tenantId="t" administradores={admins} cuentaCreada />);
    expect(await screen.findAllByRole("listitem")).toHaveLength(POR_PAGINA);
    await userEvent.click(screen.getByRole("button", { name: "Siguiente" }));
    expect(screen.getAllByRole("listitem")).toHaveLength(5);
    expect(screen.getByText("Página 2 de 2")).toBeTruthy();
  });
  it("busca por email sin tildes y vuelve a la primera página", async () => {
    render(<ListaAdministradores tenantId="t" administradores={[...admins, { usuario_id: "j", email: "josé@x.co", en_chatwoot: false }]} cuentaCreada />);
    await userEvent.type(await screen.findByRole("textbox", { name: "Buscar administradores" }), "jose");
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    expect(screen.getByText("1 resultado")).toBeTruthy();
    await userEvent.clear(screen.getByRole("textbox", { name: "Buscar administradores" }));
    await userEvent.type(screen.getByRole("textbox", { name: "Buscar administradores" }), "zzz");
    expect(screen.getByText("Ningún administrador coincide con la búsqueda.")).toBeTruthy();
  });
});
