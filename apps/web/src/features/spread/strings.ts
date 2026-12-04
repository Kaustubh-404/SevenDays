// The Spread microcopy outside the §17.12 deck (spec-decisions #33). The §17.12 lines (CP-SPREAD-*, CP-STAT-*)
// come from @sd/copy via useT().
import type { FeatureStrings } from "@/lib/i18n";

type K =
  | "start_tape"
  | "retry"
  | "error_title"
  | "error_body"
  | "canvas_summary"
  | "canvas_summary_empty"
  | "find_none"
  | "find_card"
  | "find_card_none"
  | "close"
  | "card_generation"
  | "card_seed"
  | "card_when"
  | "card_descendants"
  | "card_ghost_born"
  | "card_demo"
  | "status_pending"
  | "status_reached"
  | "status_replied_self"
  | "status_replied_verified"
  | "status_lapsed"
  | "status_broken"
  | "list_counters"
  | "col_counter"
  | "col_value"
  | "col_generation"
  | "col_state"
  | "col_when"
  | "col_branch"
  | "branch_ghost"
  | "branch_pass"
  | "no_candles"
  | "heatmap_title"
  | "heatmap_summary"
  | "heatmap_empty"
  | "heat_days"
  | "now"
  | "rewinding"
  | "rewind_stop"
  | "tv_exit"
  | "tv_qr"
  | "zoom_in"
  | "zoom_out"
  | "show_all"
  | "legend_title"
  | "legend_pending"
  | "legend_flame"
  | "legend_glow"
  | "legend_tick"
  | "legend_ember"
  | "legend_ghost_edge"
  | "legend_demo"
  | "keys_hint"
  | "live"
  | "connecting"
  | "close_list"
  | "cities_title"
  | "cities_hint"
  | "cities_caption"
  | "cities_none"
  | "city_band"
  | "col_city"
  | "col_players"
  | "screener"
  | "hands"
  | "hands_sr"
  | "your_candle"
  | "rewind_hint"
  | "rewind_step"
  | "reel_label"
  | "demo_reel_label"
  | "list_back";

