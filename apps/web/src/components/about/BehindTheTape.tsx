"use client";
// "Behind the tape" (§17.2.20 item 5, §15.4): the privacy explainer drawer used by /about and /demo. Plain words:
// the six privacy layers, how invite links work (one-time, crawler-safe), what the AI receives (a placeholder,
// never the name), how catch-up game answers are end-to-end encrypted, and what doesn't follow you to a new device.
// The claim is scoped honestly (§15.4): the app never sends anything from the ghost store, and no server field is
// designed to hold it — it can't stop someone typing a name into another field. Styled as the back of a VHS sleeve
// (ui-brief §6 /about): kraft card stock with printed paper panels, like /about itself.
import type { ReactNode } from "react";
import { Sheet } from "@/components/shared";
import { useT, useFeatureT, type FeatureStrings } from "@/lib/i18n";

type K =
  | "intro"
  | "honest"
  | "layers_title"
  | "l1_t"
  | "l1"
  | "l2_t"
  | "l2"
  | "l3_t"
  | "l3"
  | "l4_t"
  | "l4"
  | "l5_t"
  | "l5"
  | "l6_t"
  | "l6"
  | "links_title"
  | "links_1"
  | "links_2"
  | "links_3"
  | "ai_title"
  | "ai_1"
  | "ai_2"
  | "games_title"
  | "games_1"
  | "games_2"
  | "device_title"
  | "device_2"
  | "open";

