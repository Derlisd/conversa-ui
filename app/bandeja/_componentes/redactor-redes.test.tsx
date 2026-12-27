// @vitest-environment jsdom
/** El redactor en Instagram y Messenger: dos fechas, tope en bytes y reglas propias. */
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createRef } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ErrorBandeja } from "@/lib/bandeja/errores";
import type { CapacidadesCanal, DetalleConversacion, PermisosDetalle, TipoCanal, Ventana } from "@/lib/bandeja/tipos";
import { Redactor, type RefRedactor } from "./redactor";

const mocks = vi.hoisted(() => ({ pedir: vi.fn() }));
vi.mock("@/lib/bandeja/cliente", () => ({ pedir: mocks.pedir }));

const TODO: PermisosDetalle = { puede_tomar: false, puede_reasignar: false, puede_devolver: false, puede_responder: true, puede_resolver: true, puede_reabrir: false, puede_escribir: true };
const INSTAGRAM: CapacidadesCanal = { plantillas: false, adjuntos: true, imagenes_salientes: ["image/jpeg", "image/png"], documentos_salientes: ["application/pdf"], pie_en_adjunto: false, ventana_24h: true, ventana_humana_dias: 7, texto_max_bytes: 1000 };
const detalle = (capacidades: Partial<CapacidadesCanal> = {}, tipo: TipoCanal = "INSTAGRAM") =>
  ({
    id: "a",
    estado: "HUMANO",
    contacto: { id: "p", nombre: null, telefono_e164: null, usuario_red: "ana.py" },
    canal: { id: "k", nombre: "@tienda", tipo, capacidades: { ...INSTAGRAM, ...capacidades } },
    asignado: { usuario_id: "yo", nombre: "Persona uno" },
    ultimo_entrante_id: "e1",
    ultimo_mensaje: null,
    ultimo_mensaje_en: null,
    permisos: TODO,
  }) as unknown as DetalleConversacion;

const HORA = 3_600_000;
const en = (horas: number) => new Date(Date.now() + horas * HORA).toISOString();
const ventana = (libre: number, humana: number): Ventana => ({ aplica: true, abierta: libre > 0, vence_en: en(libre), libre_hasta: en(libre), humana_hasta: en(humana) });

let respuesta: unknown;
let n = 0;
beforeEach(() => {
  respuesta = { id: "m1", estado: "ENCOLADO", fecha: new Date().toISOString(), autor_usuario_id: "yo" };
  mocks.pedir.mockReset().mockImplementation(async (ruta: string) => {
    if (ruta.endsWith("/borrador")) return { borrador: null };
    if (respuesta instanceof Error) throw respuesta;
    return respuesta;
  });
});

const ref = createRef<RefRedactor>();
function montar(d = detalle(), v = ventana(5, 149)) {
  const llave = `yo:redes-${n++}`;
  return render(<Redactor key={llave} llave={llave} yo="yo" detalle={d} ventana={v} plantillas={{ plantillas: [], ventana: null, cargando: false, error: null, recargar: vi.fn() }} vistoHasta={null} onEnviado={vi.fn()} ref={ref} />);
}
const mensaje = () => screen.queryByRole<HTMLTextAreaElement>("textbox", { name: "Mensaje para el cliente" });
const escribir = (texto: string) => fireEvent.change(mensaje()!, { target: { value: texto, selectionStart: texto.length, selectionEnd: texto.length } });
const enviar = () => fireEvent.keyDown(mensaje()!, { key: "Enter" });
const boton = (name: string) => screen.queryByRole("button", { name });

describe("la ventana de dos fechas", () => {
  it("dentro de las 24 h es como siempre", () => {
    montar();
    expect(screen.getByText(/^Ventana de 24 h: quedan/)).toBeInTheDocument();
    expect(boton("Sugerir respuesta")).toBeInTheDocument();
    expect(screen.queryByText(/sin sugerencias de la IA/)).toBeNull();
  });

  it("entre las dos fechas se escribe, se dice hasta cuándo y no hay sugerencias de la IA", async () => {
    montar(detalle(), ventana(-2, 142));
    expect(screen.getByText(/^Podés responder hasta el /)).toBeInTheDocument();
    expect(screen.getByText(/sin sugerencias de la IA/)).toBeInTheDocument();
    expect(mensaje()).toBeInTheDocument();
    expect(boton("Sugerir respuesta")).toBeNull();
    act(() => ref.current!.sugerir());
    expect(screen.getByRole("alert")).toHaveTextContent(/solo deja mandar lo que escribe una persona/);
    expect(mocks.pedir).not.toHaveBeenCalled();
  });

  it.each([
    ["INSTAGRAM", 7, "Pasaron más de 7 días desde el último mensaje del cliente: Instagram no deja escribirle hasta que vuelva a escribir."],
    ["MESSENGER", 0, "Pasaron más de 24 horas desde el último mensaje del cliente: Messenger no deja escribirle hasta que vuelva a escribir."],
  ] as const)("cerrada en %s: el redactor dice por qué y no ofrece plantillas", (tipo, dias, texto) => {
    montar(detalle({ ventana_humana_dias: dias }, tipo), ventana(-200, -30));
    expect(mensaje()).toBeNull();
    expect(screen.getByText(texto)).toBeInTheDocument();
    expect(screen.queryByText(/plantilla/i)).toBeNull();
    act(() => ref.current!.sugerir());
    expect(screen.getByRole("alert")).not.toHaveTextContent(/plantilla/);
  });
});