export const spreadStrings: FeatureStrings<K> = {
  en: {
    start_tape: "Start a tape",
    retry: "Try again",
    error_title: "The Spread jammed",
    error_body: "We couldn't load the map just now. Nothing is lost.",
    canvas_summary:
      "The Spread: {cursed} tapes in {chains} chains. {reached} people reached out. The deepest chain is {depth} generations. The demo reel is drawn apart and never counted. Use List view for a table.",
    canvas_summary_empty:
      "The Spread: no real tapes yet. Only the demo reel is shown, and it is never counted.",
    find_none: "Your candle isn't on the Spread yet.",
    find_card: "Your tape travelled {n} generations and reached {m} people.",
    find_card_none: "This is your candle. Your tape hasn't reached anyone yet.",
    close: "Close",
    card_generation: "Generation {d}",
    card_seed: "A seed tape",
    card_when: "Cursed {when}",
    card_descendants: "{n} people after this one",
    card_ghost_born: "Ghost-born branch",
    card_demo: "Demo reel: not counted",
    status_pending: "Still cursed",
    status_reached: "Reached out",
    status_replied_self: "Replied (self-reported)",
    status_replied_verified: "Replied (verified)",
    status_lapsed: "Forgiven after 7 days",
    status_broken: "Chain broken",
    list_counters: "Counters",
    col_counter: "Counter",
    col_value: "Value",
    col_generation: "Generation",
    col_state: "State",
    col_when: "When",
    col_branch: "Branch",
    branch_ghost: "ghost-born",
    branch_pass: "passed",
    no_candles: "No candles yet.",
    heatmap_title: "Reach-outs by hour",
    heatmap_summary: "Busiest: {day} around {hour}:00 ({n} reach-outs). Times are in your time zone.",
    heatmap_empty: "No reach-outs yet.",
    heat_days: "Mon,Tue,Wed,Thu,Fri,Sat,Sun",
    now: "NOW",
    rewinding: "Replaying the spread",
    rewind_stop: "Stop",
    tv_exit: "Exit TV mode",
    tv_qr: "Try the 60-second demo",
    zoom_in: "Zoom in",
    zoom_out: "Zoom out",
    show_all: "Show everything",
    legend_title: "What the dots mean",
    legend_pending: "still cursed",
    legend_flame: "reached out",
    legend_glow: "they replied",
    legend_tick: "candle link opened",
    legend_ember: "forgiven",
    legend_ghost_edge: "ghost-born branch",
    legend_demo: "demo reel, never counted",
    keys_hint: "Drag or use the arrow keys to move, + and − to zoom, 0 to see everything.",
    live: "live",
    connecting: "connecting",
    close_list: "Back to the map",
    cities_title: "Cities ({n})",
    cities_hint:
      "Only cities where 3 or more people switched their city on. Never linked to any candle.",
    cities_caption: "Cities: only where 3 or more people switched their city on. Never linked to any candle.",
    cities_none: "No city has 3 people yet.",
    city_band: "{n} or more people",
    col_city: "City",
    col_players: "People",
    screener: "SCREENER COPY",
    hands: "{n} hands",
    hands_sr: "The deepest chain: passed through {n} hands.",
    your_candle: "your candle",
    rewind_hint: "Hold to rewind, let go to replay. A tap rewinds all the way.",
    rewind_step: "step {n} of {of}",
    reel_label: "The reel: every real tape",
    demo_reel_label: "The demo reel, never counted",
    list_back: "Show the reel",
  },
  hinglish: {
    start_tape: "Tape shuru kar",
    retry: "Phir try kar",
    error_title: "Spread atak gaya",
    error_body: "Abhi map load nahi hua. Kuch khoya nahi hai.",
    canvas_summary:
      "The Spread: {chains} chains mein {cursed} tapes. {reached} logon ne message kiya. Sabse lambi chain {depth} generations ki hai. Demo reel alag dikhti hai aur kabhi count nahi hoti. Table ke liye List view dekh.",
    canvas_summary_empty:
      "The Spread: abhi koi asli tape nahi. Sirf demo reel dikh rahi hai, jo count nahi hoti.",
    find_none: "Tera diya abhi Spread pe nahi hai.",
    find_card: "Teri tape {n} generations tak gayi aur {m} logon tak pahunchi.",
    find_card_none: "Yeh tera diya hai. Teri tape abhi kisi tak nahi pahunchi.",
    close: "Band kar",
    card_generation: "Generation {d}",
    card_seed: "Ek seed tape",
    card_when: "Curse laga {when}",
    card_descendants: "Iske baad {n} log",
    card_ghost_born: "Ghost se shuru hui branch",
    card_demo: "Demo reel: count nahi hoti",
    status_pending: "Abhi bhi cursed",
    status_reached: "Message kar diya",
    status_replied_self: "Reply aaya (khud bataya)",
    status_replied_verified: "Reply aaya (verified)",
    status_lapsed: "7 din baad maaf",
    status_broken: "Chain tooti",
    list_counters: "Counters",
    col_counter: "Counter",
    col_value: "Number",
    col_generation: "Generation",
    col_state: "Haal",
    col_when: "Kab",
    col_branch: "Branch",
    branch_ghost: "ghost se",
    branch_pass: "pass se",
    no_candles: "Abhi koi diya nahi.",
    heatmap_title: "Kis ghante kitne messages",
    heatmap_summary: "Sabse zyada: {day} ko {hour}:00 ke aas-paas ({n}). Time tere time zone mein hai.",
    heatmap_empty: "Abhi koi message nahi.",
    heat_days: "Som,Mangal,Budh,Guru,Shukra,Shani,Ravi",
    now: "NOW",
    rewinding: "Spread replay ho raha hai",
    rewind_stop: "Ruk",
    tv_exit: "TV mode band kar",
    tv_qr: "60 second ka demo dekh",
    zoom_in: "Zoom in",
    zoom_out: "Zoom out",
    show_all: "Sab dikha",
    legend_title: "Dots ka matlab",
    legend_pending: "abhi bhi cursed",
    legend_flame: "message kar diya",
    legend_glow: "reply aaya",
    legend_tick: "candle link khula",
    legend_ember: "maaf ho gaya",
    legend_ghost_edge: "ghost se shuru hui branch",
    legend_demo: "demo reel, kabhi count nahi",
    keys_hint: "Drag kar ya arrow keys se ghuma, + aur − se zoom, 0 se sab dikh jayega.",
    live: "live",
    connecting: "jud raha hai",
    close_list: "Map pe wapas",
    cities_title: "Shehar ({n})",
    cities_hint:
      "Sirf woh shehar jahan 3 ya zyada logon ne apna shehar on kiya. Kisi diye se kabhi nahi juda.",
    cities_caption: "Shehar: sirf jahan 3 ya zyada logon ne apna shehar on kiya. Kisi diye se kabhi nahi juda.",
    cities_none: "Abhi kisi shehar mein 3 log nahi.",
    city_band: "{n} ya zyada log",
    col_city: "Shehar",
    col_players: "Log",
    screener: "SCREENER COPY",
    hands: "{n} haath",
    hands_sr: "Sabse lambi chain: {n} haathon se guzri.",
    your_candle: "tera diya",
    rewind_hint: "Rewind ke liye daba ke rakh, chhod de toh replay. Ek tap se poora rewind.",
    rewind_step: "{of} mein se step {n}",
    reel_label: "Reel: har asli tape",
    demo_reel_label: "Demo reel, kabhi count nahi hoti",
    list_back: "Reel dikha",
  },
  hi: {
    start_tape: "टेप शुरू करें",
    retry: "फिर कोशिश करें",
    error_title: "स्प्रेड अटक गया",
    error_body: "अभी नक्शा लोड नहीं हुआ। कुछ खोया नहीं है।",
    canvas_summary:
      "द स्प्रेड: {chains} चेन में {cursed} टेप। {reached} लोगों ने मैसेज किया। सबसे लंबी चेन {depth} पीढ़ियों की है। डेमो रील अलग दिखती है और कभी गिनी नहीं जाती। टेबल के लिए लिस्ट व्यू देखें।",
    canvas_summary_empty: "द स्प्रेड: अभी कोई असली टेप नहीं। सिर्फ़ डेमो रील दिख रही है, जो गिनी नहीं जाती।",
    find_none: "आपका दीया अभी स्प्रेड पर नहीं है।",
    find_card: "आपकी टेप {n} पीढ़ियों तक गई और {m} लोगों तक पहुँची।",
    find_card_none: "यह आपका दीया है। आपकी टेप अभी किसी तक नहीं पहुँची।",
    close: "बंद करें",
    card_generation: "पीढ़ी {d}",
    card_seed: "एक बीज टेप",
    card_when: "कर्स लगा {when}",
    card_descendants: "इसके बाद {n} लोग",
    card_ghost_born: "घोस्ट से शुरू हुई शाखा",
    card_demo: "डेमो रील: गिनी नहीं जाती",
    status_pending: "अभी भी कर्स्ड",
    status_reached: "मैसेज कर दिया",
    status_replied_self: "जवाब आया (ख़ुद बताया)",
    status_replied_verified: "जवाब आया (पक्का)",
    status_lapsed: "7 दिन बाद माफ़",
    status_broken: "चेन टूटी",
    list_counters: "गिनती",
    col_counter: "गिनती",
    col_value: "संख्या",
    col_generation: "पीढ़ी",
    col_state: "हाल",
    col_when: "कब",
    col_branch: "शाखा",
    branch_ghost: "घोस्ट से",
    branch_pass: "पास से",
    no_candles: "अभी कोई दीया नहीं।",
    heatmap_title: "किस घंटे कितने मैसेज",
    heatmap_summary: "सबसे ज़्यादा: {day} को {hour}:00 के आसपास ({n})। समय आपके टाइम ज़ोन में है।",
    heatmap_empty: "अभी कोई मैसेज नहीं।",
    heat_days: "सोम,मंगल,बुध,गुरु,शुक्र,शनि,रवि",
    now: "NOW",
    rewinding: "स्प्रेड दोबारा चल रहा है",
    rewind_stop: "रोकें",
    tv_exit: "टीवी मोड बंद करें",
    tv_qr: "60 सेकंड का डेमो देखें",
    zoom_in: "ज़ूम इन",
    zoom_out: "ज़ूम आउट",
    show_all: "सब दिखाएँ",
    legend_title: "बिंदुओं का मतलब",
    legend_pending: "अभी भी कर्स्ड",
    legend_flame: "मैसेज कर दिया",
    legend_glow: "जवाब आया",
    legend_tick: "कैंडल लिंक खुला",
    legend_ember: "माफ़ हो गया",
    legend_ghost_edge: "घोस्ट से शुरू हुई शाखा",
    legend_demo: "डेमो रील, कभी गिनी नहीं जाती",
    keys_hint: "खींचें या ऐरो कीज़ से घुमाएँ, + और − से ज़ूम, 0 से सब दिखेगा।",
    live: "लाइव",
    connecting: "जुड़ रहा है",
    close_list: "नक्शे पर वापस",
    cities_title: "शहर ({n})",
    cities_hint: "सिर्फ़ वे शहर जहाँ 3 या ज़्यादा लोगों ने अपना शहर चालू किया। किसी दीये से कभी नहीं जुड़ा।",
    cities_caption: "शहर: सिर्फ़ जहाँ 3 या ज़्यादा लोगों ने अपना शहर चालू किया। किसी दीये से कभी नहीं जुड़ा।",
    cities_none: "अभी किसी शहर में 3 लोग नहीं।",
    city_band: "{n} या ज़्यादा लोग",
    col_city: "शहर",
    col_players: "लोग",
    screener: "स्क्रीनर कॉपी",
    hands: "{n} हाथ",
    hands_sr: "सबसे लंबी चेन: {n} हाथों से गुज़री।",
    your_candle: "आपका दीया",
    rewind_hint: "रिवाइंड के लिए दबाए रखें, छोड़ें तो रीप्ले। एक टैप से पूरा रिवाइंड।",
    rewind_step: "{of} में से चरण {n}",
    reel_label: "रील: हर असली टेप",
    demo_reel_label: "डेमो रील, कभी गिनी नहीं जाती",
    list_back: "रील दिखाएँ",
  },
};
