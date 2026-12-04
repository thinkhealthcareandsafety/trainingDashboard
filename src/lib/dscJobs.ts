import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { db } from "./db";

/*
 * Signing with the DSC token from anyone's login (owner, 28 Nov: "if someone else wants to stamp it and the pendrive is
 * connected to my pc, they should still be able to do it"; PIN saved on that PC; every Invoice Converter user may sign).
 * "Sign with DSC" queues a job here with the merged PDF; the DSC signer on the owner's PC (dsc-signer, paired once with a
 * key) asks for the next job every few seconds, signs it with the token and sends it back; the signed PDF is put on the
 * invoice in Zoho. Nothing reaches into the owner's PC: it only asks out.
 */

export type Spot = { page: number; x: number; y: number; w: number; h: number };
type JobStatus = "waiting" | "signing" | "done" | "failed";
type JobDoc = {
  _id: string; invoiceId: string; number: string; title: string; spot: Spot; reason: string; by: string; at: string;
  status: JobStatus; pdf?: Uint8Array | { buffer: Uint8Array }; claimedAt?: string; doneAt?: string; error?: string; signedName?: string;
};
type SignerDoc = { _id: string; keyHash: string; pairedBy: string; pairedAt: string; seenAt?: string; certificate?: string };

const jobs = async () => (await db()).collection<JobDoc>("dscJobs");
const signers = async () => (await db()).collection<SignerDoc>("dscSigner");
const ONE = "signer";
/** The signer asks every 10 s (60 s at night): seen in the last 45 s = on. */
const ONLINE_MS = 45_000;
const WAIT_MS = 30 * 60_000, SIGNING_MS = 5 * 60_000;
const MAX_PDF = 12 * 1024 * 1024; // a MongoDB document holds 16 MB
const hash = (key: string) => createHash("sha256").update(`dsc-signer:${key}`).digest("hex");

/** A new key for the signer PC (the old one stops working). Shown once, handed straight to the PC's signer. */
export async function pairSigner(by: string): Promise<{ key: string }> {
  const key = randomBytes(32).toString("base64url");
  await (await signers()).replaceOne({ _id: ONE }, { keyHash: hash(key), pairedBy: by, pairedAt: new Date().toISOString() }, { upsert: true });
  kept = null;
  return { key };
}

/*
 * The signer asks every 10 s, day and night (60 s at night), so each ask must cost next to nothing (4 Dec: it was most of
 * /api/invoice-converter's CPU, ~3,400 asks in 12 h, 3-4 database reads each). Its record is kept here for a minute (a key
 * that doesn't match reads it again, so a newly connected PC works at once), and "seen" is written at most every 30 s.
 */
const KEEP_SIGNER_MS = 60_000, SEEN_EVERY_MS = 30_000;
let kept: { doc: SignerDoc; at: number } | null = null;
async function signerDoc(fresh: boolean): Promise<SignerDoc | null> {
  if (!fresh && kept && Date.now() - kept.at < KEEP_SIGNER_MS) return kept.doc;
  const doc = await (await signers()).findOne({ _id: ONE });
  kept = doc ? { doc, at: Date.now() } : null;
  return doc;
}
const keyMatches = (s: SignerDoc, key: string) => {
  const a = Buffer.from(s.keyHash, "hex"), b = Buffer.from(hash(key), "hex");
  return a.length === b.length && timingSafeEqual(a, b);
};

/** The signer PC, if `key` is its key; notes it was seen (at most every 30 s, to keep writes down). */
export async function signerByKey(key: string | null, certificate?: string): Promise<boolean> {
  if (!key || key.length < 20 || key.length > 100) return false;
  let s = await signerDoc(false);
  if (s && !keyMatches(s, key)) s = await signerDoc(true);
  if (!s || !keyMatches(s, key)) return false;
  const now = Date.now();
  if (!s.seenAt || now - Date.parse(s.seenAt) > SEEN_EVERY_MS || (certificate && certificate !== s.certificate)) {
    const set = { seenAt: new Date(now).toISOString(), ...(certificate ? { certificate: certificate.slice(0, 80) } : {}) };
    await (await signers()).updateOne({ _id: ONE }, { $set: set });
    if (kept) kept.doc = { ...kept.doc, ...set };
  }
  return true;
}

export type SignerState = { paired: boolean; online: boolean; seenAt: string | null; certificate: string | null };
export async function signerState(): Promise<SignerState> {
  const s = await (await signers()).findOne({ _id: ONE });
  const seen = s?.seenAt ?? null;
  return { paired: Boolean(s), online: Boolean(seen && Date.now() - Date.parse(seen) < ONLINE_MS), seenAt: seen, certificate: s?.certificate ?? null };
}

const bytesOf = (p: JobDoc["pdf"]): Uint8Array | null => (!p ? null : p instanceof Uint8Array ? p : p.buffer instanceof Uint8Array ? p.buffer : null);

/** Old jobs: waiting over 30 min, or picked up and not back in 5 min, fail (their PDFs dropped). */
type OpenJob = Omit<JobDoc, "pdf">;
const openJobs = async (): Promise<OpenJob[]> => (await (await jobs()).find({ status: { $in: ["waiting", "signing"] } }, { projection: { pdf: 0 } }).toArray())
  .filter((j) => j.status === "waiting" || j.status === "signing");