describe("el plazo cambia con la pantalla abierta", () => {
  it("pasa a «solo una persona» sin perder lo escrito, y se anuncia", () => {
    const comun = { llave: `yo:redes-${n++}`, yo: "yo", detalle: detalle(), plantillas: { plantillas: [], ventana: null, cargando: false, error: null, recargar: vi.fn() }, vistoHasta: null, onEnviado: vi.fn(), ref };
    const { rerender } = render(<Redactor {...comun} ventana={ventana(5, 149)} />);
    escribir("Ya te lo busco");
    rerender(<Redactor {...comun} ventana={ventana(-1, 143)} />);
    expect(screen.getByText(/sin sugerencias de la IA/).closest('[role="status"]')).not.toBeNull();
    expect(mensaje()!.value).toBe("Ya te lo busco");
  });
});

describe("el texto largo y los archivos", () => {
  it("cuenta bytes y avisa en cuántos mensajes sale", () => {
    montar();
    // 600 «ñ» son 600 letras pero 1.200 bytes.
    escribir("ñ".repeat(600));
    expect(screen.getByText("Es largo: va a salir en 2 mensajes.")).toBeInTheDocument();
    escribir("a".repeat(2500));
    expect(screen.getByText("Es largo: va a salir en 3 mensajes.")).toBeInTheDocument();
    escribir("a".repeat(1000));
    expect(screen.queryByText(/va a salir en/)).toBeNull();
  });

  it("un enlace que no entra en un mensaje: avisa que no va a salir, y no en cuántos", () => {
    montar();
    escribir(`Mirá https://tienda.com/${"a".repeat(1100)}`);
    expect(screen.getByText(/El enlace es demasiado largo/)).toBeInTheDocument();
    expect(screen.queryByText(/va a salir en/)).toBeNull();
  });

  it("sin tope de bytes no avisa nada", () => {
    montar(detalle({ texto_max_bytes: null, pie_en_adjunto: true }, "WHATSAPP"));
    escribir("ñ".repeat(3000));
    expect(screen.queryByText(/va a salir en/)).toBeNull();
  });

  it("con archivo, en un canal sin pie avisa que el texto sale aparte", () => {
    const { container } = montar();
    const entrada = container.querySelector<HTMLInputElement>("input[type=file]")!;
    expect(entrada.accept).toBe("image/jpeg,image/png,application/pdf");
    fireEvent.change(entrada, { target: { files: [new File(["x"], "foto.png", { type: "image/png" })] } });
    expect(screen.queryByText(/otro mensaje/)).toBeNull();
    escribir("Mirá esto");
    expect(screen.getByText("El archivo sale primero y el texto va en otro mensaje.")).toBeInTheDocument();
  });

  it("un tipo que el canal no admite se rechaza con las palabras del canal", () => {
    const { container } = montar();
    fireEvent.change(container.querySelector("input[type=file]")!, { target: { files: [new File(["x"], "lista.xlsx", { type: "" })] } });
    expect(screen.getByRole("alert")).toHaveTextContent("Este canal solo admite imágenes y archivos PDF.");
  });
});

describe("lo que rechaza la API", () => {
  it.each([
    [409, "TEXTO_DE_IA", "Editá el mensaje: pasadas las 24 horas, Meta solo deja mandar lo que escribe una persona, y este es una sugerencia de la IA sin cambios."],
    [503, "NO_SE_PUDO_COMPROBAR", "No pudimos comprobar el mensaje. Probá de nuevo en unos segundos."],
  ])("%i %s: se explica y lo escrito vuelve al redactor", async (status, codigo, texto) => {
    respuesta = new ErrorBandeja(status, codigo, texto);
    montar(detalle(), ventana(-2, 142));
    escribir("Hola");
    enviar();
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(texto));
    expect(mensaje()).toHaveValue("Hola");
    // No quedó en duda: se sabe que no salió.
    expect(screen.queryByText(/No sabemos si salió/)).toBeNull();
  });
});
