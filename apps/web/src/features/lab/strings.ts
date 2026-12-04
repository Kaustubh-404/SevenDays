// /lab (Curse Lab, §17.2.21) microcopy (spec-decisions #33).
import type { FeatureStrings } from "@/lib/i18n";

type K =
  | "title"
  | "intro"
  | "seeds"
  | "seeds_help"
  | "open_rate"
  | "open_help"
  | "pass_rate"
  | "pass_help"
  | "dist_title"
  | "dist_help"
  | "dist_1"
  | "dist_2"
  | "dist_3"
  | "hours"
  | "hours_help"
  | "run"
  | "running"
  | "cancel"
  | "summary"
  | "range"
  | "reach_outs"
  | "r_value"
  | "extinct"
  | "chart_title"
  | "chart_desc"
  | "axis_hours"
  | "axis_people"
  | "legend_band"
  | "legend_median"
  | "table_caption"
  | "col_hour"
  | "tree_title"
  | "tree_desc"
  | "tree_replay"
  | "notes"
  | "error"
  | "main_thread"
  | "assumptions";

export const labStrings: FeatureStrings<K> = {
  en: {
    title: "Curse Lab",
    intro:
      "What if everyone passed to three? Play with the chain the way the team does. Same rules as the real tape, 2,000 simulated runs.",
    seeds: "Seed tapes",
    seeds_help: "One-to-one links we send at hour 0.",
    open_rate: "Open rate",
    open_help: "How many people who get a link open it and accept.",
    pass_rate: "Pass rate",
    pass_help: "How many people pass the tape on at all.",
    dist_title: "Passes per passer",
    dist_help:
      "Of the people who pass it on, how many pass to 1, 2 or 3 friends. Passes 2 and 3 only unlock after the lift.",
    dist_1: "1 pass",
    dist_2: "2 passes",
    dist_3: "3 passes",
    hours: "Hours",
    hours_help: "How far ahead to look.",
    run: "Simulate 2,000 chains",
    running: "Simulating 2,000 chains…",
    cancel: "Cancel",
    summary: "With {seeds} seeds, half the runs reach ≥ {n} people in {h} hours.",
    range: "Most runs (80%) land between {p10} and {p90} people.",
    reach_outs: "Half the runs see ≥ {n} people text someone they miss.",
    r_value: "Each tape leads to {r} more on average ({kind}).",
    extinct: "{pct}% of runs have stopped spreading by hour {h}.",
    chart_title: "People cursed over time",
    chart_desc:
      "Percentile band over {runs} runs. At {h} hours: 10th percentile {p10}, median {p50}, 90th percentile {p90}.",
    axis_hours: "hours",
    axis_people: "people cursed",
    legend_band: "middle 80% of runs",
    legend_median: "median run",
    table_caption: "People cursed by hour (10th percentile, median, 90th percentile)",
    col_hour: "Hour",
    tree_title: "One typical run",
    tree_desc:
      "The run closest to the median: {n} people. Each dot is a tape, rings are generations.",
    tree_replay: "Replay",
    notes: "Notes from the simulator",
    error: "The simulator jammed. Try other numbers.",
    main_thread: "Running here (this browser has no workers), so the page may pause for a moment.",
    assumptions: "Assumptions: lift rate 40%, links claimed after a median of 6 hours, links wear out after 7 days. A toy, not a forecast.",
  },
  hinglish: {
    title: "Curse Lab",
    intro:
      "Agar sab teen ko bhejein toh? Chain ke saath waise hi khel jaise team khelti hai. Asli tape wale rules, 2,000 nakli runs.",
    seeds: "Seed tapes",
    seeds_help: "Ek-ek karke bheje gaye links, ghante 0 pe.",
    open_rate: "Open rate",
    open_help: "Link milne wale kitne log use khol ke accept karte hain.",
    pass_rate: "Pass rate",
    pass_help: "Kitne log tape aage bhejte hain.",
    dist_title: "Har bhejne wale ke passes",
    dist_help:
      "Jo aage bhejte hain, unme se kitne 1, 2 ya 3 doston ko bhejte hain. Pass 2 aur 3 lift ke baad hi khulte hain.",
    dist_1: "1 pass",
    dist_2: "2 pass",
    dist_3: "3 pass",
    hours: "Ghante",
    hours_help: "Kitna aage tak dekhna hai.",
    run: "2,000 chains simulate kar",
    running: "2,000 chains simulate ho rahi hain…",
    cancel: "Rok",
    summary: "{seeds} seeds ke saath, aadhe runs {h} ghante mein ≥ {n} logon tak pahunchte hain.",
    range: "Zyaadatar runs (80%) {p10} se {p90} logon ke beech rehte hain.",
    reach_outs: "Aadhe runs mein ≥ {n} log kisi purane dost ko text karte hain.",
    r_value: "Har tape se average {r} aur tapes nikalti hain ({kind}).",
    extinct: "Ghante {h} tak {pct}% runs ka phailna ruk jaata hai.",
    chart_title: "Waqt ke saath cursed log",
    chart_desc:
      "{runs} runs ka percentile band. {h} ghante pe: 10th percentile {p10}, median {p50}, 90th percentile {p90}.",
    axis_hours: "ghante",
    axis_people: "cursed log",
    legend_band: "beech ke 80% runs",
    legend_median: "median run",
    table_caption: "Ghante ke hisaab se cursed log (10th percentile, median, 90th percentile)",
    col_hour: "Ghanta",
    tree_title: "Ek typical run",
    tree_desc:
      "Median ke sabse paas wala run: {n} log. Har dot ek tape hai, rings generations hain.",
    tree_replay: "Phir se chala",
    notes: "Simulator ke notes",
    error: "Simulator atak gaya. Doosre numbers try kar.",
    main_thread:
      "Yahin chal raha hai (is browser mein workers nahi), toh page thodi der ruk sakta hai.",
    assumptions: "Maan ke chal rahe hain: lift rate 40%, links median 6 ghante mein claim, links 7 din mein ghis jaate hain. Khilona hai, forecast nahi.",
  },
  hi: {
    title: "कर्स लैब",
    intro: "अगर सब तीन को भेजें तो? चेन के साथ वैसे ही खेलें जैसे टीम खेलती है। असली टेप वाले नियम, 2,000 नकली रन।",
    seeds: "बीज टेप",
    seeds_help: "एक-एक करके भेजे गए लिंक, घंटे 0 पर।",
    open_rate: "खोलने की दर",
    open_help: "लिंक पाने वाले कितने लोग उसे खोलकर स्वीकार करते हैं।",
    pass_rate: "आगे भेजने की दर",
    pass_help: "कितने लोग टेप आगे भेजते हैं।",
    dist_title: "हर भेजने वाले के पास",
    dist_help: "जो आगे भेजते हैं, उनमें से कितने 1, 2 या 3 दोस्तों को भेजते हैं। पास 2 और 3 लिफ़्ट के बाद ही खुलते हैं।",
    dist_1: "1 पास",
    dist_2: "2 पास",
    dist_3: "3 पास",
    hours: "घंटे",
    hours_help: "कितना आगे तक देखना है।",
    run: "2,000 चेन सिम्युलेट करें",
    running: "2,000 चेन सिम्युलेट हो रही हैं…",
    cancel: "रोकें",
    summary: "{seeds} बीजों के साथ, आधे रन {h} घंटों में ≥ {n} लोगों तक पहुँचते हैं।",
    range: "ज़्यादातर रन (80%) {p10} से {p90} लोगों के बीच रहते हैं।",
    reach_outs: "आधे रनों में ≥ {n} लोग किसी पुराने दोस्त को मैसेज करते हैं।",
    r_value: "हर टेप से औसतन {r} और टेप निकलती हैं ({kind})।",
    extinct: "घंटे {h} तक {pct}% रनों का फैलना रुक जाता है।",
    chart_title: "समय के साथ कर्स्ड लोग",
    chart_desc:
      "{runs} रनों का पर्सेंटाइल बैंड। {h} घंटे पर: 10वाँ पर्सेंटाइल {p10}, मीडियन {p50}, 90वाँ पर्सेंटाइल {p90}।",
    axis_hours: "घंटे",
    axis_people: "कर्स्ड लोग",
    legend_band: "बीच के 80% रन",
    legend_median: "मीडियन रन",
    table_caption: "घंटे के हिसाब से कर्स्ड लोग (10वाँ पर्सेंटाइल, मीडियन, 90वाँ पर्सेंटाइल)",
    col_hour: "घंटा",
    tree_title: "एक आम रन",
    tree_desc: "मीडियन के सबसे पास वाला रन: {n} लोग। हर बिंदु एक टेप है, घेरे पीढ़ियाँ हैं।",
    tree_replay: "फिर से चलाएँ",
    notes: "सिम्युलेटर के नोट्स",
    error: "सिम्युलेटर अटक गया। दूसरे नंबर आज़माएँ।",
    main_thread: "यहीं चल रहा है (इस ब्राउज़र में वर्कर नहीं), तो पेज थोड़ी देर रुक सकता है।",
    assumptions: "मान्यताएँ: लिफ़्ट दर 40%, लिंक औसतन 6 घंटे में क्लेम, लिंक 7 दिन में घिस जाते हैं। खिलौना है, पूर्वानुमान नहीं।",
  },
};
