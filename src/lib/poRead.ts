import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { PO_READ_SCHEMA, type PoRead } from "./poReadRules";

/*
 * Full PO reading (owner, 2 Dec: "full fledged reading of PO": customer name, GST number, item – price, payment terms
 * "whatever they've given, check or see in remarks"). Claude reads the PO itself — PDF pages (scans too) or a photo, or the
 * email text when the order was typed in the email — and answers in a fixed shape (structured output, PoReadRules).
 * Needs ANTHROPIC_API_KEY on Vercel; without it, POs are read as before (text patterns, the browser for scans).
 * Each PO is sent to Anthropic to be read (owner agreed, 2 Dec).
 */

export const poReadOn = () => Boolean(process.env.ANTHROPIC_API_KEY?.trim());

const PROMPT = `You are reading a purchase order (PO) that a customer sent to Think Health Care and Safety, an Indian company selling
safety equipment (AEDs, first aid, fire safety, evacuation) and safety trainings. Think Health is the SUPPLIER on this PO,
never the buyer.

Read the whole document, every page, including tables, stamps, terms, notes and remarks, and fill the fields:
- poNumber: the PO / work order number exactly as printed ("" if none).
- poDate: the PO date as YYYY-MM-DD ("" if none).
- buyer.name: the company placing the order (the customer), as printed. Never Think Health.
- buyer.gstin: the BUYER's GSTIN (15 characters, e.g. 27AAAAA0000A1Z5), "" if not printed. Never Think Health's own GSTIN.
- buyer.address: the buyer's billing address in one line ("" if none).
- lines: one entry per ordered item or service, in the PO's order. description = the item as written (name, model, size);
  qty = the quantity (null if not given); unit = the unit as written ("" if none); rate = the price for ONE unit before GST
  (null if not given); amount = the line amount before GST (null if not given). Skip totals and tax rows; keep freight or
  installation only when the PO lists it as an item of its own.
- total: the PO's grand total including taxes (null if not given).
- paymentTerms: the payment terms in the PO's own words, wherever they are (payment terms box, terms and conditions,
  notes, remarks, the email). Join several mentions with " · ". "" if the PO says nothing about payment.
- paymentDays: the credit period in days if one is stated (e.g. "45 days from invoice" → 45, "advance" → 0), else null.
- remarks: other instructions that matter for delivery or billing (delivery date, address to ship to, documents to send),
  short, "" if none.

Copy numbers exactly; don't guess values that aren't on the PO.`;

/** Reads one PO with Claude. `file` = the PO's bytes (PDF or picture); `emailText` = the order typed in an email. */
export async function readPoWithClaude(file: { bytes: Uint8Array; mime: string } | null, emailText = ""): Promise<PoRead> {
  const client = new Anthropic();
  const content: Anthropic.Beta.BetaContentBlockParam[] = [];
  if (file) {
    const data = Buffer.from(file.bytes).toString("base64");
    if (file.mime.startsWith("image/")) content.push({ type: "image", source: { type: "base64", media_type: file.mime === "image/png" ? "image/png" : "image/jpeg", data } });
    else content.push({ type: "document", source: { type: "base64", media_type: "application/pdf", data } });
  }
  content.push({ type: "text", text: emailText.trim() ? `${PROMPT}\n\nThe email it came with:\n${emailText.slice(0, 20_000)}` : PROMPT });
  const response = await client.beta.messages.parse({
    model: "claude-opus-5-5",
    max_tokens: 16000,
    output_config: { effort: "medium", format: betaZodOutputFormat(PO_READ_SCHEMA) },
    // A declined read is retried on Anthropic's fallback model by itself (server-side fallback).
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    messages: [{ role: "user", content }],
  });
  if (response.stop_reason === "refusal") throw new Error("Claude didn't read this PO");
  if (response.stop_reason === "max_tokens") throw new Error("The PO was too long to read in one go");
  if (!response.parsed_output) throw new Error("Claude's answer didn't come back in the expected shape");
  return response.parsed_output;
}
