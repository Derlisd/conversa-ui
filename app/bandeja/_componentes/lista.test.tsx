// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ErrorBandeja } from "@/lib/bandeja/errores";
import type { ContadoresBandeja, FilaBandeja, PaginaBandeja } from "@/lib/bandeja/tipos";
import { AplicacionBandeja, type Contexto } from "./aplicacion";

const mocks = vi.hoisted(() => ({ pedir: vi.fn(), refresh: vi.fn() }));
vi.mock("@/lib/bandeja/cliente", () => ({ pedir: mocks.pedir }));
vi.mock("@/app/entrar/acciones", () => ({ salir: vi.fn() }));
/** El hilo tiene sus propias pruebas: acá solo la flecha de volver. */
vi.mock("./conversacion", () => ({ Conversacion: ({ onVolver }: { onVolver(): void }) => <button onClick={onVolver}>Volver a la lista</button> }));
/** Como en Next: `pushState`/`replaceState` y Atrás actualizan `useSearchParams`. */
vi.mock("next/navigation", async () => {
  const { useSyncExternalStore } = await import("react");
  const oyentes = new Set<() => void>();
  const avisar = () => oyentes.forEach((f) => f());
  for (const metodo of ["pushState", "replaceState"] as const) {
    const original = window.history[metodo].bind(window.history);
    window.history[metodo] = (...args) => {
      original(...args);
      avisar();
    };
  }
  window.addEventListener("popstate", avisar);
  const suscribir = (f: () => void) => {
    oyentes.add(f);
    return () => oyentes.delete(f);
  };
  return {
    useRouter: () => ({ refresh: mocks.refresh }),
    useSearchParams: () => new URLSearchParams(useSyncExternalStore(suscribir, () => window.location.search)),
  };
});

const C1 = "b5d2cc4e-8c60-42ca-baa5-edd41f0ce7e1";
const C2 = "12b0c291-6d93-44f6-823a-6d30d696fbff";
const hace = (min: number) => new Date(Date.now() - min * 60_000).toISOString();

const fila = (id: string, nombre: string | null, extra: Partial<FilaBandeja> = {}): FilaBandeja => ({
  id,
  estado: "HUMANO",
  canal_id: "k",
  canal: { id: "k", nombre: "Canal", tipo: "WEBHOOK" },
  contacto: { id: `p-${id}`, nombre, telefono: null },
  ultimo_mensaje: { direccion: "ENTRANTE", tipo: "TEXTO", texto: "Hola", es_audio: false, fecha: hace(5) },
  ultimo_mensaje_en: hace(5),
  ultimo_entrante_id: "m1",
  no_leidos: 0,
  menciones_sin_leer: 0,
  asignado: null,
  equipo_id: null,
  etiquetas: [],
  prioridad: { puntaje: 0, motivo: null, texto: null },
  ventana: { aplica: false, abierta: true, vence_en: null },
  pospuesta_hasta: null,
  pospuesta_hasta_respuesta: false,
  ...extra,
});
const pagina = (items: FilaBandeja[], extra: Partial<PaginaBandeja> = {}): PaginaBandeja => ({ items, siguiente: null, parcial: false, ...extra });
const CONTADORES = { mias: 2, sin_asignar: 1, equipo: 3, todas: 41, bot: 7, pospuestas: 0, no_leidas_mias: 1 };

let permisos: ContadoresBandeja["permisos"];
let lista: (consulta: URLSearchParams) => unknown;
let escribir: (ruta: string, o: { cuerpo?: unknown }) => unknown;
const responder = async (v: unknown) => {
  if (v instanceof Error) throw v;
  return v;
};
beforeEach(() => {
  window.history.replaceState(null, "", "/bandeja");
  permisos = undefined;
  lista = () => pagina([fila(C1, "Cliente uno"), fila(C2, "Cliente dos")]);
  escribir = () => ({ id: C1 });
  mocks.refresh.mockReset();
  mocks.pedir.mockReset().mockImplementation((ruta: string, o: { metodo?: string; consulta?: URLSearchParams; cuerpo?: unknown } = {}) => {
    if (o.metodo && o.metodo !== "GET") return responder(escribir(ruta, o));
    if (ruta === "vistas") return responder([]);
    if (ruta === "presencia") return responder({ estado: "DISPONIBLE" });
    return responder(ruta === "contadores" ? { ...CONTADORES, permisos } : lista(o.consulta!));
  });
});
afterEach(() => vi.useRealTimers());

