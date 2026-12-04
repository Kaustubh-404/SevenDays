// Summons microcopy outside the §17.12 deck (spec-decisions #33). Same keys in every language; Hinglish in Latin
// script, Hindi in Devanagari. Tone (§17.11): a zombie plan teases, it never nags.
import type { FeatureStrings } from "@/lib/i18n";

type K =
  | "title"
  | "subtitle"
  | "loading"
  | "with"
  | "you"
  | "planner"
  | "option_past"
  | "vote_for"
  | "no_votes"
  | "not_voted"
  | "vote_yes"
  | "vote_maybe"
  | "vote_no"
  | "confirm_option"
  | "confirmed_option"
  | "cancel_plan"
  | "cancel_title"
  | "cancel_body"
  | "keep"
  | "cancelled_done"
  | "share_link"
  | "link_copied"
  | "add_times_help"
  | "add_times_wait"
  | "add_time"
  | "remove_time"
  | "save_times"
  | "time_n"
  | "rests_in"
  | "happened"
  | "groan_label"
  | "groan_desc"
  | "empty_happening"
  | "empty_past"
  | "composer_title"
  | "composer_sub"
  | "kind_label"
  | "title_label"
  | "title_ph"
  | "title_count"
  | "invitees_label"
  | "invitees_none"
  | "invitees_max"
  | "options_label"
  | "tz_note"
  | "duration_note"
  | "send"
  | "need_kind"
  | "need_title"
  | "need_invitee"
  | "need_options"
  | "too_soon"
  | "duplicate"
  | "created"
  | "members_only"
  | "members_only_sub"
  | "go_summons"
  | "summoned_heading"
  | "votes_summary"
  | "kind_icon"
  | "copy_link"
  | "minutes"
  | "now_showing"
  | "housefull"
  | "admit_one"
  | "showtimes"
  | "torn_yours"
  | "tracking";

