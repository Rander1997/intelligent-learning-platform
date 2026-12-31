export type WordEquationKind = "add" | "subtract" | "multiply" | "double-add";
export type WordProblemParse =
  | { status: "matched"; kind: WordEquationKind; amount: number; result: number; coefficient: number; equation: string; explanation: string }
  | { status: "computed"; equation: string; answer: string; label: string; steps: string[]; explanation: string; givens?: string[]; unknowns?: string[]; equations?: string[] }
  | { status: "ambiguous"; message: string }
  | { status: "unsupported"; message: string };

const digitMap: Record<string, string> = {
  "\u0660":"0","\u0661":"1","\u0662":"2","\u0663":"3","\u0664":"4","\u0665":"5","\u0666":"6","\u0667":"7","\u0668":"8","\u0669":"9",
  "\u06F0":"0","\u06F1":"1","\u06F2":"2","\u06F3":"3","\u06F4":"4","\u06F5":"5","\u06F6":"6","\u06F7":"7","\u06F8":"8","\u06F9":"9",
};
const numberWords: Record<string, number> = {
  "صفر":0,"واحد":1,"واحدة":1,"واحدا":1,"واحدًا":1,"اثنان":2,"اثنين":2,"اثنتان":2,"اثنتين":2,
  "ثلاثة":3,"ثلاث":3,"اربعة":4,"أربعة":4,"اربع":4,"أربع":4,"خمسة":5,"خمس":5,
  "ستة":6,"ست":6,"سبعة":7,"سبع":7,"ثمانية":8,"ثمان":8,"تسعة":9,"تسع":9,"عشرة":10,"عشر":10,
};
const normalize = (text: string) => text
  .replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (digit) => digitMap[digit] ?? digit)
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

const fmtNumber = (value: number) => Number(value.toFixed(3)).toString();

