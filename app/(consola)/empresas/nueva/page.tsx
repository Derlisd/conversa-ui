import Link from "next/link";
import estilos from "../empresas.module.css";
import { FormularioEmpresa } from "./formulario";

export const metadata = { title: "Nueva empresa — Conversa" };

export default function NuevaEmpresa() {
  return (
    <>
      <Link href="/empresas" className={estilos.atras}>
        ← Empresas
      </Link>
      <div className={estilos.encabezado}>
        <div>
          <h1>Nueva empresa</h1>
          <p className={estilos.sub}>Después vas a poder dar de alta a su primera persona.</p>
        </div>
      </div>
      <FormularioEmpresa />
    </>
  );
}