const strings: FeatureStrings<K> = {
  en: {
    intro: "Your ghost's name never leaves your phone. Here's how that works, without the jargon.",
    honest:
      "To be exact: the app never sends anything from the ghost store, and our server has nowhere designed to hold it. It can't stop you typing a name into a different box later, like a Polaroid caption.",
    layers_title: "Six layers",
    l1_t: "1. There's nowhere to put it",
    l1: "Our database has no column for a ghost's name, number or a free note. An automatic check refuses any change that would add one.",
    l2_t: "2. One locked drawer on your device",
    l2: "Ghost names, numbers, memories, friend labels and game keys live in one place in your browser's storage, handled by one small piece of code.",
    l3_t: "3. One door out, with a guard",
    l3: "Every request to our server goes through one checkpoint. It looks for any name or number you stored and stops the request if it finds one: \"This would have sent a private name, so we stopped it.\"",
    l4_t: "4. The AI gets a placeholder",
    l4: "Before we ask for openers, your memory is scrubbed on your device: the name becomes {friend}, and numbers, emails and links are removed. You see exactly what's sent, and the server checks again.",
    l5_t: "5. Names only travel after the #",
    l5: "If you add your first name to a link, it rides after the # sign. Browsers never send that part to a server or to link-preview bots. Messages to your ghost are written on your phone and go straight to your messaging app.",
    l6_t: "6. Tests that would catch a slip",
    l6: "Automated tests play the whole flow with a made-up ghost and phone number, record every request, and fail if either shows up anywhere.",
    links_title: "How invite links work",
    links_1: "Each pass link works once: the first person who accepts it gets the tape. Links wear out after 7 days; candle links after 30.",
    links_2:
      "Opening a link never changes anything. Chat apps fetch links to draw previews, so only a tap (Accept, Light the candle, Join, Vote) does something, and only after you press it.",
    links_3: "Nobody is told if you don't pass it on, and breaking the chain happens to no one.",
    ai_title: "What the AI receives",
    ai_1: "Only the chips you picked (language, tone, how you knew each other, how long it's been) and, if you wrote one, a short memory with {friend} where the name was.",
    ai_2: "Never the name, never a number, never who you are. The name is put back in on your device after the drafts arrive.",
    games_title: "Catch-up games are end-to-end encrypted",
    games_1:
      "In Since We Last Spoke and Remember When, your answers are locked on your phone with a key that lives only in the game link (after #k=) and on your devices.",
    games_2: "Our server stores sealed envelopes it can't open. It only knows whose turn it is.",
    device_title: "What doesn't follow you to a new device",
    device_2:
      "A new device sees your bonds, profile, Polaroids and summons. Catch-up games need their link again, because the key is in it.",
    open: "Behind the tape",
  },
  hinglish: {
    intro: "Tere ghost ka naam tere phone se bahar nahi jaata. Yeh kaise hota hai, seedhi bhasha mein.",
    honest:
      "Sach kahein toh: app ghost store se kuch nahi bhejta, aur hamare server pe usse rakhne ki jagah hi nahi hai. Par agar tu baad mein kisi aur box mein naam likh de, jaise Polaroid caption, toh woh hum rok nahi sakte.",
    layers_title: "Chhe parde",
    l1_t: "1. Rakhne ki jagah hi nahi",
    l1: "Hamare database mein ghost ke naam, number ya kisi free note ka column hi nahi hai. Ek automatic check aisa column jodne nahi deta.",
    l2_t: "2. Tere device pe ek tala-band daraaz",
    l2: "Ghost ke naam, number, yaadein, dost ke labels aur game keys tere browser ki storage mein ek hi jagah rehte hain, ek chhote se code ke paas.",
    l3_t: "3. Bahar jaane ka ek darwaaza, ek guard ke saath",
    l3: "Server ko jaane wali har request ek checkpoint se guzarti hai. Agar usme tera save kiya naam ya number mile, toh request ruk jaati hai: \"This would have sent a private name, so we stopped it.\"",
    l4_t: "4. AI ko sirf placeholder milta hai",
    l4: "Openers maangne se pehle teri yaad tere device pe saaf hoti hai: naam {friend} ban jaata hai, number, email aur links hat jaate hain. Jo jaata hai woh tujhe dikhta hai, aur server phir se check karta hai.",
    l5_t: "5. Naam sirf # ke baad chalta hai",
    l5: "Link mein apna naam jode toh woh # ke baad rehta hai. Browser woh hissa kabhi server ya preview bots ko nahi bhejte. Ghost ko message tere phone pe banta hai aur seedha messaging app mein jaata hai.",
    l6_t: "6. Galti pakadne wale tests",
    l6: "Automatic tests ek nakli ghost aur number ke saath poora flow chalate hain, har request record karte hain, aur kahin bhi dikhe toh fail ho jaate hain.",
    links_title: "Invite links kaise kaam karte hain",
    links_1: "Har pass link ek hi baar chalta hai: jo pehle accept kare, tape usko. Links 7 din mein ghis jaate hain; candle links 30 din mein.",
    links_2:
      "Link kholne se kuch nahi badalta. Chat apps preview ke liye links kholte hain, isliye sirf tap (Accept, Diya jalao, Join, Vote) se kuch hota hai, aur woh bhi tere dabane ke baad.",
    links_3: "Tu aage na bheje toh kisi ko bataya nahi jaata, aur chain todne se kisi ko kuch nahi hota.",
    ai_title: "AI ko kya milta hai",
    ai_1: "Sirf tere chune chips (bhasha, tone, kaise jaante the, kitna time hua) aur, agar likhi ho, ek chhoti si yaad jisme naam ki jagah {friend} hai.",
    ai_2: "Naam kabhi nahi, number kabhi nahi, tu kaun hai yeh bhi nahi. Drafts aane ke baad naam tere device pe hi wapas daala jaata hai.",
    games_title: "Catch-up games end-to-end encrypted hain",
    games_1:
      "Since We Last Spoke aur Remember When mein tere jawab tere phone pe ek key se lock hote hain, jo sirf game link mein (#k= ke baad) aur tere devices pe hoti hai.",
    games_2: "Hamara server band lifafe rakhta hai jo woh khol nahi sakta. Use bas itna pata hai ki baari kiski hai.",
    device_title: "Naye device pe kya saath nahi aata",
    device_2:
      "Naye device pe tere bonds, profile, Polaroids aur summons dikhenge. Catch-up games ke liye unka link phir se kholna padega, kyunki key usi mein hai.",
    open: "Behind the tape",
  },
  hi: {
    intro: "आपके घोस्ट का नाम आपके फ़ोन से बाहर नहीं जाता। यह कैसे होता है, सीधी भाषा में।",
    honest:
      "सच कहें तो: ऐप घोस्ट स्टोर से कुछ नहीं भेजता, और हमारे सर्वर पर उसे रखने की जगह ही नहीं है। पर अगर आप बाद में किसी और बॉक्स में नाम लिख दें, जैसे पोलरॉइड कैप्शन, तो उसे हम नहीं रोक सकते।",
    layers_title: "छह परतें",
    l1_t: "1. रखने की जगह ही नहीं",
    l1: "हमारे डेटाबेस में घोस्ट के नाम, नंबर या किसी खुले नोट का कॉलम ही नहीं है। एक अपने-आप चलने वाली जाँच ऐसा कॉलम जोड़ने नहीं देती।",
    l2_t: "2. आपके डिवाइस पर एक बंद दराज़",
    l2: "घोस्ट के नाम, नंबर, यादें, दोस्तों के लेबल और गेम की चाबियाँ आपके ब्राउज़र की स्टोरेज में एक ही जगह रहती हैं, एक छोटे-से कोड के पास।",
    l3_t: "3. बाहर जाने का एक दरवाज़ा, एक पहरेदार के साथ",
    l3: "सर्वर को जाने वाली हर रिक्वेस्ट एक चेकपॉइंट से गुज़रती है। उसमें आपका सहेजा नाम या नंबर मिले तो रिक्वेस्ट रुक जाती है: \"This would have sent a private name, so we stopped it.\"",
    l4_t: "4. एआई को सिर्फ़ प्लेसहोल्डर मिलता है",
    l4: "शुरुआतें माँगने से पहले आपकी याद आपके डिवाइस पर साफ़ होती है: नाम {friend} बन जाता है, नंबर, ईमेल और लिंक हट जाते हैं। जो जाता है वह आपको दिखता है, और सर्वर फिर से जाँचता है।",
    l5_t: "5. नाम सिर्फ़ # के बाद चलता है",
    l5: "लिंक में अपना नाम जोड़ें तो वह # के बाद रहता है। ब्राउज़र वह हिस्सा कभी सर्वर या प्रीव्यू बॉट्स को नहीं भेजते। घोस्ट को मैसेज आपके फ़ोन पर बनता है और सीधे मैसेजिंग ऐप में जाता है।",
    l6_t: "6. चूक पकड़ने वाले टेस्ट",
    l6: "अपने-आप चलने वाले टेस्ट एक नकली घोस्ट और नंबर के साथ पूरा फ़्लो चलाते हैं, हर रिक्वेस्ट रिकॉर्ड करते हैं, और कहीं भी दिखे तो फ़ेल हो जाते हैं।",
    links_title: "इनवाइट लिंक कैसे काम करते हैं",
    links_1: "हर पास लिंक एक ही बार चलता है: जो पहले स्वीकार करे, टेप उसकी। लिंक 7 दिन में घिस जाते हैं; कैंडल लिंक 30 दिन में।",
    links_2:
      "लिंक खोलने से कुछ नहीं बदलता। चैट ऐप प्रीव्यू के लिए लिंक खोलते हैं, इसलिए सिर्फ़ टैप (स्वीकार, दीया जलाएँ, जुड़ें, वोट) से कुछ होता है, और वह भी आपके दबाने के बाद।",
    links_3: "आप आगे न भेजें तो किसी को बताया नहीं जाता, और चेन तोड़ने से किसी को कुछ नहीं होता।",
    ai_title: "एआई को क्या मिलता है",
    ai_1: "सिर्फ़ आपके चुने चिप्स (भाषा, अंदाज़, कैसे जानते थे, कितना समय हुआ) और, अगर लिखी हो, एक छोटी-सी याद जिसमें नाम की जगह {friend} है।",
    ai_2: "नाम कभी नहीं, नंबर कभी नहीं, आप कौन हैं यह भी नहीं। ड्राफ़्ट आने के बाद नाम आपके डिवाइस पर ही वापस जोड़ा जाता है।",
    games_title: "कैच-अप गेम एंड-टू-एंड एन्क्रिप्टेड हैं",
    games_1:
      "Since We Last Spoke और Remember When में आपके जवाब आपके फ़ोन पर एक चाबी से बंद होते हैं, जो सिर्फ़ गेम लिंक में (#k= के बाद) और आपके डिवाइसों पर होती है।",
    games_2: "हमारा सर्वर बंद लिफ़ाफ़े रखता है जिन्हें वह खोल नहीं सकता। उसे बस इतना पता है कि बारी किसकी है।",
    device_title: "नए डिवाइस पर क्या साथ नहीं आता",
    device_2:
      "नए डिवाइस पर आपके बॉन्ड, प्रोफ़ाइल, पोलरॉइड और समन दिखेंगे। कैच-अप गेम के लिए उनका लिंक फिर से खोलना होगा, क्योंकि चाबी उसी में है।",
    open: "Behind the tape",
  },
};

