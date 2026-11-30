import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";
import { siteInfo } from "@/lib/site";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Privacy" };

export default function Privacy() {
  const info = siteInfo();
  return (
    <LegalPage title="Privacy" updated="30 November 2026">
      <h2>What we collect</h2>
      <p>Your phone number and network, the time and length of your calls, the keys you pressed, your plays and prizes. If you claim cash: the bank, the account number and the account name your bank returns.</p>
      <h2>Why</h2>
      <p>To run the game, pay prizes, prevent fraud and meet our licence and legal obligations.</p>
      <h2>How we protect it</h2>
      <p>Account numbers are encrypted, and staff only see masked numbers unless their role requires more. Every staff action on prizes and settings is logged.</p>
      <h2>Messages</h2>
      <p>The only SMS we send is the code you ask for to claim a prize on this website. We don&apos;t send marketing messages.</p>
      <h2>Sharing</h2>
      <p>We share only what&apos;s needed with your network (billing and top-ups), our payment provider (transfers and name checks) and regulators when required. We never sell your data.</p>
      <h2>Your rights</h2>
      <p>You can ask to see, correct or delete your data, subject to records we must keep by law, by writing to {info.supportEmail}. This policy follows the Nigeria Data Protection Act 2023.</p>
    </LegalPage>
  );
}
