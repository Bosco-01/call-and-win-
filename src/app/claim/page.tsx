import type { Metadata } from "next";
import { siteInfo } from "@/lib/site";
import { ClaimApp } from "./ClaimApp";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Claim a prize", description: "Claim a Call & Win prize you couldn't finish claiming on the call. Verify your number with an SMS code." };

export default function ClaimPage() {
  const s = siteInfo();
  return (
    <div className="claim-shell">
      <ClaimApp dial={s.dial} tel={s.tel} />
    </div>
  );
}
