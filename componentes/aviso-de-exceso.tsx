import { formatearNumero } from "@/lib/formato";
import { excesoDeTecho, type MiEmpresa } from "@/lib/panel";
import estilos from "./aviso-de-exceso.module.css";

/**
 * Dice cuánto se pasó la empresa del techo, o nada. La barra se topea al 100 % (el tope es del dibujo, no del dato):
 * el exceso se comunica acá. Recibe la empresa entera y lee de ella los dos números, para que el cableado
 * (cuál va de consumo y cuál de techo) viva en un solo lugar y tenga test.
 *
 * **Contesta la única pregunta que tiene quien lo lee: "¿siguen saliendo mis mensajes?"** Sí: el techo sólo se guarda y se
 * muestra, NO corta el envío (docstring de `BarraDeTecho`, §4 del diseño). Si algún día el techo corta, esta frase pasa a ser
 * mentira y hay que cambiarla con ese cambio.
 */
export function AvisoDeExceso({ empresa }: { empresa: Pick<MiEmpresa, "consumo_del_mes" | "techo_mensual"> }) {
  const exceso = excesoDeTecho(empresa.consumo_del_mes, empresa.techo_mensual);
  if (exceso === null) return null;
  return (
    <div className={estilos.aviso} role="status">
      <p>
        Te pasaste del techo mensual por {formatearNumero(exceso)} {exceso === 1 ? "mensaje" : "mensajes"}.
      </p>
      <p className={estilos.detalle}>Tus mensajes siguen saliendo: el techo es un aviso, no corta el envío.</p>
    </div>
  );
}