export const summonStrings: FeatureStrings<K> = {
  en: {
    title: "Summons",
    subtitle: "Plans with your bonds. They keep rising until they happen.",
    loading: "Raising your plans…",
    with: "with",
    you: "you",
    planner: "planner",
    option_past: "This time has passed.",
    vote_for: "Your vote for {option}",
    no_votes: "No votes yet",
    not_voted: "Not voted yet",
    vote_yes: "Yes",
    vote_maybe: "Maybe",
    vote_no: "No",
    confirm_option: "Confirm this time",
    confirmed_option: "The confirmed time",
    cancel_plan: "Cancel plan",
    cancel_title: "Cancel this plan?",
    cancel_body: "Everyone in it gets a note that it's off. You can always summon it again.",
    keep: "Keep it",
    cancelled_done: "Plan cancelled. Everyone in it gets a note.",
    share_link: "Share the vote link",
    link_copied: "Link copied",
    add_times_help: "Every time on this plan has passed. Add new ones so people can vote.",
    add_times_wait: "Every time on this plan has passed. {handle} can add new ones.",
    add_time: "Add a time",
    remove_time: "Remove time {n}",
    save_times: "Save new times",
    time_n: "Time {n}",
    rests_in: "rests in {n} days if nobody picks a time",
    happened: "This plan happened on {date}.",
    groan_label: "Groan when a plan rises",
    groan_desc: "A low bell for zombie plans. Off unless you turn it on.",
    empty_happening: "Nothing confirmed yet. Votes are still coming in.",
    empty_past: "No past plans yet.",
    composer_title: "Summon a plan",
    composer_sub: "Pick a few times. It keeps rising until everyone picks one.",
    kind_label: "What kind of plan?",
    title_label: "Title",
    title_ph: "Video call, finally",
    title_count: "{n} of 60 characters",
    invitees_label: "Who's invited? (1–5 bonds)",
    invitees_none: "Bond with someone first, then you can summon them.",
    invitees_max: "That's 5, the most one plan can hold.",
    options_label: "When? Pick 2–4 times",
    tz_note: "Times are in your zone ({tz}). Everyone sees them in their own.",
    duration_note: "Each time holds about {n} min.",
    send: "Summon them",
    need_kind: "Pick a kind of plan.",
    need_title: "Give it a title.",
    need_invitee: "Pick at least one bond.",
    need_options: "Add at least 2 times.",
    too_soon: "Pick a time at least 30 minutes from now.",
    duplicate: "Two of the times are the same.",
    created: "Summoned. Share the link so they can vote.",
    members_only: "This summon is for its members only.",
    members_only_sub: "If someone summoned you, open the link from your own Haunt.",
    go_summons: "Go to your summons",
    summoned_heading: "You've been summoned",
    votes_summary: "{value}: {who}",
    kind_icon: "{kind}",
    copy_link: "Copy link",
    minutes: "{n} min",
    now_showing: "NOW SHOWING",
    housefull: "HOUSEFULL",
    admit_one: "ADMIT ONE",
    showtimes: "Showtimes",
    torn_yours: "Your stub is torn: you're in",
    tracking: "TRACKING…",
  },
  hinglish: {
    title: "Summons",
    subtitle: "Bonds ke saath plans. Jab tak ho nahi jaate, uthte rehte hain.",
    loading: "Plans utha rahe hain…",
    with: "saath mein",
    you: "tu",
    planner: "planner",
    option_past: "Yeh time nikal gaya.",
    vote_for: "{option} ke liye tera vote",
    no_votes: "Abhi koi vote nahi",
    not_voted: "Abhi vote nahi kiya",
    vote_yes: "Haan",
    vote_maybe: "Shayad",
    vote_no: "Nahi",
    confirm_option: "Yeh time pakka kar",
    confirmed_option: "Pakka time",
    cancel_plan: "Plan cancel kar",
    cancel_title: "Yeh plan cancel karein?",
    cancel_body: "Sabko note mil jayega ki plan cancel hai. Baad mein phir summon kar sakta hai.",
    keep: "Rehne de",
    cancelled_done: "Plan cancel ho gaya. Sabko note mil jayega.",
    share_link: "Vote ka link bhej",
    link_copied: "Link copy ho gaya",
    add_times_help: "Is plan ke saare time nikal gaye. Naye daal taaki log vote kar sakein.",
    add_times_wait: "Is plan ke saare time nikal gaye. {handle} naye daal sakta hai.",
    add_time: "Ek time aur",
    remove_time: "Time {n} hata",
    save_times: "Naye time save kar",
    time_n: "Time {n}",
    rests_in: "koi time na chune toh {n} din mein so jayega",
    happened: "Yeh plan {date} ko hua tha.",
    groan_label: "Plan uthe toh groan bajao",
    groan_desc: "Zombie plans ke liye dheemi ghanti. Tu on kare tabhi bajegi.",
    empty_happening: "Abhi kuch pakka nahi. Votes aa rahe hain.",
    empty_past: "Abhi koi purana plan nahi.",
    composer_title: "Plan summon kar",
    composer_sub: "Kuch time chun. Jab tak sab ek pe agree na karein, plan uthta rahega.",
    kind_label: "Kaisa plan?",
    title_label: "Title",
    title_ph: "Video call, aakhir kaar",
    title_count: "60 mein se {n}",
    invitees_label: "Kaun aa raha hai? (1–5 bonds)",
    invitees_none: "Pehle kisi se bond kar, phir unhe summon kar.",
    invitees_max: "5 ho gaye, ek plan mein itne hi.",
    options_label: "Kab? 2–4 time chun",
    tz_note: "Time tere zone mein hain ({tz}). Sab apne zone mein dekhenge.",
    duration_note: "Har time lagbhag {n} min ka.",
    send: "Summon kar",
    need_kind: "Plan ka type chun.",
    need_title: "Ek title de.",
    need_invitee: "Kam se kam ek bond chun.",
    need_options: "Kam se kam 2 time daal.",
    too_soon: "Abhi se kam se kam 30 minute baad ka time chun.",
    duplicate: "Do time same hain.",
    created: "Summon ho gaya. Link bhej taaki woh vote karein.",
    members_only: "Yeh summon sirf uske members ke liye hai.",
    members_only_sub: "Agar tujhe summon kiya gaya hai, toh apne Haunt se link khol.",
    go_summons: "Apne summons dekh",
    summoned_heading: "Tujhe summon kiya gaya hai",
    votes_summary: "{value}: {who}",
    kind_icon: "{kind}",
    copy_link: "Link copy kar",
    minutes: "{n} min",
    now_showing: "NOW SHOWING",
    housefull: "HOUSEFULL",
    admit_one: "ADMIT ONE",
    showtimes: "Showtimes",
    torn_yours: "Tera stub kat gaya: tu aa raha hai",
    tracking: "TRACKING…",
  },
  hi: {
    title: "समन्स",
    subtitle: "बॉन्ड्स के साथ प्लान। जब तक हो नहीं जाते, उठते रहते हैं।",
    loading: "प्लान उठा रहे हैं…",
    with: "साथ में",
    you: "तू",
    planner: "प्लानर",
    option_past: "यह समय निकल गया।",
    vote_for: "{option} के लिए तेरा वोट",
    no_votes: "अभी कोई वोट नहीं",
    not_voted: "अभी वोट नहीं किया",
    vote_yes: "हाँ",
    vote_maybe: "शायद",
    vote_no: "नहीं",
    confirm_option: "यह समय पक्का करो",
    confirmed_option: "पक्का समय",
    cancel_plan: "प्लान रद्द करो",
    cancel_title: "यह प्लान रद्द करें?",
    cancel_body: "सबको नोट मिल जाएगा कि प्लान रद्द है। बाद में फिर समन कर सकते हो।",
    keep: "रहने दो",
    cancelled_done: "प्लान रद्द हो गया। सबको नोट मिल जाएगा।",
    share_link: "वोट का लिंक भेजो",
    link_copied: "लिंक कॉपी हो गया",
    add_times_help: "इस प्लान के सारे समय निकल गए। नए डालो ताकि लोग वोट कर सकें।",
    add_times_wait: "इस प्लान के सारे समय निकल गए। {handle} नए डाल सकते हैं।",
    add_time: "एक समय और",
    remove_time: "समय {n} हटाओ",
    save_times: "नए समय सेव करो",
    time_n: "समय {n}",
    rests_in: "कोई समय न चुने तो {n} दिन में सो जाएगा",
    happened: "यह प्लान {date} को हुआ था।",
    groan_label: "प्लान उठे तो आवाज़ हो",
    groan_desc: "ज़ॉम्बी प्लान के लिए धीमी घंटी। तू चालू करे तभी बजेगी।",
    empty_happening: "अभी कुछ पक्का नहीं। वोट आ रहे हैं।",
    empty_past: "अभी कोई पुराना प्लान नहीं।",
    composer_title: "प्लान समन करो",
    composer_sub: "कुछ समय चुनो। जब तक सब एक पर राज़ी न हों, प्लान उठता रहेगा।",
    kind_label: "कैसा प्लान?",
    title_label: "शीर्षक",
    title_ph: "वीडियो कॉल, आख़िरकार",
    title_count: "60 में से {n}",
    invitees_label: "कौन आ रहा है? (1–5 बॉन्ड्स)",
    invitees_none: "पहले किसी से बॉन्ड करो, फिर उन्हें समन करो।",
    invitees_max: "5 हो गए, एक प्लान में इतने ही।",
    options_label: "कब? 2–4 समय चुनो",
    tz_note: "समय तेरे ज़ोन में हैं ({tz})। सब अपने ज़ोन में देखेंगे।",
    duration_note: "हर समय लगभग {n} मिनट का।",
    send: "समन करो",
    need_kind: "प्लान का प्रकार चुनो।",
    need_title: "एक शीर्षक दो।",
    need_invitee: "कम से कम एक बॉन्ड चुनो।",
    need_options: "कम से कम 2 समय डालो।",
    too_soon: "अभी से कम से कम 30 मिनट बाद का समय चुनो।",
    duplicate: "दो समय एक जैसे हैं।",
    created: "समन हो गया। लिंक भेजो ताकि वे वोट करें।",
    members_only: "यह समन सिर्फ़ इसके सदस्यों के लिए है।",
    members_only_sub: "अगर तुझे समन किया गया है, तो अपने हॉन्ट से लिंक खोलो।",
    go_summons: "अपने समन्स देखो",
    summoned_heading: "तुझे समन किया गया है",
    votes_summary: "{value}: {who}",
    kind_icon: "{kind}",
    copy_link: "लिंक कॉपी करो",
    minutes: "{n} मिनट",
    now_showing: "अब दिखाया जा रहा है",
    housefull: "हाउसफ़ुल",
    admit_one: "एक व्यक्ति",
    showtimes: "शो का समय",
    torn_yours: "आपका टिकट फट गया: आप आ रहे हैं",
    tracking: "TRACKING…",
  },
};
