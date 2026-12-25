// @vitest-environment jsdom
/** Un hueco de la IA («[confirmar: …]») no sale hacia el cliente: enviar lleva a completarlo. */
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { cambiarBorrador, cambiarEntrada, leerEntrada, vaciarEntradas } from "@/lib/bandeja/redactor";
import type { DetalleConversacion } from "@/lib/bandeja/tipos";
import { Redactor } from "./redactor";

const mocks = vi.hoisted(() => ({ pedir: vi.fn() }));
vi.mock("@/lib/bandeja/cliente", () => ({ pedir: mocks.pedir }));

const permisos = { puede_tomar: false, puede_reasignar: false, puede_devolver: false, puede_responder: true, puede_resolver: true, puede_reabrir: false, puede_escribir: true };
const detalle = {
  id: "a",
  estado: "HUMANO",
  contacto: { id: "p", nombre: "Cliente", telefono_e164: null },
  canal: { id: "k", nombre: "Canal", tipo: "WHATSAPP", capacidades: { plantillas: true, adjuntos: true, imagenes_salientes: ["image/png"], ventana_24h: true } },
  asignado: { usuario_id: "yo", nombre: "Persona uno" },
  ultimo_entrante_id: "e1",
  entrante_pendiente_id: "e1",
  ultima_respuesta_humana_en: null,
  permisos,
  brief: null,
} as unknown as DetalleConversacion;
const deLaIa = (texto: string) => {
  cambiarBorrador("yo:a", { texto });
  cambiarEntrada("yo:a", { deIa: true });
};
const PLANTILLA = { nombre: "aviso", idioma: "es", categoria: "UTILITY", cuerpo: "Hola {{1}}", variables: 1, solo_cuerpo: true, costo_estimado: null };
const TEXTO = "Llega en [confirmar: plazo de entrega] y sale [confirmar precio].";
const montar = (abierta = true) => render(<Redactor key="yo:a" llave="yo:a" yo="yo" detalle={detalle} ventana={{ aplica: !abierta, abierta, vence_en: null }} plantillas={{ plantillas: [PLANTILLA], ventana: null, cargando: false, error: null, recargar: vi.fn() }} vistoHasta={null} onEnviado={vi.fn()} />);
const campo = () => screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Mensaje para el cliente" });
const elegido = (a: HTMLTextAreaElement | HTMLInputElement = campo()) => a.value.slice(a.selectionStart!, a.selectionEnd!);
const mandados = () => mocks.pedir.mock.calls.filter(([r]) => !/\/(borrador|aceptado|brief)$/.test(r));

beforeEach(() => {
  vaciarEntradas();
  vi.stubGlobal("matchMedia", (q: string) => ({ matches: false, media: q }));
  mocks.pedir.mockReset().mockImplementation(async (ruta: string) =>
    ruta.endsWith("/borrador") ? { borrador: { uso_id: "u1", texto: TEXTO, no_verificados: [] }, motivo: null } : { id: "m1", estado: "ENCOLADO", fecha: new Date().toISOString(), autor_usuario_id: "yo" },
  );
});

it.each([
  ["Enter", () => fireEvent.keyDown(campo(), { key: "Enter" })],
  ["el botón", () => fireEvent.click(screen.getByRole("button", { name: "Enviar" }))],
])("con %s no sale: dice qué falta y deja el hueco elegido; completado, sale", async (_, enviar) => {
  deLaIa(TEXTO);
  montar();
  enviar();
  expect(mandados()).toHaveLength(0);
  expect(screen.getByRole("alert")).toHaveTextContent("Falta completar: plazo de entrega, precio.");
  expect(campo()).toHaveFocus();
  expect(elegido()).toBe("[confirmar: plazo de entrega]");
  fireEvent.change(campo(), { target: { value: "Llega en 2 días y sale [confirmar precio]." } });
  expect(screen.queryByRole("alert")).toBeNull();
  enviar();
  expect(elegido()).toBe("[confirmar precio]");
  fireEvent.change(campo(), { target: { value: "Llega en 2 días y sale 10. Talle [M]." } });
  enviar();
  await waitFor(() => expect(mandados()).toHaveLength(1));
});

it("al aceptar una sugerencia el cursor va al primer hueco, y lo que falta queda en la descripción del campo", async () => {
  montar();
  await waitFor(() => expect(screen.getByRole("button", { name: "Usar la sugerencia" })).toBeInTheDocument(), { timeout: 3000 });
  fireEvent.keyDown(campo(), { key: "Tab" });
  expect(campo()).toHaveFocus();
  expect(elegido()).toBe("[confirmar: plazo de entrega]");
  expect(campo()).toHaveAccessibleDescription(/Completá antes de enviar: plazo de entrega, precio/);
});

it("el pie de un archivo tampoco sale con un hueco", () => {
  cambiarBorrador("yo:a", { texto: TEXTO, archivo: new File(["x"], "a.png", { type: "image/png" }) });
  montar();
  fireEvent.keyDown(campo(), { key: "Enter" });
  expect(mandados()).toHaveLength(0);
});

it("una nota interna sí puede llevarlo", async () => {
  cambiarBorrador("yo:a", { modo: "nota", nota: TEXTO });
  montar();
  act(() => void fireEvent.keyDown(screen.getByRole("textbox", { name: "Nota interna" }), { key: "Enter" }));
  await waitFor(() => expect(mandados()).toHaveLength(1));
});

it("tampoco sale en el dato de una plantilla", async () => {
  montar(false);
  fireEvent.click(await screen.findByRole("button", { name: /aviso/i }));
  const dato = screen.getAllByRole<HTMLInputElement>("textbox").at(-1)!;
  fireEvent.change(dato, { target: { value: "[confirmar: nombre]" } });
  fireEvent.click(screen.getByRole("button", { name: /Enviar/ }));
  expect(mandados()).toHaveLength(0);
  expect(screen.getByRole("alert")).toHaveTextContent("Falta completar: nombre.");
  expect(dato).toHaveFocus();
  expect(elegido(dato)).toBe("[confirmar: nombre]");
});

it("sin los dos puntos, lo que escribió la persona sale; lo que vino de la IA, no", async () => {
  cambiarBorrador("yo:a", { texto: "Respondé [CONFIRMAR]" });
  montar();
  fireEvent.keyDown(campo(), { key: "Enter" });
  await waitFor(() => expect(mandados()).toHaveLength(1));
});

it("aceptar una sugerencia marca el texto como de la IA hasta que se borra entero", async () => {
  montar();
  await waitFor(() => expect(screen.getByRole("button", { name: "Usar la sugerencia" })).toBeInTheDocument(), { timeout: 3000 });
  fireEvent.keyDown(campo(), { key: "Tab" });
  fireEvent.change(campo(), { target: { value: "Sale [confirmar precio]" } });
  fireEvent.keyDown(campo(), { key: "Enter" });
  expect(mandados()).toHaveLength(0);
  fireEvent.change(campo(), { target: { value: "" } });
  expect(leerEntrada("yo:a").deIa).toBe(false);
});
