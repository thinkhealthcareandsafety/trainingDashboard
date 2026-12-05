import { pickVersion, renderTemplate } from "./templateText";

/*
 * Quotation email templates (owner, 3 Nov: "make templates which we can select at the time of quotations … each
 * template should be dynamically changing … an aed template will have philips or zoll or defibtech … write humanized
 * templates … we want more flexible ones too").
 *
 * Two parts, mixed freely:
 * - a TEMPLATE (the tone: new quote, after a call, revised, repeat order, formal, short, reminder) — opening, closing,
 *   subject;
 * - TOPIC paragraphs, one per kind of item on the quote (AEDs, pads, fire, first aid, training …), picked from the
 *   items' Zoho identifier (and a few name checks where the identifiers are loose), each naming the actual items.
 * Everything is plain text with the quote's own names, numbers and dates filled in; the email step can still edit it.
 */

export type QuoteEmailLine = { name: string; qty: number; group: string | null; rate?: number; gst?: number | null }; // gst: the rate in %, null = unknown
export type QuoteEmailInput = {
  company: string;
  contact: string | null; // the first person it goes to
  number: string; // QT-…
  total: number; // incl. GST, Zoho's
  expiry: string | null; // YYYY-MM-DD
  salesperson: string | null;
  signer?: string | null; // who signs: the signed-in person; Admin has no name of their own, so the quote's Sales person signs
  lines: QuoteEmailLine[];
};

export type TopicId =
  | "aed" | "aedRental" | "aedPads" | "aedBattery" | "aedCabinet" | "aedSoftware" | "service"
  | "trainingCpr" | "trainingFirstAid" | "trainingFire" | "trainingEmergency" | "trainingWellbeing" | "training" | "trainingKit"
  | "fireExtinguisher" | "fire" | "fireFighting" | "smokeEscape" | "fireBlanket" | "firstAidKit" | "trauma" | "medical"
  | "evacuation" | "ambulance" | "ppe" | "spill" | "breathAnalyser" | "screening" | "lockout" | "security" | "comms"
  | "signage" | "road" | "pool" | "general" | "charges";

const COMPANY = "Think Health Care and Safety";
const TABLE_MARK = "[[item table]]"; // stands for the table in the plain text until it becomes HTML

/** The team's own addresses: never saved as a customer's contact, they go in Cc (owner, 9 Nov). */
export const isTeamEmail = (email: string) => /@thinkhealth\.in$/i.test(email.trim());

/** On every quote email, whoever sends it (owner, 4 Nov; 16 Nov: "only sales@", sshah@ no longer copied). */
export const ALWAYS_CC = ["sales@thinkhealth.in"];
/**
 * The Cc list as sent: the fixed one(s), then the others; each address once, and none that's already in To. `off`: fixed
 * ones unticked on the email step (owner, 11 Nov: "keep these as options but just always keep them ticked").
 */
export function mergeCc(to: string[], cc: string[], off: string[] = []): string[] {
  const seen = new Set(to.map((m) => m.toLowerCase()));
  const dropped = new Set(off.map((m) => m.toLowerCase()));
  return [...ALWAYS_CC.filter((m) => !dropped.has(m)), ...cc].map((m) => m.toLowerCase()).filter((m) => !seen.has(m) && Boolean(seen.add(m)));
}

/**
 * The sign-off on every template (owner, 4 Nov, word for word: "include all this in all the templates"; then "if ashish
 * does it, then him, if pranjal does it then her, if sumit does it then his too"). Only the name line changes, plus
 * "Proprietor" for Sumit. Both contact lists are right as they are (owner, 4 Nov: 8007000884 and 8007700006).
 */
export const SIGNATURE_DETAILS = `THINK HEALTH CARE AND SAFETY
302 Rainbow plaza, Pimple Saudagar, Near Shivar Garden, Pune 411027
Contact: 9823101908 / 9356080806 / 8007000884
Email: sales@thinkhealth.in / sshah@thinkhealth.in

Contact Numbers:
9823101908/ 8007700006/ 9356080806

Website- www.thinkhealth.in
Company Profile- www.thinkhealth.in/Profile
View All Products- www.thinkhealth.in/Products
CPR AED FIRST AID Training- https://www.thinkhealth.in/trainings`;
/**
 * Each person's own signature (owner, 10 Nov: "lets do each person's signature", "yesyes" to the defaults): editable on the
 * Templates page as "sign:<first name>" ({name} = their name as the quote has it, {details} = the shared company block,
 * itself editable as "sign:details"). The built-in text is what every signature was before.
 */
export const SIGNERS = [
  { key: "ashish", label: "Ashish" }, { key: "shikha", label: "Shikha" }, { key: "sumit", label: "Sumit" },
  { key: "nikita", label: "Nikita" }, { key: "pranjal", label: "Pranjal" }, { key: "anuj", label: "Anuj" },
] as const;
export const SIGNATURE_VARS = ["name", "details"] as const;
export const signerKey = (person: string | null | undefined) => (person ?? "").trim().split(/\s+/)[0]?.toLowerCase() ?? "";
export const builtinSignature = (key: string) => (key === "sumit" ? "{name}\nProprietor\n{details}" : "{name}\n{details}");
export function signature(person: string | null | undefined, overrides: TemplateOverrides = {}): string {
  const name = (person ?? "").trim();
  const details = overrides["sign:details"]?.body ?? SIGNATURE_DETAILS;
  const key = signerKey(name);
  if (!name || !SIGNERS.some((s) => s.key === key)) return [...(name ? [name] : []), details].join("\n");
  return renderTemplate(overrides[`sign:${key}`]?.body ?? builtinSignature(key), { name, details }).replace(/^\n+|\n+$/g, "");
}
/** The quote's signature: the person sending it, else its Sales person. */
export const quoteSignature = (q: Pick<QuoteEmailInput, "signer" | "salesperson">, overrides: TemplateOverrides = {}) => signature(q.signer || q.salesperson, overrides);

