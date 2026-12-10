// Urdu (Perso-Arabic script) → Roman Urdu transliteration.
// Urdu script omits most short vowels, so pure letter mapping is ambiguous.
// We use (1) a dictionary of common words, (2) a user dictionary learned from
// caption corrections, then (3) a rule-based letter mapping with vowel heuristics.

const DICT: Record<string, string> = {
  "السلام": "Assalam", "علیکم": "Alaikum", "و": "o", "اور": "aur", "ہے": "hai", "ہیں": "hain", "ہوں": "hoon", "تھا": "tha", "تھی": "thi", "تھے": "thay",
  "میں": "main", "ہم": "hum", "آپ": "aap", "تم": "tum", "وہ": "woh", "یہ": "yeh", "کیا": "kya", "کیوں": "kyun", "کیسے": "kaise", "کیسا": "kaisa", "کیسی": "kaisi",
  "کب": "kab", "کہاں": "kahan", "کون": "kaun", "جو": "jo", "کو": "ko", "کا": "ka", "کی": "ki", "کے": "ke", "سے": "se", "نے": "ne", "پر": "par", "تک": "tak",
  "بھی": "bhi", "ہی": "hi", "نہیں": "nahi", "نہ": "na", "مت": "mat", "جی": "ji", "ہاں": "haan", "اب": "ab", "جب": "jab", "تب": "tab", "پھر": "phir",
  "آج": "aaj", "کل": "kal", "ابھی": "abhi", "دوستو": "dosto", "دوست": "dost", "دوستوں": "doston", "ہمارا": "hamara", "ہماری": "hamari", "ہمارے": "hamare",
  "آپکا": "aapka", "آپکی": "aapki", "آپکے": "aapke", "آپکو": "aapko", "مجھے": "mujhe", "مجھ": "mujh", "میرا": "mera", "میری": "meri", "میرے": "mere",
  "تمہارا": "tumhara", "تمہاری": "tumhari", "اس": "is", "ان": "un", "اسے": "ise", "انہیں": "unhein", "ایک": "ek", "دو": "do", "تین": "teen", "چار": "chaar",
  "پانچ": "paanch", "بہت": "bohat", "زیادہ": "zyada", "کم": "kam", "اچھا": "acha", "اچھی": "achi", "اچھے": "ache", "برا": "bura", "خوبصورت": "khoobsurat",
  "جگہ": "jagah", "دکھانے": "dikhane", "دکھائیں": "dikhayein", "دیکھیں": "dekhein", "دیکھو": "dekho", "دیکھا": "dekha", "جا": "ja", "رہے": "rahe", "رہا": "raha",
  "رہی": "rahi", "رہیں": "rahein", "کر": "kar", "کرنا": "karna", "کریں": "karein", "کرو": "karo", "کیا۔": "kiya", "کرتے": "karte", "کرتا": "karta", "کرتی": "karti",
  "ہو": "ho", "ہوا": "hua", "ہوئی": "hui", "ہوئے": "hue", "گیا": "gaya", "گئی": "gayi", "گئے": "gaye", "گا": "ga", "گی": "gi", "گے": "ge", "دیا": "diya",
  "لیا": "liya", "دیں": "dein", "لیں": "lein", "آیا": "aaya", "آئی": "aayi", "آئے": "aaye", "آئیں": "aayein", "چلو": "chalo", "چلیں": "chalein",
  "اللہ": "Allah", "انشاءاللہ": "InshaAllah", "ماشاءاللہ": "MashaAllah", "الحمدللہ": "Alhamdulillah", "سبحان": "Subhan", "جزاک": "Jazak", "مبارک": "Mubarak",
  "جمعہ": "Jumma", "عید": "Eid", "رمضان": "Ramzan", "نماز": "namaz", "دعا": "dua", "دعاؤں": "duaon", "شکریہ": "shukriya", "خوش": "khush", "خوشی": "khushi",
  "پیار": "pyaar", "محبت": "mohabbat", "دل": "dil", "زندگی": "zindagi", "دنیا": "duniya", "وقت": "waqt", "دن": "din", "رات": "raat", "صبح": "subah", "شام": "shaam",
  "سال": "saal", "سالگرہ": "saalgirah", "شادی": "shaadi", "گھر": "ghar", "خاندان": "khandan", "بچے": "bachay", "بچوں": "bachon", "امی": "ammi", "ابو": "abbu",
  "بھائی": "bhai", "بہن": "behan", "لوگ": "log", "لوگوں": "logon", "پاکستان": "Pakistan", "شہر": "shehar", "گاؤں": "gaon", "پانی": "paani", "کھانا": "khana",
  "سب": "sab", "سبھی": "sabhi", "کچھ": "kuch", "کوئی": "koi", "ہر": "har", "اپنے": "apne", "اپنا": "apna", "اپنی": "apni", "لیے": "liye", "لئے": "liye", "ساتھ": "saath",
  "بعد": "baad", "پہلے": "pehle", "اندر": "andar", "باہر": "bahar", "اوپر": "upar", "نیچے": "neeche", "یہاں": "yahan", "وہاں": "wahan", "بات": "baat", "باتیں": "baatein",
  "چاہیے": "chahiye", "سکتے": "sakte", "سکتا": "sakta", "سکتی": "sakti", "والا": "wala", "والی": "wali", "والے": "wale", "ویڈیو": "video", "چینل": "channel",
  "سبسکرائب": "subscribe", "لائک": "like", "شیئر": "share", "کمنٹ": "comment", "بس": "bas", "ٹھیک": "theek", "ضرور": "zaroor", "شروع": "shuru", "ختم": "khatam",
  "خدا": "Khuda", "حافظ": "hafiz", "نیا": "naya", "نئی": "nayi", "نئے": "naye", "پرانا": "purana", "بڑا": "bara", "بڑی": "bari", "چھوٹا": "chota", "چھوٹی": "choti",
  "اگر": "agar", "لیکن": "lekin", "مگر": "magar", "کیونکہ": "kyunke", "تو": "to", "یا": "ya", "جیسے": "jaise", "ایسے": "aise", "ویسے": "waise", "سچ": "sach",
  "آؤ": "aao", "جاؤ": "jao", "کھاؤ": "khao", "بولو": "bolo", "سنو": "suno", "سنیں": "sunein", "بتائیں": "batayein", "بتاؤ": "batao", "سمجھ": "samajh",
  "ہمیشہ": "hamesha", "پیاری": "pyari", "پیارا": "pyara", "پیارے": "pyare", "ٹھنڈا": "thanda", "ٹھنڈی": "thandi", "ہنزہ": "Hunza", "وادی": "wadi",
  "لگے": "lage", "لگتا": "lagta", "لگتی": "lagti", "رکھے": "rakhe", "رکھیں": "rakhein", "خیال": "khayal", "سلامت": "salamat", "آمین": "Ameen", "رب": "Rab",
  "مہربانی": "meherbani", "معاف": "maaf", "ملک": "mulk", "قوم": "qaum", "دعائیں": "duaein", "یاد": "yaad", "یادیں": "yaadein", "خواب": "khwab", "منزل": "manzil",
  "منظر": "manzar", "سفر": "safar", "پہاڑ": "pahar", "دریا": "darya", "جھیل": "jheel", "سمندر": "samandar", "آسمان": "aasmaan", "موسم": "mausam",
};

