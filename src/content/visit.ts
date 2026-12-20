// The site-visit form's own data: where a home is likely to be, and each
// emirate's outline. Choices a visitor taps rather than words on the page, so
// they are here with the form, not in Sanity.
import type { Locale } from "../lib/locale";
import type { Emirate, PropertyType } from "../lib/visit-fields";

/** Communities offered under the area field, until one is typed or picked. */
export const AREAS: Readonly<Record<Locale, Readonly<Record<Emirate, readonly string[]>>>> = {
  en: {
    "Abu Dhabi": [
      "Saadiyat Island",
      "Yas Island",
      "Al Reem Island",
      "Al Raha Beach",
      "Khalifa City",
    ],
    Dubai: [
      "Dubai Hills Estate",
      "Arabian Ranches",
      "Palm Jumeirah",
      "Emirates Hills",
      "Jumeirah Golf Estates",
      "DAMAC Hills",
      "Tilal Al Ghaf",
      "Al Barari",
      "Jumeirah Islands",
      "The Springs",
      "The Meadows",
      "Al Furjan",
    ],
    Sharjah: ["Aljada", "Al Zahia", "Tilal City", "Sharjah Waterfront City"],
    Ajman: ["Al Zorah", "Al Yasmeen", "Al Helio"],
    "Umm Al Quwain": ["Al Salamah", "UAQ Marina"],
    "Ras Al Khaimah": ["Al Hamra Village", "Mina Al Arab", "Al Marjan Island"],
    Fujairah: ["Fujairah City", "Dibba", "Al Aqah"],
  },
  ar: {
    "Abu Dhabi": ["جزيرة السعديات", "جزيرة ياس", "جزيرة الريم", "شاطئ الراحة", "مدينة خليفة"],
    Dubai: [
      "دبي هيلز استيت",
      "المرابع العربية",
      "نخلة جميرا",
      "تلال الإمارات",
      "عقارات جميرا للجولف",
      "داماك هيلز",
      "تلال الغاف",
      "البراري",
      "جزر جميرا",
      "الينابيع",
      "المروج",
      "الفرجان",
    ],
    Sharjah: ["الجادة", "الزاهية", "مدينة تلال", "مدينة الشارقة للواجهات المائية"],
    Ajman: ["الزوراء", "الياسمين", "الحليو"],
    "Umm Al Quwain": ["السلمة", "مارينا أم القيوين"],
    "Ras Al Khaimah": ["قرية الحمراء", "ميناء العرب", "جزيرة المرجان"],
    Fujairah: ["مدينة الفجيرة", "دبا", "العقة"],
  },
};

/**
 * Each emirate's outline, for a 48 by 40 box. From Natural Earth, which is in
 * the public domain, simplified to the size of an icon.
 */
