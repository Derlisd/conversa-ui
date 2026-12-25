import { connection } from "next/server";
import { exigirAdmin } from "@/lib/bandeja/ajustes";

export async function SoloAdmin({ children }: { children: React.ReactNode }) {
  await connection();
  await exigirAdmin();
  return children;
}
