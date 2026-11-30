import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";
import { getSettings } from "@/lib/settings";
import { rateText, siteInfo } from "@/lib/site";

export const metadata: Metadata = { title: "Terms" };
export const dynamic = "force-dynamic";

export default async function Terms() {
  const [s, rate] = await Promise.all([getSettings(), rateText()]);
  const info = siteInfo();
  return (
    <LegalPage title="Terms of play" updated="30 November 2026">
      <h2>Who can play</h2>
      <p>You must be 18 or older and call from a Nigerian mobile number. Blocked numbers can&apos;t play. {info.operator} may refuse or void plays that break these terms.</p>
      <h2>Cost</h2>
      <p>Calls to {info.dial} cost {rate}, charged by your network from the moment the call connects, whether or not you win.</p>
      <h2>How a game works</h2>
      <p>Choose Pick 3, Pick 4 or Pick 5 and enter that many different numbers from 1 to 100. You win if one of them matches the winning number for the minute your last number was entered. A new winning number is drawn every 60 seconds and sealed in advance (see the Fairness page). Your chance of winning is 3, 4 or 5 in 100 per play.</p>
      <h2>Prizes</h2>
      <p>Prizes are cash (up to ₦100,000), airtime or data. The prize type and amount are decided at random when you win, within limits set by the operator, including a daily prize budget. Airtime and data go to the number you called from. Cash goes only to a Nigerian bank account whose name the bank confirms to you before payment.</p>
      <h2>Claiming</h2>
      <p>Claim on the call, by calling back from the same number, or on this website with an SMS code, within {s.claimWindowHours} hours of winning. Unclaimed prizes expire after that. If a payment fails we retry automatically while the prize is valid.</p>
      <h2>Lucky callers</h2>
      <p>Callers {s.lucky.milestones.join(", ")} each day (counted on the first keypress) win bonus airtime. One lucky prize per number per day.</p>
      <h2>Fair play</h2>
      <p>Automated or repeated dialling, using numbers you don&apos;t own, or any attempt to tamper with the service may lead to blocked numbers and withheld prizes.</p>
      <h2>Play responsibly</h2>
      <p>Call &amp; Win is entertainment. Set your own limits and never spend money you need. If playing stops being fun, take a break or contact {info.supportEmail}.</p>
    </LegalPage>
  );
}
