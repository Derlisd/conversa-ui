// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { GuiaDeMeta } from "./guia-de-meta";

it("con la cuenta sin asignar se abre sola y dice qué cuenta marcar", () => {
  const { container } = render(<GuiaDeMeta guia={{ paso: "asignar", cuenta: "2058" }} />);
  expect(container.querySelector("details")).toHaveProperty("open", true);
  expect(screen.getByText("2058")).toBeTruthy();
  expect(screen.getByText("Messaging accounts")).toBeTruthy();
  expect(screen.getByRole("link", { name: "Usuarios del sistema" }).getAttribute("href")).toContain("business.facebook.com");
});

it("sin error queda cerrada", () => {
  const { container } = render(<GuiaDeMeta />);
  expect(container.querySelector("details")).toHaveProperty("open", false);
});
