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
