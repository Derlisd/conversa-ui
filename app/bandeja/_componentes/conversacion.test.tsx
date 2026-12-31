// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ErrorBandeja } from "@/lib/bandeja/errores";
import { crearNombres } from "@/lib/bandeja/nombres";
import { Conversacion } from "./conversacion";

const mocks = vi.hoisted(() => ({ pedir: vi.fn() }));
vi.mock("@/lib/bandeja/cliente", () => ({ pedir: mocks.pedir }));

const permisos = { puede_tomar: true, puede_reasignar: true, puede_devolver: true, puede_responder: true, puede_resolver: true, puede_reabrir: false, puede_escribir: true };
const detalle = (id: string, extra: object = {}) => ({
  id,
  estado: "HUMANO",
  canal: { id: "k", nombre: "Canal uno", tipo: "WEBHOOK", capacidades: { plantillas: false, adjuntos: true, imagenes_salientes: ["image/png"], ventana_24h: false } },
  contacto: { id: "p", nombre: `Cliente ${id}`, telefono_e164: null },
  asignado: { usuario_id: "yo", nombre: "Persona uno" },
  ultimo_entrante_id: null,
  ventana: { aplica: false, abierta: true, vence_en: null },
  permisos,
  ...extra,
});
const mensaje = (id: string, conversacion_id: string, texto: string) => ({
  clase: "mensaje", id, conversacion_id, fecha: "2026-12-01T10:00:00.000Z", direccion: "ENTRANTE", tipo: "TEXTO", texto, transcripcion: null, adjunto: null, ubicacion: null, estado: "ENTREGADO", error_legible: null, plantilla: false, autor: { tipo: "cliente" },
});

const props = { nombres: crearNombres(), contexto: { yo: "yo", rol: "ADMIN" as const, soloLectura: false }, onCambio: vi.fn(), onLeida: vi.fn(), onNoDisponible: vi.fn(), onModo: vi.fn(), onVolver: vi.fn(), onIr: vi.fn() };
let responder: (ruta: string) => unknown;
beforeEach(() => {
  Object.values(props).forEach((p) => typeof p === "function" && "mockClear" in p && p.mockClear());
  mocks.pedir.mockReset().mockImplementation(async (ruta: string) => responder(ruta));
});

