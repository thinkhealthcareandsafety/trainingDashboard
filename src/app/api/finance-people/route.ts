import { signedInMember, unauthorized } from "@/lib/auth";
import { financeChoicesMany } from "@/lib/accounts";

export const dynamic = "force-dynamic";

/*
 * The finance dropdown (owner, 3 Dec): GET ?customer=<Zoho customer id>[,<id>…][&fresh=1] → { choices: { [id]: { choices,
 * pick } } }: each customer's Finance contacts in Zoho (Designation or Department) and the one picked at first
 * (lib/accounts.ts financeChoices). Used by Convert to PI, Make PI, the PI editor and Accounts.
 */
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "cache-control": "private, no-store" } });

export async function GET(request: Request) {
  const me = await signedInMember(request);
  if (!me) return unauthorized();
  const url = new URL(request.url);
  const ids = (url.searchParams.get("customer") ?? "").split(",").map((x) => x.trim()).filter((x) => /^\d{6,25}$/.test(x)).slice(0, 200);
  if (!ids.length) return json({ error: "Unknown customer" }, 400);
  try {
    return json({ choices: await financeChoicesMany(ids, url.searchParams.get("fresh") === "1") });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "Couldn't read the finance contacts" }, 502);
  }
}
