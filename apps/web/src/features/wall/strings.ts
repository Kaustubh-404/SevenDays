// Memory Wall microcopy outside the §17.12 deck (spec-decisions #33). Same keys in every language; Hinglish in Latin
// script, Hindi in Devanagari. Tone (§17.11): warm, plain, never shaming; no counts, ever.
import type { FeatureStrings } from "@/lib/i18n";

type K =
  | "title"
  | "subtitle"
  | "post_new"
  | "load_more"
  | "loading"
  | "end"
  | "with"
  | "options"
  | "options_for"
  | "delete"
  | "delete_title"
  | "delete_body"
  | "deleted"
  | "remove_tag"
  | "tag_removed"
  | "report"
  | "report_title"
  | "report_why"
  | "reason_inappropriate_photo"
  | "reason_harassment"
  | "reason_impersonation"
  | "reason_other"
  | "report_note"
  | "report_send"
  | "block"
  | "block_do"
  | "cancel"
  | "reacted"
  | "reaction_candle"
  | "reaction_laugh"
  | "reaction_boo"
  | "reaction_group"
  | "hidden_note"
  | "posted_by"
  | "new_title"
  | "new_sub"
  | "pick_camera"
  | "pick_gallery"
  | "change_photo"
  | "processing"
  | "stripped"
  | "photo_label"
  | "photo_required"
  | "caption_label"
  | "caption_ph"
  | "caption_url"
  | "caption_count"
  | "alt_required"
  | "alt_hint"
  | "tag_label"
  | "tag_none"
  | "tag_max"
  | "tag_loading"
  | "posting"
  | "uploading"
  | "daily_limit"
  | "back"
  | "preview"
  | "not_bonded"
  | "new_release"
  | "tracking"
  | "viewfinder"
  | "shake_hint"
  | "shake_allow"
  | "speed_tap"
  | "developed"
  | "hang_hint"
  | "hung"
  | "string_label";