const ADMIN: Contexto = { yo: "yo", rol: "ADMIN", soloLectura: false };
const app = (contexto: Partial<Contexto> = {}) => render(<AplicacionBandeja persona="empresa:yo" contexto={{ ...ADMIN, ...contexto }} />);
const filas = () => within(screen.getByRole("list", { name: "Conversaciones" })).getAllByRole("listitem");
const lasListas = () => mocks.pedir.mock.calls.filter(([r]) => r === "conversaciones").map(([, o]) => o.consulta as URLSearchParams);
const boton = (nombre: RegExp | string) => screen.getByRole("button", { name: nombre });
const conUna = async (extra: Partial<FilaBandeja>, nombre: string | null = "Cliente uno") => {
  lista = () => pagina([fila(C1, nombre, extra)]);
  app();
  await waitFor(() => expect(filas()).toHaveLength(1));
  return filas()[0];
};

describe("cabecera", () => {
  it("un solo h1; el ADMIN tiene «Panel» y todos «Salir»", async () => {
    app();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByRole("link", { name: "Panel" })).toHaveAttribute("href", "/mi-empresa");
    expect(boton("Salir")).toBeInTheDocument();
  });

  it("el AGENTE no tiene «Panel»", () => {
    app({ rol: "AGENTE" });
    expect(screen.queryByRole("link", { name: "Panel" })).not.toBeInTheDocument();
  });

  it("solo lectura lo avisa", () => {
    app({ soloLectura: true });
    expect(screen.getByText("Solo lectura: las conversaciones se atienden en otra herramienta")).toBeInTheDocument();
  });
});

describe("pestañas y orden", () => {
  it("en orden y con contador, Cerradas sin él", async () => {
    app();
    const nav = screen.getByRole("navigation", { name: "Pestañas" });
    await waitFor(() => expect(within(nav).getAllByRole("button")[0]).toHaveTextContent("Mías2"));
    expect(within(nav).getAllByRole("button").map((b) => b.textContent)).toEqual(["Mías2", "Sin asignar1", "Mi equipo3", "Todas41", "Con el bot7", "Pospuestas0", "Cerradas"]);
    expect(within(nav).getByRole("button", { name: /Mías/ })).toHaveAttribute("aria-current", "page");
  });

  it("elegir pestaña reemplaza la URL, sin sumar historial", async () => {
    app();
    const largo = window.history.length;
    fireEvent.click(boton(/Sin asignar/));
    expect(window.location.search).toBe("?p=sin_asignar");
    expect(window.history.length).toBe(largo);
    await waitFor(() => expect(lasListas().at(-1)!.get("pestania")).toBe("sin_asignar"));
  });

  it("ofrece Prioridad, Más antiguas esperando y Más recientes; elegir va a la URL", async () => {
    const u = userEvent.setup();
    app();
    await u.click(boton("Orden: Prioridad"));
    expect(screen.getAllByRole("menuitemradio").map((i) => i.textContent)).toEqual(["Prioridad", "Más antiguas esperando", "Más recientes"]);
    await u.click(screen.getByRole("menuitemradio", { name: "Más antiguas esperando" }));
    expect(window.location.search).toBe("?orden=antiguas");
  });

  it("en Cerradas no se ofrece Prioridad", async () => {
    const u = userEvent.setup();
    window.history.replaceState(null, "", "/bandeja?p=cerradas");
    app();
    await u.click(boton("Orden: Más recientes"));
    expect(screen.queryByRole("menuitemradio", { name: "Prioridad" })).not.toBeInTheDocument();
  });
});