/** Which topic an item belongs to: name checks first (the identifiers are loose: "AED Trainer" sits under All AEDs), then its group. */
export function topicOf(name: string, group: string | null): TopicId {
  const n = name.toLowerCase();
  const g = (group ?? "").trim().toLowerCase();
  // Lines that are charges, not things: delivery, packing, travel, installation visits, a rental deposit.
  if (/courier charges|packing\s*,?\s*shipping|forwarding|travel+ing expenses|installation charg|demo and delivery|rental deposit/.test(n)) return "charges";
  if (/smartx|management solution|subscription|licen[cs]e|plus ?trac|aed software/.test(n)) return "aedSoftware";
  if (/calibration|repair of|\bservicing\b/.test(n)) return "service";
  if (/\brent(al)?\b|on rent/.test(n) && /aed|defib/.test(n)) return "aedRental";
  if (/ambulance/.test(n)) return "ambulance";
  if (/trainer|manikin|manequin|cpr (board|cube)|prestan|brayden|self learning kit/.test(n)) return "trainingKit";
  if (g === "training services" || /\btrainings?\b/.test(n)) {
    if (/\bcpr\b|\bbls\b|\baed\b|basic life support/.test(n)) return "trainingCpr";
    if (/first aid/.test(n)) return "trainingFirstAid";
    if (/emergency response|\bert\b/.test(n)) return "trainingEmergency";
    if (/fire|evacuation/.test(n)) return "trainingFire";
    if (/stress|wellbeing|well being|mental health/.test(n)) return "trainingWellbeing";
    return "training";
  }
  if (g === "all aeds") return "aed";
  if (g === "aed pads") return "aedPads";
  if (g === "aed batteries") return "aedBattery";
  if (g === "aed cabinet" || g === "aed accessories") return "aedCabinet";
  // AED things filed under General Safety or with no identifier.
  if (g === "" || g === "general safety") {
    if (/\bpads?\b/.test(n) && /aed|defib|electrode/.test(n)) return "aedPads";
    if (/batter/.test(n) && /aed|defib|frx|hs1/.test(n)) return "aedBattery";
    if (/cabinet|signage/.test(n) && /aed/.test(n)) return "aedCabinet";
  }
  // Kinds of thing that sit across several groups, told apart by name.
  if (/extinguisher|fire bucket/.test(n)) return "fireExtinguisher";
  if (/smoke hood|escape (smoke )?(hood|mask)|smoke mask|anti smoke/.test(n)) return "smokeEscape";
  if (/\bscba\b|breathing apparatus|fire ?fighting suit|fire ?man|nozzle|aramid|fire cart|\baxe\b|crowbar/.test(n)) return "fireFighting";
  if (/first aid (kit|box|bag)|\b(emt|ert) kit|emergency management kit|trauma (kit|bag)/.test(n)) return "firstAidKit";
  if (/breath anal|alcohol|\balco/.test(n)) return "breathAnalyser";
  if (/spill kit|eye wash/.test(n)) return "spill";
  if (/lockout|lock out|tagout|\bhasp\b|padlock/.test(n)) return "lockout";
  if (/metal detector|baggage scann|x ?ray baggage|frisking|boom barrier|garrett/.test(n)) return "screening";
  if (/walkie|radio handheld|kanwee|megaphone|torch|search light|maglite/.test(n)) return "comms";
  if (/bp machine|blood pressure|\bmonitor\b|\becg\b|oximeter|oxygen|suction|crash cart|ambu bag|wheelchair/.test(n)) return "medical";
  if (/signage|sign board|caution board|response chart|station sign/.test(n)) return "signage";
  const byGroup: Record<string, TopicId> = {
    "training equipment": "trainingKit", "elan vital": "trainingKit",
    "fire safety": "fire", "fire blankets": "fireBlanket",
    "trauma bag / kit / backpack": "firstAidKit", "trauma supplies": "trauma", "medical safety": "trauma",
    evacuation: "evacuation", ppe: "ppe", "security equipment": "security", "road safety": "road", "pool safety": "pool",
  };
  return byGroup[g] ?? "general";
}

/** "A", "A and B", "A, B and C", "A, B, C and 2 more" — each name once. */
export function listNames(names: string[], max = 3): string {
  const u = [...new Set(names.map((s) => s.trim()).filter(Boolean))];
  if (u.length <= 1) return u[0] ?? "";
  if (u.length > max + 1) return `${u.slice(0, max).join(", ")} and ${u.length - max} more`;
  return `${u.slice(0, -1).join(", ")} and ${u[u.length - 1]}`;
}

const BRANDS: [RegExp, string][] = [
  [/philips|heartstart|\bfrx\b|\bhs1\b/i, "Philips"], [/zoll/i, "Zoll"], [/defibt?e?ch/i, "Defibtech"],
  [/cardiac science|powerheart/i, "Cardiac Science"], [/mediana|heart ?on/i, "Mediana"], [/mindray/i, "Mindray"],
  [/schiller/i, "Schiller"], [/nihon kohden/i, "Nihon Kohden"], [/lifepak|physio/i, "Lifepak"], [/heartsine|stryker/i, "HeartSine"],
];
/** The AED makes on the quote ("Philips and Zoll"), from the item names. */
export function brandsOf(names: string[]): string[] {
  return [...new Set(names.flatMap((n) => BRANDS.filter(([re]) => re.test(n)).map(([, b]) => b)))];
}

/** Several ways of saying a paragraph or template; each quote gets one of them (templateText.ts pickVersion). */
const versions = (...v: string[]) => v.join("\nOR\n");

/**
 * One paragraph per kind of item; the order here is the order in the email. `text` is the built-in wording, editable on
 * the Templates page (templateText.ts): {items} = the item names, {one|many} = by how many items it names, and a line
 * with only OR between versions (5 Dec: more human, and not word for word the same in every email).
 * Nothing here promises what we can't stand behind: no certifications, warranty years or delivery times.
 */
