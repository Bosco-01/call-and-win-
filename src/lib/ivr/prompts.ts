/**
 * The IVR voice script (IVR · Voice script board). {placeholders} are filled live.
 * Editable in admin; these are the defaults.
 */
export const DEFAULT_PROMPTS: Record<string, string> = {
  P01: "Welcome to Call and Win! This call costs {rate} per minute. You must be 18 or older to play. Please play responsibly.",
  P02: "Wow! You are today's {milestone} caller! We have sent {amount} airtime to this line. Now, let's play!",
  P03: "Sorry, this number can't play Call and Win. Goodbye.",
  P10: "Welcome back! You have {count} waiting: {list}. Let's claim {them} first.",
  P11: "We couldn't finish your claim. Your prize is safe for {hours} more hours. Call again, or claim on {site}.",
  P20: "Pick lucky numbers from 1 to 100. If one matches this minute's draw, you win cash, airtime or data.",
  P21: "Press 1 for Pick 3. Press 2 for Pick 4. Press 3 for Pick 5.",
  P21X: "Sorry, that isn't an option.",
  P22: "Pick {n}. Enter number 1, from 1 to 100, then press hash.",
  P23: "{number}. Got it. Enter number {next}, then press hash.",
  P24: "You already picked {number}. Choose a different number, then press hash.",
  P25: "Please enter a number from 1 to 100, then press hash.",
  P26: "That entry is not correct. Please call again later. Goodbye.",
  P27: "That entry is not correct. Your prizes are safe for 12 hours. Call again, or claim on {site}. Goodbye.",
  P30: "Your numbers are {numbers}. Checking this minute's draw.",
  P31: "None of your numbers won this time. Press 1 to play again, or hang up.",
  P32: "Congratulations! You won {prize}!",
  P40: "To send your money, choose your bank. {banks} Or press 5 for any other bank.",
  P41: "Enter your 10-digit account number, then press hash.",
  P42: "Enter the same account number again to confirm, then press hash.",
  P42X: "The two numbers didn't match. Let's try again.",
  P43: "Thank you. Sending {amount} to {name} now.",
  P44: "That account number doesn't match the bank you chose. Let's try again.",
  P45: "Done! Your money has been sent. Press 1 to play again, or hang up.",
  P46: "We couldn't send your money right now. Your prize is safe for 12 hours. Call again, or claim on {site}.",
  P50: "Done! {prize} has been added to this line. Press 1 to play again, or hang up.",
  P51: "We couldn't add your prize right now. We'll keep trying, and it stays safe for 12 hours.",
  P52: "Press 1 to play again, or hang up.",
  P60: "A quick reminder: you've been playing for {minutes} minutes. Calls cost {rate} per minute. Take a break any time.",
  P61: "Sorry, something went wrong on our side. Anything you won is safe. Please call again soon. Goodbye.",
};

export function render(template: string, vars: Record<string, string | number> = {}) {
  return template.replace(/\{(\w+)\}/g, (_, k) => (k in vars ? String(vars[k]) : `{${k}}`));
}

/** "100th", "200th"… */
export function ordinal(n: number) {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}