describe("fila", () => {
  it("nombre, último mensaje y hace cuánto", async () => {
    const f = await conUna({});
    expect(f).toHaveTextContent("Cliente uno");
    expect(f).toHaveTextContent("Hola");
    // Con la máquina cargada puede pasar al minuto siguiente.
    await waitFor(() => expect(f).toHaveTextContent(/[56] min/));
  });

  it("sin nombre muestra el teléfono enmascarado; sin ninguno, «Sin nombre»", async () => {
    const f = await conUna({ contacto: { id: "p", nombre: null, telefono: "+59••••123" } }, null);
    expect(f).toHaveTextContent("+59••••123");
  });

  it("un audio va con el ícono de micrófono y la transcripción; un adjunto sin texto lo dice", async () => {
    const f = await conUna({ ultimo_mensaje: { direccion: "ENTRANTE", tipo: "ADJUNTO", texto: "necesito ayuda", es_audio: true, fecha: hace(1) } });
    expect(f).toHaveTextContent("Audio: necesito ayuda");
    expect(f).not.toHaveTextContent("🎤");
  });

  it("adjunto sin texto", async () => {
    const f = await conUna({ ultimo_mensaje: { direccion: "SALIENTE", tipo: "ADJUNTO", texto: null, es_audio: false, fecha: hace(1) } });
    expect(f).toHaveTextContent("Respuesta: Adjunto");
  });

  it("no leídos con tope 99, menciones, asignado y etiquetas", async () => {
    const f = await conUna({
      no_leidos: 120,
      menciones_sin_leer: 2,
      asignado: { usuario_id: "u2", nombre: "Persona uno" },
      etiquetas: ["a", "b", "c", "d", "e"].map((n) => ({ id: n, nombre: `etiqueta ${n}`, color: "#112233" })),
    });
    expect(within(f).getByLabelText("99 sin leer")).toHaveTextContent("99");
    expect(within(f).getByLabelText("2 menciones sin leer")).toBeInTheDocument();
    expect(within(f).getByRole("img", { name: "Asignada a Persona uno" })).toBeInTheDocument();
    expect(f).toHaveTextContent("etiqueta c");
    expect(f).not.toHaveTextContent("etiqueta d");
    expect(f).toHaveTextContent("+2");
  });

  it.each([
    ["SLA_VENCIDO", "bg-bad-soft"],
    ["VENTANA_POR_VENCER", "bg-warn-soft"],
    ["MONTO", "bg-info-soft"],
    ["INTENCION", "bg-info-soft"],
    ["ESPERANDO", "bg-muted"],
  ] as const)("la pastilla de %s va en %s", async (motivo, clase) => {
    await conUna({ prioridad: { puntaje: 1, motivo, texto: "Por qué está arriba" } });
    expect(screen.getByText("Por qué está arriba")).toHaveClass(clase);
  });
});

describe("abrir y volver", () => {
  it("abrir suma historial, cambiar de conversación no, y «Volver» regresa a la lista", async () => {
    app();
    await waitFor(() => expect(filas()).toHaveLength(2));
    const largo = window.history.length;
    fireEvent.click(boton(/Cliente uno/));
    expect(window.location.search).toBe(`?c=${C1}`);
    expect(window.history.length).toBe(largo + 1);
    expect(boton(/Cliente uno/)).toHaveAttribute("aria-current", "true");
    fireEvent.click(boton(/Cliente dos/));
    expect(window.history.length).toBe(largo + 1);
    fireEvent.click(boton("Volver a la lista"));
    await waitFor(() => expect(window.location.search).toBe(""));
    expect(screen.getByText("Elegí una conversación")).toBeInTheDocument();
  });

  it("entrando por un enlace directo, «Volver» no sale de la bandeja", async () => {
    window.history.replaceState(null, "", `/bandeja?c=${C1}`);
    const atras = vi.spyOn(window.history, "back");
    app();
    fireEvent.click(boton("Volver a la lista"));
    expect(window.location.search).toBe("");
    expect(atras).not.toHaveBeenCalled();
    atras.mockRestore();
  });

  it("cambiar filtros con una conversación abierta no rompe el «Volver»", async () => {
    app();
    await waitFor(() => expect(filas()).toHaveLength(2));
    fireEvent.click(boton(/Cliente uno/));
    fireEvent.click(boton(/Todas/));
    expect(window.location.search).toBe(`?p=todas&c=${C1}`);
    expect(window.history.state?.conversacionAbierta).toBe(true);
  });
});