export const TOPICS: { id: TopicId; label: string; headline: (brands: string[]) => string; text: string }[] = [
  {
    id: "aed", label: "AEDs", headline: (b) => (b.length ? `${b.join(" / ")} AED` : "AED"),
    text: versions(
      `The quotation is for the {items}. {It's|They're} made for people with no medical background: once the pads are on, {it talks|they talk} you through every step and only {allows|allow} a shock if the heart really needs one. In a cardiac arrest the first few minutes decide everything, so having one close by genuinely saves lives.`,
      `I've quoted the {items}. What I like about {this model|these} is how calm {it keeps|they keep} things: clear voice prompts walk anyone through it, step by step, and {it won't|they won't} shock unless the heart actually needs it. When someone collapses, help that's a few steps away makes all the difference.`,
      `The main item here is the {items}. A lot of people worry they'll get it wrong with an AED, but {it's|they're} designed with exactly that in mind: {it checks|they check} the heart rhythm, only {advises|advise} a shock when it's needed, and {talks|talk} you through each step. Keeping one within easy reach is one of the simplest ways to be ready for a cardiac arrest.`,
    ),
  },
  {
    id: "aedRental", label: "AED on rent", headline: () => "AED on rent",
    text: versions(
      `I've included the {items}, which works well for events and short term needs. Once you confirm the dates, we'll share the delivery and collection details.`,
      `For the dates you need it, I've quoted the {items}. Renting makes a lot of sense for events and one off programmes. Just confirm the dates and we'll sort out delivery and collection with you.`,
    ),
  },
  {
    id: "aedPads", label: "AED pads", headline: () => "AED pads",
    text: versions(
      `I've added {items}. Pads can only be used once and have an expiry date, so it's worth checking the date on the ones in your AED today. Expired pads may not work when they're needed most.`,
      `I've added {items}. A quick tip: pads are single use and they do expire, so it's worth a look at the date printed on the ones in your AED. It takes a minute and means the AED is ready when it counts.`,
      `The quotation includes {items}. Since pads can only be used once and carry an expiry date, it's a good idea to keep a spare set next to the AED, so it's ready again straight after an emergency.`,
    ),
  },
  {
    id: "aedBattery", label: "AED batteries", headline: () => "AED batteries",
    text: versions(
      `The quotation also has {items}. A low battery is the most common reason an AED shows a warning during its daily check, so it's good to have a fresh one ready before it runs out.`,
      `I've included {items}. When an AED's battery runs low it starts warning during its self checks, so having a replacement ready means there's never a gap.`,
    ),
  },
  {
    id: "aedCabinet", label: "AED cabinets & accessories", headline: () => "AED accessories",
    text: versions(
      `To keep the AED protected and easy to spot, I've included {items}. A clearly marked place means anyone can find it quickly, even someone new to the building.`,
      `I've added {items} as well. An AED only helps if people can find it fast, so a proper home for it and clear signs are worth it, especially for visitors or new staff who don't know the building.`,
    ),
  },
  {
    id: "aedSoftware", label: "AED tracking (AEDSmartX)", headline: () => "AED tracking",
    text: versions(
      `I've also included {items}, so you can keep an eye on every AED's pads, battery and daily checks in one place, with a reminder well before anything expires.`,
      `To make upkeep easy, I've included {items}. It keeps track of each AED's pads, battery and daily checks for you, and reminds you well before anything runs out, so nothing slips through the cracks.`,
    ),
  },
  {
    id: "service", label: "Servicing, calibration & repairs", headline: () => "servicing",
    text: versions(
      `I've also included {items}, so your equipment is checked properly and stays ready to use. We'll coordinate a time that suits you.`,
      `The quotation covers {items}. A regular check gives you peace of mind that everything will work on the day it's needed. Just tell us when it's convenient and we'll take care of it.`,
    ),
  },
  {
    id: "trainingCpr", label: "Training: CPR, BLS & AED", headline: () => "CPR and AED training",
    text: versions(
      `The quotation covers {items}. It's a practical session: everyone gets time on the manikins and with a training AED, so by the end people genuinely feel they could help. Once you're happy, we'll fix a date that works for your team.`,
      `I've included {items}. We keep it hands on and relaxed, with plenty of practice on manikins rather than slides, because that's what people remember when it really matters. Share a few dates that suit you and we'll plan around them.`,
      `For the training, the quotation has {items}. Most of the time goes into doing, not listening: compressions, rescue breaths and using an AED, until it feels natural. Let me know a date that suits your team and we'll take it from there.`,
    ),
  },
  {
    id: "trainingFirstAid", label: "Training: first aid", headline: () => "first aid training",
    text: versions(
      `The quotation covers {items}. We focus on what actually happens at work, like cuts, burns, fractures, choking and fainting, and everyone practises the steps themselves. Once you confirm, we'll pick a date that suits your team.`,
      `I've included {items}. It's practical from start to finish, so people leave knowing exactly what to do in the first few minutes, before help arrives. Just send a couple of dates that work for you.`,
    ),
  },
  {
    id: "trainingFire", label: "Training: fire safety & evacuation", headline: () => "fire safety training",
    text: versions(
      `The quotation covers {items}. We go through how fires start and spread, how to use the right extinguisher, and how to get everyone out calmly, so your evacuation plan feels familiar if it's ever needed. Once you confirm, we'll fix a date.`,
      `I've included {items}. The aim is simple: when the alarm goes, people know what to do without thinking twice. Let me know the dates that suit you and we'll plan around your shifts.`,
    ),
  },
  {
    id: "trainingEmergency", label: "Training: emergency response", headline: () => "emergency response training",
    text: versions(
      `The quotation covers {items}, designed to get your response team working together: who does what, how to communicate, and how to act in the first few minutes of an emergency. Once you confirm, we'll schedule it at your convenience.`,
      `I've included {items}. It's built around real situations, so your team practises responding together rather than just reading a plan. Share a few dates and we'll take it from there.`,
    ),
  },
  {
    id: "trainingWellbeing", label: "Training: stress management & wellbeing", headline: () => "stress management training",
    text: versions(
      `The quotation covers {items}. It's an interactive session with simple, practical ways to handle pressure at work, which people can start using the same day. Once you confirm, we'll find a date that suits your team.`,
      `I've included {items}. We keep it relaxed and practical, with ideas your team can actually use day to day. Let me know a date that's convenient.`,
    ),
  },
  {
    id: "training", label: "Training (other courses)", headline: () => "training",
    text: versions(
      `The quotation covers {items}. Our sessions are practical: everyone practises on manikins instead of just watching slides, so people leave feeling they can actually act in a real emergency. Once you confirm, we'll fix a date that suits your team.`,
      `I've included {items}. Like all our sessions, it's practical and interactive, so people come away feeling ready to act rather than just informed. Once you confirm, we'll fix a date that suits your team.`,
    ),
  },
  {
    id: "trainingKit", label: "Training equipment", headline: () => "training equipment",
    text: versions(
      `For practice, I've added {items}. Regular practice is what keeps CPR skills fresh, and {this makes|these make} it easy to run refreshers yourselves.`,
      `I've added {items} for practice. CPR is a skill that fades if it isn't used, so having {this|these} on hand makes it easy to run quick refreshers in house.`,
    ),
  },
  {
    id: "fireExtinguisher", label: "Fire extinguishers", headline: () => "fire extinguishers",
    text: versions(
      `For fire safety, the quotation covers {items}. A small fire caught in the first minute is a very different story from one that's been left to grow, so having the right extinguisher close by makes a real difference.`,
      `I've included {items}. Different fires need different extinguishers, so if you tell me where {it's|they're} going, whether a kitchen, an electrical room or a parking area, I'm happy to check the mix is right.`,
    ),
  },
  {
    id: "fire", label: "Fire safety (other)", headline: () => "fire safety equipment",
    text: versions(
      `On the fire safety side, the quotation covers {items}. These are what make the first few minutes of a fire manageable, before it has a chance to spread.`,
      `On the fire safety side, I've included {items}, so your team has what it needs to respond quickly and safely.`,
    ),
  },
  {
    id: "fireFighting", label: "Firefighting gear (SCBA, suits, tools)", headline: () => "firefighting equipment",
    text: versions(
      `For your fire team, the quotation has {items}. This is the gear that lets trained responders get close to a fire safely, so it's built for heat and tough conditions.`,
      `I've included {items} for your fire response team. Happy to help with sizes and quantities if that's useful.`,
    ),
  },
  {
    id: "smokeEscape", label: "Smoke hoods & escape masks", headline: () => "smoke escape hoods",
    text: versions(
      `I've included {items}. In most fires it's the smoke, not the flames, that's the real danger, so {this gives|these give} people precious minutes to get out safely.`,
      `The quotation has {items}. Smoke fills corridors and stairwells very quickly, and {this is|these are} made to help people breathe long enough to reach safety.`,
    ),
  },
  {
    id: "fireBlanket", label: "Fire blankets (vehicle / battery)", headline: () => "fire blankets",
    text: versions(
      `The {items} {is|are} made for vehicle and battery fires, which are very hard to put out with a regular extinguisher. A blanket smothers the fire and stops it spreading to the cars parked next to it. That's especially useful wherever EVs are parked or charged.`,
      `I've quoted the {items}. Battery and vehicle fires are very hard to put out with an ordinary extinguisher, but a blanket smothers the fire and keeps it from spreading to nearby cars. It's a sensible addition anywhere EVs are parked or charged.`,
    ),
  },
  {
    id: "firstAidKit", label: "First aid & trauma kits", headline: () => "first aid kits",
    text: versions(
      `The quotation covers {items}. Everything is laid out so your first aider can grab what they need in seconds, without hunting through a box.`,
      `I've included {items}, stocked for the injuries that actually happen at work. If you'd like the contents adjusted for your site, just tell me and I'll update the quote.`,
    ),
  },
  {
    id: "trauma", label: "First aid supplies", headline: () => "first aid supplies",
    text: versions(
      `For first aid, I've included {items}. They're chosen for the injuries that actually happen at work, such as cuts, burns, sprains and heavy bleeding, so your first aiders have the right things at hand.`,
      `For first aid supplies, I've added {items}: the everyday things your first aiders reach for most, so they're never caught short.`,
    ),
  },
  {
    id: "medical", label: "Medical equipment", headline: () => "medical equipment",
    text: versions(
      `The quotation includes {items}. If it helps, we can share the specifications or arrange a quick demo before you decide.`,
      `I've included {items}. Happy to answer any questions about features or setup, so you can be sure {it's|they're} the right fit.`,
    ),
  },
  {
    id: "evacuation", label: "Evacuation & stretchers", headline: () => "evacuation equipment",
    text: versions(
      `For moving an injured person safely, the quotation has {items}. Getting someone down the stairs or out of a building without making the injury worse needs the right equipment, and {this is|these are} built for exactly that.`,
      `For evacuations, I've added {items}. Moving an injured person, especially down stairs, is hard to do safely without proper equipment, and {this is|these are} made for exactly that.`,
    ),
  },
  {
    id: "ambulance", label: "Ambulance on rent", headline: () => "ambulance on rent",
    text: versions(
      `I've included {items}. Once you confirm the date, timings and venue, we'll arrange it so it's in place before things start.`,
      `The quotation has {items}, so there's proper medical cover on the day. Just share the timings and venue and we'll plan around them.`,
    ),
  },
  {
    id: "ppe", label: "PPE", headline: () => "PPE",
    text: versions(
      `For personal protection, I've added {items}, so your team is covered for everyday work as well as emergencies.`,
      `I've added {items}, so everyone has the right protection for the job.`,
    ),
  },
  {
    id: "spill", label: "Spill kits & eye wash", headline: () => "spill kits",
    text: versions(
      `I've included {items}. When something spills or splashes, the first few seconds count, so keeping {this|these} right where the work happens is what makes {it|them} useful.`,
      `The quotation covers {items}, so your team can deal with a spill or a splash straight away, before it becomes something bigger.`,
    ),
  },
  {
    id: "breathAnalyser", label: "Breath analysers", headline: () => "breath analysers",
    text: versions(
      `The quotation covers {items}. {It gives|They give} a quick reading, which makes routine checks at the gate or before a shift simple and fair for everyone.`,
      `I've included {items}. If you let me know roughly how many tests you'll run each day, I can make sure {it's|they're} the right fit.`,
    ),
  },
  {
    id: "screening", label: "Metal detectors & screening", headline: () => "security screening",
    text: versions(
      `For screening, the quotation has {items}. If you share a little about the entry points and footfall, I can confirm the setup is right for your site.`,
      `I've included {items}, to keep entry checks quick for visitors while staying thorough.`,
    ),
  },
  {
    id: "lockout", label: "Lockout & tagout", headline: () => "lockout and tagout",
    text: versions(
      `I've included {items}. Locking out equipment before maintenance is one of the simplest ways to prevent serious accidents, and {this makes|these make} it easy to do properly every time.`,
      `The quotation covers {items}, so machines and valves stay safely isolated while work is going on.`,
    ),
  },
  {
    id: "security", label: "Security", headline: () => "security equipment",
    text: versions(
      `On security, the quotation covers {items}. Happy to suggest quantities or placement if you tell me a little more about your site.`,
      `I've included {items} for security. If you tell me a bit about your site, I'm happy to suggest quantities or where things should go.`,
    ),
  },
  {
    id: "comms", label: "Radios, megaphones & torches", headline: () => "radios and torches",
    text: versions(
      `I've added {items}. In an emergency, being able to reach each other and see clearly, even when the power goes, keeps everyone coordinated.`,
      `The quotation includes {items}, so your team can stay in touch and keep moving safely during an emergency or a power cut.`,
    ),
  },
  {
    id: "signage", label: "Safety signs", headline: () => "safety signage",
    text: versions(
      `I've included {items}. Clear signs mean people find the exits, first aid and safety equipment quickly, even in a building they don't know.`,
      `The quotation covers {items}, so the important things are easy to spot at a glance.`,
    ),
  },
  {
    id: "road", label: "Road safety", headline: () => "road safety equipment",
    text: versions(
      `For road and traffic safety, I've included {items}, useful for marking hazards and keeping vehicles and people apart on site.`,
      `For your premises and roads, I've added {items}, to keep vehicles and people safely apart.`,
    ),
  },
  {
    id: "pool", label: "Pool safety", headline: () => "pool safety equipment",
    text: versions(
      `For the pool area, the quotation has {items}. Lifesaving equipment kept right at the poolside makes a real difference in the first moments of a water emergency.`,
      `I've included {items} for the pool area. In a water emergency, having the right equipment right at the poolside saves precious seconds.`,
    ),
  },
  {
    id: "general", label: "Other items (with other kinds of item)", headline: () => "safety equipment",
    text: versions(`The quotation also includes {items}.`, `I've also added {items}.`),
  },
  {
    id: "charges", label: "Delivery, travel & other charges", headline: () => "delivery",
    text: versions(
      `The quotation also lists {items}, so you can see everything that's in the total.`,
      `I've shown {items} separately, so the total is clear with nothing hidden.`,
    ),
  },
];

