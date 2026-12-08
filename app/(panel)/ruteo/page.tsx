import { connection } from "next/server";
import { PageHeader } from "@/components/ui";
import { leerRuteo } from "@/lib/ruteo";
import type { ConfigRuteo, Equipo, EstadoRuteo, Pagina } from "@/lib/ruteo-tipos";
import { activarAction, desactivarAction, guardarConfigAction } from "./acciones";
import { FormularioConfig } from "./configuracion";

export const metadata = { title: "Ruteo — Novasis Conecta" };

/**
 * Configuración del ruteo: estado (qué falta para activarlo, si el aviso de Chatwoot ya llegó), el interruptor y los sub-flags.
 * Sólo ADMIN: el AGENTE va al tablero (`leerRuteo` con `soloAdmin`).
 */
export default async function Ruteo() {
  await connection();
  const [config, estado, equipos] = await Promise.all([
    leerRuteo<ConfigRuteo>("config", { soloAdmin: true }),
    leerRuteo<EstadoRuteo>("estado", { soloAdmin: true }),
    leerRuteo<Pagina<Equipo>>("equipos?activo=true&orden=nombre&tamanio=100", { soloAdmin: true }),
  ]);
  return (
    <>
      <PageHeader
        eyebrow="Atención"
        titulo="Ruteo de conversaciones"
        descripcion="Cuando el bot pasa una conversación a una persona, cae en quien corresponde: el vendedor dueño del cliente, su respaldo o el equipo del área."
      />
      <FormularioConfig
        config={config}
        estado={estado}
        equipos={equipos.items.map((e) => ({ id: e.id, nombre: e.nombre }))}
        guardar={guardarConfigAction}
        activar={activarAction}
        desactivar={desactivarAction}
      />
    </>
  );
}