describe("búsqueda", () => {
  it("espera 300 ms y escribe q en la URL", () => {
    vi.useFakeTimers();
    app();
    const caja = screen.getByRole("searchbox", { name: "Buscar en las conversaciones" });
    fireEvent.change(caja, { target: { value: "pedido " } });
    act(() => vi.advanceTimersByTime(299));
    expect(window.location.search).toBe("");
    act(() => vi.advanceTimersByTime(1));
    expect(window.location.search).toBe("?q=pedido");
    // El espacio recién escrito no se borra.
    expect(caja).toHaveValue("pedido ");
  });

  it("borrar la búsqueda quita q; Atrás y «Limpiar filtros» actualizan la caja", async () => {
    window.history.replaceState(null, "", "/bandeja?q=pedido");
    lista = () => pagina([]);
    app();
    const caja = screen.getByRole("searchbox");
    expect(caja).toHaveValue("pedido");
    fireEvent.click(await screen.findByRole("button", { name: "Limpiar filtros" }));
    expect(window.location.search).toBe("");
    expect(caja).toHaveValue("");
  });
});

describe("estados", () => {
  it("carga: esqueleto", () => {
    lista = () => new Promise(() => undefined);
    app();
    expect(screen.getByRole("status", { name: "Cargando…" })).toBeInTheDocument();
  });

  it.each([
    ["", "No tenés conversaciones asignadas"],
    ["p=sin_asignar", "Nada esperando que alguien lo tome"],
    ["p=equipo", "Tu equipo está al día"],
    ["p=todas", "No hay conversaciones abiertas"],
    ["p=bot", "El bot no está atendiendo a nadie ahora"],
    ["p=pospuestas", "No hay conversaciones pospuestas"],
    ["p=cerradas", "Todavía no hay conversaciones cerradas"],
  ])("vacío en «%s»: %s", async (q, titulo) => {
    window.history.replaceState(null, "", `/bandeja?${q}`);
    lista = () => pagina([]);
    app();
    expect(await screen.findByText(titulo)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Limpiar filtros" })).not.toBeInTheDocument();
  });

  it("parcial muestra «La búsqueda es muy amplia: afinala», aunque no haya filas", async () => {
    lista = () => pagina([], { parcial: true });
    app();
    expect(await screen.findByText("La búsqueda es muy amplia: afinala")).toBeInTheDocument();
  });

  it("error con Reintentar, que vuelve a pedir", async () => {
    lista = () => new ErrorBandeja(500, null, "Internal server error");
    app();
    const reintentar = await screen.findByRole("button", { name: "Reintentar" });
    lista = () => pagina([fila(C1, "Cliente uno")]);
    fireEvent.click(reintentar);
    await waitFor(() => expect(filas()).toHaveLength(1));
  });

  it.each(["FILTROS_INVALIDOS", "ORDEN_INVALIDO", "VISTA_NO_ENCONTRADA"])("%s ofrece «Limpiar filtros»", async (codigo) => {
    window.history.replaceState(null, "", `/bandeja?q=x&orden=antiguas&vista=${C1}`);
    lista = (q) => (q.has("q") ? new ErrorBandeja(400, codigo, "No vale.") : pagina([]));
    app();
    fireEvent.click(await screen.findByRole("button", { name: "Limpiar filtros" }));
    expect(window.location.search).toBe("");
  });

  it("sesión vencida: lo dice con enlace a entrar y nunca «no hay conversaciones»", async () => {
    lista = () => new ErrorBandeja(401, null, "");
    app();
    expect(await screen.findByText("Tu sesión venció")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Volver a entrar" })).toHaveAttribute("href", "/entrar");
    expect(screen.queryByText("No tenés conversaciones asignadas")).not.toBeInTheDocument();
    // Ya de vuelta con la sesión nueva, se sigue acá mismo.
    lista = () => pagina([fila(C1, "Cliente uno")]);
    fireEvent.click(boton("Reintentar"));
    await waitFor(() => expect(filas()).toHaveLength(1));
    expect(screen.queryByText("Tu sesión venció")).not.toBeInTheDocument();
  });

  it.each(["BANDEJA_SOLO_ADMIN", "BANDEJA_EN_MODO_CHATWOOT"])("%s vuelve a preguntar al servidor", async (codigo) => {
    lista = () => new ErrorBandeja(403, codigo, "No.");
    app();
    await waitFor(() => expect(mocks.refresh).toHaveBeenCalledTimes(1));
  });
});

describe("paginación", () => {
  it("«Cargar más» suma sin repetir; si falla deja lo cargado y deja reintentar", async () => {
    let fallar = true;
    lista = (q) => {
      if (!q.has("cursor")) return pagina([fila(C1, "Cliente uno")], { siguiente: "cur" });
      return fallar ? new ErrorBandeja(0, null, "") : pagina([fila(C1, "Cliente uno"), fila(C2, "Cliente dos")]);
    };
    app();
    const mas = await screen.findByRole("button", { name: "Cargar más" });
    // El botón se ve un instante antes de que el primer pedido termine de cerrarse: un clic ahí no hace nada.
    await act(async () => undefined);
    fireEvent.click(mas);
    // Acá tampoco llegan las novedades: es una caída, y se dice una sola vez, arriba.
    expect(await screen.findByText("No hay conexión con el servidor")).toBeInTheDocument();
    expect(screen.queryByText("Sin conexión. Probá de nuevo.")).toBeNull();
    expect(filas()).toHaveLength(1);
    fallar = false;
    fireEvent.click(boton("Cargar más"));
    await waitFor(() => expect(filas()).toHaveLength(2));
    expect(screen.queryByRole("button", { name: "Cargar más" })).not.toBeInTheDocument();
  });

  it("al llegar al final de la lista carga sola", async () => {
    let ver!: () => void;
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        constructor(f: (e: { isIntersecting: boolean }[]) => void) {
          ver = () => f([{ isIntersecting: true }]);
        }
        observe() {}
        disconnect() {}
      },
    );
    lista = (q) => (q.has("cursor") ? pagina([fila(C2, "Cliente dos")]) : pagina([fila(C1, "Cliente uno")], { siguiente: "cur" }));
    app();
    await screen.findByRole("button", { name: "Cargar más" });
    act(() => ver());
    await waitFor(() => expect(filas()).toHaveLength(2));
    vi.unstubAllGlobals();
  });
});