export const EMIRATE_OUTLINES: Readonly<Record<Emirate, string>> = {
  "Abu Dhabi":
    "M43.1 10.6 L42.7 15.5 L44.4 15.6 L45.0 17.0 L39.9 18.2 L40.6 20.3 L37.7 27.0 L37.3 31.4 L36.5 32.3 L12.4 29.0 L3.0 16.5 L3.2 13.8 L3.6 15.5 L5.0 15.1 L5.3 17.9 L6.4 18.2 L10.3 17.8 L12.8 15.7 L13.5 16.4 L18.0 16.6 L18.1 16.1 L19.0 16.8 L20.8 16.6 L22.2 17.4 L24.9 17.2 L29.7 15.2 L30.7 13.2 L31.5 13.2 L30.0 12.3 L30.7 11.9 L31.6 12.6 L32.2 10.0 L35.6 7.7 L37.1 11.6 Z",
  Dubai:
    "M9.9 18.8 L11.3 18.0 L11.0 17.0 L12.7 16.9 L15.9 13.0 L21.3 5.2 L22.9 6.9 L22.2 8.4 L23.4 8.0 L23.6 7.2 L22.3 4.1 L23.2 3.0 L25.5 3.7 L28.6 3.0 L35.1 8.1 L36.4 9.8 L37.6 15.4 L36.0 17.7 L37.8 22.7 L38.6 28.7 L38.2 31.6 L28.2 36.4 L16.1 36.6 L9.4 19.1 Z",
  Sharjah:
    "M35.7 25.4 L32.8 25.5 L29.1 28.9 L29.1 36.9 L24.3 36.3 L24.7 33.8 L23.9 28.5 L22.4 24.2 L23.8 22.0 L22.3 16.6 L16.0 11.5 L13.3 12.1 L11.3 11.5 L12.8 10.8 L12.8 9.4 L13.6 9.5 L15.0 7.9 L18.4 9.2 L22.0 9.1 L22.7 6.9 L17.6 5.2 L18.5 3.0 L26.0 7.4 L28.2 9.5 L30.0 12.7 L33.1 12.0 L33.2 9.9 L33.9 9.8 L34.6 10.7 L35.4 8.3 L36.7 8.5 L35.3 11.5 L36.1 14.9 L34.8 16.5 L35.8 18.2 L34.7 21.3 Z",
  Ajman:
    "M3.0 23.4 L5.9 19.4 L7.2 19.4 L8.1 22.1 L9.2 22.2 L11.3 17.8 L12.7 19.4 L16.7 8.8 L19.2 10.6 L22.5 11.3 L29.9 15.2 L42.0 17.4 L45.0 19.3 L42.3 26.7 L40.5 30.0 L38.0 31.2 L20.9 30.3 L13.8 28.7 L7.7 26.5 Z",
  "Umm Al Quwain":
    "M7.5 16.2 L9.1 11.8 L11.7 9.9 L9.6 13.6 L10.1 14.7 L11.3 15.2 L16.4 14.1 L18.8 8.7 L22.2 5.4 L25.0 4.4 L25.9 3.0 L30.4 6.2 L32.6 13.3 L33.3 18.6 L37.4 23.7 L36.7 26.7 L40.5 30.8 L38.7 31.3 L39.1 35.1 L34.3 37.0 L31.3 36.6 L30.2 35.3 L28.2 30.0 L23.5 25.6 L16.3 22.2 Z",
  "Ras Al Khaimah":
    "M31.7 3.0 L33.0 5.7 L32.5 12.0 L31.2 14.4 L32.5 17.1 L31.3 18.5 L31.7 21.9 L28.1 22.7 L24.0 25.6 L24.8 29.4 L30.0 29.3 L30.7 30.7 L29.2 32.8 L30.8 33.7 L31.1 34.9 L29.1 36.3 L24.4 34.2 L23.2 37.0 L20.5 33.9 L20.9 32.4 L18.8 29.7 L17.3 23.4 L15.0 21.7 L20.4 18.2 L23.8 14.4 L22.9 16.5 L23.5 16.7 L24.1 13.9 L26.7 10.9 L27.1 9.4 L25.8 10.6 L28.6 3.6 Z",
  Fujairah:
    "M30.5 28.3 L28.6 29.7 L26.6 30.1 L25.9 28.6 L23.3 28.0 L22.3 28.6 L21.2 29.9 L24.8 31.0 L22.5 33.4 L22.0 35.6 L20.6 36.9 L11.3 36.4 L11.4 34.4 L10.6 32.1 L12.7 29.8 L11.0 28.2 L12.3 24.4 L14.2 26.3 L18.4 27.4 L21.8 25.1 L21.4 23.0 L19.5 22.8 L18.7 21.6 L21.0 18.5 L20.8 16.8 L19.3 15.1 L16.7 16.2 L11.2 15.8 L10.1 8.2 L13.8 7.1 L16.7 4.4 L19.0 4.5 L22.9 3.0 L25.5 4.0 L26.7 6.1 L27.8 6.4 L31.8 5.4 L36.1 7.1 L38.2 13.2 L37.8 21.2 L31.3 26.1 Z",
};

/** Each kind of property's drawing, for a 24 by 24 box. From the design. */
export const PROPERTY_DRAWINGS: Readonly<Record<PropertyType, string>> = {
  Villa: "M3 21h18M5 21V10l7-6 7 6v11M10 21v-5h4v5",
  Townhouse: "M2 21h20M3 21v-9l4.5-4 4.5 4v9M12 21v-9l4.5-4 4.5 4v9",
  Apartment: "M5 21V3h14v18M3 21h18M9 7h1M14 7h1M9 11h1M14 11h1M9 15h1M14 15h1",
  Penthouse: "M6 21V9h12v12M4 21h16M8 9V5h8v4M10 13h1M13 13h1M10 17h1M13 17h1",
  Commercial: "M3 21h18M4 21V8h16v13M9 8V4h6v4M8 12h2M14 12h2M8 16h2M14 16h2",
  Other:
    "M4 12a1 1 0 1 0 2 0a1 1 0 1 0-2 0M11 12a1 1 0 1 0 2 0a1 1 0 1 0-2 0M18 12a1 1 0 1 0 2 0a1 1 0 1 0-2 0",
};
