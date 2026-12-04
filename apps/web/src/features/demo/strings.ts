// /demo microcopy outside the §17.12 deck (spec-decisions #33). Deck lines (CP-DEMO-*, CP-TAPE-*, CP-CURSE-*,
// CP-AI-*, CP-PRIV-*, CP-GAME-*) come from @sd/copy via useT(); the tape, receipt and lift words are the curse flow's
// own (features/curse/strings.ts) so the demo says exactly what the real tape says. Tone: §17.11 — tease, never
// threaten; a ghost is someone you drifted from.
//
// The screener (ui-brief §6 /demo): one chapter list with timecodes 00:00–01:00, one "watch for" line per chapter,
// Back / Next keys, a pausable countdown after the cold open (WCAG 2.2.1), Start over behind a confirm.
import type { FeatureStrings } from "@/lib/i18n";

type K =
  | "ch_cold"
  | "ch_rules"
  | "ch_ghost"
  | "ch_drafts"
  | "ch_send"
  | "ch_game"
  | "ch_spread"
  | "ch_haunt"
  | "watch_cold"
  | "watch_rules"
  | "watch_ghost"
  | "watch_drafts"
  | "watch_send"
  | "watch_game"
  | "watch_spread"
  | "watch_haunt"
  | "watch_for"
  | "specs_title"
  | "spec_name"
  | "spec_ai"
  | "spec_count"
  | "sleeve_title"
  | "sleeve_credits"
  | "chapter_of"
  | "chapters"
  | "now_playing"
  | "done"
  | "not_yet"
  | "back"
  | "next"
  | "more"
  | "menu_title"
  | "start_over"
  | "restart_title"
  | "restart_body"
  | "restart_yes"
  | "restart_no"
  | "countdown"
  | "countdown_paused"
  | "pause"
  | "resume"
  | "screener"
  | "sound_label"
  | "calm_label"
  | "age_line"
  | "ghost_label"
  | "ghost_hint"
  | "memory_legend"
  | "memory_chip_2"
  | "memory_chip_3"
  | "memory_chip_4"
  | "memory_line"
  | "draft_btn"
  | "receipt_title"
  | "reinserted"
  | "payload_note"
  | "payload_not_sent"
  | "drafting"
  | "use_draft"
  | "to_name"
  | "share_title"
  | "share_note"
  | "share_messages"
  | "share_mail"
  | "share_copy"
  | "share_opening"
  | "not_yet_btn"
  | "kavya_plays"
  | "candle_amber"
  | "candle_green"
  | "game_title"
  | "your_three"
  | "your_fib"
  | "your_guess"
  | "pick_fib"
  | "pick_fib_keys"
  | "caught"
  | "missed"
  | "her_fib"
  | "true_stamp"
  | "kavya_caught"
  | "kavya_missed"
  | "my_1"
  | "my_2"
  | "my_3"
  | "tell_more_hint"
  | "spread_title"
  | "spread_note"
  | "your_candle"
  | "haunt_title"
  | "haunt_sub"
  | "needs_kavya"
  | "needs_sam"
  | "needs_arjun"
  | "needs_rohan"
  | "needs_meera"
  | "bonds_title"
  | "wall_title"
  | "with_handle"
  | "summon_title"
  | "now_showing"
  | "summon_open"
  | "vote_yes"
  | "vote_maybe"
  | "kavya_vote"
  | "no_votes"
  | "read_only"
  | "final_title"
  | "final_q"
  | "final_cta"
  | "final_stamp"
  | "behind_stamp";

