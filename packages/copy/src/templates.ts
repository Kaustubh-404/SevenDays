// Opener template deck (§14.7): fallback when the model is unavailable, refuses, or an opener is dropped by the
// validator; also used offline and in DRAFT_MODE=off. T1–T13 are the spec deck verbatim. T14–T18 are additions
// so every language has ≥ 5 templates (and ≥ 1 per tone). Every template must pass the opener validator
// (P-AI-b, test/templates.test.ts), so: 40–230 characters, no digits, no URL/handle, `{friend}` at most once,
// and pairwise similarity ≤ 0.8 within a language.
import type { DraftTone, Lang } from "@sd/contracts";

export interface Template {
  readonly id: string;
  readonly lang: Lang;
  readonly tone: DraftTone;
  readonly text: string;
}

export const TEMPLATES: readonly Template[] = [
  // §14.7 deck (verbatim)
  {
    id: "T1",
    lang: "en",
    tone: "warm",
    text: "Hey {friend}, you crossed my mind today and I realised it's been way too long. How are you doing?",
  },
  {
    id: "T2",
    lang: "en",
    tone: "funny",
    text: "Officially winning the award for worst at keeping in touch 😅 What's new with you?",
  },
  {
    id: "T3",
    lang: "en",
    tone: "nostalgic",
    text: "Was just thinking about the old days and smiled. What are you up to these days?",
  },
  {
    id: "T4",
    lang: "en",
    tone: "warm",
    text: "No reason, just wanted to say hi and see how life's been treating you.",
  },
  {
    id: "T5",
    lang: "en",
    tone: "funny",
    text: "Plot twist: I'm finally texting you. How have you been?",
  },
  {
    id: "T6",
    lang: "hinglish",
    tone: "warm",
    text: "Hey {friend}! Bahut time ho gaya, aaj tera khayal aaya. Kaisa hai sab?",
  },
  {
    id: "T7",
    lang: "hinglish",
    tone: "funny",
    text: "Haan haan pata hai, main hi gayab tha 😅 Bata, kya chal raha hai aajkal?",
  },
  {
    id: "T8",
    lang: "hinglish",
    tone: "nostalgic",
    text: "Aaj purane din yaad aa gaye aur socha tujhe message karoon. Kahan hai aajkal?",
  },
  {
    id: "T9",
    lang: "hinglish",
    tone: "warm",
    text: "Bas aise hi hi bolna tha. Life kaisi chal rahi hai?",
  },
  { id: "T10", lang: "hi", tone: "warm", text: "बहुत दिन हो गए बात किए, आज आपकी याद आई। कैसे हैं आप?" },
  {
    id: "T11",
    lang: "hi",
    tone: "funny",
    text: "मानता हूँ, मैं ही गायब था 😅 बताइए, आजकल क्या चल रहा है?",
  },
  {
    id: "T12",
    lang: "hi",
    tone: "nostalgic",
    text: "आज पुराने दिन याद आ गए और सोचा आपको मैसेज करूँ। सब ठीक है?",
  },
  {
    id: "T13",
    lang: "hi",
    tone: "warm",
    text: "बस यूँ ही हाल-चाल पूछने का मन हुआ। ज़िंदगी कैसी चल रही है?",
  },
  // Additions (≥ 5 per language)
  {
    id: "T14",
    lang: "en",
    tone: "nostalgic",
    text: "I was going through old memories today and you were in so many of them. How's everything with you?",
  },
  {
    id: "T15",
    lang: "hinglish",
    tone: "nostalgic",
    text: "Purani baatein yaad karke aaj bahut hasi aayi. Tu bata, life kaisi chal rahi hai aajkal?",
  },
  {
    id: "T16",
    lang: "hinglish",
    tone: "funny",
    text: "Breaking news: main finally message kar raha hoon 😅 Kaisa hai tu? Sab badhiya?",
  },
  {
    id: "T17",
    lang: "hi",
    tone: "nostalgic",
    text: "पुरानी बातें याद करके आज बहुत हँसी आई। आप सुनाइए, सब कैसा चल रहा है?",
  },
  {
    id: "T18",
    lang: "hi",
    tone: "funny",
    text: "बड़ी ख़बर: आख़िरकार मैंने मैसेज कर ही दिया 😅 कैसे हैं आप? सब बढ़िया?",
  },
];

/** Small deterministic PRNG (mulberry32) so template choice is reproducible from a seed. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled<T>(xs: readonly T[], rand: () => number): T[] {
  const out = [...xs];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = out[i] as T;
    out[i] = out[j] as T;
    out[j] = tmp;
  }
  return out;
}

/**
 * Up to `n` distinct templates in `lang`: those with the requested tone first, then the language's other
 * templates, each group in a seed-determined order. Returns fewer than `n` only if the language has fewer.
 */
export function templatesFor(lang: Lang, tone: DraftTone, n: number, seed: number): Template[] {
  const rand = seededRandom(seed);
  const inLang = TEMPLATES.filter((t) => t.lang === lang);
  const matching = shuffled(
    inLang.filter((t) => t.tone === tone),
    rand,
  );
  const others = shuffled(
    inLang.filter((t) => t.tone !== tone),
    rand,
  );
  return [...matching, ...others].slice(0, Math.max(0, Math.floor(n)));
}