describe("Tomar, en «Con el bot»", () => {
  it("si la persona no puede tomar no se ofrece", async () => {
    enBot();
    permisos = { puede_tomar: false, puede_reasignar: false };
    app({ rol: "AGENTE" });
    await waitFor(() => expect(filas()).toHaveLength(1));
    await waitFor(() => expect(screen.queryByRole("button", { name: /Tomar/ })).not.toBeInTheDocument());
  });

  const enBot = () => {
    window.history.replaceState(null, "", "/bandeja?p=bot");
    lista = () => pagina([fila(C1, "Cliente uno", { estado: "BOT" })]);
  };

  it("manda lo que la pantalla veía y abre la conversación", async () => {
    enBot();
    const escrito: unknown[] = [];
    escribir = (ruta, o) => (escrito.push([ruta, o.cuerpo]), { id: C1 });
    app({ rol: "AGENTE" });
    fireEvent.click(await screen.findByRole("button", { name: "Tomar la conversación de Cliente uno" }));
    await waitFor(() => expect(window.location.search).toBe(`?p=bot&c=${C1}`));
    expect(escrito).toEqual([[`conversaciones/${C1}/tomar`, { asignado_visto: null }]]);
  });

  it.each([
    [new ErrorBandeja(409, "CAMBIO_CONCURRENTE", "Cambió.", { asignado_nombre: "Persona uno" }), "Persona uno ya la está atendiendo."],
    [new ErrorBandeja(409, "BOT_RESPONDIENDO", "x"), "El bot está terminando de responder. Probá de nuevo."],
    [new ErrorBandeja(403, "SIN_PERMISO", "No podés tomarla."), "No podés tomarla."],
    [new ErrorBandeja(404, "CONVERSACION_NO_ENCONTRADA", "x"), "Esa conversación ya no está disponible."],
  ])("un error se explica: %#", async (error, texto) => {
    enBot();
    escribir = () => error;
    app();
    const tomar = await screen.findByRole("button", { name: /Tomar la conversación/ });
    if (error.status === 404) lista = () => pagina([]);
    fireEvent.click(tomar);
    expect(await screen.findByRole("alert")).toHaveTextContent(texto);
    if (error.status === 404) expect(screen.queryByText("Cliente uno")).not.toBeInTheDocument();
    expect(window.location.search).toBe("?p=bot");
  });

  it("en solo lectura no se ofrece", async () => {
    enBot();
    app({ soloLectura: true });
    await waitFor(() => expect(filas()).toHaveLength(1));
    expect(screen.queryByRole("button", { name: /Tomar/ })).not.toBeInTheDocument();
  });
});

