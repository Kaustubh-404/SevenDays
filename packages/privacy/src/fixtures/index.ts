// Privacy fixtures (§18.4). ALL FICTIONAL: never use real people's names or numbers in fixtures, issues, logs,
// prompts or chats. Phone numbers use dummy patterns (98765 43210, the US 555-01xx fiction range, the canary).

/** Ghost-name fixtures covering scripts and shapes the redactor and scanner must handle. */
export const NAME_FIXTURES = {
  ascii: "Riya",
  devanagari: "आरव",
  tamil: "கார்த்திக்",
  emoji: "Meera 🌸",
  rtl: "سارا",
  /** Exactly 64 characters. */
  long64: "Aranya Venkatasubramanian Raghunathan Chattopadhyay Iyengar-Dutt",
  multiWord: "Kabir Anand",
  phoneLikeIndia: "98765 43210",
  phoneLikeUs: "+1 (415) 555-0134",
  emailLike: "riya.k@example.com",
} as const;

export type NameFixtureKey = keyof typeof NAME_FIXTURES;

/** Phone formats the scanner must recognise as the same number. */
export const PHONE_FIXTURES = {
  indiaSpaced: "98765 43210",
  indiaE164: "+91 98765 43210",
  indiaTrunk: "098765-43210",
  us: "+1 (415) 555-0134",
  usDotted: "415.555.0134",
} as const;

/** The canary used by the E2E privacy run (§15.4 layer 6). */
export const CANARY = {
  name: "Zq Canary Ghostname",
  phone: "+91 99999 12345",
  /** A memory that contains the name and the number, so redaction has work to do. */
  memory:
    "Zq Canary Ghostname and I at the hostel canteen, call +91 99999 12345 or zq.canary@example.com",
  label: "Zq Canary Passlabel",
} as const;

/** Memories with things redaction must remove (fictional). */
export const MEMORY_FIXTURES = [
  "Riya and I bunking the 9am lecture",
  "the Riya and I midnight Maggi runs",
  "RIYA's terrible playlist on the bus",
  "आरव के साथ बारिश में भीगना",
  "கார்த்திக் and the cricket bat",
  "Meera 🌸 and the hostel terrace",
  "سارا taught me chess",
  "call me on 98765 43210 lol",
  "my old number was +1 (415) 555-0134",
  "send it to riya.k@example.com",
  "our blog at www.example.com/old-days",
  "Kabir Anand and the 2012 farewell",
] as const;