/** Fails the old ones among `open` (read now when not given); returns the ones still open. */
async function expire(now = Date.now(), open?: OpenJob[]): Promise<OpenJob[]> {
  const col = await jobs();
  const still: OpenJob[] = [];
  for (const j of open ?? await openJobs()) {
    if (j.status === "waiting" && now - Date.parse(j.at) > WAIT_MS) {
      await col.updateOne({ _id: j._id, status: "waiting" }, { $set: { status: "failed", error: "The signer PC didn't pick it up in 30 minutes. Is it on, with the token in?", doneAt: new Date(now).toISOString() }, $unset: { pdf: "" } });
    } else if (j.status === "signing" && j.claimedAt && now - Date.parse(j.claimedAt) > SIGNING_MS) {
      await col.updateOne({ _id: j._id, status: "signing" }, { $set: { status: "failed", error: "The signer PC started but didn't finish. Try again.", doneAt: new Date(now).toISOString() }, $unset: { pdf: "" } });
    } else still.push(j);
  }
  return still;
}

/** Queues one invoice's merged PDF to be signed (the same invoice already waiting = that job). */
export async function queueJob(job: { invoiceId: string; number: string; title: string; spot: Spot; bytes: Uint8Array; by: string }): Promise<{ job: string; signer: SignerState }> {
  if (job.bytes.length > MAX_PDF) throw new Error("The merged PDF is over 12 MB; it can't be sent to the signer.");
  const signer = await signerState();
  if (!signer.paired) throw new Error("DSC signing isn't set up yet. Sumit or Admin sets it up once on the PC with the token: \"Set up the signer PC\" at the top of this page.");
  await expire();
  const col = await jobs();
  const open = (await col.find({ invoiceId: job.invoiceId, status: { $in: ["waiting", "signing"] } }, { projection: { pdf: 0 } }).toArray())
    .find((j) => j.invoiceId === job.invoiceId && (j.status === "waiting" || j.status === "signing"));
  if (open) return { job: open._id, signer };
  const _id = randomBytes(12).toString("hex");
  await col.insertOne({ _id, invoiceId: job.invoiceId, number: job.number, title: job.title, spot: job.spot, reason: `Invoice ${job.number}`, by: job.by, at: new Date().toISOString(), status: "waiting", pdf: Buffer.from(job.bytes) });
  return { job: _id, signer };
}

/** For the signer PC: the oldest waiting job, now marked as being signed, with its PDF; null = nothing to do. */
export async function nextJob(): Promise<{ id: string; spot: Spot; reason: string; bytes: Uint8Array } | null> {
  // One read when nothing is waiting (the usual answer): the open jobs, old ones failed from that same list.
  const open = await expire(Date.now(), await openJobs());
  const col = await jobs();
  const waiting = open.filter((j) => j.status === "waiting").sort((a, b) => a.at.localeCompare(b.at)).slice(0, 5);
  for (const j of waiting) {
    const r = await col.updateOne({ _id: j._id, status: "waiting" }, { $set: { status: "signing", claimedAt: new Date().toISOString() } });
    if (!r.modifiedCount) continue; // taken meanwhile
    const bytes = bytesOf((await col.findOne({ _id: j._id }))?.pdf);
    if (!bytes) { await failJob(j._id, "The PDF was lost. Try again."); continue; }
    return { id: j._id, spot: j.spot, reason: j.reason, bytes };
  }
  return null;
}

/** The signed PDF back from the signer PC: put on the invoice in Zoho (attachSigned) and the job done. */
export async function finishJob(id: string, file: File): Promise<{ ok: true; name: string }> {
  const col = await jobs();
  const j = await col.findOne({ _id: id });
  if (!j || j.status !== "signing") throw new Error("That job isn't being signed.");
  const { attachSigned } = await import("./invoiceConverter");
  try {
    const r = await attachSigned(j.invoiceId, file);
    await col.updateOne({ _id: id }, { $set: { status: "done", signedName: r.name, doneAt: new Date().toISOString() }, $unset: { pdf: "" } });
    return r;
  } catch (e) {
    await failJob(id, `Signed, but not put on the invoice in Zoho: ${e instanceof Error ? e.message : e}`);
    throw e;
  }
}

export async function failJob(id: string, error: string): Promise<void> {
  await (await jobs()).updateOne({ _id: id }, { $set: { status: "failed", error: error.slice(0, 300) || "Signing failed", doneAt: new Date().toISOString() }, $unset: { pdf: "" } });
}

/** How a job stands, for the page that asked. */
export async function jobStatus(id: string): Promise<{ status: JobStatus; error?: string; signedName?: string; invoiceId: string; signer: SignerState } | null> {
  await expire();
  const j = await (await jobs()).findOne({ _id: id }, { projection: { pdf: 0 } });
  if (!j) return null;
  return { status: j.status, invoiceId: j.invoiceId, ...(j.error ? { error: j.error } : {}), ...(j.signedName ? { signedName: j.signedName } : {}), signer: await signerState() };
}