export const demoStrings: FeatureStrings<K> = {
  en: {
    ch_cold: "Cold open",
    ch_rules: "The rules",
    ch_ghost: "Your ghost",
    ch_drafts: "The first line",
    ch_send: "Send it yourself",
    ch_game: "A game with Kavya",
    ch_spread: "The Spread",
    ch_haunt: "The Haunt",
    watch_cold: "Captions are on and sound stays off until you tap. Insert the tape, or skip it.",
    watch_rules:
      "Nothing bad happens. Promise. Accepting starts a demo tape that is never counted.",
    watch_ghost:
      "A ghost is someone you drifted from. Their name is written here and stays in this browser.",
    watch_drafts:
      "The receipt shows everything that left the browser: a blank where the name would be.",
    watch_send:
      "You send it yourself. The share sheet is pretend; then the lights go out and the curse lifts.",
    watch_game: "Kavya is a labelled demo bot. Pick her fib; she guesses yours.",
    watch_spread:
      "Real, anonymous counts. Your demo candle sits on its own reel and is never counted.",
    watch_haunt: "Candles dim when friends go quiet, and a game or a plan lights them again.",
    watch_for: "Watch for",
    specs_title: "Technical specifications",
    spec_name: "Your ghost's name: this browser only",
    spec_ai: "The AI sees: a blank, never the name",
    spec_count: "Demo tapes counted: never",
    sleeve_title: "In this screener",
    sleeve_credits: "Demo tapes are never counted. The bot always says DEMO GHOST · bot.",
    chapter_of: "Chapter {n} of 8",
    chapters: "Chapters",
    now_playing: "now playing",
    done: "done",
    not_yet: "not yet",
    back: "Back",
    next: "Next",
    more: "Screener menu",
    menu_title: "Screener menu",
    start_over: "Start over",
    restart_title: "Start the demo over?",
    restart_body:
      "This forgets the demo in this browser and plays the tape from the top. Nothing real is touched.",
    restart_yes: "Start over",
    restart_no: "Keep watching",
    countdown: "Next chapter in {n} s",
    countdown_paused: "Paused. Press Next when you're ready.",
    pause: "Pause",
    resume: "Resume",
    screener: "SCREENER COPY",
    sound_label: "Sound",
    calm_label: "Calm tape",
    age_line: "Accepting confirms you're 18 or older. Demo tapes are never counted.",
    ghost_label: "Their first name",
    ghost_hint: "Pre-filled for the demo. Change it if you like.",
    memory_legend: "A memory, if you like",
    memory_chip_2: "hostel terrace",
    memory_chip_3: "that road trip",
    memory_chip_4: "first job",
    memory_line: "{memory} with {name}",
    draft_btn: "Draft",
    receipt_title: "WHAT LEFT YOUR BROWSER",
    reinserted: "{name} is written back in on your device. The server only ever saw a blank.",
    payload_note: "We sent exactly this to write the drafts. The name you typed stayed here.",
    payload_not_sent: "Nothing was sent: these are offline drafts. This is what would have left.",
    drafting: "Writing three openers…",
    use_draft: "Use this one",
    to_name: "To {name}",
    share_title: "Share to…",
    share_note: "A pretend share sheet. Nothing is sent.",
    share_messages: "Messages",
    share_mail: "Mail",
    share_copy: "Copy",
    share_opening: "Opening Messages…",
    not_yet_btn: "Not yet",
    kavya_plays: "In this demo, Kavya plays your ghost.",
    candle_amber: "You reached out",
    candle_green: "They replied",
    game_title: "Since We Last Spoke",
    your_three: "Your three, pre-filled for the demo",
    your_fib: "your fib",
    your_guess: "your guess",
    pick_fib: "Which one is Kavya's fib?",
    pick_fib_keys: "Pick one, or press 1, 2 or 3.",
    caught: "You caught her fib.",
    missed: "That one's true. Kavya fooled you.",
    her_fib: "FIB",
    true_stamp: "TRUE",
    kavya_caught: "Kavya spotted your fib.",
    kavya_missed: "Kavya fell for your fib.",
    my_1: "I started a tiny balcony garden",
    my_2: "I finally learned to swim this summer",
    my_3: "I moved flats twice this year",
    tell_more_hint: "Opens a message draft to your friend.",
    spread_title: "Your candle, on the real Spread",
    spread_note:
      "Your candle starts on the demo reel, which is never counted. The big reel is real people.",
    your_candle: "your candle",
    haunt_title: "A peek at The Haunt",
    haunt_sub: "Read-only. Candles dim when friends go quiet, and a game relights them.",
    needs_kavya: "replied today",
    needs_sam: "Sunday call is rising",
    needs_arjun: "Your move in Coffin Drop",
    needs_rohan: "A small hello would do it",
    needs_meera: "Drifting. Play something?",
    bonds_title: "Candles",
    wall_title: "Memory Wall",
    with_handle: "with @{handle}",
    summon_title: "Summons",
    now_showing: "NOW SHOWING",
    summon_open: "Open · rises again in {n} days",
    vote_yes: "yes",
    vote_maybe: "maybe",
    kavya_vote: "Kavya: {vote}",
    no_votes: "no votes yet",
    read_only: "read-only",
    final_title: "End of screener",
    final_q: "That's it. Want the real thing?",
    final_cta: "Curse a real friend",
    final_stamp: "RENTED",
    behind_stamp: "OPENED",
  },
  hinglish: {
    ch_cold: "Cold open",
    ch_rules: "Rules",
    ch_ghost: "Tera ghost",
    ch_drafts: "Pehli line",
    ch_send: "Khud bhej",
    ch_game: "Kavya ke saath ek game",
    ch_spread: "The Spread",
    ch_haunt: "The Haunt",
    watch_cold: "Captions on hain, sound tap tak band. Tape daal, ya skip kar.",
    watch_rules:
      "Kuch bura nahi hota. Promise. Accept karne se ek demo tape shuru hoti hai jo kabhi count nahi hoti.",
    watch_ghost:
      "Ghost matlab woh dost jisse tu door ho gaya. Uska naam yahin likha jaata hai aur isi browser mein rehta hai.",
    watch_drafts: "Receipt dikhati hai browser se kya gaya: naam ki jagah bas ek khaali line.",
    watch_send: "Message tu khud bhejta hai. Share sheet nakli hai; phir batti gul, curse khatam.",
    watch_game: "Kavya ek labelled demo bot hai. Uska jhooth pakad; woh tera pakdegi.",
    watch_spread:
      "Asli, anonymous ginti. Tera demo candle alag reel pe hai aur kabhi count nahi hota.",
    watch_haunt:
      "Dost chup ho jaayein toh candles dheemi padti hain, ek game ya plan se phir jal uthti hain.",
    watch_for: "Dhyaan de",
    specs_title: "Technical specifications",
    spec_name: "Tumhare ghost ka naam: sirf is browser mein",
    spec_ai: "AI ko dikhta hai: ek khaali jagah, naam kabhi nahi",
    spec_count: "Demo tapes ki ginti: kabhi nahi",
    sleeve_title: "Is screener mein",
    sleeve_credits: "Demo tapes kabhi count nahi hoti. Bot hamesha DEMO GHOST · bot likhta hai.",
    chapter_of: "Chapter {n} / 8",
    chapters: "Chapters",
    now_playing: "abhi chal raha",
    done: "ho gaya",
    not_yet: "abhi nahi",
    back: "Peeche",
    next: "Aage",
    more: "Screener menu",
    menu_title: "Screener menu",
    start_over: "Phir se shuru",
    restart_title: "Demo phir se shuru karein?",
    restart_body:
      "Is browser se demo bhool jaayega aur tape shuru se chalegi. Asli kuch nahi chhuta.",
    restart_yes: "Phir se shuru",
    restart_no: "Dekhta reh",
    countdown: "Agla chapter {n} s mein",
    countdown_paused: "Ruka hua. Taiyaar ho toh Aage daba.",
    pause: "Roko",
    resume: "Chalao",
    screener: "SCREENER COPY",
    sound_label: "Sound",
    calm_label: "Calm tape",
    age_line: "Accept karne ka matlab tu 18+ hai. Demo tapes kabhi count nahi hoti.",
    ghost_label: "Uska pehla naam",
    ghost_hint: "Demo ke liye pehle se bhara hai. Chahe toh badal de.",
    memory_legend: "Koi yaad, agar chahe",
    memory_chip_2: "hostel ki chhat",
    memory_chip_3: "woh road trip",
    memory_chip_4: "pehli naukri",
    memory_line: "{name} ke saath {memory}",
    draft_btn: "Draft",
    receipt_title: "BROWSER SE KYA GAYA",
    reinserted: "{name} tere device pe hi wapas likha gaya. Server ne bas ek khaali line dekhi.",
    payload_note: "Drafts ke liye bas itna gaya. Jo naam tune likha, woh yahin raha.",
    payload_not_sent: "Kuch nahi gaya: yeh offline drafts hain. Jaata toh bas itna jaata.",
    drafting: "Teen openers likh rahe hain…",
    use_draft: "Yeh wala",
    to_name: "{name} ko",
    share_title: "Kahan share karein…",
    share_note: "Nakli share sheet. Kuch nahi bheja jaata.",
    share_messages: "Messages",
    share_mail: "Mail",
    share_copy: "Copy",
    share_opening: "Messages khul raha hai…",
    not_yet_btn: "Abhi nahi",
    kavya_plays: "Is demo mein Kavya tera ghost hai.",
    candle_amber: "Tune message kiya",
    candle_green: "Reply aaya",
    game_title: "Since We Last Spoke",
    your_three: "Teri teen baatein, demo ke liye pehle se bhari",
    your_fib: "tera jhooth",
    your_guess: "tera guess",
    pick_fib: "Kavya ka jhooth kaunsa hai?",
    pick_fib_keys: "Ek chun, ya 1, 2, 3 daba.",
    caught: "Pakad liya uska jhooth.",
    missed: "Yeh toh sach hai. Kavya ne chakma de diya.",
    her_fib: "JHOOTH",
    true_stamp: "SACH",
    kavya_caught: "Kavya ne tera jhooth pakad liya.",
    kavya_missed: "Kavya tere jhooth mein phas gayi.",
    my_1: "Maine balcony mein chhota sa garden shuru kiya",
    my_2: "Is summer maine aakhir swimming seekh li",
    my_3: "Is saal do baar flat badla",
    tell_more_hint: "Dost ke liye message draft khulega.",
    spread_title: "Tera candle, asli Spread pe",
    spread_note:
      "Tera candle demo reel pe shuru hota hai, jo kabhi count nahi hoti. Badi reel asli log hain.",
    your_candle: "tera candle",
    haunt_title: "The Haunt ki ek jhalak",
    haunt_sub:
      "Sirf dekhne ke liye. Dost chup ho jaayein toh candles dheemi padti hain, ek game se phir jal jaati hain.",
    needs_kavya: "aaj reply aaya",
    needs_sam: "Sunday call phir uth raha hai",
    needs_arjun: "Coffin Drop mein teri baari",
    needs_rohan: "Ek chhota sa hello kaafi hai",
    needs_meera: "Door ja rahi hai. Kuch khelein?",
    bonds_title: "Candles",
    wall_title: "Memory Wall",
    with_handle: "@{handle} ke saath",
    summon_title: "Summons",
    now_showing: "NOW SHOWING",
    summon_open: "Open · {n} din mein phir uthega",
    vote_yes: "haan",
    vote_maybe: "shayad",
    kavya_vote: "Kavya: {vote}",
    no_votes: "abhi koi vote nahi",
    read_only: "sirf dekhne ke liye",
    final_title: "Screener khatam",
    final_q: "Bas itna hi. Asli wala chahiye?",
    final_cta: "Kisi asli dost ko curse kar",
    final_stamp: "RENTED",
    behind_stamp: "KHULA",
  },
  hi: {
    ch_cold: "शुरुआत",
    ch_rules: "नियम",
    ch_ghost: "आपका घोस्ट",
    ch_drafts: "पहली लाइन",
    ch_send: "ख़ुद भेजें",
    ch_game: "काव्या के साथ एक खेल",
    ch_spread: "द स्प्रेड",
    ch_haunt: "द हॉन्ट",
    watch_cold: "कैप्शन चालू हैं, आवाज़ टैप तक बंद। टेप डालें, या छोड़ें।",
    watch_rules: "कुछ बुरा नहीं होता। वादा। स्वीकार करने से एक डेमो टेप शुरू होता है जो कभी गिना नहीं जाता।",
    watch_ghost:
      "घोस्ट यानी वह दोस्त जिससे आप दूर हो गए। उनका नाम यहीं लिखा जाता है और इसी ब्राउज़र में रहता है।",
    watch_drafts: "रसीद दिखाती है कि ब्राउज़र से क्या गया: नाम की जगह बस एक ख़ाली लाइन।",
    watch_send: "मैसेज आप ख़ुद भेजते हैं। शेयर शीट नकली है; फिर बत्ती गुल, कर्स ख़त्म।",
    watch_game: "काव्या एक लेबल वाला डेमो बॉट है। उसका झूठ पकड़ें; वह आपका पकड़ेगी।",
    watch_spread: "असली, गुमनाम गिनती। आपकी डेमो मोमबत्ती अलग रील पर है और कभी गिनी नहीं जाती।",
    watch_haunt: "दोस्त चुप हों तो मोमबत्तियाँ धीमी पड़ती हैं, एक खेल या प्लान से फिर जल उठती हैं।",
    watch_for: "इस पर ध्यान दें",
    specs_title: "तकनीकी जानकारी",
    spec_name: "तुम्हारे घोस्ट का नाम: सिर्फ़ इस ब्राउज़र में",
    spec_ai: "AI को दिखता है: एक खाली जगह, नाम कभी नहीं",
    spec_count: "डेमो टेप की गिनती: कभी नहीं",
    sleeve_title: "इस स्क्रीनर में",
    sleeve_credits: "डेमो टेप कभी गिने नहीं जाते। बॉट हमेशा DEMO GHOST · bot लिखता है।",
    chapter_of: "अध्याय {n} / 8",
    chapters: "अध्याय",
    now_playing: "अभी चल रहा",
    done: "हो गया",
    not_yet: "अभी नहीं",
    back: "पीछे",
    next: "आगे",
    more: "स्क्रीनर मेनू",
    menu_title: "स्क्रीनर मेनू",
    start_over: "फिर से शुरू",
    restart_title: "डेमो फिर से शुरू करें?",
    restart_body: "इस ब्राउज़र से डेमो भूल जाएगा और टेप शुरू से चलेगा। असली कुछ नहीं छुआ जाता।",
    restart_yes: "फिर से शुरू",
    restart_no: "देखते रहें",
    countdown: "अगला अध्याय {n} सेकंड में",
    countdown_paused: "रुका हुआ। तैयार हों तो आगे दबाएँ।",
    pause: "रोकें",
    resume: "चलाएँ",
    screener: "SCREENER COPY",
    sound_label: "आवाज़",
    calm_label: "शांत टेप",
    age_line: "स्वीकार करने का मतलब है कि आप 18+ हैं। डेमो टेप कभी गिने नहीं जाते।",
    ghost_label: "उनका पहला नाम",
    ghost_hint: "डेमो के लिए पहले से भरा है। चाहें तो बदल दें।",
    memory_legend: "कोई याद, अगर चाहें",
    memory_chip_2: "हॉस्टल की छत",
    memory_chip_3: "वह रोड ट्रिप",
    memory_chip_4: "पहली नौकरी",
    memory_line: "{name} के साथ {memory}",
    draft_btn: "ड्राफ़्ट",
    receipt_title: "ब्राउज़र से क्या गया",
    reinserted: "{name} आपके डिवाइस पर ही वापस लिखा गया। सर्वर ने बस एक ख़ाली लाइन देखी।",
    payload_note: "ड्राफ़्ट के लिए बस इतना गया। आपका लिखा नाम यहीं रहा।",
    payload_not_sent: "कुछ नहीं भेजा गया: ये ऑफ़लाइन ड्राफ़्ट हैं। जाता तो बस इतना जाता।",
    drafting: "तीन शुरुआतें लिखी जा रही हैं…",
    use_draft: "यही वाला",
    to_name: "{name} को",
    share_title: "कहाँ शेयर करें…",
    share_note: "नकली शेयर शीट। कुछ नहीं भेजा जाता।",
    share_messages: "मैसेज",
    share_mail: "मेल",
    share_copy: "कॉपी",
    share_opening: "मैसेज खुल रहा है…",
    not_yet_btn: "अभी नहीं",
    kavya_plays: "इस डेमो में काव्या आपका घोस्ट है।",
    candle_amber: "आपने मैसेज किया",
    candle_green: "जवाब आया",
    game_title: "Since We Last Spoke",
    your_three: "आपकी तीन बातें, डेमो के लिए पहले से भरी",
    your_fib: "आपका झूठ",
    your_guess: "आपका अंदाज़ा",
    pick_fib: "काव्या का झूठ कौन-सा है?",
    pick_fib_keys: "एक चुनें, या 1, 2, 3 दबाएँ।",
    caught: "आपने उसका झूठ पकड़ लिया।",
    missed: "यह तो सच है। काव्या ने चकमा दे दिया।",
    her_fib: "झूठ",
    true_stamp: "सच",
    kavya_caught: "काव्या ने आपका झूठ पकड़ लिया।",
    kavya_missed: "काव्या आपके झूठ में फँस गई।",
    my_1: "मैंने बालकनी में छोटा-सा बगीचा शुरू किया",
    my_2: "इस गर्मी मैंने आख़िरकार तैरना सीख लिया",
    my_3: "इस साल दो बार फ़्लैट बदला",
    tell_more_hint: "दोस्त के लिए मैसेज ड्राफ़्ट खुलेगा।",
    spread_title: "आपकी मोमबत्ती, असली स्प्रेड पर",
    spread_note: "आपकी मोमबत्ती डेमो रील पर शुरू होती है, जो कभी गिनी नहीं जाती। बड़ी रील असली लोग हैं।",
    your_candle: "आपकी मोमबत्ती",
    haunt_title: "द हॉन्ट की एक झलक",
    haunt_sub: "सिर्फ़ देखने के लिए। दोस्त चुप हों तो मोमबत्तियाँ धीमी पड़ती हैं, एक खेल से फिर जल उठती हैं।",
    needs_kavya: "आज जवाब आया",
    needs_sam: "संडे कॉल फिर उठ रहा है",
    needs_arjun: "कॉफ़िन ड्रॉप में आपकी बारी",
    needs_rohan: "एक छोटा-सा हैलो काफ़ी है",
    needs_meera: "दूर जा रही है। कुछ खेलें?",
    bonds_title: "मोमबत्तियाँ",
    wall_title: "मेमोरी वॉल",
    with_handle: "@{handle} के साथ",
    summon_title: "समन",
    now_showing: "अब दिखा रहे हैं",
    summon_open: "खुला · {n} दिन में फिर उठेगा",
    vote_yes: "हाँ",
    vote_maybe: "शायद",
    kavya_vote: "काव्या: {vote}",
    no_votes: "अभी कोई वोट नहीं",
    read_only: "सिर्फ़ देखने के लिए",
    final_title: "स्क्रीनर ख़त्म",
    final_q: "बस इतना ही। असली वाला चाहिए?",
    final_cta: "किसी असली दोस्त को कर्स करें",
    final_stamp: "RENTED",
    behind_stamp: "खुला",
  },
};
