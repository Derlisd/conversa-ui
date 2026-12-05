import { formatearNumero } from "@/lib/formato";
import { excesoDeTecho, type MiEmpresa } from "@/lib/panel";
import estilos from "@/app/(panel)/panel.module.css";

/**
 * Dice cuánto se pasó la empresa del techo, o nada. La barra se topea al 100 % (el tope es del dibujo, no del dato):
 * el exceso se comunica acá. Recibe la empresa entera y lee de ella los dos números, para que el cableado
 * (cuál va de consumo y cuál de techo) viva en un solo lugar y tenga test.
 */
export function AvisoDeExceso({ empresa }: { empresa: Pick<MiEmpresa, "consumo_del_mes" | "techo_mensual"> }) {
  const exceso = excesoDeTecho(empresa.consumo_del_mes, empresa.techo_mensual);
  if (exceso === null) return null;
  return (
    <p className={estilos.estado} role="status">
      Te pasaste del techo mensual por {formatearNumero(exceso)} {exceso === 1 ? "mensaje" : "mensajes"}.
    </p>
  );
}