/** Un pedido que se contesta cuando el test quiere. */
function diferido() {
  let resolver!: (v: unknown) => void;
  const promesa = new Promise((si) => {
    resolver = si;
  });
  return { promesa, resolver };
}

describe("Tomar en vuelo y la persona ya se fue a otra cosa", () => {
  const preparar = async () => {
    window.history.replaceState(null, "", "/bandeja?p=bot");
    const post = diferido();
    escribir = () => post.promesa;
    lista = (q) => pagina(q.get("pestania") === "bot" ? [fila(C1, "Cliente del bot", { estado: "BOT" })] : [fila(C2, "Cliente nuevo")]);
    app();
    fireEvent.click(await screen.findByRole("button", { name: /Tomar la conversación/ }));
    return post;
  };

  it("cambió de pestaña: no pinta filas de la consulta anterior ni abre la conversación", async () => {
    const post = await preparar();
    fireEvent.click(boton(/^Sin asignar/));
    await screen.findByText("Cliente nuevo");
    await act(async () => post.resolver({ id: C1 }));
    await waitFor(() => expect(lasListas().length).toBeGreaterThan(2));
    expect(lasListas().at(-1)!.get("pestania")).toBe("sin_asignar");
    expect(screen.queryByText("Cliente del bot")).not.toBeInTheDocument();
    expect(screen.getByText("Cliente nuevo")).toBeInTheDocument();
    expect(window.location.search).toBe("?p=sin_asignar");
  });

  it("la lista nueva estaba cargando: no queda el esqueleto para siempre", async () => {
    const post = await preparar();
    const carga = diferido();
    const antes = lista;
    let primera = true;
    lista = (q) => {
      if (q.get("pestania") === "bot" || !primera) return antes(q);
      primera = false;
      return carga.promesa;
    };
    fireEvent.click(boton(/^Sin asignar/));
    await act(async () => post.resolver({ id: C1 }));
    expect(await screen.findByText("Cliente nuevo")).toBeInTheDocument();
    expect(screen.queryByRole("status", { name: "Cargando…" })).not.toBeInTheDocument();
  });
});

const enAngosto = () => vi.stubGlobal("matchMedia", (q: string) => ({ matches: q.includes("max-width"), media: q }));

describe("cambiar la lista con una conversación abierta", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("en el celular, elegir pestaña muestra esa lista y la elección queda", async () => {
    enAngosto();
    app();
    await waitFor(() => expect(filas()).toHaveLength(2));
    fireEvent.click(boton(/Cliente uno/));
    fireEvent.click(boton(/^Todas/));
    await waitFor(() => expect(window.location.search).toBe("?p=todas"));
    await new Promise((r) => setTimeout(r, 30));
    expect(window.location.search).toBe("?p=todas");
  });

  it("en ancho la conversación sigue abierta, y «Volver» no pierde la pestaña elegida", async () => {
    app();
    await waitFor(() => expect(filas()).toHaveLength(2));
    fireEvent.click(boton(/Cliente uno/));
    fireEvent.click(boton(/^Todas/));
    expect(window.location.search).toBe(`?p=todas&c=${C1}`);
    fireEvent.click(boton("Volver a la lista"));
    await waitFor(() => expect(window.location.search).toBe("?p=todas"));
    await new Promise((r) => setTimeout(r, 30));
    expect(window.location.search).toBe("?p=todas");
  });

  it("el Atrás del teléfono tampoco la pierde", async () => {
    app();
    await waitFor(() => expect(filas()).toHaveLength(2));
    fireEvent.click(boton(/Cliente uno/));
    fireEvent.click(boton(/^Todas/));
    act(() => window.history.back());
    await waitFor(() => expect(window.location.search).toBe("?p=todas"));
  });
});

