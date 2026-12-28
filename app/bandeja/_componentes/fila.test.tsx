// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import type { FilaBandeja } from "@/lib/bandeja/tipos";
import { Fila } from "./fila";
import { C1, fila } from "./pruebas-comunes";

const montar = (extra: Partial<FilaBandeja>) => render(<ul><Fila fila={fila(C1, "Cliente uno", extra)} abierta={false} hace="1 min" onAbrir={vi.fn()} /></ul>);
const bot = { direccion: "SALIENTE" as const, tipo: "TEXTO" as const, texto: "Te paso con una persona", es_audio: false, fecha: "2026-12-01T10:01:00.000Z" };
const pregunta = { direccion: "ENTRANTE" as const, tipo: "TEXTO" as const, texto: "¿Tienen talle M?", es_audio: false, fecha: "2026-12-01T10:00:00.000Z" };

it("mientras ninguna persona contestó muestra la pregunta del cliente, no lo último del bot", () => {
  montar({ ultimo_mensaje: bot, entrante_pendiente: pregunta });
  expect(screen.getByText("¿Tienen talle M?")).toBeInTheDocument();
  expect(screen.queryByText("Respuesta:")).toBeNull();
  expect(screen.queryByText(/Te paso/)).toBeNull();
});

it.each([{ entrante_pendiente: null }, {}])("sin nada pendiente, o con una API que no lo manda, el último mensaje (%o)", (x) => {
  montar({ ultimo_mensaje: bot, ...x });
  expect(screen.getByText(/Te paso con una persona/)).toBeInTheDocument();
});

it("«Esperando hace 0 min» se dice «Recién»", () => {
  montar({ prioridad: { puntaje: 1, motivo: "ESPERANDO", texto: "Esperando hace 0 min" } });
  expect(screen.getByText("Recién")).toBeInTheDocument();
  expect(screen.queryByText(/0 min/)).toBeNull();
});

it.each([
  ["INSTAGRAM", "Instagram", "Cliente de Instagram"],
  ["MESSENGER", "Messenger", "Cliente de Messenger"],
] as const)("en %s dice el canal y, sin nombre, «%s»", (tipo, canal, nombre) => {
  montar({ canal: { id: "k", nombre: "Página", tipo }, contacto: { id: "p", nombre: null, telefono: null, usuario_red: "ana.py" } });
  expect(screen.getByRole("img", { name: canal })).toBeInTheDocument();
  expect(screen.getByText(nombre)).toBeInTheDocument();
  expect(screen.getByText("@ana.py")).toBeInTheDocument();
});

it("con nombre no suma el usuario a la fila, y WhatsApp lleva su ícono", () => {
  montar({ canal: { id: "k", nombre: "Ventas", tipo: "WHATSAPP" } });
  expect(screen.getByRole("img", { name: "WhatsApp" })).toBeInTheDocument();
  expect(screen.queryByText(/@/)).toBeNull();
});

it("si la persona borró lo último que escribió, la fila lo dice", () => {
  montar({ ultimo_mensaje: { ...pregunta, texto: null, borrado: true } });
  expect(screen.getByText("La persona borró este mensaje")).toBeInTheDocument();
});

it("de una persona borrada dice «Datos borrados», no que ella borró el mensaje", () => {
  montar({ estado: "CERRADA", contacto: { id: "p", nombre: null, telefono: null }, ultimo_mensaje: { ...pregunta, texto: null, borrado: true } });
  expect(screen.getAllByText("Datos borrados")).toHaveLength(2);
  expect(screen.queryByText("La persona borró este mensaje")).toBeNull();
});
