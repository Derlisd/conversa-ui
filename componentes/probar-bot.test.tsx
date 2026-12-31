// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { BotDelPanel } from "@/lib/panel";
import { FormularioBot } from "./formulario-bot";
import type { RespuestaDePrueba } from "./probar-bot";

const BOT = { activo: true, rubro: "OTRO", instrucciones: "Antes", informacion: "", horario: {}, erp_vinculado: true, herramientas: [], herramientas_disponibles: [] } as unknown as BotDelPanel;
const R: RespuestaDePrueba = { texto: "Hola", deriva: false, aviso: null, fotos: [], usadas: [], sin_respaldo: [] };
const abrir = (probar: ReturnType<typeof vi.fn>) => {
  const guardar = vi.fn().mockResolvedValue({});
  render(<FormularioBot bot={BOT} plantillas={{}} pagos={null} avisoSinErp={null} guardar={guardar} probar={probar as never} />);
  fireEvent.click(screen.getByRole("button", { name: "Probar antes de guardar" }));
  return guardar;
};
const escribir = (t: string) => {
  fireEvent.change(screen.getByLabelText("Mensaje de prueba"), { target: { value: t } });
  fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
};

describe("probar el bot antes de guardar", () => {
  it("manda lo que está en pantalla en ese momento, con toda la charla, y no guarda", async () => {
    const probar = vi.fn().mockResolvedValue({ respuesta: R });
    const guardar = abrir(probar);
    escribir("uno");
    await screen.findByText("Hola");
    fireEvent.change(document.querySelector('textarea[name="instrucciones"]')!, { target: { value: "Después" } });
    escribir("dos");
    await waitFor(() => expect(probar).toHaveBeenCalledTimes(2));
    expect((probar.mock.calls[0][0] as FormData).get("instrucciones")).toBe("Antes");
    expect((probar.mock.calls[1][0] as FormData).get("instrucciones")).toBe("Después");
    expect(probar.mock.calls[1][1]).toEqual([{ de: "cliente", texto: "uno" }, { de: "bot", texto: "Hola" }, { de: "cliente", texto: "dos" }]);
    expect(guardar).not.toHaveBeenCalled();
  });

  it("muestra qué consultó, qué se simuló, si pasa a una persona y las cifras sin respaldo", async () => {
    abrir(vi.fn().mockResolvedValue({ respuesta: { ...R, deriva: true, usadas: [{ nombre: "a", etiqueta: "Buscar", simulada: false }, { nombre: "b", etiqueta: "Carrito", simulada: true }], sin_respaldo: ["99.000"] } }));
    escribir("x");
    expect(await screen.findByText("Consultó: Buscar")).toBeInTheDocument();
    expect(screen.getByText("Simulado, no se hizo: Carrito")).toBeInTheDocument();
    expect(screen.getByText(/pasa a una persona/)).toBeInTheDocument();
    expect(screen.getByText(/99\.000 no sale de tu tienda/)).toBeInTheDocument();
  });

  it("sigue en pie si el navegador devuelve una promesa al desplazar (Chrome)", async () => {
    Element.prototype.scrollIntoView = vi.fn().mockReturnValue(Promise.resolve());
    abrir(vi.fn().mockResolvedValue({ respuesta: R }));
    escribir("hola");
    expect(await screen.findByText("Hola")).toBeInTheDocument();
  });

  it("la negrita de WhatsApp se ve en negrita; un asterisco suelto, no", async () => {
    abrir(vi.fn().mockResolvedValue({ respuesta: { ...R, texto: "Es el *TV-50* a 2*3" } }));
    escribir("x");
    expect((await screen.findByText("TV-50")).tagName).toBe("STRONG");
    expect(screen.getByText(/a 2\*3/)).toBeInTheDocument();
  });

  it("dice qué regla se cumplió, y nombra el equipo solo si el reparto por equipo está prendido", async () => {
    const r = { ...R, deriva: true, regla: { cuando: "se queja", equipo: "soporte" }, usadas: [{ nombre: "derivar_a_humano", etiqueta: "Derivar a una persona", simulada: false }] };
    for (const ruteo of [true, false]) {
      const { unmount } = render(<FormularioBot bot={{ ...BOT, reglas: [], reglas_equipos: { ruteo, equipos: [{ clave: "soporte", nombre: "Soporte" }] } }} plantillas={{}} pagos={null} avisoSinErp={null} guardar={vi.fn()} probar={vi.fn().mockResolvedValue({ respuesta: r }) as never} />);
      fireEvent.click(screen.getByRole("button", { name: "Probar antes de guardar" }));
      escribir("vino roto");
      expect(await screen.findByText(/Se cumplió tu regla: cuando el cliente se queja/)).toBeInTheDocument();
      expect(screen.queryByText(/del equipo Soporte/) !== null).toBe(ruteo);
      expect(screen.queryByText(/Consultó/)).toBeNull();
      unmount();
    }
  });

  it("si falla, avisa y devuelve el mensaje al campo", async () => {
    abrir(vi.fn().mockResolvedValue({ error: "Se alcanzó el tope" }));
    escribir("hola");
    expect(await screen.findByText("Se alcanzó el tope")).toBeInTheDocument();
    expect(screen.getByLabelText("Mensaje de prueba")).toHaveValue("hola");
  });

  it("«Empezar de nuevo» descarta la respuesta que venía en camino", async () => {
    let llega: (v: unknown) => void = () => {};
    abrir(vi.fn().mockReturnValue(new Promise((ok) => { llega = ok; })));
    escribir("hola");
    fireEvent.click(screen.getByRole("button", { name: "Empezar de nuevo" }));
    llega({ respuesta: R });
    await new Promise((ok) => setTimeout(ok, 0));
    expect(screen.queryByText("Hola")).toBeNull();
  });
});
