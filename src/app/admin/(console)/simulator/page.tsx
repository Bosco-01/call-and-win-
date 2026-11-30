import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CAN, currentAdmin } from "@/lib/session";
import { SimulatorClient } from "./SimulatorClient";

export const metadata: Metadata = { title: "Admin · Call simulator" };

export default async function SimulatorPage() {
  const admin = (await currentAdmin())!;
  if (!CAN.simulate(admin.role)) redirect("/admin");
  return <SimulatorClient />;
}
