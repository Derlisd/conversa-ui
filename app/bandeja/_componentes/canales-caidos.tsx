import { CircleAlert } from "lucide-react";
import Link from "next/link";
import type { ContadoresBandeja, RolUsuario } from "@/lib/bandeja/tipos";
import { nombreDeCanalCorto } from "@/lib/canal";

/** Los canales a los que les rechazaron las credenciales: por ahí no sale ni se baja nada hasta renovarlas. */
export function CanalesCaidos({ canales, rol }: { canales: ContadoresBandeja["canales_caidos"]; rol: RolUsuario }) {
  if (!canales?.length) return null;
  return (
    <ul className="max-h-[25dvh] shrink-0 divide-y divide-bad/20 overflow-y-auto bg-bad-soft text-sm text-bad-ink">
      {canales.map((c) => (
        <li key={c.id} role="alert" className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2">
          <CircleAlert aria-hidden className="size-4 shrink-0" />
          <p className="min-w-0 flex-1 basis-52 break-words">
            <strong className="font-semibold">
              {nombreDeCanalCorto(c.tipo)} {c.nombre} dejó de funcionar
            </strong>
            : {c.de_meta ? "Meta rechazó el identificador de acceso" : "el proveedor rechazó las credenciales"}.{rol !== "ADMIN" && " Avisale a quien administra la cuenta."}
          </p>
          {rol === "ADMIN" && (
            <Link href="/canales" className="rounded font-medium underline underline-offset-2 outline-none focus-visible:ring-2 focus-visible:ring-primary">
              Renovarlo en Canales
            </Link>
          )}
        </li>
      ))}
    </ul>
  );
}
