import { Seccion } from "@/app/(panel)/costos/seccion";
import type { CondicionesHolding } from "@/lib/costos-operador";
import { AccionConDialogo } from "../../../accion-con-dialogo";
import { borrarClavePropia } from "../../../costos-empresas/acciones";

/**
 * Deuda 80: la clave propia de IA de la empresa, solo si tiene una guardada. El operador puede borrarla (con diálogo de confirmación y
 * auditoría en la API): hace falta al apagar `IA_CLAVE_PROPIA_HABILITADA` con claves guardadas. Nunca se muestra la clave, ni sus últimos
 * caracteres.
 */
export function ClavePropia({ tenantId, nombre, clave }: { tenantId: string; nombre: string; clave: CondicionesHolding["clave_propia"] }) {
  if (!clave.guardada) return null;
  return (
    <Seccion id="clave-propia" titulo="Clave propia de IA" ayuda="La empresa usa su propia cuenta del proveedor de IA. Si hace falta (por ejemplo, al apagar la función), podés borrarla: las respuestas vuelven al plan de Novasis.">
      <p className="text-sm text-ink">
        Estado: <b>{clave.estado === "RECHAZADA" ? "rechazada por el proveedor" : "activa"}</b>
        {clave.motivo === "SIN_SALDO" ? " (sin saldo)" : null}.
      </p>
      <div>
        <AccionConDialogo
          accion={borrarClavePropia.bind(null, tenantId)}
          boton="Borrar la clave propia"
          contexto={nombre}
          titulo="¿Borrar la clave propia de IA?"
          mensaje={`Vamos a borrar la clave de ${nombre}. Desde ese momento sus respuestas de IA se pagan con el plan de Novasis y cuentan para su cupo y su costo. La empresa puede volver a cargar una clave cuando quiera. Queda registrado quién lo hizo.`}
          confirmar="Sí, borrar la clave"
          enCurso="Borrando…"
          destructivo
        />
      </div>
    </Seccion>
  );
}
