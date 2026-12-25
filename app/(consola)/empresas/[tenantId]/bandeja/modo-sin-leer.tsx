"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Button, Card, Nota } from "@/components/ui";
import { FICHA } from "../../../estilos";

/** En lugar de dónde atiende la empresa, cuando esa lectura falló: el resto de la pantalla sigue. */
export function ModoSinLeer() {
  const router = useRouter();
  const [leyendo, iniciar] = useTransition();
  return (
    <Card className={FICHA}>
      <h2 className="font-display text-base font-semibold text-ink">Dónde atiende esta empresa</h2>
      <div role="alert">
        <Nota tono="warn">No pudimos leer dónde atiende esta empresa.</Nota>
      </div>
      <div>
        <Button type="button" variant="outline" disabled={leyendo} onClick={() => iniciar(() => router.refresh())}>
          {leyendo ? "Leyendo…" : "Reintentar"}
        </Button>
      </div>
    </Card>
  );
}
