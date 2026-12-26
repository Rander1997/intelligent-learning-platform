export type WordEquationKind = "add" | "subtract" | "multiply" | "double-add";
export type WordProblemParse =
  | { status: "matched"; kind: WordEquationKind; amount: number; result: number; coefficient: number; equation: string; explanation: string }
  | { status: "ambiguous"; message: string }
  | { status: "unsupported"; message: string };

const digitMap: Record<string, string> = {
  "٠":"0","١":"1","٢":"2","٣":"3","٤":"4","٥":"5","٦":"6","٧":"7","٨":"8","٩":"9",
  "۰":"0","۱":"1","۲":"2","۳":"3","۴":"4","۵":"5","۶":"6","۷":"7","۸":"8","۹":"9",
};
const numberWords: Record<string, number> = {
  "صفر":0,"واحد":1,"واحدة":1,"واحدا":1,"واحدًا":1,"اثنان":2,"اثنين":2,"اثنتان":2,"اثنتين":2,
  "ثلاثة":3,"ثلاث":3,"اربعة":4,"أربعة":4,"اربع":4,"أربع":4,"خمسة":5,"خمس":5,
  "ستة":6,"ست":6,"سبعة":7,"سبع":7,"ثمانية":8,"ثمان":8,"تسعة":9,"تسع":9,"عشرة":10,"عشر":10,
};
const normalize = (text: string) => text
  .replace(/[٠-٩۰-۹]/g, (digit) => digitMap[digit] ?? digit)
  .replace(/[إأآ]/g, "ا")
  .replace(/ى/g, "ي")
  .replace(/[ًٌٍَُِّْـ]/g, "")
  .replace(/[،؛:!?؟.]/g, " ")
  .replace(/\s+/g, " ")
  .trim()
  .toLowerCase();

const valuesIn = (text: string): number[] => {
  const found: Array<{ index: number; value: number }> = [];
  const numberPattern = /(?:^|[^\p{L}\p{N}])([+-]?\d+(?:[.,]\d+)?)(?=$|[^\p{L}\p{N}])/gu;
  for (const match of text.matchAll(numberPattern)) {
    if (match.index !== undefined) found.push({ index: match.index, value: Number(match[1].replace(",", ".")) });
  }
  for (const [word, value] of Object.entries(numberWords)) {
    const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const pattern = new RegExp(`(^|[^\\p{L}])(${escaped})(?=$|[^\\p{L}])`, "gu");
    for (const match of text.matchAll(pattern)) {
      if (match.index !== undefined) found.push({ index: match.index, value });
    }
  }
  return found.sort((a, b) => a.index - b.index).filter((item, index, list) =>
    index === 0 || item.index !== list[index - 1].index
  ).map((item) => item.value);
};

export function parseArabicWordProblem(input: string): WordProblemParse {
  const text = normalize(input);
  if (text.length < 8) return { status: "ambiguous", message: "اكتب نص المسألة كاملاً حتى أتمكن من فحصه." };
  const nums = valuesIn(text);
  if (/ضعف|مثلا عدد|امثال عدد|مرات عدد/.test(text)) {
    const result = nums.at(-1);
    if (result === undefined) return { status: "ambiguous", message: "تعرفت على عبارة تدل على المضاعفة، لكن لم أجد الناتج العددي." };
    const hasAddedAmount = /زائد|اضيف اليه|اضفنا اليه|يزيد بمقدار/.test(text);
    const amount = hasAddedAmount && nums.length >= 2 ? nums[0] : 0;
    const coefficientMatch = text.match(/(ثلاثة|ثلاث|اربعة|أربعة|خمسة|خمس|ستة|ست|سبعة|سبع|ثمانية|ثمان|تسعة|تسع|عشرة|عشر|\d+)\s*(?:امثال|امثال|امثال|مرات)/);
    const coefficient = text.includes("ضعف") ? 2 : coefficientMatch ? (numberWords[coefficientMatch[1]] ?? Number(coefficientMatch[1])) : 2;
    return { status: "matched", kind: hasAddedAmount ? "double-add" : "multiply", amount, result, coefficient, equation: hasAddedAmount ? `${coefficient}x + ${amount} = ${result}` : `${coefficient}x = ${result}`, explanation: "استُدل على معامل العدد من عبارة المضاعفة، وعلى الناتج من نهاية العبارة." };
  }
  const isSubtract = /طرحنا منه|طرح منه|ناقص|انقصنا منه|انقص منه/.test(text);
  const isAdd = /اضفنا اليه|اضفنا له|اضيف اليه|اضيف له|زاد عليه|زائد|مجموع عدد/.test(text);
  if (isSubtract || isAdd) {
    if (nums.length < 2) return { status: "ambiguous", message: "تعرفت على عملية جمع أو طرح، لكن أحتاج مقدار العملية والناتج كرقمين واضحين." };
    const amount = nums[0];
    const result = nums.at(-1)!;
    const kind = isSubtract ? "subtract" : "add";
    return { status: "matched", kind, amount, result, coefficient: 1, equation: kind === "add" ? `x + ${amount} = ${result}` : `x - ${amount} = ${result}`, explanation: "استُدل على العملية من كلمات الجمع أو الطرح، وعلى القيم من الأعداد المذكورة." };
  }
  if (/يساوي|اصبح|اصبحت|كان الناتج|فكان/.test(text) && nums.length >= 1) {
    return { status: "ambiguous", message: "وجدت عدداً وعبارة تشير إلى الناتج، لكن نوع العملية غير واضح. أعد صياغة العلاقة أو اختر نموذجاً يدوياً." };
  }
  return { status: "unsupported", message: "لم أتعرف على قالب آمن لهذه المسألة. جرّب صياغة مثل: عدد إذا أضفنا إليه ٥ أصبح ١٢، أو أدخل المعادلة يدوياً." };
}
