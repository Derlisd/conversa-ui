import { formatearFecha } from "@/lib/formato";

/**
 * Lo que quedó escrito de la baja de un endpoint: quién, cuándo y por qué. Un registro que nadie puede leer no es un
 * registro: el motivo se guarda para el día que alguien pregunte "¿por qué está apagado?", y esta es la pantalla donde se
 * pregunta. Lo que no se guardó se dice ("no quedó registrado"), nunca se inventa. El motivo lo escribió una persona:
 * va como texto (React lo escapa), con corte de línea para que uno largo no desborde la ficha.
 */
export function RegistroDeBaja({ baja_por, baja_en, baja_motivo }: { baja_por: string | null; baja_en: string | null; baja_motivo: string | null }) {
  if (baja_por === null && baja_en === null && baja_motivo === null) {
    return <p className="text-sm text-muted-foreground">De esta baja no quedó registrado quién la hizo, cuándo ni por qué.</p>;
  }
  const cuando = baja_en === null ? "" : ` el ${formatearFecha(baja_en)}`;
  // `baja_por` es el id del usuario, sin join: se dice como lo que es, no se disfraza de nombre.
  const quien = baja_por === null ? "" : ` por el usuario ${baja_por}`;
  return (
    <p className="text-sm break-words text-ink">
      Dado de baja{cuando}
      {quien}.{" "}
      {baja_motivo === null ? "Sin motivo registrado." : (
        <>
          <span className="font-mono text-[11px] tracking-[0.12em] text-muted-foreground uppercase">Motivo:</span> {baja_motivo}
        </>
      )}
    </p>
  );
}