describe("Conversacion", () => {
  it("dice con quién, por qué canal y quién la atiende", async () => {
    responder = (r) => (r.endsWith("/hilo") ? { items: [], siguiente: null, leido_hasta: null } : detalle("a"));
    render(<Conversacion key="a" id="a" {...props} />);
    expect(await screen.findByRole("heading", { level: 2, name: "Cliente a" })).toBeInTheDocument();
    expect(screen.getByText("La atendés vos · por Canal uno")).toBeInTheDocument();
  });

  it("la respuesta de la anterior que llega tarde nunca se pinta en la nueva", async () => {
    const tarde: ((v: unknown) => void)[] = [];
    responder = (r) => {
      if (r.startsWith("conversaciones/a")) return new Promise((ok) => tarde.push(() => ok(r.endsWith("/hilo") ? { items: [mensaje("1", "a", "Secreto de a")], siguiente: null, leido_hasta: null } : detalle("a"))));
      return r.endsWith("/hilo") ? { items: [mensaje("2", "b", "Hola de b")], siguiente: null, leido_hasta: null } : detalle("b");
    };
    const { rerender } = render(<Conversacion key="a" id="a" {...props} />);
    rerender(<Conversacion key="b" id="b" {...props} />);
    expect(await screen.findByText("Hola de b")).toBeInTheDocument();
    await act(async () => tarde.forEach((f) => f(undefined)));
    expect(screen.queryByText("Secreto de a")).toBeNull();
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("Cliente b");
  });

  it("si ya no está disponible lo dice y avisa para quitarla de la lista", async () => {
    responder = () => {
      throw new ErrorBandeja(404, "CONVERSACION_NO_ENCONTRADA", "");
    };
    render(<Conversacion key="a" id="a" {...props} />);
    expect(await screen.findByText("Ya no tenés acceso a esta conversación")).toBeInTheDocument();
    await waitFor(() => expect(props.onNoDisponible).toHaveBeenCalledWith("a"));
  });

  it("la flecha para volver está en la misma franja que el nombre, aunque todavía cargue", () => {
    responder = () => new Promise(() => undefined);
    render(<Conversacion key="a" id="a" {...props} nombre="Cliente uno" />);
    const volver = screen.getByRole("button", { name: "Volver a la lista" });
    expect(volver.parentElement).toContainElement(screen.getByRole("heading", { name: "Cliente uno" }));
    fireEvent.click(volver);
    expect(props.onVolver).toHaveBeenCalled();
  });

  it("si la bandeja cambió de modo, lo decide de nuevo el servidor", async () => {
    responder = () => {
      throw new ErrorBandeja(409, "BANDEJA_EN_MODO_CHATWOOT", "");
    };
    render(<Conversacion key="a" id="a" {...props} />);
    await waitFor(() => expect(props.onModo).toHaveBeenCalled());
  });

  const vacio = { items: [], siguiente: null, leido_hasta: null };
  const redactar = (texto: string) => {
    const area = screen.getByRole("textbox", { name: "Mensaje para el cliente" });
    fireEvent.change(area, { target: { value: texto } });
    fireEvent.keyDown(area, { key: "Enter" });
  };

  it("lo que se manda se ve ya como «Enviando» y queda con el estado de la API", async () => {
    let listo!: (v: unknown) => void;
    let hilo: object = vacio;
    responder = (r) => (r.endsWith("/mensajes") ? new Promise((ok) => (listo = ok)) : r.endsWith("/hilo") ? hilo : detalle("a2"));
    render(<Conversacion key="a2" id="a2" {...props} />);
    await screen.findByRole("textbox");
    redactar("Hola, ya sale");
    expect(screen.getByRole("log")).toHaveTextContent("Hola, ya sale");
    expect(screen.getByRole("log")).toHaveTextContent("Enviando");
    // Falló en la API: es un 200 y se ve en el hilo.
    const m = { ...mensaje("m9", "a2", "Hola, ya sale"), direccion: "SALIENTE", autor: { tipo: "persona", usuario_id: "yo", nombre: "Persona uno" } };
    hilo = { ...vacio, items: [{ ...m, estado: "FALLIDO", error_legible: "El canal no está autenticado." }] };
    await act(async () => listo({ id: "m9", estado: "FALLIDO", fecha: m.fecha, autor_usuario_id: "yo" }));
    expect(screen.getAllByText("Hola, ya sale")).toHaveLength(1);
    await waitFor(() => expect(screen.getByRole("log")).toHaveTextContent("Falló: El canal no está autenticado."));
    expect(props.onCambio).toHaveBeenCalled();
  });

  it("si vuelve ya fallado y la relectura no llega, no se sabe si le llegó: reintentar pregunta", async () => {
    let cortada = false;
    responder = (r) => {
      if (r.endsWith("/mensajes")) {
        cortada = true;
        return { id: "m8", estado: "FALLIDO", fecha: new Date().toISOString(), autor_usuario_id: "yo" };
      }
      if (cortada) throw new ErrorBandeja(0, null, "");
      return r.endsWith("/hilo") ? vacio : detalle("a8");
    };
    render(<Conversacion key="a8" id="a8" {...props} />);
    await screen.findByRole("textbox");
    redactar("Hola");
    await waitFor(() => expect(screen.getByRole("log")).toHaveTextContent("Pudo haberle llegado al cliente"));
  });

  it("si se cambia de conversación con el envío en vuelo, no aparece en la otra", async () => {
    let listo!: (v: unknown) => void;
    responder = (r) => (r.endsWith("/mensajes") ? new Promise((ok) => (listo = ok)) : r.endsWith("/hilo") ? vacio : detalle(r.includes("b3") ? "b3" : "a3"));
    const { rerender } = render(<Conversacion key="a3" id="a3" {...props} />);
    await screen.findByRole("textbox");
    redactar("Solo para a3");
    rerender(<Conversacion key="b3" id="b3" {...props} />);
    await screen.findByRole("textbox");
    expect(screen.queryByText("Solo para a3")).toBeNull();
    await act(async () => listo({ id: "m1", estado: "ENCOLADO", fecha: new Date().toISOString(), autor_usuario_id: "yo" }));
    expect(screen.queryByText("Solo para a3")).toBeNull();
    expect(props.onCambio).toHaveBeenCalled();
  });

  it("un rechazo relee la conversación: si la tomó otra persona, ya no se puede responder", async () => {
    let otra = false;
    responder = (r) => {
      if (r.endsWith("/mensajes")) {
        otra = true;
        throw new ErrorBandeja(403, "ASIGNADA_A_OTRA", "La conversación la atiende otra persona.");
      }
      return r.endsWith("/hilo") ? vacio : detalle("a4", otra ? { asignado: { usuario_id: "p2", nombre: "Persona dos" }, permisos: { ...permisos, puede_responder: false } } : {});
    };
    render(<Conversacion key="a4" id="a4" {...props} />);
    await screen.findByRole("textbox");
    redactar("Hola");
    expect(await screen.findByText(/La atiende Persona dos: podés dejarle una nota/)).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("La conversación la atiende otra persona.");
    expect(screen.getByRole("textbox", { name: "Nota interna" })).toHaveValue("");
  });

  describe("lo escrito cuando ya no se puede escribir", () => {
    const perder = async (id: string, despues: () => unknown) => {
      let perdida = false;
      responder = (r) => {
        if (r.endsWith("/mensajes")) {
          perdida = true;
          throw new ErrorBandeja(403, "ASIGNADA_A_OTRA", "La conversación la atiende otra persona.");
        }
        if (perdida) return r.endsWith("/hilo") ? vacio : despues();
        return r.endsWith("/hilo") ? vacio : detalle(id);
      };
      render(<Conversacion key={id} id={id} {...props} />);
      await screen.findByRole("textbox");
      redactar("Texto que no hay que perder");
    };
    const copiar = vi.fn(async () => undefined);
    beforeEach(() => {
      copiar.mockClear();
      Object.defineProperty(navigator, "clipboard", { value: { writeText: copiar }, configurable: true });
    });

    it("sin acceso: se ve, se copia y se descarta", async () => {
      await perder("p1", () => {
        throw new ErrorBandeja(404, "CONVERSACION_NO_ENCONTRADA", "");
      });
      expect(await screen.findByText("Ya no tenés acceso a esta conversación")).toBeInTheDocument();
      expect(screen.getByText("Texto que no hay que perder")).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "Copiar" }));
      expect(copiar).toHaveBeenCalledWith("Texto que no hay que perder");
      expect(await screen.findByText("Copiado")).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "Descartar" }));
      expect(screen.queryByText("Texto que no hay que perder")).toBeNull();
    });

    it("solo lectura para esa persona: sigue a la vista", async () => {
      await perder("p2", () => detalle("p2", { permisos: { ...permisos, puede_responder: false, puede_escribir: false } }));
      expect(await screen.findByText(/Solo podés leer/)).toBeInTheDocument();
      expect(screen.getByText("Texto que no hay que perder")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Copiar" })).toBeInTheDocument();
    });

    it("un envío sin resolver no se esconde", async () => {
      let sinAcceso = false;
      responder = (r) => {
        if (r.endsWith("/mensajes")) {
          sinAcceso = true;
          throw new ErrorBandeja(502, null, "");
        }
        if (sinAcceso) throw new ErrorBandeja(404, "CONVERSACION_NO_ENCONTRADA", "");
        return r.endsWith("/hilo") ? vacio : detalle("p3");
      };
      render(<Conversacion key="p3" id="p3" {...props} />);
      await screen.findByRole("textbox");
      redactar("Pudo haber salido");
      expect(await screen.findByText("Ya no tenés acceso a esta conversación")).toBeInTheDocument();
      expect(screen.getByText(/No sabemos si salió/)).toBeInTheDocument();
      expect(screen.getByText("Pudo haber salido")).toBeInTheDocument();
    });
  });

  describe("lo que preparó la IA", () => {
    const brief = { estado: "LISTO", motivo: "Pidió una persona", nota: "", resumen: "Quiere precio.", proxima_accion: "Confirmar el precio. ".repeat(30), generado_en: "g1", desactualizado: false };
    const pedidos = (r: string) => mocks.pedir.mock.calls.filter(([ruta]) => ruta === r);

    it("el brief se pide una vez al abrir, y «Preparar respuesta» pide un borrador con esa indicación sin escribir nada", async () => {
      responder = (r) => {
        if (r.endsWith("/brief")) return { brief };
        if (r.endsWith("/borrador")) return { borrador: { uso_id: "u", texto: "Te confirmo el precio", no_verificados: [] }, motivo: null };
        return r.endsWith("/hilo") ? vacio : detalle("i1", { brief, asignado: null });
      };
      render(<Conversacion key="i1" id="i1" {...props} />);
      fireEvent.click(await screen.findByRole("button", { name: "Preparar respuesta" }));
      expect(await screen.findByText("Te confirmo el precio")).toBeInTheDocument();
      expect(screen.getByRole("textbox", { name: "Mensaje para el cliente" })).toHaveValue("");
      expect(pedidos("conversaciones/i1/brief")).toHaveLength(1);
      expect(pedidos("conversaciones/i1/borrador")[0][1].cuerpo.indicacion).toBe(brief.proxima_accion.slice(0, 300).trim());
    });

    describe("la próxima acción con un botón", () => {
      const ETAPA = { tipo: "ETAPA", etapa: { id: "e2", nombre: "Señado", color: "#000000", tipo: "ABIERTA" }, desde_etapa_id: "e1" };
      const con = (accion: unknown, otras: (r: string, o?: { metodo?: string }) => unknown = () => undefined) => {
        const b = { ...brief, proxima_accion: "Hacer algo", accion };
        responder = (r, ...resto) => {
          const propia = otras(r, ...(resto as [{ metodo?: string }?]));
          if (propia !== undefined) return propia;
          if (r.endsWith("/brief")) return { brief: b };
          return r.endsWith("/hilo") ? vacio : detalle("i1", { brief: b });
        };
        render(<Conversacion key="i1" id="i1" {...props} />);
      };
      const escrituras = (r: string) => pedidos(r).filter(([, o]) => o?.metodo && o.metodo !== "GET").map(([, o]) => o);

      it("pasar de etapa: con un clic, dice cómo quedó y se deshace", async () => {
        con(ETAPA, (r) => (r.endsWith("/etapa") ? { etapa: {}, anterior_id: "e1" } : undefined));
        fireEvent.click(await screen.findByRole("button", { name: "Pasar a Señado" }));
        expect(await screen.findByText("Pasó a Señado.")).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Deshacer" }));
        expect(await screen.findByText("Deshecho: volvió a la etapa anterior.")).toBeInTheDocument();
        expect(escrituras("conversaciones/i1/etapa").map((o) => o.cuerpo)).toEqual([
          { etapa_id: "e2", desde_etapa_id: "e1" },
          { etapa_id: "e1", desde_etapa_id: "e2" },
        ]);
      });

      it("pasar a una perdida pregunta el motivo antes", async () => {
        con({ ...ETAPA, etapa: { ...ETAPA.etapa, nombre: "Perdido", tipo: "PERDIDA" } }, (r) => (r.endsWith("/etapa") ? { etapa: {}, anterior_id: "e1" } : undefined));
        fireEvent.click(await screen.findByRole("button", { name: "Pasar a Perdido" }));
        fireEvent.change(await screen.findByRole("textbox", { name: "Motivo (opcional)" }), { target: { value: "Precio" } });
        expect(escrituras("conversaciones/i1/etapa")).toEqual([]);
        fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Pasar a Perdido" }));
        await waitFor(() => expect(escrituras("conversaciones/i1/etapa")[0].cuerpo).toEqual({ etapa_id: "e2", desde_etapa_id: "e1", motivo: "Precio" }));
      });

      it("si otra persona la movió antes, lo cuenta y no la pisa", async () => {
        con(ETAPA, (r) => {
          if (r.endsWith("/etapa")) throw new ErrorBandeja(409, "ETAPA_CAMBIO", "x");
        });
        fireEvent.click(await screen.findByRole("button", { name: "Pasar a Señado" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Alguien la movió antes: la dejamos donde está.");
      });

      it("recordar: abre el diálogo con la fecha sugerida, que se puede cambiar", async () => {
        const hasta = new Date(Date.now() + 2 * 24 * 3_600_000).toISOString();
        con({ tipo: "RECORDAR", hasta }, (r) => (r.endsWith("/posponer") ? {} : undefined));
        fireEvent.click(await screen.findByRole("button", { name: /^Recordar el / }));
        const dialogo = await screen.findByRole("dialog", { name: "Programar un recordatorio" });
        expect(within(dialogo).getByLabelText("Fecha y hora")).not.toHaveValue("");
        expect(escrituras("conversaciones/i1/posponer")).toEqual([]);
        fireEvent.click(within(dialogo).getByRole("button", { name: /^Lo que sugiere la IA/ }));
        await waitFor(() => expect(escrituras("conversaciones/i1/posponer")[0].cuerpo).toMatchObject({ hasta }));
      });

      it("si no se puede hacer con un botón, queda solo el texto", async () => {
        con(null);
        expect(await screen.findByText("Hacer algo")).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: /Preparar respuesta|^Pasar a|^Recordar/ })).toBeNull();
      });
    });

    it("al recortar la próxima acción no parte un emoji", async () => {
      const larga = { ...brief, proxima_accion: `${"a".repeat(299)}😀 y más` };
      responder = (r) => (r.endsWith("/brief") ? { brief: larga } : r.endsWith("/borrador") ? { borrador: null, motivo: null } : r.endsWith("/hilo") ? vacio : detalle("i5", { brief: larga, asignado: null }));
      render(<Conversacion key="i5" id="i5" {...props} />);
      fireEvent.click(await screen.findByRole("button", { name: "Preparar respuesta" }));
      await waitFor(() => expect(pedidos("conversaciones/i5/borrador")).toHaveLength(1));
      expect(pedidos("conversaciones/i5/borrador")[0][1].cuerpo.indicacion).toBe("a".repeat(299));
    });

    it("quien solo la lee, con la ventana cerrada o en solo lectura no puede usarla", async () => {
      const casos = [
        ["i2", { permisos: { ...permisos, puede_escribir: false, puede_responder: false } }, false],
        ["i3", { ventana: { aplica: true, abierta: false, vence_en: null } }, false],
        ["i4", {}, true],
      ] as const;
      for (const [id, extra, soloLectura] of casos) {
        responder = (r) => (r.endsWith("/brief") ? { brief } : r.endsWith("/hilo") ? vacio : detalle(id, { brief, ...extra }));
        const { unmount } = render(<Conversacion key={id} id={id} {...props} contexto={{ ...props.contexto, soloLectura }} />);
        expect(await screen.findByText("Quiere precio.")).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Preparar respuesta" })).toBeNull();
        unmount();
      }
      expect(pedidos("conversaciones/i2/brief")).toHaveLength(0);
      expect(pedidos("conversaciones/i4/brief")).toHaveLength(0);
    });
  });

  it("en solo lectura no hay redactor", async () => {
    responder = (r) => (r.endsWith("/hilo") ? vacio : detalle("a5"));
    render(<Conversacion key="a5" id="a5" {...props} contexto={{ ...props.contexto, soloLectura: true }} />);
    expect(await screen.findByText("Todavía no hay mensajes")).toBeInTheDocument();
    expect(screen.queryByRole("textbox")).toBeNull();
  });
});

describe("una persona borrada", () => {
  it("la cabecera y el hilo dicen «Datos borrados», sin redactor", async () => {
    const borrado = { ...mensaje("1", "a", ""), texto: null, borrado_en: "2026-12-02T10:00:00.000Z" };
    responder = (r) =>
      r.endsWith("/hilo")
        ? { items: [borrado], siguiente: null, leido_hasta: null }
        : detalle("a", { estado: "CERRADA", contacto: { id: "p", nombre: null, telefono_e164: null }, ultimo_mensaje: { borrado: true } });
    render(<Conversacion key="a" id="a" {...props} />);
    expect(await screen.findByRole("heading", { level: 2, name: "Datos borrados" })).toBeInTheDocument();
    expect(await screen.findByRole("log")).toHaveTextContent("Datos borrados");
    expect(screen.queryByText("La persona borró este mensaje")).toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.getByText("Se borraron los datos de esta persona: no se puede escribir.")).toBeInTheDocument();
  });
});