/** Two more paragraphs, each editable on its own: they depend on what else is on the quote. */
export const TOPIC_EXTRAS = [
  {
    id: "aedTraining", label: "AEDs: training offer (when the quote has no training)",
    text: versions(
      `If it helps, we can also train your team on CPR and using the AED, and suggest where to place it so it can be reached within a couple of minutes from anywhere on site.`,
      `If it would be useful, we can also run a CPR and AED session for your team, and help you pick the best spot for it so it's within a couple of minutes of anywhere on site.`,
    ),
  },
  { id: "generalOnly", label: "Other items (when that's all the quote has)", text: versions(`The quotation covers {items}.`, `I've quoted {items} as requested.`) },
] as const;
type TopicTextId = TopicId | (typeof TOPIC_EXTRAS)[number]["id"];

/** Training of any kind on the quote (the AED paragraph then doesn't offer training too). */
const TRAINING_TOPICS: TopicId[] = ["trainingCpr", "trainingFirstAid", "trainingFire", "trainingEmergency", "trainingWellbeing", "training"];

/** The topics on this quote, in email order, with their item names. */
export function topicsOf(lines: QuoteEmailLine[]): { id: TopicId; label: string; names: string[] }[] {
  const by = new Map<TopicId, string[]>();
  for (const l of lines) {
    const t = topicOf(l.name, l.group);
    by.set(t, [...(by.get(t) ?? []), l.name]);
  }
  return TOPICS.filter((t) => by.has(t.id)).map((t) => ({ id: t.id, label: t.label, names: by.get(t.id)! }));
}

