import Link from "next/link";
import { cn } from "@/components/ui";

export const SECCIONES_EMPRESA = [
  { clave: "personas", nombre: "Personas", ruta: "" },
  { clave: "canales", nombre: "Canales", ruta: "/canales" },
  { clave: "consumo", nombre: "Consumo", ruta: "/consumo" },
  { clave: "costos", nombre: "Costos", ruta: "/costos" },
  { clave: "bot", nombre: "Bot", ruta: "/bot" },
  { clave: "seguimientos", nombre: "Recordatorios", ruta: "/seguimientos" },
  { clave: "ruteo", nombre: "Derivación a vendedores", ruta: "/ruteo" },
  { clave: "integracion-crm", nombre: "Integración CRM", ruta: "/integracion-crm" },
  { clave: "webhooks", nombre: "Webhooks", ruta: "/webhooks" },
  { clave: "entregas", nombre: "Entregas", ruta: "/entregas" },
  { clave: "bandeja", nombre: "Bandeja", ruta: "/bandeja" },
] as const;

export type SeccionEmpresa = (typeof SECCIONES_EMPRESA)[number]["clave"];

/** El destino de cada pestaña. Consumo no cuelga de la empresa: lleva a la ficha de `/consumo`. */
export function hrefDeSeccion(tenantId: string, s: (typeof SECCIONES_EMPRESA)[number]): string {
  return s.clave === "consumo" ? `/consumo?empresa=${tenantId}` : `/empresas/${tenantId}${s.ruta}`;
}

/**
 * Las pestañas de una empresa. Son enlaces (cada sección es su propia pantalla, con su URL): funcionan sin JavaScript
 * y no mantienen estado oculto. Se dibujan con el estilo `line` de las pestañas del kit.
 */
export function PestanasEmpresa({ tenantId, actual }: { tenantId: string; actual: SeccionEmpresa | null }) {
  return (
    <nav aria-label="Pestañas de la empresa" className="flex flex-wrap gap-1 border-b border-line">
      {SECCIONES_EMPRESA.map((s) => {
        const activa = s.clave === actual;
        return (
          <Link
            key={s.clave}
            href={hrefDeSeccion(tenantId, s)}
            aria-current={activa ? "page" : undefined}
            className={cn(
              "-mb-px border-b-2 px-3 py-2 text-sm font-medium transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-ring",
              activa ? "border-primary text-ink" : "border-transparent text-muted-foreground",
            )}
          >
            {s.nombre}
          </Link>
        );
      })}
    </nav>
  );
}