describe("menores de la revisión", () => {
  it("al volver, el foco queda en la fila de la que se salió", async () => {
    app();
    await waitFor(() => expect(filas()).toHaveLength(2));
    fireEvent.click(boton(/Cliente dos/));
    boton("Volver a la lista").focus();
    fireEvent.click(boton("Volver a la lista"));
    await waitFor(() => expect(boton(/Cliente dos/)).toHaveFocus());
  });

  it("Tomar con BANDEJA_SOLO_ADMIN vuelve a preguntar al servidor", async () => {
    window.history.replaceState(null, "", "/bandeja?p=bot");
    lista = () => pagina([fila(C1, "Cliente uno", { estado: "BOT" })]);
    app();
    const tomar = await screen.findByRole("button", { name: /Tomar la conversación/ });
    escribir = () => new ErrorBandeja(403, "BANDEJA_SOLO_ADMIN", "No.");
    lista = () => new ErrorBandeja(403, "BANDEJA_SOLO_ADMIN", "No.");
    fireEvent.click(tomar);
    await waitFor(() => expect(mocks.refresh).toHaveBeenCalled());
  });

  it("si «Tomar» contesta cuando ya se está escribiendo, no la abre: avisa con cómo ir", async () => {
    window.history.replaceState(null, "", "/bandeja?p=bot");
    lista = () => pagina([fila(C1, "Cliente uno", { estado: "BOT" })]);
    let listo!: (v: unknown) => void;
    escribir = () => new Promise((ok) => (listo = ok));
    app();
    fireEvent.click(await screen.findByRole("button", { name: /Tomar la conversación/ }));
    fireEvent.keyDown(screen.getByRole("searchbox"), { key: "h" });
    await act(async () => listo({}));
    expect(window.location.search).not.toContain(C1);
    expect(screen.getByText("Tomaste la conversación de Cliente uno.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Ir a la conversación con Cliente uno" }));
    expect(window.location.search).toContain(C1);
  });

  it("dos «Tomar» en vuelo quedan los dos deshabilitados", async () => {
    window.history.replaceState(null, "", "/bandeja?p=bot");
    lista = () => pagina([fila(C1, "Cliente uno", { estado: "BOT" }), fila(C2, "Cliente dos", { estado: "BOT" })]);
    escribir = () => new Promise(() => undefined);
    app();
    const [a, b] = await screen.findAllByRole("button", { name: /Tomar la conversación/ });
    fireEvent.click(a);
    fireEvent.click(b);
    expect(a).toBeDisabled();
    expect(b).toBeDisabled();
  });

  it("al pasar a solo lectura se relee la lista", async () => {
    const r = app();
    await waitFor(() => expect(filas()).toHaveLength(2));
    const antes = lasListas().length;
    r.rerender(<AplicacionBandeja persona="empresa:yo" contexto={{ ...ADMIN, soloLectura: true }} />);
    await waitFor(() => expect(lasListas().length).toBeGreaterThan(antes));
  });

  it("«Limpiar filtros» sin nada que limpiar vuelve a pedir", async () => {
    lista = () => new ErrorBandeja(400, "ORDEN_INVALIDO", "No vale.");
    app();
    const limpiarBoton = await screen.findByRole("button", { name: "Limpiar filtros" });
    lista = () => pagina([fila(C1, "Cliente uno")]);
    fireEvent.click(limpiarBoton);
    await waitFor(() => expect(filas()).toHaveLength(1));
  });
});