const inr = (v: number) => `₹${v.toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
const day = (iso: string | null) => {
  if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(iso)) return "";
  const d = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
};
const firstName = (s: string | null) => (s ?? "").trim().replace(/^(mr|mrs|ms|miss|dr|shri|smt)\.?\s+/i, "").split(/\s+/)[0] ?? "";

/** The values a template's {placeholders} take (Templates page: the chips; saving refuses any other). */
export const TEMPLATE_VARS = ["hi", "ref", "what", "total", "valid", "table", "topics", "sign", "signature", "company", "number"] as const;
export const TOPIC_VARS = ["items"] as const;
export type Parts = Record<(typeof TEMPLATE_VARS)[number], string>;
/** A template: the tone. Subject and body are text with {placeholders} (templateText.ts); the built-in wording is here. */
export type TextTemplate = { id: string; label: string; subject: string; body: string };
/* The tones, in the email step's order (5 Dec: warmer wording, a second version of most, six new ones). Each opens by
 * saying the quotation is attached, then the item table, the paragraphs, the total, and the sign off. */
export const TEMPLATES: TextTemplate[] = [
  {
    id: "new", label: "New quotation",
    subject: `{ref}: {what}`,
    body: versions(
      `{hi}\n\nThank you for getting in touch. I've attached our {ref}, and here's a quick summary:\n\n{table}\n\n{topics}\n\nThe total comes to {total} including GST[, and these prices hold until {valid}]. If you'd like to change quantities or add anything, just reply here and I'll send a revised quote straight away.\n\nLooking forward to hearing from you.\n\n{sign}`,
      `{hi}\n\nThanks for your enquiry. Please find our {ref} attached; the main details are below.\n\n{table}\n\n{topics}\n\nAll in, it comes to {total} including GST[, valid until {valid}]. Happy to adjust anything, whether quantities, models or timelines. Just let me know.\n\n{sign}`,
    ),
  },
  {
    id: "call", label: "After our call / meeting",
    subject: `{ref}: {what}, as discussed`,
    body: versions(
      `{hi}\n\nThank you for your time today, it was good talking to you. As promised, I've attached {ref}.\n\n{table}\n\n{topics}\n\nThe total comes to {total} including GST[, valid until {valid}]. If I've missed anything we discussed, tell me and I'll update it right away.\n\n{sign}`,
      `{hi}\n\nGreat speaking with you earlier. I've attached {ref}, based on what we discussed.\n\n{table}\n\n{topics}\n\nIt comes to {total} including GST[, valid until {valid}]. Do have a look and let me know your thoughts; happy to get on another call if that's easier.\n\n{sign}`,
    ),
  },
  {
    id: "site", label: "After a site visit",
    subject: `{ref}: {what}, following our visit`,
    body: `{hi}\n\nThank you for showing us around. It really helped to see the site in person, and I've attached {ref} based on what we saw.\n\n{table}\n\n{topics}\n\nThe total comes to {total} including GST[, valid until {valid}]. Once you've discussed it with your team, let me know if you'd like any quantities or placements changed.\n\n{sign}`,
  },
  {
    id: "first", label: "First time customer",
    subject: `{ref}: {what}`,
    body: `{hi}\n\nThank you for considering us. It's great to have the chance to work with {company}, and I've attached our {ref} for your review.\n\n{table}\n\n{topics}\n\nThe total comes to {total} including GST[, valid until {valid}]. If you have any questions about the products, the training or how we work, I'm just a call or an email away.\n\n{sign}`,
  },
  {
    id: "revised", label: "Revised quotation",
    subject: `Revised {ref}: {what}`,
    body: versions(
      `{hi}\n\nAs discussed, I've attached the revised {ref} with the changes we talked about.\n\n{table}\n\n{topics}\n\nThe revised total is {total} including GST[, valid until {valid}]. If everything looks right, we can go ahead whenever you're ready.\n\n{sign}`,
      `{hi}\n\nI've attached the updated {ref} with the changes you asked for.\n\n{table}\n\n{topics}\n\nThe new total is {total} including GST[, valid until {valid}]. Let me know if anything else needs a tweak; otherwise we're ready to go.\n\n{sign}`,
    ),
  },
  {
    id: "repeat", label: "Repeat order / replacement",
    subject: `{ref}: {what}`,
    body: versions(
      `{hi}\n\nThank you for coming back to us, it's always good to hear from you. I've attached {ref}.\n\n{table}\n\n{topics}\n\nThe total is {total} including GST[, valid until {valid}]. As soon as you confirm, we'll get it dispatched.\n\n{sign}`,
      `{hi}\n\nThanks for thinking of us again. I've attached {ref} for your order.\n\n{table}\n\n{topics}\n\nIt comes to {total} including GST[, valid until {valid}]. Just confirm and we'll send it out at the earliest.\n\n{sign}`,
    ),
  },
  {
    id: "urgent", label: "Needed urgently",
    subject: `{ref}: {what} (urgent)`,
    body: `{hi}\n\nI understand you need this quickly, so I've attached {ref} right away.\n\n{table}\n\n{topics}\n\nThe total is {total} including GST[, valid until {valid}]. As soon as you confirm, we'll get moving and keep you posted at every step.\n\n{sign}`,
  },
  {
    id: "event", label: "Event or short term need",
    subject: `{ref}: {what} for your event`,
    body: `{hi}\n\nThank you for reaching out about your event. I've attached {ref} for everything you'll need.\n\n{table}\n\n{topics}\n\nThe total is {total} including GST[, valid until {valid}]. If your plans change closer to the day, just let me know and we'll adjust.\n\n{sign}`,
  },
  {
    id: "options", label: "Budget friendly",
    subject: `{ref}: {what}`,
    body: `{hi}\n\nThank you for sharing your budget with us. I've attached {ref}, put together to cover what matters most while keeping an eye on cost.\n\n{table}\n\n{topics}\n\nThe total comes to {total} including GST[, valid until {valid}]. If you'd like, I can also suggest alternatives at different price points so you can compare.\n\n{sign}`,
  },
  {
    id: "checkin", label: "Checking in after a while",
    subject: `{ref}: {what}`,
    body: `{hi}\n\nIt's been a while, and I hope all is well at {company}. I've attached {ref} as requested.\n\n{table}\n\n{topics}\n\nThe total is {total} including GST[, valid until {valid}]. While we're in touch, if it's time to check your AED pads and batteries or plan a refresher training, I'm happy to help with that too.\n\n{sign}`,
  },
  {
    id: "reminder", label: "Gentle reminder (resend)",
    subject: `Following up on {ref}: {what}`,
    body: versions(
      `{hi}\n\nI hope you're doing well. I'm just following up on our {ref}, attached again here so it's easy to find.\n\n{table}\n\n{topics}\n\nThe total is {total} including GST[, and the prices hold until {valid}]. If anything needs changing, whether quantities, models or delivery dates, let me know and I'll update it. Happy to get on a quick call too.\n\n{sign}`,
      `{hi}\n\nJust checking in on {ref}, which I've attached again for convenience.\n\n{table}\n\n{topics}\n\nIt comes to {total} including GST[, valid until {valid}]. Is there anything I can clarify or change to help you decide?\n\n{sign}`,
    ),
  },
  {
    id: "short", label: "Short and simple",
    subject: `{ref}: {what}`,
    body: versions(
      `{hi}\n\nPlease find attached {ref} for {what}. The total is {total} including GST[, valid until {valid}].\n\n{table}\n\nLet me know if you have any questions.\n\n{sign}`,
      `{hi}\n\nI've attached {ref} for {what}, totalling {total} including GST[, valid until {valid}].\n\n{table}\n\nAny questions, just ask.\n\n{sign}`,
    ),
  },
  {
    id: "formal", label: "Formal (purchase / tender)",
    subject: `{ref} for the supply of {what}`,
    body: `Dear Sir / Madam,\n\nWith reference to your enquiry, please find attached our {ref} for the following:\n\n{table}\n\nThe total amount is {total} inclusive of GST.[ The quotation is valid until {valid}.] Delivery, payment and other terms are as stated in the quotation.\n\nWe look forward to your purchase order. Please feel free to contact us for any clarification.\n\nYours sincerely,\n{signature}`,
  },
];