// English loanwords and everyday business / ad vocabulary (common in Pakistani reels and shop ads).
// Whisper writes these in Urdu script, where letter-by-letter rules can't recover the English spelling.
const LOANWORDS: Record<string, string> = {
  "آفس": "office", "آفیس": "office", "دفتر": "daftar", "دکان": "dukaan", "دوکان": "dukaan", "شاپ": "shop", "سٹور": "store", "اسٹور": "store", "سٹوپ": "stop",
  "سٹاپ": "stop", "اسٹاپ": "stop", "روم": "room", "واش": "wash", "واشروم": "washroom", "شوروم": "showroom", "ویٹنگ": "waiting", "ایریا": "area", "ایریہ": "area",
  "پیٹرول": "petrol", "پٹرول": "petrol", "پمپ": "pump", "سائن": "sign", "بورڈ": "board", "بورڈز": "boards", "بورٹ": "board", "بورٹز": "boards", "بینر": "banner",
  "فلیکس": "flex", "پینافلیکس": "panaflex", "سٹیکر": "sticker", "اسٹیکر": "sticker", "کارڈ": "card", "کارڈز": "cards", "وزیٹنگ": "visiting", "پرنٹ": "print",
  "پرنٹنگ": "printing", "پریس": "press", "ڈیزائن": "design", "دیزائن": "design", "ڈیزائننگ": "designing", "لوگو": "logo", "نمبر": "number", "نمبرز": "numbers",
  "کوالٹی": "quality", "کوالیٹی": "quality", "آرڈر": "order", "اوڈر": "order", "کال": "call", "فون": "phone", "موبائل": "mobile", "واٹس": "WhatsApp",
  "واٹسایپ": "WhatsApp", "ایپ": "app", "آن": "on", "لائن": "line", "آنلائن": "online", "ڈلیوری": "delivery", "فری": "free", "آفر": "offer", "ڈسکاؤنٹ": "discount",
  "سیل": "sale", "ریٹ": "rate", "ریٹس": "rates", "پیکج": "package", "سروس": "service", "سروسز": "services", "کمپنی": "company", "بزنس": "business",
  "مارکیٹ": "market", "روڈ": "road", "پلازہ": "plaza", "کسٹمر": "customer", "کسٹمرز": "customers", "پروڈکٹ": "product", "پروڈکٹس": "products", "ٹیم": "team",
  "پروفیشنل": "professional", "ڈیجیٹل": "digital", "سوشل": "social", "میڈیا": "media", "یوٹیوب": "YouTube", "فیسبک": "Facebook", "انسٹاگرام": "Instagram",
  "ٹکٹاک": "TikTok", "گفٹ": "gift", "پیک": "pack", "سائز": "size", "کلر": "color", "ڈیل": "deal", "ایڈریس": "address", "لوکیشن": "location", "اسکول": "school",
  "سکول": "school", "کالج": "college", "ہسپتال": "hospital", "ہوٹل": "hotel", "ریسٹورنٹ": "restaurant", "گاڑی": "gaari", "بائیک": "bike", "کار": "car",
  "اردو": "Urdu", "انگلش": "English", "انگلیش": "English", "انگریزی": "angrezi", "موسک": "mosque", "مسجد": "masjid", "مین": "main", "لاری": "lari",
  "اڈا": "adda", "ایدار": "order", "در": "der", "باد": "abad", "اڈہ": "adda", "اڑا": "adda", "آباد": "abad", "فاروقآباد": "Farooqabad", "پاک": "Pak",
  // everyday words the letter rules get wrong
  "بناتے": "banate", "بناتا": "banata", "بنائیں": "banayein", "ہوتے": "hote", "ہوتا": "hota", "ہوتی": "hoti", "صاف": "saaf", "ساف": "saaf", "رنگ": "rang",
  "دونوں": "dono", "کریں": "karein", "پکی": "pakki", "پکا": "pakka", "مرضی": "marzi", "نام": "naam", "دیر": "der", "لکھائی": "likhai", "قسم": "qism",
  "زبان": "zabaan", "کس": "kis", "پاس": "paas", "بالکل": "bilkul", "تیار": "tayyar", "خود": "khud", "چمکدار": "chamakdar", "چاہیئے": "chahiye", "چاہئے": "chahiye",
  "مطابق": "mutabiq", "پائیدار": "paidar", "بہترین": "behtareen", "قیمت": "qeemat", "سستا": "sasta", "سستی": "sasti", "مناسب": "munasib", "دستیاب": "dastiyab",
  "ضرورت": "zaroorat", "فوری": "fori", "کام": "kaam", "تمام": "tamam", "رابطہ": "rabta", "گاہک": "gahak", "مہنگا": "mehnga", "مزید": "mazeed", "معلومات": "maloomat",
  "حاصل": "hasil", "خریدیں": "khareedein", "خریداری": "khareedari", "آئیے": "aaiye", "تشریف": "tashreef", "لائیں": "layein", "شاندار": "shandaar", "مضبوط": "mazboot",
  "فیصل": "Faisal", "اسلام": "Islam", "حیدر": "Hyder", "ایبٹ": "Abbott", "جیکب": "Jacob", "لاہور": "Lahore", "کراچی": "Karachi", "ملتان": "Multan",
  "پشاور": "Peshawar", "کوئٹہ": "Quetta", "راولپنڈی": "Rawalpindi", "گوجرانوالہ": "Gujranwala", "سیالکوٹ": "Sialkot", "شیخوپورہ": "Sheikhupura", "سرگودھا": "Sargodha",
  "بہاولپور": "Bahawalpur", "سکھر": "Sukkur", "گجرات": "Gujrat", "ساہیوال": "Sahiwal", "اوکاڑہ": "Okara", "قصور": "Kasur", "جہلم": "Jhelum", "مردان": "Mardan",
  "مری": "Murree", "سوات": "Swat", "گلگت": "Gilgit", "سکردو": "Skardu", "ننکانہ": "Nankana", "حافظآباد": "Hafizabad", "ایبٹآباد": "Abbottabad",
  "فاروق": "Farooq", "فاروکہ": "Farooq", "فاروقہ": "Farooq",
};

