import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Alerta, GrupoAlertas } from "@/lib/alertas";
import { Alertas, TEXTO_SIN_ALERTAS } from "./alerta";

const una: Alerta = {
  clase: "entregas",
  severidad: "alta",
  titulo: "Los avisos a X no están llegando",
  detalle: "2 entregas se rindieron.",
  accion: { texto: "Ver entregas", href: "/empresas/abc/entregas" },
  empresaId: "abc",
  desde: null,
};

const grupo = (alertas: Alerta[], nombre = "Empresa Abc", empresaId: string | null = "abc", slug: string | null = "empresa-abc"): GrupoAlertas => ({
  empresaId,
  nombre,
  slug,
  alertas,
  peor: alertas.some((a) => a.severidad === "alta") ? "alta" : "media",
});

describe("Alertas", () => {
  it("sin alertas lo dice con palabras, no deja una sección vacía", () => {
    const html = renderToStaticMarkup(<Alertas grupos={[]} />);
    expect(html).toContain(TEXTO_SIN_ALERTAS);
    expect(TEXTO_SIN_ALERTAS).toBe("Nada necesita tu atención ahora.");
    expect(html).not.toContain("<ul");
  });

  it("con alertas, cada una lleva su botón con el destino y no aparece el texto del vacío", () => {
    const html = renderToStaticMarkup(<Alertas grupos={[grupo([una])]} />);
    expect(html).not.toContain(TEXTO_SIN_ALERTAS);
    expect(html).toContain('href="/empresas/abc/entregas"');
    expect(html).toContain("Ver entregas");
  });

  it("cada empresa es un grupo con su nombre de encabezado, y las alertas van adentro", () => {
    const otra: Alerta = { ...una, clase: "tasa", titulo: "Otra cosa", empresaId: "xyz" };
    const html = renderToStaticMarkup(<Alertas grupos={[grupo([una]), grupo([otra], "Empresa Xyz", "xyz")]} />);
    expect(html).toContain("Empresa Abc");
    expect(html).toContain("Empresa Xyz");
    expect(html.indexOf("Empresa Abc")).toBeLessThan(html.indexOf(una.titulo));
    expect(html.indexOf(una.titulo)).toBeLessThan(html.indexOf("Empresa Xyz"));
  });

  it("los grupos viven en UNA lista con el nombre accesible 'Necesita tu atención' (para saltar a ese bloque con lector de pantalla)", () => {
    const otra: Alerta = { ...una, empresaId: "xyz" };
    const html = renderToStaticMarkup(<Alertas grupos={[grupo([una]), grupo([otra], "Empresa Xyz", "xyz")]} />);
    // El nombre sale del encabezado de la página (`#titulo-alertas`): UNA forma, y no se puede desincronizar del texto.
    expect(html).toMatch(/^<ul[^>]*aria-labelledby="titulo-alertas"/);
  });

  it("y no repite el nombre con un aria-label (el texto escrito dos veces se desincroniza)", () => {
    const html = renderToStaticMarkup(<Alertas grupos={[grupo([una])]} />);
    expect(html).not.toMatch(/aria-label=/);
  });

  it("los grupos siguen siendo UNA lista con un ítem por grupo", () => {
    const otra: Alerta = { ...una, empresaId: "xyz" };
    const html = renderToStaticMarkup(<Alertas grupos={[grupo([una]), grupo([otra], "Empresa Xyz", "xyz")]} />);
    // un ítem de esa lista por grupo, y cada uno trae su encabezado
    expect(html.match(/<li[^>]*class="[^"]*grupo[^"]*"/g)).toHaveLength(2);
  });

  it("dos alertas de la misma clase en una empresa no chocan (React no se queja de claves repetidas)", () => {
    const html = renderToStaticMarkup(<Alertas grupos={[grupo([una, { ...una, titulo: "Segunda" }])]} />);
    expect(html).toContain("Segunda");
  });

  it("la alerta dice desde cuándo cuando lo sabe", () => {
    const html = renderToStaticMarkup(<Alertas grupos={[grupo([{ ...una, desde: "2026-11-20T12:00:00.000Z" }])]} />);
    expect(html).toContain("Desde el 20 nov 2026");
  });

  it("una alerta con rótulo propio lo usa en vez de 'Desde el' (el primer fallo visto no es el inicio)", () => {
    const html = renderToStaticMarkup(<Alertas grupos={[grupo([{ ...una, desde: "2026-11-20T12:00:00.000Z", desdeRotulo: "Primer fallo visto el" }])]} />);
    expect(html).toContain("Primer fallo visto el 20 nov 2026");
  });

  it("y no inventa un 'desde' cuando no lo sabe", () => {
    expect(renderToStaticMarkup(<Alertas grupos={[grupo([una])]} />)).not.toContain("Desde el");
  });

  it("el grupo del servicio no es una empresa: se titula como se le puso", () => {
    const sonda: Alerta = { ...una, clase: "sonda", empresaId: null, titulo: "La sonda no mide" };
    expect(renderToStaticMarkup(<Alertas grupos={[grupo([sonda], "El servicio", null, null)]} />)).toContain("El servicio");
  });

  // Dos clientes pueden llamarse igual (en la base de desarrollo hay tres "Colas SA"): sin el slug en el
  // encabezado, dos grupos distintos se leen idénticos y no hay forma de saber a cuál llamar.
  it("el encabezado muestra el slug junto al nombre, así dos empresas homónimas no se confunden", () => {
    const otra: Alerta = { ...una, empresaId: "xyz" };
    const html = renderToStaticMarkup(
      <Alertas grupos={[grupo([una], "Colas SA", "abc", "colas-uno"), grupo([otra], "Colas SA", "xyz", "colas-dos")]} />,
    );
    expect(html).toContain("colas-uno");
    expect(html).toContain("colas-dos");
  });

  // El encabezado cierra justo después del nombre: sin `<span>` adentro. Afirmado así y no con un
  // `not.toContain("slug")`, porque el nombre de la clase lo hashea CSS Modules y esa aserción podría
  // pasar (o fallar) por el hash y no por el render.
  it("el grupo del servicio no muestra ningún slug (no tiene)", () => {
    const sonda: Alerta = { ...una, clase: "sonda", empresaId: null };
    const html = renderToStaticMarkup(<Alertas grupos={[grupo([sonda], "El servicio", null, null)]} />);
    expect(html).toMatch(/<h3[^>]*>El servicio<\/h3>/);
  });
});
