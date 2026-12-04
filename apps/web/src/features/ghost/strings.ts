// Feature-local microcopy for the ghost landing (/r/[token]) that isn't in the §17.12 deck (spec-decisions #33).
// Warm, no curse aesthetic, no pressure (§17.2.5). Same keys in en / hinglish / hi.
import type { FeatureStrings } from "@/lib/i18n";

const en = {
  lantern_label: "A candle, waiting to be lit",
  candle_lit_label: "A lit candle",
  settings: "Settings",
  calm_title: "Calm",
  calm_body: "Softer light, no motion.",
  lighting: "Lighting…",
  lit_line: "The candle is lit. They'll know it reached you, nothing more.",
  heart_done: "Thank you. They'll see their candle glow.",
  join_title: "Keep in touch",
  join_body: "You'll bond in The Haunt: friends-only, no public profile. You can leave any time.",
  join_start_tape: "Also start my own tape (pass on the kindness)",
  join_cta: "Join",
  join_done: "You're in. A candle is lit between you two.",
  join_pending: "You're in. Your candle lights up as soon as they open their Haunt.",
  join_open_tape: "Open my tape",
  join_open_haunt: "Open The Haunt",
  not_now_title: "That's completely okay.",
  not_now_body: "Nothing happens to anyone, and nobody is told. Have a gentle day.",
  unwanted_body: "We won't show you anything else from this link.",
  safety_link: "Safety and support",
  own_link: "This is your own candle link. It's meant for the person you remembered.",
  retry: "Try again",
  responded: "You answered: {choice}",
} as const;

type Key = keyof typeof en;

const hinglish: Record<Key, string> = {
  lantern_label: "Ek candle, jalne ka intezaar",
  candle_lit_label: "Ek jalti hui candle",
  settings: "Settings",
  calm_title: "Calm",
  calm_body: "Halki roshni, koi motion nahi.",
  lighting: "Jal raha hai…",
  lit_line: "Diya jal gaya. Unhe bas itna pata chalega ki tujh tak pahuncha.",
  heart_done: "Thank you. Unka diya chamak uthega.",
  join_title: "Touch mein reh",
  join_body:
    "The Haunt mein bond hoga: sirf dost, koi public profile nahi. Jab chahe nikal sakta hai.",
  join_start_tape: "Meri apni tape bhi shuru kar (pyaar aage badha)",
  join_cta: "Judo",
  join_done: "Tu aa gaya. Tum dono ke beech diya jal gaya.",
  join_pending: "Tu aa gaya. Jaise hi woh apna Haunt kholenge, diya jal jayega.",
  join_open_tape: "Meri tape khol",
  join_open_haunt: "The Haunt khol",
  not_now_title: "Bilkul theek hai.",
  not_now_body: "Kisi ko kuch nahi hoga, aur kisi ko bataya nahi jayega. Din achha jaye.",
  unwanted_body: "Is link se tujhe aur kuch nahi dikhayenge.",
  safety_link: "Safety aur support",
  own_link: "Yeh tera apna diya link hai. Yeh us dost ke liye hai jise tune yaad kiya.",
  retry: "Phir try kar",
  responded: "Tera jawab: {choice}",
};

const hi: Record<Key, string> = {
  lantern_label: "एक मोमबत्ती, जलने का इंतज़ार",
  candle_lit_label: "एक जलती हुई मोमबत्ती",
  settings: "सेटिंग्स",
  calm_title: "Calm",
  calm_body: "हल्की रोशनी, कोई हलचल नहीं।",
  lighting: "जल रहा है…",
  lit_line: "दीया जल गया। उन्हें बस इतना पता चलेगा कि आप तक पहुँचा।",
  heart_done: "शुक्रिया। उनका दीया चमक उठेगा।",
  join_title: "जुड़े रहो",
  join_body: "The Haunt में बॉन्ड होगा: सिर्फ़ दोस्त, कोई पब्लिक प्रोफ़ाइल नहीं। जब चाहो निकल सकते हो।",
  join_start_tape: "मेरी अपनी टेप भी शुरू करो (प्यार आगे बढ़ाओ)",
  join_cta: "जुड़ो",
  join_done: "आप आ गए। आप दोनों के बीच दीया जल गया।",
  join_pending: "आप आ गए। जैसे ही वो अपना Haunt खोलेंगे, दीया जल जाएगा।",
  join_open_tape: "मेरी टेप खोलो",
  join_open_haunt: "The Haunt खोलो",
  not_now_title: "बिल्कुल ठीक है।",
  not_now_body: "किसी को कुछ नहीं होगा, और किसी को बताया नहीं जाएगा। दिन अच्छा जाए।",
  unwanted_body: "इस लिंक से आपको और कुछ नहीं दिखाएँगे।",
  safety_link: "सुरक्षा और मदद",
  own_link: "यह आपका अपना दीया लिंक है। यह उस दोस्त के लिए है जिसे आपने याद किया।",
  retry: "फिर कोशिश करो",
  responded: "आपका जवाब: {choice}",
};

export const GHOST_STRINGS: FeatureStrings<Key> = { en, hinglish, hi };
