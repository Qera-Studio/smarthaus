// The blog's search, as it compares text: the spellings one Arabic writer uses
// and another does not are read as one.
import { searchText } from "../search-text";

const same = (a: string, b: string) => expect(searchText(a)).toBe(searchText(b));

describe("searchText", () => {
  it("lower-cases Latin text and leaves it otherwise as it is", () => {
    expect(searchText("Smart Lock")).toBe("smart lock");
    expect(searchText("KNX, DALI & Wi-Fi")).toBe("knx, dali & wi-fi");
  });

  it("drops the short vowels, the shadda and the sukun", () => {
    same("الإِضَاءَة", "الإضاءة");
    same("مُدَّة", "مدة");
    expect(searchText("كَامِيرَا")).toBe("كاميرا");
  });

  it("drops the tatweel, which only stretches a word", () => {
    same("الأمـــن", "الأمن");
  });

  it("reads every alef form as a plain alef", () => {
    for (const alef of ["أ", "إ", "آ", "ٱ"]) expect(searchText(`${alef}من`)).toBe("امن");
  });

  it("reads ta marbuta as ha, and alef maqsura as ya", () => {
    same("مكتبة", "مكتبه");
    same("إضاءة", "اضاءه");
    same("مستشفى", "مستشفي");
  });

  it("reads Arabic-Indic digits as the site's Western ones", () => {
    expect(searchText("٢٠٢٦")).toBe("2026");
    expect(searchText("٠١٢٣٤٥٦٧٨٩")).toBe("0123456789");
  });

  it("leaves letters that only look alike apart", () => {
    // Ha and ta marbuta are folded one way only; ya is not folded to alef maqsura.
    expect(searchText("ه")).toBe("ه");
    expect(searchText("ي")).toBe("ي");
    expect(searchText("ت")).toBe("ت");
  });

  it("finds a word typed without its marks inside a title written with them", () => {
    expect(searchText("دليل الإِضاءَة الذكية")).toContain(searchText("اضاءه"));
  });
});