/** Urdu number words → digits (used for phone numbers read out digit by digit). */
export const NUMBER_WORDS: Record<string, string> = {
  "صفر": "0", "زیرو": "0", "ایک": "1", "دو": "2", "تین": "3", "چار": "4", "پانچ": "5", "چھ": "6", "چھے": "6", "سات": "7", "ساتھ": "7", "آٹھ": "8", "نو": "9", "نؤ": "9",
};

const LETTERS: Record<string, string> = {
  "ا": "a", "آ": "aa", "أ": "a", "ب": "b", "پ": "p", "ت": "t", "ٹ": "t", "ث": "s", "ج": "j", "چ": "ch", "ح": "h", "خ": "kh", "د": "d", "ڈ": "d", "ذ": "z",
  "ر": "r", "ڑ": "r", "ز": "z", "ژ": "zh", "س": "s", "ش": "sh", "ص": "s", "ض": "z", "ط": "t", "ظ": "z", "ع": "a", "غ": "gh", "ف": "f", "ق": "q", "ک": "k",
  "ك": "k", "گ": "g", "ل": "l", "م": "m", "ن": "n", "ں": "n", "و": "o", "ؤ": "o", "ہ": "h", "ھ": "h", "ۂ": "a", "ة": "a", "ء": "", "ی": "i", "ي": "i", "ئ": "",
  "ے": "e", "ۓ": "e", "َ": "a", "ِ": "i", "ُ": "u", "ّ": "", "ْ": "", "ٰ": "a", "ً": "an",
  "۰": "0", "۱": "1", "۲": "2", "۳": "3", "۴": "4", "۵": "5", "۶": "6", "۷": "7", "۸": "8", "۹": "9",
  "،": ",", "۔": ".", "؟": "?", "؛": ";",
};

