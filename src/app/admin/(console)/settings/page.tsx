import type { Metadata } from "next";
import { getSettings } from "@/lib/settings";
import { DEFAULT_PROMPTS } from "@/lib/ivr/prompts";
import { CAN, currentAdmin } from "@/lib/session";
import { SettingsClient } from "./SettingsClient";

export const metadata: Metadata = { title: "Admin · Game & prize settings" };
export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const admin = (await currentAdmin())!;
  const settings = await getSettings();
  return <SettingsClient initial={JSON.parse(JSON.stringify(settings))} defaultPrompts={DEFAULT_PROMPTS} canEdit={CAN.configure(admin.role)} />;
}