export const wallStrings: FeatureStrings<K> = {
  en: {
    title: "Memory Wall",
    subtitle: "Only your bonds see this. Newest first. No counts, ever.",
    post_new: "Post a Polaroid",
    load_more: "Load more",
    loading: "Developing…",
    end: "That's every Polaroid for now.",
    with: "with",
    options: "Polaroid options",
    options_for: "Options for {handle}'s Polaroid",
    delete: "Delete Polaroid",
    delete_title: "Delete this Polaroid?",
    delete_body: "It goes for everyone, with its tags and reactions. This can't be undone.",
    deleted: "Deleted.",
    remove_tag: "Remove my tag",
    tag_removed: "Your tag is gone.",
    report: "Report",
    report_title: "Report this Polaroid",
    report_why: "What's wrong with it?",
    reason_inappropriate_photo: "Inappropriate photo",
    reason_harassment: "Harassment",
    reason_impersonation: "Pretending to be someone",
    reason_other: "Something else",
    report_note: "Anything else we should know? (optional, only the team sees it)",
    report_send: "Send report",
    block: "Block {handle}",
    block_do: "Block",
    cancel: "Cancel",
    reacted: "Only you see who reacted",
    reaction_candle: "Candle",
    reaction_laugh: "Laugh",
    reaction_boo: "Boo",
    reaction_group: "React to this Polaroid",
    hidden_note: "Hidden from others while the team takes a look.",
    posted_by: "Posted by {handle}",
    new_title: "Post a Polaroid",
    new_sub: "A memory with someone you reconnected with.",
    pick_camera: "Take a photo",
    pick_gallery: "Choose from gallery",
    change_photo: "Change photo",
    processing: "Developing your photo…",
    stripped: "Location and camera details were removed on this phone.",
    photo_label: "Photo",
    photo_required: "Pick a photo first.",
    caption_label: "Caption",
    caption_ph: "first chai after 3 years",
    caption_url: "Captions can't contain links.",
    caption_count: "{n} of 280 characters",
    alt_required: "Add a short description of the photo.",
    alt_hint: "Starts as your caption. Say what's in the photo.",
    tag_label: "Tag your bonds (up to 5)",
    tag_none: "No bonds to tag yet. Once you bond with someone, you can tag them here.",
    tag_max: "That's 5, the most one Polaroid can hold.",
    tag_loading: "Finding your bonds…",
    posting: "Posting…",
    uploading: "Uploading…",
    daily_limit: "That's 10 Polaroids today. The wall opens again tomorrow.",
    back: "Back to the wall",
    preview: "Preview",
    not_bonded: "You can only tag people you're bonded with.",
    new_release: "NEW RELEASE",
    tracking: "TRACKING…",
    viewfinder: "Viewfinder",
    shake_hint: "shake it (we won't tell)",
    shake_allow: "Let me shake it",
    speed_tap: "Tap the print to hurry it",
    developed: "Developed.",
    hang_hint: "Drag the print up to the string to hang it, or use the button below.",
    hung: "Pegged to the string.",
    string_label: "The string",
  },
  hinglish: {
    title: "Memory Wall",
    subtitle: "Sirf tere bonds dekh sakte hain. Naye pehle. Koi count nahi.",
    post_new: "Polaroid daalo",
    load_more: "Aur dikhao",
    loading: "Develop ho raha hai…",
    end: "Abhi ke liye itne hi Polaroids.",
    with: "saath mein",
    options: "Polaroid options",
    options_for: "{handle} ke Polaroid ke options",
    delete: "Polaroid delete kar",
    delete_title: "Yeh Polaroid delete karein?",
    delete_body: "Sabke liye hat jayega, tags aur reactions ke saath. Wapas nahi aayega.",
    deleted: "Delete ho gaya.",
    remove_tag: "Mera tag hata do",
    tag_removed: "Tera tag hat gaya.",
    report: "Report",
    report_title: "Is Polaroid ko report kar",
    report_why: "Isme kya galat hai?",
    reason_inappropriate_photo: "Galat photo",
    reason_harassment: "Pareshan kar raha hai",
    reason_impersonation: "Kisi aur ka bahana",
    reason_other: "Kuch aur",
    report_note: "Aur kuch batana hai? (optional, sirf team dekhegi)",
    report_send: "Report bhej",
    block: "{handle} ko block kar",
    block_do: "Block",
    cancel: "Rehne de",
    reacted: "Kisne react kiya, sirf tu dekh sakta hai",
    reaction_candle: "Diya",
    reaction_laugh: "Hasi",
    reaction_boo: "Boo",
    reaction_group: "Is Polaroid pe react kar",
    hidden_note: "Team dekh rahi hai, tab tak baaki logon se chhupa hai.",
    posted_by: "{handle} ne daala",
    new_title: "Polaroid daalo",
    new_sub: "Kisi purane dost ke saath wali yaad.",
    pick_camera: "Photo kheench",
    pick_gallery: "Gallery se chun",
    change_photo: "Photo badal",
    processing: "Photo develop ho rahi hai…",
    stripped: "Location aur camera ki details isi phone pe hata di gayi.",
    photo_label: "Photo",
    photo_required: "Pehle photo chun.",
    caption_label: "Caption",
    caption_ph: "3 saal baad pehli chai",
    caption_url: "Caption mein link nahi chalega.",
    caption_count: "280 mein se {n}",
    alt_required: "Photo ke baare mein thoda likh.",
    alt_hint: "Tera caption se shuru hota hai. Photo mein kya hai, woh likh.",
    tag_label: "Apne bonds ko tag kar (5 tak)",
    tag_none: "Abhi tag karne ko koi bond nahi. Bond banne ke baad yahan tag kar sakta hai.",
    tag_max: "5 ho gaye, ek Polaroid mein itne hi.",
    tag_loading: "Tere bonds dhoondh rahe hain…",
    posting: "Daal rahe hain…",
    uploading: "Upload ho raha hai…",
    daily_limit: "Aaj 10 Polaroids ho gaye. Kal phir daal.",
    back: "Wall pe wapas",
    preview: "Preview",
    not_bonded: "Sirf apne bonds ko tag kar sakta hai.",
    new_release: "NEW RELEASE",
    tracking: "TRACKING…",
    viewfinder: "Viewfinder",
    shake_hint: "hila de (kisi ko nahi batayenge)",
    shake_allow: "Hila ke dekhne do",
    speed_tap: "Jaldi chahiye? Print pe tap kar",
    developed: "Photo develop ho gayi.",
    hang_hint: "Print ko upar dori tak kheench ke taang de, ya neeche wala button daba.",
    hung: "Dori pe tang gaya.",
    string_label: "Dori",
  },
  hi: {
    title: "मेमोरी वॉल",
    subtitle: "सिर्फ़ तेरे बॉन्ड्स देख सकते हैं। नए पहले। कोई गिनती नहीं।",
    post_new: "पोलरॉइड डालो",
    load_more: "और दिखाओ",
    loading: "डेवलप हो रहा है…",
    end: "अभी के लिए इतने ही पोलरॉइड।",
    with: "साथ में",
    options: "पोलरॉइड के विकल्प",
    options_for: "{handle} के पोलरॉइड के विकल्प",
    delete: "पोलरॉइड हटाओ",
    delete_title: "यह पोलरॉइड हटाएँ?",
    delete_body: "सबके लिए हट जाएगा, टैग और रिएक्शन के साथ। वापस नहीं आएगा।",
    deleted: "हट गया।",
    remove_tag: "मेरा टैग हटाओ",
    tag_removed: "तेरा टैग हट गया।",
    report: "रिपोर्ट",
    report_title: "इस पोलरॉइड को रिपोर्ट करो",
    report_why: "इसमें क्या ग़लत है?",
    reason_inappropriate_photo: "ग़लत फ़ोटो",
    reason_harassment: "परेशान करना",
    reason_impersonation: "किसी और का रूप धरना",
    reason_other: "कुछ और",
    report_note: "और कुछ बताना है? (वैकल्पिक, सिर्फ़ टीम देखेगी)",
    report_send: "रिपोर्ट भेजो",
    block: "{handle} को ब्लॉक करो",
    block_do: "ब्लॉक",
    cancel: "रहने दो",
    reacted: "किसने रिएक्ट किया, सिर्फ़ तू देख सकता है",
    reaction_candle: "दीया",
    reaction_laugh: "हँसी",
    reaction_boo: "बू",
    reaction_group: "इस पोलरॉइड पर रिएक्ट करो",
    hidden_note: "टीम देख रही है, तब तक बाक़ी लोगों से छिपा है।",
    posted_by: "{handle} ने डाला",
    new_title: "पोलरॉइड डालो",
    new_sub: "किसी पुराने दोस्त के साथ वाली याद।",
    pick_camera: "फ़ोटो खींचो",
    pick_gallery: "गैलरी से चुनो",
    change_photo: "फ़ोटो बदलो",
    processing: "फ़ोटो डेवलप हो रही है…",
    stripped: "लोकेशन और कैमरे की जानकारी इसी फ़ोन पर हटा दी गई।",
    photo_label: "फ़ोटो",
    photo_required: "पहले फ़ोटो चुनो।",
    caption_label: "कैप्शन",
    caption_ph: "3 साल बाद पहली चाय",
    caption_url: "कैप्शन में लिंक नहीं चलेगा।",
    caption_count: "280 में से {n}",
    alt_required: "फ़ोटो के बारे में थोड़ा लिखो।",
    alt_hint: "तेरे कैप्शन से शुरू होता है। फ़ोटो में क्या है, वह लिखो।",
    tag_label: "अपने बॉन्ड्स को टैग करो (5 तक)",
    tag_none: "अभी टैग करने को कोई बॉन्ड नहीं। बॉन्ड बनने के बाद यहाँ टैग कर सकते हो।",
    tag_max: "5 हो गए, एक पोलरॉइड में इतने ही।",
    tag_loading: "तेरे बॉन्ड्स ढूँढ रहे हैं…",
    posting: "डाल रहे हैं…",
    uploading: "अपलोड हो रहा है…",
    daily_limit: "आज 10 पोलरॉइड हो गए। कल फिर डालना।",
    back: "वॉल पर वापस",
    preview: "प्रीव्यू",
    not_bonded: "सिर्फ़ अपने बॉन्ड्स को टैग कर सकते हो।",
    new_release: "नई रिलीज़",
    tracking: "TRACKING…",
    viewfinder: "व्यूफ़ाइंडर",
    shake_hint: "हिला दो (किसी को नहीं बताएँगे)",
    shake_allow: "हिलाकर देखने दें",
    speed_tap: "जल्दी चाहिए? प्रिंट पर टैप करें",
    developed: "फ़ोटो डेवलप हो गई।",
    hang_hint: "प्रिंट को ऊपर डोरी तक खींचकर टाँगें, या नीचे वाला बटन दबाएँ।",
    hung: "डोरी पर टँग गया।",
    string_label: "डोरी",
  },
};