const CONS = /[bcdfghjklmnpqrstvwxyz]/;
const USER_KEY = "roman-urdu-user-dict";

export function loadUserDict(): Record<string, string> {
  if (typeof localStorage === "undefined") return {};
  try {
    return JSON.parse(localStorage.getItem(USER_KEY) || "{}");
  } catch {
    return {};
  }
}

/** Remember a correction so future transcriptions use it. */
export function learnWord(urdu: string, roman: string) {
  if (!urdu || !roman || !/[؀-ۿ]/.test(urdu)) return;
  const d = loadUserDict();
  d[stripPunct(urdu)] = roman;
  localStorage.setItem(USER_KEY, JSON.stringify(d));
}

const stripPunct = (w: string) => w.replace(/[،۔؟!?.,؛"'()]/g, "");

function ruleBased(word: string): string {
  const chars = Array.from(word);
  let out = "";
  let afterInserted = false;
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const next = chars[i + 1];
    const first = i === 0;
    const last = i === chars.length - 1;
    let r = LETTERS[ch];
    if (r === undefined) {
      out += ch;
      continue;
    }
    if (ch === "ھ") r = "h"; // aspiration: bh, ph, kh…
    if (ch === "و") r = first ? "w" : last ? "o" : next && LETTERS[next] === "a" ? "w" : "o";
    if (ch === "ی" || ch === "ي") r = first ? "y" : last ? "i" : next && "اآ".includes(next) ? "y" : "e";
    if (ch === "ا" && !first) r = "a";
    if (ch === "ہ" && last && i > 0) r = "a";
    if (ch === "ع" && first) r = "a";
    // add an implicit short vowel between two consonants, but keep CVC syllables
    // (no vowel right after a consonant that itself followed an inserted vowel: thanda, not thanada)
    if (out && CONS.test(out[out.length - 1]) && CONS.test(r[0]) && ch !== "ھ" && ch !== "ں" && !afterInserted) {
      out += "a";
      afterInserted = true;
    } else if (CONS.test(r[0] || "")) afterInserted = false;
    out += r;
  }
  return out.replace(/aa+/g, "aa").replace(/ee+/g, "ee").replace(/oo+/g, "oo");
}

export function transliterateWord(word: string, userDict = loadUserDict()): string {
  if (!/[؀-ۿ]/.test(word)) return word;
  const bare = stripPunct(word);
  const trail = word.slice(word.lastIndexOf(bare) + bare.length).replace("۔", ".").replace("؟", "?").replace("،", ",");
  const hit = userDict[bare] || DICT[bare] || LOANWORDS[bare];
  if (hit) return hit + trail;
  // place names ending in آباد / اباد: Farooqabad, Faisalabad, Islamabad, Hyderabad…
  const town = bare.match(/^(.{2,})[آا]باد$/);
  if (town) {
    const stem = transliterateWord(town[1], userDict);
    return stem.charAt(0).toUpperCase() + stem.slice(1).replace(/a$/, "") + "abad" + trail;
  }
  // try splitting common suffixes / prefixes
  for (const suf of ["وں", "یں", "ے", "ی", "ا"]) {
    const stem = DICT[bare.slice(0, -suf.length)] || LOANWORDS[bare.slice(0, -suf.length)];
    if (bare.endsWith(suf) && stem) {
      return stem + (LETTERS[suf] ? ruleBased(suf) : suf === "وں" ? "on" : "ein") + trail;
    }
  }
  return ruleBased(bare) + trail;
}

export function transliterate(text: string): string {
  const d = loadUserDict();
  return text
    .split(/(\s+)/)
    .map((w) => (/\s/.test(w) ? w : transliterateWord(w, d)))
    .join("")
    .replace(/^\s*(\w)/, (m) => m.toUpperCase());
}

export const isUrduScript = (s: string) => /[؀-ۿ]/.test(s);

// ---------------------------------------------------------------------------
// Roman Urdu → Urdu script (for the Urdu text-to-speech voices, which read Urdu script).
// Dictionary first (reverse of the tables above plus common chat spellings), then phonetic rules.

const ROMAN_EXTRA: Record<string, string> = {
  hy: "ہے", he: "ہے", hai: "ہے", ha: "ہے", hain: "ہیں", hn: "ہیں", hen: "ہیں", ap: "آپ", aap: "آپ", apko: "آپ کو", aapko: "آپ کو",
  kia: "کیا", kya: "کیا", kiya: "کیا", ke: "کے", ki: "کی", ka: "کا", ko: "کو", k: "کے", mein: "میں", main: "میں", me: "میں", mai: "میں",
  hum: "ہم", ham: "ہم", nahi: "نہیں", nahin: "نہیں", nai: "نہیں", nhi: "نہیں", acha: "اچھا", achha: "اچھا", achi: "اچھی", ache: "اچھے",
  bohat: "بہت", bahut: "بہت", bht: "بہت", buhat: "بہت", or: "اور", aur: "اور", ye: "یہ", yeh: "یہ", ya: "یا", wo: "وہ", woh: "وہ", wuh: "وہ",
  hamary: "ہمارے", hamare: "ہمارے", hamara: "ہمارا", hamari: "ہماری", krein: "کریں", karen: "کریں", karein: "کریں", kren: "کریں", karo: "کرو",
  kar: "کر", kr: "کر", lye: "لیے", liye: "لیے", liay: "لیے", lie: "لیے", sath: "ساتھ", saath: "ساتھ", sy: "سے", se: "سے", say: "سے",
  par: "پر", pe: "پہ", pr: "پر", bhi: "بھی", b: "بھی", hi: "ہی", tu: "تو", to: "تو", jo: "جو", jab: "جب", ab: "اب", abhi: "ابھی",
  aaj: "آج", aj: "آج", kal: "کل", call: "کال", phone: "فون", fon: "فون", number: "نمبر", numbr: "نمبر", rabta: "رابطہ", raabta: "رابطہ",
  shukriya: "شکریہ", shukria: "شکریہ", assalam: "السلام", salam: "سلام", alaikum: "علیکم", allah: "اللہ", inshallah: "ان شاء اللہ",
  mashallah: "ماشاءاللہ", dukaan: "دکان", dukan: "دکان", office: "آفس", printing: "پرنٹنگ", press: "پریس", design: "ڈیزائن",
  sign: "سائن", board: "بورڈ", boards: "بورڈز", banner: "بینر", flex: "فلیکس", card: "کارڈ", cards: "کارڈز", quality: "کوالٹی",
  order: "آرڈر", rate: "ریٹ", rates: "ریٹس", offer: "آفر", sale: "سیل", free: "فری", delivery: "ڈلیوری", whatsapp: "واٹس ایپ",
  qism: "قسم", kisam: "قسم", tayyar: "تیار", tayar: "تیار", saaf: "صاف", saf: "صاف", pakki: "پکی", paki: "پکی", rang: "رنگ",
  urdu: "اردو", english: "انگلش", dono: "دونوں", donon: "دونوں", zaban: "زبان", zabaan: "زبان", naam: "نام", nam: "نام",
  der: "دیر", kis: "کس", baat: "بات", bat: "بات", khud: "خود", khod: "خود", bilkul: "بالکل", marzi: "مرضی", mutabiq: "مطابق",
  matabiq: "مطابق", har: "ہر", chahiye: "چاہیے", chahye: "چاہیے", chahie: "چاہیے", chaiye: "چاہیے", hamesha: "ہمیشہ",
  behtareen: "بہترین", behtreen: "بہترین", shandar: "شاندار", shandaar: "شاندار", sasta: "سستا", sasti: "سستی", kaam: "کام", kam: "کام",
  ayein: "آئیں", aayein: "آئیں", tashreef: "تشریف", layein: "لائیں", laen: "لائیں", pakistan: "پاکستان", lahore: "لاہور", karachi: "کراچی",
  shadi: "شادی", shaadi: "شادی", mubarak: "مبارک", eid: "عید", khush: "خوش", khushi: "خوشی", visiting: "وزیٹنگ", sab: "سب", kuch: "کچھ", kuchh: "کچھ",
  zaroor: "ضرور", zarur: "ضرور", jaldi: "جلدی", sirf: "صرف", mahine: "مہینے", rupay: "روپے", rupees: "روپے", hazar: "ہزار", hazaar: "ہزار",
  islamabad: "اسلام آباد", faisalabad: "فیصل آباد", farooqabad: "فاروق آباد", farooq: "فاروق", adda: "اڈا", lari: "لاری", stop: "اسٹاپ",
};

let ROMAN_DICT: Record<string, string> | null = null;
function romanDict() {
  if (ROMAN_DICT) return ROMAN_DICT;
  const d: Record<string, string> = {};
  for (const table of [LOANWORDS, DICT])
    for (const [urdu, roman] of Object.entries(table)) {
      const k = roman.toLowerCase();
      if (!/\s/.test(k) && !d[k]) d[k] = urdu;
    }
  ROMAN_DICT = { ...d, ...ROMAN_EXTRA };
  return ROMAN_DICT;
}

const R_DIGRAPHS: [string, string][] = [
  ["kh", "خ"], ["gh", "غ"], ["sh", "ش"], ["ch", "چ"], ["zh", "ژ"], ["th", "تھ"], ["ph", "پھ"], ["bh", "بھ"], ["dh", "دھ"], ["jh", "جھ"], ["rh", "ڑھ"],
];
const R_CONS: Record<string, string> = {
  b: "ب", p: "پ", t: "ت", d: "د", j: "ج", r: "ر", z: "ز", s: "س", f: "ف", q: "ق", k: "ک", g: "گ", l: "ل", m: "م", n: "ن", w: "و", v: "و", h: "ہ", y: "ی", c: "ک", x: "کس",
};

/** Phonetic Roman → Urdu for words not in the dictionaries. */
function romanRule(w: string): string {
  let out = "";
  let i = 0;
  const vowel = (c: string | undefined) => !!c && "aeiou".includes(c);
  while (i < w.length) {
    const first = i === 0;
    const rest = w.slice(i);
    const two = rest.slice(0, 2);
    const last = i + two.length >= w.length;
    // vowels
    if (two === "aa") (out += first ? "آ" : "ا"), (i += 2);
    else if (two === "ee" || two === "ii") (out += first ? "ای" : "ی"), (i += 2);
    else if (two === "oo" || two === "uu") (out += first ? "او" : "و"), (i += 2);
    else if ((two === "ai" || two === "ay" || two === "ey") && last) (out += first ? "اے" : "ے"), (i += 2);
    else if (two === "ai" || two === "ei") (out += first ? "ای" : "ی"), (i += 2);
    else if (two === "au" || two === "ou") (out += first ? "او" : "و"), (i += 2);
    else if (/^(ein|ain|oon|on)$/.test(rest) && !first) (out += rest.startsWith("o") ? "وں" : "یں"), (i = w.length);
    else if (vowel(w[i])) {
      const v = w[i];
      const end = i === w.length - 1;
      if (first) out += v === "a" ? "ا" : v === "i" ? "ا" : v === "u" ? "ا" : v === "e" ? "ای" : "او";
      else if (end) out += v === "a" ? "ا" : v === "i" ? "ی" : v === "e" ? "ے" : "و";
      else if (v === "e") out += "ی";
      else if (v === "o") out += "و";
      // short a / i / u in the middle of a word are not written in Urdu
      i += 1;
    } else {
      const dg = R_DIGRAPHS.find(([r]) => rest.startsWith(r));
      if (dg) (out += dg[1]), (i += 2);
      else {
        // doubled consonants are written once
        if (w[i] === w[i + 1]) i += 1;
        out += R_CONS[w[i]] ?? w[i];
        i += 1;
      }
    }
  }
  return out;
}

/** Convert Roman Urdu (Latin letters) to Urdu script; Urdu-script words, numbers and punctuation pass through. */
export function romanToUrdu(text: string): string {
  const d = romanDict();
  return text
    .split(/(\s+)/)
    .map((tok) => {
      if (/^\s+$/.test(tok) || !/[a-z]/i.test(tok)) return tok;
      const m = tok.match(/^([^a-z0-9]*)([a-z']+)([^a-z]*)$/i);
      if (!m) return tok;
      const [, pre, word, post] = m;
      const lw = word.toLowerCase().replace(/'/g, "");
      const urdu = d[lw] ?? romanRule(lw);
      return pre + urdu + post.replace(/\?/g, "؟").replace(/,/g, "،").replace(/\./g, "۔");
    })
    .join("");
}

/** True when the text is mostly Latin letters (i.e. Roman Urdu or English). */
export const isMostlyLatin = (s: string) => (s.match(/[a-z]/gi)?.length || 0) > (s.match(/[؀-ۿ]/g)?.length || 0);
