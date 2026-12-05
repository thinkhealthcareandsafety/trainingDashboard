/*
 * The little language of editable email templates (owner, 10 Nov: "we should technically be able to edit templates on the
 * page"). Plain text, plus three marks:
 *  - {name}      a value the code fills in ({total}, {valid}, {items} …);
 *  - [ … ]       left out when a {name} inside it is empty ("[, valid until {valid}]" disappears when a quote has no expiry);
 *  - {one|many}  item paragraphs only: the first when the paragraph names one item, the second when it names several.
 * Square brackets with no {name} inside are ordinary text. Used in the browser (preview, email step) and on the server (save).
 */

const OPTIONAL = /\[([^[\]]*\{\w+\}[^[\]]*)\]/g;
const CHOICE = /\{([^{}|]*)\|([^{}]*)\}/g;
const NAME = /\{(\w+)\}/g;

/** The text with its marks resolved. A {name} with no value given stays as typed (saving refuses those). */
export function renderTemplate(text: string, vars: Record<string, string | undefined>, many = false): string {
  return text
    .replace(OPTIONAL, (_, inner: string) => ([...inner.matchAll(NAME)].some((m) => !vars[m[1]]) ? "" : inner))
    .replace(CHOICE, (_, one: string, several: string) => (many ? several : one))
    .replace(NAME, (m, k: string) => (k in vars ? (vars[k] ?? "") : m));
}

/*
 * Versions (5 Dec, Jasmeet: "more human like … changes dynamically"): a template or paragraph may hold a few ways of
 * saying the same thing, with a line that says only OR between them. Each quote gets one version, always the same one for
 * the same quote (picked from its number), so two customers rarely get word for word the same email.
 */
const OR_LINE = /\n[ \t]*OR[ \t]*\n/;

/** The versions in a text (one when it has no OR line). */
export function versionsOf(text: string): string[] {
  const v = text.split(OR_LINE).map((s) => s.trim()).filter(Boolean);
  return v.length ? v : [text];
}

/** One version, always the same for the same `seed` (e.g. the quote number + what the text is). */
export function pickVersion(text: string, seed: string): string {
  const v = versionsOf(text);
  if (v.length === 1) return v[0];
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619) >>> 0;
  return v[h % v.length];
}

/** The words of an optional part as edited in its own box: no square brackets of their own (they'd end the part early).
 * Without a {name} nothing decides whether to leave it out, so the words become ordinary text. */
export function optionalPart(words: string): string {
  const w = words.replace(/[[\]]/g, "");
  return /\{\w+\}/.test(w) ? `[${w}]` : w;
}

/** What's wrong with a template before it's saved; empty when it can be saved. */
export function templateProblems(text: string, allowed: readonly string[], opts: { choices?: boolean; required?: boolean } = {}): string[] {
  const out: string[] = [];
  if (opts.required !== false && !text.trim()) out.push("It can't be empty.");
  if (text.length > 20_000) out.push("It's too long (20,000 characters at most).");
  const unknown = [...new Set([...text.replace(CHOICE, "").matchAll(NAME)].map((m) => m[1]).filter((k) => !allowed.includes(k)))];
  if (unknown.length) out.push(`Unknown: ${unknown.map((k) => `{${k}}`).join(", ")}. Use only ${allowed.map((k) => `{${k}}`).join(" ")}.`);
  const choices = text.match(CHOICE);
  if (choices && !opts.choices) out.push(`{…|…} only works in item paragraphs: ${choices[0]}`);
  return out;
}
