import Link from "next/link";
import { notFound } from "next/navigation";
import { leerEmpresas } from "@/lib/operador";
import estilos from "../../../empresas.module.css";
import { FormularioCanal } from "./formulario";

export const metadata = { title: "Dar de alta un canal — Conversa" };

export default async function NuevoCanal({ params }: { params: Promise<{ tenantId: string }> }) {
  const { tenantId } = await params;
  const empresa = (await leerEmpresas()).find((e) => e.id === tenantId);
  if (!empresa) notFound();

  return (
    <>
      <Link href={`/empresas/${empresa.id}/canales`} className={estilos.atras}>
        ← Canales
      </Link>
      <div className={estilos.encabezado}>
        <div>
          <h1>Dar de alta un canal</h1>
          <p className={estilos.sub}>
            en <b>{empresa.nombre}</b>
          </p>
        </div>
      </div>
      <FormularioCanal tenantId={empresa.id} />
    </>
  );
}