/** The tone to start with: a repeat order for pads / batteries only, the event one for anything on rent, else a new quotation. */
export function suggestTemplate(lines: QuoteEmailLine[]): string {
  const ids = topicsOf(lines).map((t) => t.id).filter((t) => t !== "charges");
  if (ids.length && ids.every((t) => t === "aedPads" || t === "aedBattery")) return "repeat";
  if (ids.includes("aedRental") || ids.includes("ambulance")) return "event";
  return "new";
}

/**
 * The saved wording from the Templates page, by key: "quote:<id>" / "ts:<id>" (subject + body), "topic:<id>" (body).
 * Only the ones someone changed are here; the rest use the built-in text above.
 */
export type TemplateOverrides = Record<string, { subject?: string; body: string }>;

/** The email: subject, plain text without the table, HTML with it. `skip` = topic paragraphs switched off. */
export function buildQuoteEmail(templateId: string, q: QuoteEmailInput, skip: TopicId[] = [], brand?: { templates: TextTemplate[]; sign: string; key: string }, overrides: TemplateOverrides = {}): { subject: string; text: string; html: string } {
  const templates = brand?.templates ?? TEMPLATES;
  const tpl = templates.find((t) => t.id === templateId) ?? templates[0];
  const saved = overrides[`${brand?.key ?? "quote"}:${tpl.id}`];
  // One version of each text per quote (templateText.ts pickVersion): the same quote always reads the same.
  const topicText = (id: TopicTextId) => pickVersion(overrides[`topic:${id}`]?.body ?? (TOPICS.find((x) => x.id === id) ?? TOPIC_EXTRAS.find((x) => x.id === id))!.text, `${q.number}:${id}`);
  const topics = topicsOf(q.lines);
  const has = new Set(topics.map((t) => t.id));
  const on = topics.filter((t) => !skip.includes(t.id));
  const aedBrands = brandsOf(topics.find((t) => t.id === "aed")?.names ?? []);
  // The subject's "what": the first two kinds of item ("Zoll AED + training").
  // With an AED on it, its pads / cabinet / tracking don't need naming too ("Zoll AED + training", not "+ AED accessories").
  const AED_EXTRAS: TopicId[] = ["aedPads", "aedBattery", "aedCabinet", "aedSoftware", "service"];
  // Charges never name the email, unless they're all there is.
  const named = topics.filter((t) => !(has.has("aed") && AED_EXTRAS.includes(t.id)) && (t.id !== "charges" || topics.length === 1));
  const heads = [...new Set(named.map((t) => TOPICS.find((x) => x.id === t.id)!.headline(aedBrands)))];
  const what = heads.length ? heads.slice(0, 2).join(" + ") : "your requirement";
  const name = firstName(q.contact);
  const paragraph = (t: { id: TopicId; names: string[] }) => {
    const id: TopicTextId = t.id === "general" && has.size <= 1 ? "generalOnly" : t.id;
    const text = renderTemplate(topicText(id), { items: listNames(t.names) }, new Set(t.names).size > 1);
    return t.id === "aed" && !TRAINING_TOPICS.some((x) => has.has(x)) ? `${text}\n\n${topicText("aedTraining")}` : text;
  };
  const sign = brand?.sign ?? `Warm regards,\n${quoteSignature(q, overrides)}`;
  const p: Parts = {
    hi: name ? `Hi ${name},` : "Hello,",
    // Zoho's numbers already say it ("Quotation-24-002753" — owner's test, 4 Nov: "Quotation Quotation-24-…").
    ref: `${/^quotation/i.test(q.number) ? q.number : `Quotation ${q.number}`} for ${q.company}`,
    what,
    total: inr(q.total),
    valid: day(q.expiry),
    sign,
    signature: sign.split("\n").slice(1).join("\n"), // without the "Warm regards," line (the formal template signs off itself)
    company: q.company,
    number: q.number,
    topics: on.map(paragraph).join("\n\n"),
    table: q.lines.length ? TABLE_MARK : "",
  };
  // A template whose topic part ended up empty (all switched off) shouldn't leave a gap.
  const text = renderTemplate(pickVersion(saved?.body ?? tpl.body, `${q.number}:${tpl.id}`), p).replace(/\n{3,}/g, "\n\n");
  return {
    subject: renderTemplate(pickVersion(saved?.subject ?? tpl.subject, `${q.number}:${tpl.id}:subject`), p).replace(/\s+/g, " ").trim(),
    text: text.replace(`${TABLE_MARK}\n\n`, ""),
    html: textToHtml(text).replace(`<p style="margin:0 0 1em">${TABLE_MARK}</p>`, () => itemTable(q.lines, q.total)),
  };
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Plain text → the email step's HTML (paragraphs, line breaks, escaped). */
export function textToHtml(text: string): string {
  // The signature's web addresses are clickable.
  const links = (s: string) => s.replace(/https?:\/\/[^\s<]+|www\.[^\s<]+/g, (u) => `<a href="${u.startsWith("www.") ? `https://${u}` : u}">${u}</a>`);
  return text.split(/\n{2,}/).map((para) => `<p style="margin:0 0 1em">${links(esc(para)).replace(/\n/g, "<br>")}</p>`).join("");
}

/** The quantity × price + GST of one line; a line with unknown GST adds none. */
const lineTotal = (l: QuoteEmailLine) => l.qty * (l.rate ?? 0) * (1 + (l.gst ?? 0) / 100);

/**
 * The item table (owner, 4 Nov): Item name, Unit price, Quantity, GST, Total price, then Zoho's grand total. When the lines
 * don't reach that total (a discount, shipping, an adjustment) one more row shows the difference, so the table adds up.
 * Inline styles only, or mail clients drop them. No colours except the rules: the text takes the email's and the message box's.
 */
export function itemTable(lines: QuoteEmailLine[], total: number): string {
  const rule = "border-bottom:1px solid #bbbbbb";
  const cell = (v: string, right = false) => `<td style="padding:6px 8px;${rule};text-align:${right ? "right;white-space:nowrap" : "left"}">${v}</td>`;
  const head = (v: string, right = false) => `<th style="padding:6px 8px;border-bottom:2px solid #888888;font-weight:bold;text-align:${right ? "right" : "left"}">${v}</th>`;
  const span = (label: string, v: string, bold = false) => {
    const weight = bold ? "font-weight:bold;" : "";
    return `<tr><td colspan="4" style="padding:6px 8px;${rule};${weight}text-align:right">${label}</td><td style="padding:6px 8px;${rule};${weight}text-align:right;white-space:nowrap">${v}</td></tr>`;
  };
  const rows = lines.map((l) => `<tr>${cell(esc(l.name))}${cell(inr(l.rate ?? 0), true)}${cell(String(l.qty), true)}${cell(l.gst == null ? "—" : `${l.gst}%`, true)}${cell(inr(lineTotal(l)), true)}</tr>`);
  const diff = total - lines.reduce((n, l) => n + lineTotal(l), 0);
  const extra = Math.abs(diff) > 1 ? span("Discount / shipping / adjustment", `${diff < 0 ? "−" : ""}${inr(Math.abs(diff))}`) : "";
  return `<table cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%;max-width:680px;margin:0 0 1em"><thead><tr>${head("Item name")}${head("Unit price", true)}${head("Quantity", true)}${head("GST", true)}${head("Total price", true)}</tr></thead><tbody>${rows.join("")}${extra}${span("Total", inr(total), true)}</tbody></table>`;
}

/**
 * Zia's words as the email (owner, 4 Nov: Zia's emails get the same table, so Zia never has to get the numbers right): the text,
 * the table, then the sign-off and the sender's signature. Zia is told to end on "Warm regards,", which moves below the table.
 */
export function ziaEmailHtml(text: string, q: QuoteEmailInput, overrides: TemplateOverrides = {}): string {
  return ziaEmail(text, q, overrides).html;
}

/**
 * Zia's PRICES block (owner, 2 Dec: "it should update the messages and tables"): one line per item, `<n> | <qty> | <unit
 * price before GST>`, in the quote's order. Taken off the text; a line that doesn't parse is ignored.
 */
export function splitZiaPrices(text: string): { text: string; prices: Map<number, { qty: number; rate: number }>; list: { n: number; qty: number; rate: number }[] } {
  const prices = new Map<number, { qty: number; rate: number }>();
  const list: { n: number; qty: number; rate: number }[] = [];
  const m = text.match(/\n[ \t]*\**[ \t]*prices[ \t]*:?[ \t]*\**[ \t]*\n[\s\S]*$/i);
  if (!m) return { text, prices, list };
  const num = (v: string) => Number(v.replace(/[₹,\s]|rs\.?/gi, ""));
  for (const line of m[0].split("\n")) {
    const p = line.match(/^\s*[•*-]?\s*(\d+)\s*[.)]?\s*\|\s*([\d.,\s]+)\|\s*((?:₹|rs\.?)?\s*[\d.,\s]+)\s*$/i);
    if (!p) continue;
    const qty = num(p[2]), rate = num(p[3]);
    if (Number.isFinite(qty) && qty > 0 && Number.isFinite(rate) && rate >= 0) { prices.set(Number(p[1]), { qty, rate }); list.push({ n: Number(p[1]), qty, rate }); }
  }
  return { text: text.slice(0, m.index).trimEnd(), prices, list };
}

/**
 * Which item each PRICES line is for. Zia numbered them wrong in the live test (4 Dec: "1 | 2 | …" then "1 | 1 | …" for
 * item 2, so item 1 got item 2's price): numbers used only when each is a different item of the quote; otherwise, one
 * line per item means they're in order; anything else is ignored (the quote's own prices stay).
 */
export function ziaPricesByItem(list: { n: number; qty: number; rate: number }[], items: number): Map<number, { qty: number; rate: number }> {
  const ns = list.map((l) => l.n);
  if (list.length && new Set(ns).size === ns.length && ns.every((n) => n >= 1 && n <= items)) return new Map(list.map((l) => [l.n, l]));
  if (list.length === items) return new Map(list.map((l, i) => [i + 1, l]));
  return new Map();
}

/**
 * The one percentage change asked for in "What to write" ("5% more", "give 10% discount", "increase by 7.5%"), as +5 / −10;
 * null when there's none, several, or the direction isn't clear. Zia got the sum wrong in the live test (4 Dec: 5% more on
 * ₹295 came back ₹354.63), so the new price of each item Zia changed is worked out here.
 */
export function percentChange(request: string): number | null {
  const t = request.toLowerCase();
  const values = [...new Set([...t.matchAll(/(\d+(?:\.\d+)?)\s*(?:%|percent\b|per cent\b)/g)].map((m) => Number(m[1])))];
  if (values.length !== 1 || !(values[0] > 0 && values[0] < 100)) return null;
  const up = /\b(more|extra|higher|increase[ds]?|raise[ds]?|up|hike[ds]?|add(?:ed)?|plus|above|markup|mark up)\b/.test(t);
  const down = /\b(less|lower|off|discount(?:ed|s)?|decrease[ds]?|down|reduce[ds]?|reduction|cheaper|minus|below|cut)\b/.test(t);
  return up === down ? null : up ? values[0] : -values[0];
}

const SIGN_OFF = /^\s*\**\s*((?:warm |best |kind |with )?regards|yours (?:sincerely|faithfully|truly)|thank you|thanks|sincerely|cheers)\b[^\n]*$/i;

/**
 * The email from Zia's reply: its words, then the item table (with any prices / quantities Zia changed, totals worked out
 * here, never Zia's sums), then the sign-off and the signature of whoever sends (owner, 2 Dec: "the signature only changes
 * based on the salesperson"). Whatever Zia wrote from its sign-off on (a name, a company) is dropped. `changed` = the table
 * differs from the quote, so the attached Zoho PDF still has the old prices.
 */
export function ziaEmail(text: string, q: QuoteEmailInput, overrides: TemplateOverrides = {}, request = ""): { html: string; changed: boolean } {
  const { text: t0, list } = splitZiaPrices(text.trim());
  const prices = ziaPricesByItem(list, q.lines.length);
  const pct = percentChange(request);
  const rows = t0.split("\n");
  let cut = -1;
  for (let i = rows.length - 1; i >= Math.max(0, rows.length - 8); i--) if (SIGN_OFF.test(rows[i])) { cut = i; break; }
  const end = cut >= 0 ? rows[cut].replace(/\*/g, "").trim() : null;
  const words = (cut >= 0 ? rows.slice(0, cut).join("\n") : t0).trim();
  const r2 = (n: number) => Math.round(n * 100) / 100;
  const lines = q.lines.map((l, i) => {
    const p = prices.get(i + 1);
    if (!p) return l;
    // A price Zia changed, with a percentage asked for: that percentage of the quote's price (Zia's sum isn't trusted).
    const rate = pct !== null && l.rate != null && Math.abs(p.rate - l.rate) >= 0.01 ? l.rate * (1 + pct / 100) : p.rate;
    return { ...l, qty: p.qty, rate: r2(rate) };
  });
  const changed = lines.some((l, i) => l.qty !== q.lines[i].qty || (l.rate ?? 0) !== (q.lines[i].rate ?? 0));
  const sum = (ls: QuoteEmailLine[]) => ls.reduce((n, l) => n + lineTotal(l), 0);
  const total = changed ? r2(q.total + sum(lines) - sum(q.lines)) : q.total; // keeps Zoho's discount / shipping / adjustment
  const table = lines.length ? itemTable(lines, total) : "";
  return { html: `${textToHtml(words)}${table}${textToHtml(`${end ?? "Warm regards,"}\n${quoteSignature(q, overrides)}`)}`, changed };
}

/* Zia (owner, 3 Nov): Zoho Mail's Zia writes the email — the dashboard leaves this brief as a draft in Zoho Mail. */
export const ZIA_MAILBOX = "learn@thinkhealth.in"; // owner's pick, 3 Nov (an alias on Shikha's mailbox)
export const ziaSubject = (q: Pick<QuoteEmailInput, "number" | "company">) => `Zia · ${q.number} · ${q.company}`;

/** The draft's subject and HTML: what to write (the person's words) and everything Zia needs from the quote. */
export function ziaBrief(request: string, q: QuoteEmailInput): { subject: string; html: string } {
  return { subject: ziaSubject(q), html: textToHtml(ziaPrompt(request, q, "Zia: write a quotation email from the details below. Keep only the email (delete this note).")) };
}

const ZIA_HEAD = [
  "Write a quotation email to a customer from the details below. Reply with the email only: first line \"Subject: …\", then the email, starting with the greeting and ending with the line \"Warm regards,\". No name or signature after it, that is added automatically.",
  "Don't write a table, a price list, or any prices, amounts or totals in the email: a table of the items with their prices and the total is added automatically.",
  "Don't use dashes or hyphens between words or phrases: use full stops and commas.",
  "After \"Warm regards,\" add one empty line, the word PRICES on its own line, then one line per item in the same order: item number | quantity | unit price before GST (numbers only, e.g. 1 | 2 | 1391.25). Use the prices and quantities after any change asked for in \"What to write\"; if no change was asked for, repeat them unchanged.",
].join(" ");

/**
 * The same brief as one instruction — what Zoho Flow hands to Zia (owner, 3 Nov: "it has her do it anyway without
 * needing me to open zoho mail"). Asks for the email only, so what comes back can go straight in the message box.
 */
export function ziaPrompt(request: string, q: QuoteEmailInput, head = ZIA_HEAD): string {
  const valid = day(q.expiry);
  return [
    head,
    `What to write: ${request.trim() || "a warm, friendly quotation email"}`,
    [
      `Customer: ${q.company}`,
      q.contact ? `Addressed to: ${q.contact}` : "",
      `Quotation: ${q.number} (the PDF is attached separately)`,
      "Items:",
      ...q.lines.map((l, i) => `${i + 1}. ${l.name} × ${l.qty}${l.rate != null ? `, ${inr(l.rate)} each before GST` : ""}${l.gst != null ? `, GST ${l.gst}%` : ""}`),
      `Total: ${inr(q.total)} including GST`,
      valid ? `Valid until: ${valid}` : "",
      `From: ${q.salesperson?.trim() || "the team"}, ${COMPANY}`,
    ].filter(Boolean).join("\n"),
    "Tone: human and warm, short paragraphs, no placeholders in square brackets.",
  ].join("\n\n");
}

/** What Zia sent back → subject (from a "Subject:" first line, if any) and the email's text. */
export function splitZiaReply(raw: string): { subject: string | null; text: string } {
  const t = raw.replace(/\r\n/g, "\n").trim();
  const m = t.match(/^\**\s*subject\s*:\**\s*(.+)\n+/i);
  return m ? { subject: m[1].trim().replace(/\*+$/, "").trim(), text: t.slice(m[0].length).trim() } : { subject: null, text: t };
}