export function parseArabicWordProblem(input: string): WordProblemParse {
  const text = normalize(input);
  if (text.length < 8) return { status: "ambiguous", message: "اكتب نص المسألة كاملاً حتى أتمكن من فحصه." };
  const nums = valuesIn(text);
  // Contextual arithmetic templates: each requires explicit keywords and two numeric values.
  if (/سرع|بسرعه/.test(text) && /مده|لمده|زمن|ساعتين|ساعه/.test(text) && /مسافه|المسافه|كم قطع|احسب المسافه/.test(text)) {
    if (nums.length < 2) return { status: "ambiguous", message: "تعرفت على مسألة سرعة وزمن، لكن أحتاج قيمة السرعة والزمن." };
    const speed = nums[0], time = nums[1], distance = speed * time;
    return { status: "computed", equation: "المسافة = السرعة × الزمن", answer: `${distance} كم`, label: "المسافة", steps: [`السرعة = ${speed} كم/ساعة.`, `الزمن = ${time} ساعة.`, `المسافة = ${speed} × ${time} = ${distance} كم.`], explanation: "تم التعرف على السرعة والزمن من الكلمات الدالة، ثم تطبيق قانون المسافة." };
  }
  if (/دفاتر|اقلام|كتب|قطع|وحدات/.test(text) && /سعر الواحد|ثمن الواحد|للوحده|للقطعه|للقلم/.test(text) && /المجموع|الثمن الكلي|كم دفع|احسب الثمن/.test(text)) {
    if (nums.length < 2) return { status: "ambiguous", message: "تعرفت على مسألة ثمن كلي، لكن أحتاج الكمية وسعر الوحدة." };
    const quantity = nums[0], unitPrice = nums[1], total = quantity * unitPrice;
    return { status: "computed", equation: "الثمن الكلي = الكمية × سعر الوحدة", answer: `${total}`, label: "الثمن الكلي", steps: [`الكمية = ${quantity}.`, `سعر الوحدة = ${unitPrice}.`, `الثمن الكلي = ${quantity} × ${unitPrice} = ${total}.`], explanation: "تم استخراج الكمية وسعر الوحدة ثم حساب الثمن الكلي." };
  }
  if (/اشتر|شراء/.test(text) && /باع|يبيع|البيع/.test(text) && /ربح|خسر|خساره|الفرق/.test(text)) {
    if (nums.length < 2) return { status: "ambiguous", message: "أحتاج سعر الشراء وسعر البيع كقيمتين واضحتين." };
    const cost = nums[0], selling = nums[1], difference = selling - cost;
    const profit = difference >= 0;
    return { status: "computed", equation: profit ? "الربح = سعر البيع − سعر الشراء" : "الخسارة = سعر الشراء − سعر البيع", answer: `${Math.abs(difference)}`, label: profit ? "الربح" : "الخسارة", steps: [`سعر الشراء = ${cost}.`, `سعر البيع = ${selling}.`, profit ? `الربح = ${selling} − ${cost} = ${difference}.` : `الخسارة = ${cost} − ${selling} = ${Math.abs(difference)}.`], explanation: "تم تحديد الربح أو الخسارة بمقارنة سعر البيع بسعر الشراء." };
  }
  if (/عمر|العمر|عمرين/.test(text) && /مجموع/.test(text) && /الفرق|فرق بين/.test(text) && nums.length >= 2) {
    const total = nums[0], difference = nums[1];
    if (total < 0 || difference < 0 || difference > total) return { status: "ambiguous", message: "تحقق من أن مجموع العمرين موجب وأن الفرق لا يتجاوز المجموع." };
    const older = (total + difference) / 2, younger = (total - difference) / 2;
    return { status: "computed", equation: "الكبير + الصغير = المجموع، والكبير − الصغير = الفرق", answer: `الأكبر = ${fmtNumber(older)}، الأصغر = ${fmtNumber(younger)}`, label: "العمران", steps: [`مجموع العمرين = ${total}، والفرق = ${difference}.`, `العمر الأكبر = (المجموع + الفرق) ÷ \u0662 = (${total} + ${difference}) ÷ \u0662 = ${fmtNumber(older)}.`, `العمر الأصغر = (المجموع − الفرق) ÷ \u0662 = (${total} − ${difference}) ÷ \u0662 = ${fmtNumber(younger)}.`, `التحقق: المجموع ${fmtNumber(older + younger)}، والفرق ${fmtNumber(older - younger)}.`], explanation: "تم استخدام مجموع العمرين والفرق بينهما لإيجاد القيمتين." };
  }
  if (/مجموع عددين|مجموعهما|مجموع العددين/.test(text) && /فرق|الفرق/.test(text) && nums.length >= 2 && !/عمر|العمر/.test(text)) {
    const total = nums[0], difference = nums[1];
    if (total <= 0 || difference < 0 || difference > total) return { status: "ambiguous", message: "تحقق من أن المجموع موجب وأن الفرق لا يتجاوز المجموع." };
    const x = (total + difference) / 2, y = (total - difference) / 2;
    return { status: "computed", equation: "س + ص = المجموع\nس − ص = الفرق", equations: [`س + ص = ${total}`, `س − ص = ${difference}`], givens: [`مجموع العددين = ${total}`, `الفرق بين العددين = ${difference}`], unknowns: ["س: العدد الأكبر", "ص: العدد الأصغر"], answer: `س = ${fmtNumber(x)}، ص = ${fmtNumber(y)}`, label: "العددان", steps: [`نفرض أن س هو العدد الأكبر، وص هو العدد الأصغر.`, `نكتب المعادلتين: س + ص = ${total}، وس − ص = ${difference}.`, `نجمع المعادلتين: \u0662س = ${total + difference}.`, `إذن س = (${total} + ${difference}) ÷ \u0662 = ${fmtNumber(x)}.`, `نعوض في معادلة المجموع: ص = ${total} − ${fmtNumber(x)} = ${fmtNumber(y)}.`, `التحقق: المجموع = ${fmtNumber(x + y)}، والفرق = ${fmtNumber(x - y)}.`], explanation: "استخرج المحلل المجموع والفرق، ثم بنى نظام معادلتين بمجهولين وحله بطريقة الحذف." };
  }
  if (/مجموع عددين|مجموعهما|مجموع العددين/.test(text) && /ضعف|مثلا|مرتين/.test(text) && nums.length >= 1) {
    const total = nums.at(-1)!;
    if (total <= 0) return { status: "ambiguous", message: "يجب أن يكون مجموع العددين موجباً." };
    const smaller = total / 3, larger = 2 * smaller;
    return { status: "computed", equation: "س + ص = المجموع\nس = \u0662ص", equations: [`س + ص = ${total}`, "س = \u0662ص"], givens: [`مجموع العددين = ${total}`, "أحد العددين ضعف الآخر"], unknowns: ["س: العدد الأكبر", "ص: العدد الأصغر"], answer: `س = ${fmtNumber(larger)}، ص = ${fmtNumber(smaller)}`, label: "العددان", steps: [`نفرض أن العدد الأكبر س، والأصغر ص.`, `بما أن الأكبر ضعف الأصغر: س = \u0662ص.`, `ومن المجموع: س + ص = ${total}.`, `نعوض: \u0662ص + ص = ${total}، أي \u0663ص = ${total}.`, `إذن ص = ${fmtNumber(smaller)}، وس = \u0662 × ${fmtNumber(smaller)} = ${fmtNumber(larger)}.`, `التحقق: ${fmtNumber(larger)} + ${fmtNumber(smaller)} = ${total}.`], explanation: "حوّل المحلل علاقة الضعف والمجموع إلى نظام معادلتين بمجهولين." };
  }
  if (/نسبه\s+\d+\s+الي\s+\d+\s+الي\s+\d+/.test(text) && /مجموع/.test(text) && nums.length >= 4) {
    const [a, b, cPart, total] = nums;
    if (a <= 0 || b <= 0 || cPart <= 0 || total <= 0) return { status: "ambiguous", message: "يجب أن تكون أجزاء النسبة والمجموع أعداداً موجبة." };
    const parts = a + b + cPart, unit = total / parts;
    const first = a * unit, second = b * unit, third = cPart * unit;
    return { status: "computed", equation: "س : ص : ع = أجزاء النسبة، وس + ص + ع = المجموع", equations: [`س : ص : ع = ${a} : ${b} : ${cPart}`, `س + ص + ع = ${total}`], givens: [`أجزاء النسبة = ${a} ، ${b} ، ${cPart}`, `المجموع = ${total}`], unknowns: ["س: القيمة الأولى", "ص: القيمة الثانية", "ع: القيمة الثالثة"], answer: `س = ${fmtNumber(first)}، ص = ${fmtNumber(second)}، ع = ${fmtNumber(third)}`, label: "القيم الثلاث", steps: [`مجموع أجزاء النسبة = ${a} + ${b} + ${cPart} = ${parts}.`, `قيمة الجزء الواحد = ${total} ÷ ${parts} = ${fmtNumber(unit)}.`, `القيمة الأولى = ${a} × ${fmtNumber(unit)} = ${fmtNumber(first)}.`, `القيمة الثانية = ${b} × ${fmtNumber(unit)} = ${fmtNumber(second)}.`, `القيمة الثالثة = ${cPart} × ${fmtNumber(unit)} = ${fmtNumber(third)}.`, `التحقق: المجموع = ${fmtNumber(first + second + third)}.`], explanation: "تم استخراج ثلاثة أجزاء للنسبة والمجموع، ثم حساب قيمة الجزء الواحد وتوزيع المجموع." };
  }
  if (/نسبه|نسبة|بنسبه|الى/.test(text) && /مجموع/.test(text) && nums.length >= 3) {
    const firstPart = nums[0], secondPart = nums[1], total = nums[2];
    if (firstPart <= 0 || secondPart <= 0 || total <= 0) return { status: "ambiguous", message: "يجب أن تكون أجزاء النسبة والمجموع أعداداً موجبة." };
    const unit = total / (firstPart + secondPart), firstValue = firstPart * unit, secondValue = secondPart * unit;
    return { status: "computed", equation: `القيمة الأولى : الثانية = ${firstPart} : ${secondPart}`, answer: `${fmtNumber(firstValue)} ، ${fmtNumber(secondValue)}`, label: "القيمتان", steps: [`مجموع أجزاء النسبة = ${firstPart} + ${secondPart} = ${firstPart + secondPart}.`, `قيمة الجزء الواحد = ${total} ÷ ${firstPart + secondPart} = ${fmtNumber(unit)}.`, `القيمة الأولى = ${firstPart} × ${fmtNumber(unit)} = ${fmtNumber(firstValue)}.`, `القيمة الثانية = ${secondPart} × ${fmtNumber(unit)} = ${fmtNumber(secondValue)}.`, `التحقق: المجموع = ${fmtNumber(firstValue + secondValue)}.`], explanation: "تم تقسيم المجموع بحسب عدد أجزاء النسبة." };
  }
  if (/عمر الاب|الاب اكبر|عمرين|مجموع العمر|مجموع عمري/.test(text) && /ضعف|مثلا/.test(text) && /مجموع|يساوي/.test(text)) {
    if (nums.length < 1) return { status: "ambiguous", message: "أحتاج مجموع العمرين كعدد واضح." };
    const total = nums.at(-1)!;
    const child = total / 3, parent = child * 2;
    return { status: "computed", equation: "س + \u0662س = المجموع", answer: `عمر الابن = ${fmtNumber(child)}، عمر الأب = ${fmtNumber(parent)}`, label: "العمران", steps: [`نفرض عمر الابن = س، وعمر الأب = \u0662س.`, `س + \u0662س = ${total}.`, `\u0663س = ${total}، إذن س = ${fmtNumber(child)}.`, `عمر الأب = \u0662 × ${fmtNumber(child)} = ${fmtNumber(parent)}.`, `التحقق: ${fmtNumber(child)} + ${fmtNumber(parent)} = ${total}.`], explanation: "تم تحويل علاقة الضعف ومجموع العمرين إلى معادلة واحدة." };
  }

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
  return { status: "unsupported", message: "لم أتعرف على قالب آمن لهذه المسألة. جرّب صياغة مثل: عدد إذا أضفنا إليه \u0665 أصبح \u0661\u0662، أو أدخل المعادلة يدوياً." };
}