export interface BehindTheTapeProps {
  /** The button that opens the drawer. Defaults to a plain "Behind the tape" button. */
  trigger?: ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

function Placeholder({ children }: { children: string }) {
  // Shows the literal `{friend}` placeholder as a pill wherever it appears.
  const parts = children.split("{friend}");
  return (
    <>
      {parts.map((p, i) => (
        <span key={i}>
          {p}
          {i < parts.length - 1 ? <code className="mx-0.5 border-b-2 border-ink px-1 font-body font-semibold text-ink">{"{friend}"}</code> : null}
        </span>
      ))}
    </>
  );
}

export function BehindTheTape({ trigger, open, onOpenChange }: BehindTheTapeProps) {
  const { t, lang } = useT();
  const ft = useFeatureT(strings);
  const deva = lang === "hi" ? { lang: "hi" } : {};
  const layers: [K, K][] = [
    ["l1_t", "l1"],
    ["l2_t", "l2"],
    ["l3_t", "l3"],
    ["l4_t", "l4"],
    ["l5_t", "l5"],
    ["l6_t", "l6"],
  ];
  const h3 = "text-lg text-ink";
  return (
    <Sheet
      title={t("CP-PRIV-behind_tape")}
      {...(open === undefined ? {} : { open })}
      {...(onOpenChange ? { onOpenChange } : {})}
      trigger={
        trigger ?? (
          <button type="button" className="key key-ghost min-h-11 normal-case tracking-normal">
            {t("CP-PRIV-behind_tape")}
          </button>
        )
      }
    >
      <div {...deva} className="paper-kraft on-paper flex flex-col gap-6 px-4 py-5 text-base text-ink">
        <div className="flex flex-col gap-2">
          <p className="measure font-semibold">{ft("intro")}</p>
          <p className="measure text-sm text-ink">{ft("honest")}</p>
        </div>

        <section aria-labelledby="btt-layers" className="flex flex-col gap-3">
          <h3 id="btt-layers" className="font-spine text-base text-ink">
            {ft("layers_title")}
          </h3>
          <ol className="flex flex-col gap-3">
            {layers.map(([title, body]) => (
              <li key={title} className="paper on-paper px-3 py-3 shadow-none">
                <p className="font-semibold text-ink">{ft(title)}</p>
                <p className="measure mt-1 text-sm text-ink-soft">
                  <Placeholder>{ft(body)}</Placeholder>
                </p>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="btt-links" className="flex flex-col gap-2">
          <h3 id="btt-links" className={h3}>
            {ft("links_title")}
          </h3>
          <p className="measure text-sm text-ink">{ft("links_1")}</p>
          <p className="measure text-sm text-ink">{ft("links_2")}</p>
          <p className="measure text-sm text-ink">{ft("links_3")}</p>
        </section>

        <section aria-labelledby="btt-ai" className="flex flex-col gap-2">
          <h3 id="btt-ai" className={h3}>
            {ft("ai_title")}
          </h3>
          <p className="measure text-sm text-ink">
            <Placeholder>{ft("ai_1")}</Placeholder>
          </p>
          <p className="measure text-sm text-ink">{ft("ai_2")}</p>
        </section>

        <section aria-labelledby="btt-games" className="flex flex-col gap-2">
          <h3 id="btt-games" className={h3}>
            {ft("games_title")}
          </h3>
          <p className="measure text-sm text-ink">{ft("games_1")}</p>
          <p className="measure text-sm text-ink">{ft("games_2")}</p>
        </section>

        <section aria-labelledby="btt-device" className="flex flex-col gap-2">
          <h3 id="btt-device" className={h3}>
            {ft("device_title")}
          </h3>
          <p className="measure text-sm text-ink">{t("CP-PRIV-doesnt_follow")}</p>
          <p className="measure text-sm text-ink">{ft("device_2")}</p>
        </section>
      </div>
    </Sheet>
  );
}
