import { Download } from "lucide-react";
import { Button, Nota } from "@/components/ui";
import { nombreDeMes } from "@/lib/costos";
import { AVISO_EXPORTACION_PARCIAL, nombreDeArchivo, urlDeExportacion } from "@/lib/costos-operador";
import { Seccion } from "@/app/(panel)/costos/seccion";

/**
 * La exportación contable del mes. Es un enlace común a la ruta de la consola (la sesión la pone el servidor: el token no llega al
 * navegador). Del mes en curso es una foto parcial —su primera fila dice «Parcial hasta …»— y se avisa con todas las letras, porque
 * cargar la parcial y la del mes cerrado en contabilidad duplicaría los costos.
 */
export function Exportacion({ mes, actual }: { mes: string; actual: string }) {
  const enCurso = mes === actual;
  return (
    <Seccion
      id="exportacion"
      titulo="Exportación para contabilidad"
      ayuda={`Un archivo con una fila por empresa, quién paga, categoría y moneda de ${nombreDeMes(mes)}. Los importes que faltan quedan vacíos, nunca en cero; lo estimado y la habilidad deducida llevan su columna.`}
    >
      {enCurso ? (
        <div role="note">
          <Nota tono="warn">
            <b>Este mes todavía no terminó.</b> {AVISO_EXPORTACION_PARCIAL} Su primera fila dice «Parcial hasta …» con el momento del corte.
          </Nota>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">El mes está cerrado: el archivo trae todo lo que ocurrió en él, también lo registrado tarde.</p>
      )}
      <div>
        <Button asChild variant="outline">
          {/* Una descarga, no una navegación de Next: el navegador sigue el enlace a la ruta del servidor. */}
          <a href={urlDeExportacion(mes)} download={nombreDeArchivo(mes)}>
            <Download aria-hidden />
            Descargar {nombreDeArchivo(mes)}
            {enCurso ? " (parcial)" : ""}
          </a>
        </Button>
      </div>
    </Seccion>
  );
}
