"use client";

import { useMemo, useState } from "react";

type ProblemKind = "pythagorean" | "triangle-area" | "rectangle";
type UnknownKind = "hypotenuse" | "missing-leg";

const numberValue = (value: string) => {
  const parsed = Number(value.replace(",", "."));
  return value.trim() !== "" && Number.isFinite(parsed) && parsed > 0 ? parsed : null;
};
const pretty = (value: number) => Number(value.toFixed(3)).toString();

export default function GeometryProblemBuilder() {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<ProblemKind>("pythagorean");
  const [unknown, setUnknown] = useState<UnknownKind>("hypotenuse");
  const [first, setFirst] = useState("3");
  const [second, setSecond] = useState("4");
  const [third, setThird] = useState("5");
  const [unit, setUnit] = useState("سم");
  const [question, setQuestion] = useState("أوجد قيمة الضلع المجهول.");

  const solution = useMemo(() => {
    const a = numberValue(first);
    const b = numberValue(second);
    const c = numberValue(third);
    if (kind === "pythagorean") {
      if (!a || !b) return { error: "أدخل قيمتين موجبتين وصحيحتين." } as const;
      if (unknown === "hypotenuse") {
        const result = Math.sqrt(a * a + b * b);
        return { result, label: "طول الوتر", steps: [
          `المعطيات: الضلع الأول = ${pretty(a)} ${unit}، والضلع الثاني = ${pretty(b)} ${unit}.`,
          "القانون: الوتر² = الضلع الأول² + الضلع الثاني².",
          `التعويض: الوتر² = ${pretty(a)}² + ${pretty(b)}² = ${pretty(a * a)} + ${pretty(b * b)} = ${pretty(a * a + b * b)}.`,
          `نأخذ الجذر التربيعي للطرفين: الوتر = √${pretty(a * a + b * b)} = ${pretty(result)} ${unit}.`,
          "التحقق: مربع الناتج يساوي مجموع مربعي الضلعين (مع مراعاة التقريب).",
        ] } as const;
      }
      if (!c || c <= a) return { error: "لإيجاد ضلع قائم، أدخل الوتر في الحقل الثالث، ويجب أن يكون أكبر من الضلع المعروف." } as const;
      const radicand = c * c - a * a;
      if (radicand <= 0) return { error: "لا توجد قيمة حقيقية لهذا الضلع. تحقق من أن الوتر أطول من الضلع المعروف." } as const;
      const result = Math.sqrt(radicand);
      return { result, label: "طول الضلع القائم المجهول", steps: [
        `المعطيات: الوتر = ${pretty(c)} ${unit}، والضلع القائم المعروف = ${pretty(a)} ${unit}.`,
        "القانون: الضلع المجهول² = الوتر² − الضلع المعروف².",
        `التعويض: الضلع المجهول² = ${pretty(c)}² − ${pretty(a)}² = ${pretty(c * c)} − ${pretty(a * a)} = ${pretty(radicand)}.`,
        `نأخذ الجذر التربيعي: الضلع المجهول = √${pretty(radicand)} = ${pretty(result)} ${unit}.`,
        `التحقق: ${pretty(a)}² + ${pretty(result)}² ≈ ${pretty(c * c)}.`,
      ] } as const;
    }
    if (kind === "triangle-area") {
      if (!a || !b) return { error: "أدخل طول القاعدة والارتفاع بقيم موجبة." } as const;
      const result = a * b / 2;
      return { result, label: "مساحة المثلث", steps: [
        `المعطيات: القاعدة = ${pretty(a)} ${unit}، والارتفاع العمودي = ${pretty(b)} ${unit}.`,
        "القانون: مساحة المثلث = (القاعدة × الارتفاع) ÷ ٢.",
        `التعويض: المساحة = (${pretty(a)} × ${pretty(b)}) ÷ ٢ = ${pretty(a * b)} ÷ ٢.`,
        `الناتج = ${pretty(result)} ${unit}².`,
        "تنبيه: يجب أن يكون الارتفاع عمودياً على القاعدة، وليس طول الضلع المائل.",
      ] } as const;
    }
    if (!a || !b) return { error: "أدخل الطول والعرض بقيم موجبة." } as const;
    const area = a * b;
    const perimeter = 2 * (a + b);
    return { result: area, label: "المساحة", secondary: `المحيط = ${pretty(perimeter)} ${unit}`, steps: [
      `المعطيات: الطول = ${pretty(a)} ${unit}، والعرض = ${pretty(b)} ${unit}.`,
      "قانون المساحة: الطول × العرض.",
      `المساحة = ${pretty(a)} × ${pretty(b)} = ${pretty(area)} ${unit}².`,
      "قانون المحيط: ٢ × (الطول + العرض).",
      `المحيط = ٢ × (${pretty(a)} + ${pretty(b)}) = ${pretty(perimeter)} ${unit}.`,
    ] } as const;
  }, [first, second, third, kind, unknown, unit]);

  const reset = () => {
    setKind("pythagorean"); setUnknown("hypotenuse"); setFirst("3"); setSecond("4"); setThird("5");
    setQuestion("أوجد قيمة الضلع المجهول.");
  };

  return <aside className="geometry-problem-builder" dir="rtl">
    <button type="button" className="geometry-problem-trigger" onClick={() => setOpen((value) => !value)} aria-expanded={open}>مسألة هندسية جديدة</button>
    {open && <section className="geometry-problem-panel" aria-label="منشئ المسائل الهندسية">
      <header><div><strong>منشئ المسائل الهندسية</strong><p>أدخل المعطيات واختر المطلوب لعرض الحل خطوة بخطوة.</p></div><button type="button" className="geometry-problem-close" onClick={() => setOpen(false)} aria-label="إغلاق">×</button></header>
      <label>نوع المسألة<select value={kind} onChange={(event) => setKind(event.target.value as ProblemKind)}><option value="pythagorean">نظرية فيثاغورس</option><option value="triangle-area">مساحة المثلث</option><option value="rectangle">مساحة ومحيط المستطيل</option></select></label>
      {kind === "pythagorean" && <label>المجهول<select value={unknown} onChange={(event) => setUnknown(event.target.value as UnknownKind)}><option value="hypotenuse">الوتر (معرفة الضلعين القائمين)</option><option value="missing-leg">ضلع قائم (معرفة الوتر وضلع آخر)</option></select></label>}
      <div className="geometry-problem-fields">
        <label>{kind === "pythagorean" ? unknown === "hypotenuse" ? "الضلع القائم الأول" : "الضلع القائم المعروف" : kind === "triangle-area" ? "القاعدة" : "الطول"}<input inputMode="decimal" type="number" min="0" step="any" value={first} onChange={(event) => setFirst(event.target.value)} /></label>
        <label>{kind === "pythagorean" ? unknown === "hypotenuse" ? "الضلع القائم الثاني" : "الوتر" : kind === "triangle-area" ? "الارتفاع العمودي" : "العرض"}<input inputMode="decimal" type="number" min="0" step="any" value={second} onChange={(event) => unknown === "missing-leg" && kind === "pythagorean" ? setThird(event.target.value) : setSecond(event.target.value)} /></label>
        {kind === "pythagorean" && unknown === "missing-leg" && <label>الوتر<input inputMode="decimal" type="number" min="0" step="any" value={third} onChange={(event) => setThird(event.target.value)} /></label>}
      </div>
      <div className="geometry-problem-units"><label>الوحدة<select value={unit} onChange={(event) => setUnit(event.target.value)}><option>سم</option><option>م</option><option>مم</option></select></label><label>صياغة السؤال<input value={question} onChange={(event) => setQuestion(event.target.value)} /></label></div>
      <div className="geometry-problem-question"><span>المطلوب</span><strong>{question || "حدد المطلوب في المسألة."}</strong></div>
      {"error" in solution ? <p className="geometry-problem-error" role="alert">{solution.error}</p> : <div className="geometry-problem-solution" aria-live="polite"><h4>خطوات الحل</h4><ol>{solution.steps.map((step, index) => <li key={index}>{step}</li>)}</ol><div className="geometry-problem-answer"><span>{solution.label}</span><strong>{pretty(solution.result)} {kind === "pythagorean" ? unit : unit + "²"}</strong>{ "secondary" in solution && <small>{solution.secondary}</small>}</div></div>}
      <footer><button type="button" onClick={reset}>إعادة ضبط المثال</button><small>حل رياضي مباشر؛ راجع المعطيات والوحدات قبل اعتماد الإجابة.</small></footer>
    </section>}
  </aside>;
}
