// The interface's own words in both languages (2.1.0): what is code's, not
// Sanity's (CLAUDE.md, "What stays in code"): labels for controls, form
// messages, the error pages, the descriptions of pictures kept in code. Every
// key in both, which TypeScript holds: the Arabic table is typed by the
// English one. The Arabic is a draft for a native speaker's review, as the
// Sanity Arabic is. A Server Component reads it with
// ui(await requestLocale()), a client component with usePage().
import type { Locale } from "../lib/locale";

/** Days as schema.org names them, which is how the Studio stores them. */
type Days = {
  Monday: string;
  Tuesday: string;
  Wednesday: string;
  Thursday: string;
  Friday: string;
  Saturday: string;
  Sunday: string;
};

const en = {
  // How dates are written; Arabic in Western digits (Shivanshu, 2026-12-04).
  intl: "en-GB",
  skipLink: "Skip to main content",
  home: "Home",
  logoHome: "Smarthaus, home",
  backHome: "Back to home",
  back: "Back",
  backToTop: "Back to top",
  comingSoon: "Coming soon",
  // Under a page's own few questions, to the FAQ page (contact, about).
  allQuestions: "All questions",
  // Beside the visit button in a solution page's dark box.
  seePackages: "See the packages",
  loading: "Loading",
  newTab: " (opens in a new tab)",
  whatsapp: "WhatsApp",
  messageWhatsApp: "Message us on WhatsApp",
  pageMessage: (url: string) => `Hi, I have a question about ${url}`,
  errorMessage: "Hi, a page on your site showed an error.",
  // The toggle: the other language, named in itself.
  otherLanguage: { name: "العربية", locale: "ar" as Locale },

  // The error and 404 pages.
  errorTitle: "Something went wrong on our side",
  errorBody: "This page could not be shown. Try again, or reach us directly and we will help.",
  tryAgain: "Try again",
  notFoundTitle: "Page not found",
  notFoundBody: "There is no page at this address.",

  // The nav, the bars and the footer.
  nav: { primary: "Primary", openMenu: "Open menu", closeMenu: "Close menu" },
  navLinks: { "/solutions": "Solutions", "/packages": "Packages", "/about": "About" } as Record<
    string,
    string
  >,
  contactLink: "Contact",
  bookVisit: "Book a site visit",
  // Under a package card's first lines (PricingTiers).
  moreIncludes: (count: number) => `and ${count} more in the comparison`,
  contactBar: "Contact Smarthaus",
  previousContact: "Previous contact",
  nextContact: "Next contact",
  // What /contact's share card shows: the foot of the page's picture alone.
  contactCard: "Sand-coloured villas and date palms along a quiet street, in golden light",
  footer: "Footer",
  legal: "Legal",
  emailAddress: "Email address",

  // The homepage.
  pauseImages: "Pause the images",
  brands: "Brands we work with",
  protocols: "Standards we install",
  hardware: {
    tabs: "Components",
    previous: "Previous component",
    next: "Next component",
    pause: "Pause automatic advance",
  },
  feature: "Feature",

  // The hero's email field and the enquiry form.
  heroLead: {
    label: "Email",
    placeholder: "Enter email",
    done: "Thank you. We will reply by email to arrange your site visit.",
    more: "Tell us more about your home",
    rateLimited: "That is a lot of tries in a short time. Please wait a few minutes and try again.",
    failed: "That did not send. Please try again in a moment.",
  },
  form: {
    // After the label of a field that can be left empty.
    optional: "(optional)",
    checkOne: "Check this before sending:",
    checkMany: "Check these before sending:",
    rateLimited:
      "Several enquiries have come from here in the last few minutes, so this one was not sent. Try again in a few minutes.",
    failed: "That didn’t send.",
    pickUp: "and we’ll pick it up straight away.",
    thanks: (name: string | undefined) => (name ? `Thanks, ${name}.` : "Thanks."),
    callBack: (phone: string | undefined) =>
      phone
        ? `We’ll usually call you on ${phone} during business hours.`
        : "We’ll usually call you during business hours.",
    ratherNotWait:
      "If you’d rather not wait, message us directly. In the meantime, here is what we install.",
    seeInstall: "See what we install",
    company: "Company",
    // The interest field's first option, until one is picked (checklist 86).
    chooseOne: "Choose one",
  },
  formErrors: {
    nameMissing: "Add your name so we know who we're calling.",
    nameLong: (max: number) => `Keep the name to ${max} characters or fewer.`,
    phoneMissing: "Add a phone number so we can call you back.",
    phoneInvalid: "Check the number. It should start with +971 or 05.",
    emailMissing: "Add your email so we can reply.",
    emailInvalid: "Check the email address.",
    interestMissing: "Choose what you are looking for so the right person calls you back.",
    communityLong: (max: number) => `Keep the community to ${max} characters or fewer.`,
    messageLong: (max: string) =>
      `Keep the message to ${max} characters or fewer. We can cover the rest on the call.`,
  },
  // The enquiry form's choices, by their stored value (INTERESTS).
  interests: {
    "Smart home for my villa": "Smart home for my villa",
    "Cameras and security": "Cameras and security",
    Both: "Both",
    "I'm a designer or project manager": "I'm a designer or project manager",
    "Something else": "Something else",
  } as Record<string, string>,

  // Solution pages.
  worksWith: {
    tab: (node: string, centre: string) => `${node}, works with ${centre}`,
    pause: "Pause the animation",
    when: "When",
    then: "Then",
    // A pairing read whole, for a screen reader; trigger and action arrive lower-cased.
    said: (other: string, title: string, trigger: string, action: string, body: string) =>
      `${other}: ${title}. When ${trigger}, then ${action}. ${body}`,
  },

  // The blog.
  blog: {
    searchLabel: "Search articles by title or tag",
    searchPlaceholder: "Search articles",
    search: "Search",
    filterLabel: "Filter by tag",
    allTags: "All tags",
    noMatch: "No articles match that. Try another word, or another tag.",
    clear: "Clear the search",
    related: "Related articles",
    minRead: (minutes: number) => `${minutes} min read`,
    by: "by:",
    tagsLabel: "tags:",
    dateLabel: "date:",
    read: "read:",
    minutes: (minutes: number) => `${minutes} min`,
    found: (count: number) => `${count} ${count === 1 ? "article" : "articles"} found`,
  },
  // The blog's tags, by their stored value (BLOG_TAGS).
  tags: {
    Planning: "Planning",
    Installation: "Installation",
    Security: "Security",
    Networking: "Networking",
    Design: "Design",
    "Everyday use": "Everyday use",
  } as Record<string, string>,

  // The legal pages.
  lastUpdated: "Last updated",
  version: "Version",
  onThisPage: "On this page",
  scrollableTable: "Scrollable table",
  scrollableNamed: (caption: string) => `${caption} (scrollable)`,
  legalSections: (title: string) => `${title} sections`,

  // Opening hours: "Monday to Saturday, 9am to 6pm".
  days: {
    Monday: "Monday",
    Tuesday: "Tuesday",
    Wednesday: "Wednesday",
    Thursday: "Thursday",
    Friday: "Friday",
    Saturday: "Saturday",
    Sunday: "Sunday",
  } as Days,
  dayRange: (from: string, to: string) => `${from} to ${to}`,
  listSeparator: ", ",
  hours: (days: string, opens: string, closes: string) => `${days}, ${opens} to ${closes}`,
  clock: (hour: number, minutes: string, morning: boolean) =>
    `${hour}${minutes}${morning ? "am" : "pm"}`,
  and: " and ",

  // The chat box (2.1.0). It promises a person, so it says so before it is
  // opened, and none of these lines speaks as the staff member: only they
  // write their own words. The visitor is "User" (Shivanshu, 2026-12-12).
  chat: {
    region: "Talk to our team",
    online: (alias: string) => `${alias} is online`,
    person: "A real person, not a bot",
    awayNow: (alias: string) => `${alias} is away`,
    leave: "Leave a question",
    unread: "New reply",
    closeChat: "Close the chat",
    title: (alias: string) => `You’re talking to ${alias}`,
    // Opening times are Dubai's, and say so; message times are the reader's own.
    status: (until: string) => `Here until ${until}, Dubai time`,
    statusAway: (back: string) => `Away · back at ${back}, Dubai time`,
    away: "Away",
    hello: (alias: string) => `Hi, I’m ${alias}.`,
    who: "I answer new enquiries for Smarthaus.",
    ask: "Ask about pricing, timelines or what we can automate in your villa. No name, number or email needed.",
    hereToday: (until: string) => `Here until ${until} today, Dubai time.`,
    backAt: (back: string) => `Back at ${back}, Dubai time.`,
    when: (time: string, inDays: number, day: string) =>
      inDays === 0 ? time : inDays === 1 ? `${time} tomorrow` : `${time} on ${day}`,
    awayTitle: (alias: string, back: string) => `${alias} is back at ${back}`,
    awaySub: (alias: string) =>
      `Dubai time. Leave your question and ${alias} will answer it first thing.`,
    popular: "Popular questions",
    starters: [
      "What does a smart villa cost?",
      "Book a site visit",
      "What can you automate?",
      "I’m an interior designer",
    ],
    followUps: ["Book a site visit", "Get a rough estimate"],
    messages: "Messages",
    you: "You",
    today: "Today",
    yesterday: "Yesterday",
    field: "Your message",
    placeholder: "Ask about your villa…",
    placeholderAway: "Leave another question…",
    send: "Send",
    sending: "Sending…",
    sentAt: (time: string) => `Sent · ${time}`,
    seenBy: (alias: string, time: string) => `Seen by ${alias} · ${time}`,
    // Under a staff reply Claude put into Arabic, on the site, WhatsApp and email.
    translated: "Machine-translated from English",
    notSent: "Not sent · Tap to retry",
    newMessage: "New message",
    failed: "That didn’t send. Try again, or carry on in WhatsApp.",
    rate: "That’s a lot of messages in a short time. Wait a minute, then try again.",
    full: "This chat is full. Carry on in WhatsApp and we’ll pick it up there.",
    private: "Private. No sign-up.",
    preferWhatsApp: "Prefer WhatsApp? Continue there",
    keep: (alias: string) => `${alias}’s replies only show on this page.`,
    move: "Move to WhatsApp",
    moved: "Continued on WhatsApp",
    waText: (alias: string, ref: string) =>
      `Hi ${alias}, continuing from the Smarthaus website chat (ref ${ref}).`,
    // Site pages a reply can link to, shown as a card under it.
    links: {
      "/packages": "Packages and what’s included",
      "/solutions": "Solutions",
      "/designers": "For interior designers",
      "/developers": "For developers",
      "/faq": "Questions and answers",
      "/contact": "Contact us",
      "/about": "About Smarthaus",
    } as Record<string, string>,
    capture: {
      title: "Want the reply after you close this page?",
      sub: "Optional. Used only to answer this question.",
      privacy: "Privacy policy",
      legend: "Send the reply by",
      whatsapp: "WhatsApp",
      email: "Email",
      labelWhatsapp: "WhatsApp number",
      labelEmail: "Email",
      placeholderWhatsapp: "+971 5X XXX XXXX",
      placeholderEmail: "you@example.com",
      submit: "Send me the reply",
      decline: "No thanks, I’ll check back here",
      invalidWhatsapp: "Enter a UAE mobile number, like 054 375 5150.",
      invalidEmail: "Enter an email address, like you@example.com.",
      failed: "That didn’t go through. Try again, or use the WhatsApp link.",
      rate: "Several tries in a short time. Try again later, or use the WhatsApp link.",
      doneWhatsapp: (alias: string) =>
        `Thanks. We’ve messaged you on WhatsApp. Reply there and ${alias} will answer.`,
      doneEmail: (alias: string) => `Thanks. ${alias} will reply by email.`,
      declined: (alias: string) =>
        `${alias}’s reply will show here when you come back to the site.`,
    },
    // A staff reply, to a visitor who asked for it by email.
    email: {
      subject: (alias: string) => `${alias} from Smarthaus answered your question`,
      body: (alias: string, text: string) =>
        `${alias} from Smarthaus replied to your question on smarthaus.ae:\n\n${text}\n\nReply to this email to carry on.\n\nDidn’t ask this on smarthaus.ae? Someone may have typed your address by mistake, so you can ignore this email.`,
    },
  },
};

