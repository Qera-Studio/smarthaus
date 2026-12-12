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
  notFoundBody: "Oops, looks like this page does not exist.",

  // The nav, the bars and the footer.
  nav: { primary: "Primary", openMenu: "Open menu", closeMenu: "Close menu" },
  navLinks: { "/solutions": "Solutions", "/packages": "Packages", "/about": "About" } as Record<
    string,
    string
  >,
  bookVisit: "Book a site visit",
  // Under a package card's first lines (PricingTiers).
  moreIncludes: (count: number) => `and ${count} more in the comparison`,
  contactBar: "Contact Smarthaus",
  previousContact: "Previous contact",
  nextContact: "Next contact",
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
  },
  pricingTable: "Feature comparison (scrollable)",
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
  },
  formErrors: {
    nameMissing: "Add your name so we know who we're calling.",
    nameLong: (max: number) => `Keep the name to ${max} characters or fewer.`,
    phoneMissing: "Add a phone number so we can call you back.",
    phoneInvalid: "Check the number. It should start with +971 or 05.",
    emailMissing: "Add your email so we can reply.",
    emailInvalid: "Check the email address.",
    consentMissing: "Please confirm you would like us to contact you about your enquiry.",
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
    when: "When",
    then: "Then",
    pairs: (list: string, one: boolean) =>
      `Works with ${list}, in the same app. ${one ? "Pick it" : "Pick one"} to see what the two do together.`,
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
    online: (alias: string) => `${alias} is online`,
    person: "A real person, not a bot",
    unread: "New reply",
    closeChat: "Close the chat",
    title: (alias: string) => `You’re talking to ${alias}`,
    here: (until: string) => `A real person at Smarthaus, here until ${until}`,
    away: "A real person at Smarthaus, away now",
    wallpaper: "A real person, not AI",
    intro: (alias: string) =>
      `Replies here come from ${alias} in person. You don’t need to give a name, number or email to ask.`,
    messages: "Messages",
    user: "User",
    field: "Your message",
    placeholder: "Type a message",
    send: "Send",
    ticks: {
      pending: "Sending",
      sent: "Sent",
      delivered: "Delivered",
      read: "Read",
      failed: "Not sent",
    },
    failed: "That didn’t send. Try again, or carry on in WhatsApp.",
    rate: "That’s a lot of messages in a short time. Wait a minute, then try again.",
    full: "This chat is full. Carry on in WhatsApp and we’ll pick it up there.",
    closed: "We’re away now. Carry on in WhatsApp and we’ll answer when we’re back.",
    handoff: {
      open: "Carry on in WhatsApp",
      lead: (alias: string) =>
        `Give us your mobile number and ${alias} will message you on WhatsApp.`,
      label: "Your mobile number",
      submit: "Continue",
      cancel: "Not now",
      notice: "We’ll message this number on WhatsApp to carry on this chat.",
      privacy: "Privacy policy",
      invalid: "Enter a UAE mobile number, like 054 375 5150.",
      failed: "That didn’t go through. Try again, or use the WhatsApp link.",
      rate: "Several numbers in a short time. Try again later, or use the WhatsApp link.",
      sent: (alias: string) =>
        `${alias} will message you on WhatsApp. You can keep writing here too.`,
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
  notFoundBody: "يبدو أن هذه الصفحة غير موجودة.",

  nav: { primary: "القائمة الرئيسية", openMenu: "افتح القائمة", closeMenu: "أغلق القائمة" },
  navLinks: { "/solutions": "الحلول", "/packages": "الباقات", "/about": "من نحن" },
  bookVisit: "احجز زيارة للموقع",
  moreIncludes: (count: number) => `و${count} غيرها في جدول المقارنة`,
  contactBar: "تواصل مع Smarthaus",
  previousContact: "وسيلة التواصل السابقة",
  nextContact: "وسيلة التواصل التالية",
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
  },
  pricingTable: "مقارنة الميزات (قابلة للتمرير)",
  feature: "الميزة",

  heroLead: {
    label: "البريد الإلكتروني",
    placeholder: "أدخل بريدك الإلكتروني",
    done: "شكرًا لك. سنردّ عليك بالبريد الإلكتروني لترتيب زيارة الموقع.",
    more: "أخبرنا المزيد عن منزلك",
    rateLimited: "وصلتنا محاولات كثيرة في وقت قصير. يُرجى الانتظار بضع دقائق ثم المحاولة مرة أخرى.",
    failed: "لم يُرسَل الطلب. يُرجى المحاولة مرة أخرى بعد قليل.",
  },
  form: {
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
  },
  formErrors: {
    nameMissing: "أضف اسمك لنعرف بمن نتصل.",
    nameLong: (max: number) => `اجعل الاسم ${max} حرفًا أو أقل.`,
    phoneMissing: "أضف رقم هاتف لنعاود الاتصال بك.",
    phoneInvalid: "تحقّق من الرقم. يجب أن يبدأ بـ ‎+971 أو 05.",
    emailMissing: "أضف بريدك الإلكتروني لنردّ عليك.",
    emailInvalid: "تحقّق من عنوان البريد الإلكتروني.",
    consentMissing: "يُرجى تأكيد رغبتك في أن نتواصل معك بشأن طلبك.",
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
    when: "عندما",
    then: "عندها",
    pairs: (list: string, one: boolean) =>
      `يعمل مع ${list}، في التطبيق نفسه. ${one ? "اختره" : "اختر واحدًا"} لترى ما يفعله الاثنان معًا.`,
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
    online: (alias: string) => `${alias} هنا الآن`,
    person: "شخص حقيقي، لا روبوت",
    unread: "رد جديد",
    closeChat: "إغلاق المحادثة",
    title: (alias: string) => `أنت تتحدث مع ${alias}`,
    here: (until: string) => `شخص حقيقي من Smarthaus، متاح حتى ${until}`,
    away: "شخص حقيقي من Smarthaus، غير متاح الآن",
    wallpaper: "شخص حقيقي، لا ذكاء اصطناعي",
    intro: (alias: string) =>
      `الردود هنا من ${alias} شخصيًا. لا تحتاج إلى ذكر اسم أو رقم أو بريد إلكتروني لتسأل.`,
    messages: "الرسائل",
    user: "المستخدم",
    field: "رسالتك",
    placeholder: "اكتب رسالة",
    send: "إرسال",
    ticks: {
      pending: "جارٍ الإرسال",
      sent: "أُرسلت",
      delivered: "وصلت",
      read: "قُرئت",
      failed: "لم تُرسل",
    },
    failed: "لم تُرسل الرسالة. حاول مرة أخرى، أو تابع عبر واتساب.",
    rate: "رسائل كثيرة في وقت قصير. انتظر دقيقة ثم حاول مرة أخرى.",
    full: "امتلأت هذه المحادثة. تابع عبر واتساب وسنكمل معك هناك.",
    closed: "نحن خارج أوقات العمل الآن. تابع عبر واتساب وسنرد عليك عند عودتنا.",
    handoff: {
      open: "تابع عبر واتساب",
      lead: (alias: string) => `أعطنا رقم هاتفك المحمول وستصلك رسالة من ${alias} عبر واتساب.`,
      label: "رقم هاتفك المحمول",
      submit: "متابعة",
      cancel: "ليس الآن",
      notice: "سنراسل هذا الرقم عبر واتساب لمتابعة هذه المحادثة.",
      privacy: "سياسة الخصوصية",
      invalid: "أدخل رقم هاتف محمول إماراتيًا، مثل 054 375 5150.",
      failed: "لم يتم ذلك. حاول مرة أخرى، أو استخدم رابط واتساب.",
      rate: "أرقام كثيرة في وقت قصير. حاول لاحقًا، أو استخدم رابط واتساب.",
      sent: (alias: string) =>
        `ستصلك رسالة من ${alias} عبر واتساب. ويمكنك مواصلة الكتابة هنا أيضًا.`,
    },
  },
};

const TABLE: Readonly<Record<Locale, Ui>> = { en, ar };

export const ui = (locale: Locale): Ui => TABLE[locale];