export type Ui = typeof en;

const ar: Ui = {
  intl: "ar-AE-u-nu-latn",
  skipLink: "تخطَّ إلى المحتوى الرئيسي",
  home: "الرئيسية",
  logoHome: "Smarthaus، الصفحة الرئيسية",
  backHome: "العودة إلى الرئيسية",
  back: "رجوع",
  backToTop: "العودة إلى الأعلى",
  comingSoon: "قريبًا",
  allQuestions: "كل الأسئلة",
  seePackages: "اطّلع على الباقات",
  loading: "جارٍ التحميل",
  newTab: " (تُفتح في علامة تبويب جديدة)",
  whatsapp: "واتساب",
  messageWhatsApp: "راسلنا على واتساب",
  pageMessage: (url: string) => `مرحبًا، لديّ سؤال عن ${url}`,
  errorMessage: "مرحبًا، ظهر خطأ في إحدى صفحات موقعكم.",
  otherLanguage: { name: "English", locale: "en" },

  errorTitle: "حدث خطأ من جهتنا",
  errorBody: "تعذّر عرض هذه الصفحة. حاول مرة أخرى، أو تواصل معنا مباشرة وسنساعدك.",
  tryAgain: "حاول مرة أخرى",
  notFoundTitle: "الصفحة غير موجودة",
  notFoundBody: "لا توجد صفحة على هذا العنوان.",

  nav: { primary: "القائمة الرئيسية", openMenu: "افتح القائمة", closeMenu: "أغلق القائمة" },
  navLinks: { "/solutions": "الحلول", "/packages": "الباقات", "/about": "من نحن" },
  contactLink: "تواصل معنا",
  bookVisit: "احجز زيارة معاينة",
  moreIncludes: (count: number) => `و${count} غيرها في جدول المقارنة`,
  contactBar: "تواصل مع Smarthaus",
  previousContact: "وسيلة التواصل السابقة",
  nextContact: "وسيلة التواصل التالية",
  contactCard: "فلل بلون الرمل وأشجار نخيل على امتداد شارع هادئ، في ضوء ذهبي",
  footer: "تذييل الصفحة",
  legal: "الشؤون القانونية",
  emailAddress: "البريد الإلكتروني",

  pauseImages: "أوقف الصور",
  brands: "العلامات التجارية التي نعمل معها",
  protocols: "المعايير التي نركّبها",
  hardware: {
    tabs: "الأجهزة",
    previous: "الجهاز السابق",
    next: "الجهاز التالي",
    pause: "أوقف التقدّم التلقائي",
  },
  feature: "الميزة",

  heroLead: {
    label: "البريد الإلكتروني",
    placeholder: "بريدك الإلكتروني",
    done: "شكرًا لك. سنردّ عليك بالبريد الإلكتروني لترتيب زيارة المعاينة.",
    more: "أخبرنا المزيد عن منزلك",
    rateLimited: "وصلتنا محاولات كثيرة في وقت قصير. يُرجى الانتظار بضع دقائق ثم المحاولة مرة أخرى.",
    failed: "لم يُرسَل الطلب. يُرجى المحاولة مرة أخرى بعد قليل.",
  },
  form: {
    optional: "(اختياري)",
    checkOne: "راجع هذا قبل الإرسال:",
    checkMany: "راجع هذه قبل الإرسال:",
    rateLimited:
      "وصلتنا عدة طلبات من هنا خلال الدقائق الماضية، لذلك لم يُرسَل هذا الطلب. حاول مرة أخرى بعد بضع دقائق.",
    failed: "لم يُرسَل الطلب.",
    pickUp: "وسنتابعه فورًا.",
    // Isolated, since a name or number in Latin script would turn the line.
    thanks: (name: string | undefined) => (name ? `شكرًا لك يا \u2068${name}\u2069.` : "شكرًا لك."),
    callBack: (phone: string | undefined) =>
      phone
        ? `عادةً ما نتصل بك على الرقم \u2068${phone}\u2069 خلال ساعات العمل.`
        : "عادةً ما نتصل بك خلال ساعات العمل.",
    ratherNotWait: "إن كنت تفضّل ألّا تنتظر، راسلنا مباشرة. وإلى ذلك الحين، هذا ما نركّبه.",
    seeInstall: "تعرّف على ما نركّبه",
    company: "الشركة",
    chooseOne: "اختر واحدًا",
  },
  formErrors: {
    nameMissing: "أضف اسمك لنعرف بمن نتصل.",
    nameLong: (max: number) => `اجعل الاسم ${max} حرفًا أو أقل.`,
    phoneMissing: "أضف رقم هاتف لنعاود الاتصال بك.",
    phoneInvalid: "تحقّق من الرقم. يجب أن يبدأ بـ ‎+971 أو 05.",
    emailMissing: "أضف بريدك الإلكتروني لنردّ عليك.",
    emailInvalid: "تحقّق من عنوان البريد الإلكتروني.",
    interestMissing: "اختر ما تبحث عنه ليتصل بك الشخص المناسب.",
    communityLong: (max: number) => `اجعل اسم المنطقة ${max} حرفًا أو أقل.`,
    messageLong: (max: string) =>
      `اجعل الرسالة ${max} حرف أو أقل. ويمكننا استكمال الباقي خلال المكالمة.`,
  },
  interests: {
    "Smart home for my villa": "منزل ذكي لفيلتي",
    "Cameras and security": "الكاميرات والأمن",
    Both: "كلاهما",
    "I'm a designer or project manager": "أنا مصمم أو مدير مشروع",
    "Something else": "شيء آخر",
  },

  worksWith: {
    tab: (node: string, centre: string) => `${node}، يعمل مع ${centre}`,
    pause: "أوقف الحركة",
    when: "عندما",
    then: "عندها",
    said: (other: string, title: string, trigger: string, action: string, body: string) =>
      `${other}: ${title}. عندما ${trigger}، عندها ${action}. ${body}`,
  },

  blog: {
    searchLabel: "ابحث في المقالات بالعنوان أو الوسم",
    searchPlaceholder: "ابحث في المقالات",
    search: "بحث",
    filterLabel: "صفِّ حسب الوسم",
    allTags: "كل الوسوم",
    noMatch: "لا توجد مقالات مطابقة. جرّب كلمة أخرى أو وسمًا آخر.",
    clear: "امسح البحث",
    related: "مقالات ذات صلة",
    // Two takes the dual (in the genitive after في); three to ten the plural.
    minRead: (minutes: number) =>
      minutes === 2
        ? "قراءة في دقيقتين"
        : `قراءة في ${minutes} ${minutes > 2 && minutes < 11 ? "دقائق" : "دقيقة"}`,
    by: "بقلم:",
    tagsLabel: "الوسوم:",
    dateLabel: "التاريخ:",
    read: "مدة القراءة:",
    minutes: (minutes: number) =>
      minutes === 2 ? "دقيقتان" : `${minutes} ${minutes > 2 && minutes < 11 ? "دقائق" : "دقيقة"}`,
    found: (count: number) =>
      count === 0
        ? "لا توجد مقالات"
        : count === 1
          ? "عُثر على مقال واحد"
          : count === 2
            ? "عُثر على مقالين"
            : `عُثر على ${count} ${count <= 10 ? "مقالات" : "مقالًا"}`,
  },
  tags: {
    Planning: "التخطيط",
    Installation: "التركيب",
    Security: "الأمن",
    Networking: "الشبكات",
    Design: "التصميم",
    "Everyday use": "الاستخدام اليومي",
  },

  lastUpdated: "آخر تحديث",
  version: "الإصدار",
  onThisPage: "في هذه الصفحة",
  scrollableTable: "جدول قابل للتمرير",
  scrollableNamed: (caption: string) => `${caption} (قابل للتمرير)`,
  legalSections: (title: string) => `أقسام ${title}`,

  days: {
    Monday: "الاثنين",
    Tuesday: "الثلاثاء",
    Wednesday: "الأربعاء",
    Thursday: "الخميس",
    Friday: "الجمعة",
    Saturday: "السبت",
    Sunday: "الأحد",
  },
  dayRange: (from: string, to: string) => `من ${from} إلى ${to}`,
  listSeparator: "، ",
  hours: (days: string, opens: string, closes: string) => `${days}، من ${opens} إلى ${closes}`,
  clock: (hour: number, minutes: string, morning: boolean) =>
    `${hour}${minutes} ${morning ? "صباحًا" : "مساءً"}`,
  and: " و",

  // Worded so that nothing agrees with the alias's gender, which the code
  // cannot know: "a message from Sara", not "Sara will message you".
  chat: {
    region: "تحدث مع فريقنا",
    online: (alias: string) => `${alias} هنا الآن`,
    person: "شخص حقيقي، لا روبوت",
    awayNow: (alias: string) => `${alias} خارج الدوام الآن`,
    leave: "اترك سؤالك",
    unread: "رد جديد",
    closeChat: "إغلاق المحادثة",
    title: (alias: string) => `أنت تتحدث مع ${alias}`,
    status: (until: string) => `هنا حتى ${until}، بتوقيت دبي`,
    statusAway: (back: string) => `خارج الدوام · العودة ${back}، بتوقيت دبي`,
    away: "خارج الدوام",
    hello: (alias: string) => `مرحبًا، معك ${alias}.`,
    who: "أرد على الاستفسارات الجديدة لدى Smarthaus.",
    ask: "اسأل عن الأسعار أو المدة أو ما يمكن أتمتته في فيلتك. لا حاجة لذكر اسم أو رقم أو بريد إلكتروني.",
    hereToday: (until: string) => `هنا حتى ${until} اليوم، بتوقيت دبي.`,
    backAt: (back: string) => `العودة ${back}، بتوقيت دبي.`,
    when: (time: string, inDays: number, day: string) =>
      inDays === 0
        ? `الساعة ${time}`
        : inDays === 1
          ? `غدًا الساعة ${time}`
          : `يوم ${day} الساعة ${time}`,
    awayTitle: (alias: string, back: string) => `يمكنك التحدث مع ${alias} ${back}`,
    awaySub: (alias: string) => `بتوقيت دبي. اترك سؤالك وسيصلك الرد من ${alias} أول الصباح.`,
    popular: "أسئلة شائعة",
    starters: [
      "كم تكلفة الفيلا الذكية؟",
      "احجز زيارة معاينة",
      "ما الذي يمكنكم أتمتته؟",
      "أنا مصمم داخلي",
    ],
    followUps: ["احجز زيارة معاينة", "احصل على تقدير تقريبي"],
    messages: "الرسائل",
    you: "أنت",
    today: "اليوم",
    yesterday: "أمس",
    field: "رسالتك",
    placeholder: "اسأل عن فيلتك…",
    placeholderAway: "اترك سؤالًا آخر…",
    send: "إرسال",
    sending: "جارٍ الإرسال…",
    sentAt: (time: string) => `أُرسلت · ${time}`,
    seenBy: (alias: string, time: string) => `شوهدت من ${alias} · ${time}`,
    translated: "مترجمة آليًا من الإنجليزية",
    notSent: "لم تُرسل · اضغط لإعادة المحاولة",
    newMessage: "رسالة جديدة",
    failed: "لم تُرسل الرسالة. حاول مرة أخرى، أو تابع عبر واتساب.",
    rate: "رسائل كثيرة في وقت قصير. انتظر دقيقة ثم حاول مرة أخرى.",
    full: "امتلأت هذه المحادثة. تابع عبر واتساب وسنكمل معك هناك.",
    private: "خاص. بلا تسجيل.",
    preferWhatsApp: "تفضّل واتساب؟ تابع هناك",
    keep: (alias: string) => `الردود من ${alias} تظهر في هذه الصفحة فقط.`,
    move: "انتقل إلى واتساب",
    moved: "تابعت المحادثة على واتساب",
    waText: (alias: string, ref: string) =>
      `مرحبًا ${alias}، أتابع محادثة موقع Smarthaus (المرجع ${ref}).`,
    links: {
      "/packages": "الباقات وما تشمله",
      "/solutions": "الحلول",
      "/designers": "للمصممين الداخليين",
      "/developers": "للمطورين العقاريين",
      "/faq": "الأسئلة الشائعة",
      "/contact": "تواصل معنا",
      "/about": "عن Smarthaus",
    } as Record<string, string>,
    capture: {
      title: "هل تريد الرد بعد إغلاق هذه الصفحة؟",
      sub: "اختياري. يُستخدم فقط للرد على هذا السؤال.",
      privacy: "سياسة الخصوصية",
      legend: "أرسل الرد عبر",
      whatsapp: "واتساب",
      email: "البريد الإلكتروني",
      labelWhatsapp: "رقم واتساب",
      labelEmail: "البريد الإلكتروني",
      placeholderWhatsapp: "+971 5X XXX XXXX",
      placeholderEmail: "you@example.com",
      submit: "أرسل لي الرد",
      decline: "لا شكرًا، سأعود إلى هنا",
      invalidWhatsapp: "أدخل رقم هاتف محمول إماراتيًا، مثل 054 375 5150.",
      invalidEmail: "أدخل عنوان بريد إلكتروني كاملًا.",
      failed: "لم يتم ذلك. حاول مرة أخرى، أو استخدم رابط واتساب.",
      rate: "محاولات كثيرة في وقت قصير. حاول لاحقًا، أو استخدم رابط واتساب.",
      doneWhatsapp: (alias: string) =>
        `شكرًا. أرسلنا إليك رسالة على واتساب. رُدّ عليها وسيصلك الجواب من ${alias} هناك.`,
      doneEmail: (alias: string) => `شكرًا. سيصلك الرد من ${alias} عبر البريد الإلكتروني.`,
      declined: (alias: string) => `سيظهر الرد من ${alias} هنا عندما تعود إلى الموقع.`,
    },
    email: {
      subject: (alias: string) => `ردّ ${alias} من Smarthaus على سؤالك`,
      body: (alias: string, text: string) =>
        `ردّ ${alias} من Smarthaus على سؤالك في smarthaus.ae:\n\n${text}\n\nرُدّ على هذه الرسالة للمتابعة.\n\nلم تسأل هذا في smarthaus.ae؟ ربما كتب أحدهم عنوانك عن طريق الخطأ، فيمكنك تجاهل هذه الرسالة.`,
    },
  },
};

const TABLE: Readonly<Record<Locale, Ui>> = { en, ar };

export const ui = (locale: Locale): Ui => TABLE[locale];
