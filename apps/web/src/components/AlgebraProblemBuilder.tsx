"use client";

import { useMemo, useState } from "react";
import { parseArabicWordProblem } from "../lib/arabic-word-problem-parser";

type Mode = "linear" | "system" | "word";
const parse = (raw: string) => {
  const value = Number(raw.replace(",", "."));
  return raw.trim() !== "" && Number.isFinite(value) ? value : null;
};
const fmt = (value: number) => Number(value.toFixed(4)).toString();
const field = (label: string, value: string, set: (v: string) => void) => <label>{label}<input type="number" inputMode="decimal" step="any" value={value} onChange={(event) => set(event.target.value)} /></label>;

export default function AlgebraProblemBuilder() {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<Mode>("linear");
  const [values, setValues] = useState(["2", "3", "1", "9", "1", "2"]);
  const [wordKind, setWordKind] = useState<"add" | "subtract" | "multiply" | "double-add">("add");
  const [story, setStory] = useState("عدد إذا أضفنا إليه \u0662 أصبح \u0663. أوجد العدد.");
  const [parseFeedback, setParseFeedback] = useState("");
  const [suggestedEquation, setSuggestedEquation] = useState("");
  const [computedResult, setComputedResult] = useState<{equation:string;answer:string;label:string;steps:string[];givens?:string[];unknowns?:string[];equations?:string[]}|null>(null);
  const set = (index: number, value: string) => { setValues((current) => current.map((item, i) => i === index ? value : item)); setComputedResult(null); setSuggestedEquation(""); };
  const analyzeStory = () => {
    const parsed = parseArabicWordProblem(story);
    if (parsed.status === "computed") { setComputedResult({ equation: parsed.equation, answer: parsed.answer, label: parsed.label, steps: parsed.steps, givens: parsed.givens, unknowns: parsed.unknowns, equations: parsed.equations }); setSuggestedEquation(parsed.equation); setParseFeedback(parsed.explanation); return; }
    setComputedResult(null);
    if (parsed.status !== "matched") { setParseFeedback(parsed.message); setSuggestedEquation(""); return; }
    if (parsed.kind === "double-add" && parsed.coefficient !== 2) { setParseFeedback("تعرفت على المعامل، لكن هذا النموذج لا يدعم حالياً إلا ضعف العدد. اختر النموذج اليدوي أو أعد صياغة المسألة."); setSuggestedEquation(""); return; }
    setWordKind(parsed.kind);
    setValues((current) => current.map((value, index) => index === 0 ? String(parsed.kind === "multiply" ? parsed.coefficient : parsed.amount) : index === 1 ? String(parsed.result) : value));
    setSuggestedEquation(parsed.equation);
    setParseFeedback(parsed.explanation + " راجع المعادلة المقترحة قبل اعتماد الحل.");
  };
  const solution = useMemo(() => {
    const v = values.map(parse);
    if (mode === "linear") {
      if (v.slice(0, 4).some((item) => item === null)) return { error: "أكمل معاملات المعادلة الأربعة." } as const;
      const [a, b, c, d] = v as number[];
      const coefficient = a - c;
      const constant = d - b;
      const scale = Math.max(1, Math.abs(a), Math.abs(b), Math.abs(c), Math.abs(d));
      if (Math.abs(coefficient) < 1e-10 * scale) {
        return Math.abs(constant) < 1e-10 * scale
          ? { status: "infinite", steps: ["ننقل حدود x إلى طرف والثوابت إلى الطرف الآخر.", "نحصل على \u0660 = \u0660، وهي مساواة صحيحة دائماً.", "إذن للمعادلة عدد لا نهائي من الحلول."] } as const
          : { status: "none", steps: ["ننقل حدود x إلى طرف والثوابت إلى الطرف الآخر.", `نحصل على \u0660 = ${fmt(constant)}، وهي مساواة غير صحيحة.`, "إذن لا يوجد حل يحقق المعادلة."] } as const;
      }
      const x = constant / coefficient;
      return { status: "unique", answer: `x = ${fmt(x)}`, steps: [
        `المعادلة: ${fmt(a)}x + (${fmt(b)}) = ${fmt(c)}x + (${fmt(d)}).`,
        `ننقل حدود x إلى اليسار والثوابت إلى اليمين: (${fmt(a)} − ${fmt(c)})x = ${fmt(d)} − (${fmt(b)}).`,
        `${fmt(coefficient)}x = ${fmt(constant)}.`,
        `نقسم الطرفين على ${fmt(coefficient)}: x = ${fmt(constant)} ÷ ${fmt(coefficient)} = ${fmt(x)}.`,
        `التحقق: الطرف الأيسر = ${fmt(a * x + b)}، والطرف الأيمن = ${fmt(c * x + d)}.`,
      ] } as const;
    }
    if (mode === "system") {
      if (v.some((item) => item === null)) return { error: "أكمل معاملات المعادلتين الستة." } as const;
      const [a, b, c, d, e, f] = v as number[];
      const det = a * e - d * b;
      const detX = c * e - f * b;
      const detY = a * f - d * c;
      const scale = Math.max(1, Math.abs(a * e), Math.abs(d * b), Math.abs(c * e), Math.abs(f * b), Math.abs(a * f), Math.abs(d * c));
      const nearZero = (n: number) => Math.abs(n) <= 1e-10 * scale;
      if (nearZero(det)) {
        const coefficientRankZero = nearZero(a) && nearZero(b) && nearZero(d) && nearZero(e);
        const same = coefficientRankZero ? nearZero(c) && nearZero(f) : nearZero(detX) && nearZero(detY);
        return { status: same ? "infinite" : "none", steps: [
          `المحدد الرئيسي D = (${fmt(a)}×${fmt(e)}) − (${fmt(d)}×${fmt(b)}) = ${fmt(det)}.`,
          "بما أن D = \u0660، فلا يمكن استخدام قاعدة كرامر لإيجاد حل وحيد.",
          same ? "المعادلتان تابعتان لبعضهما؛ يوجد عدد لا نهائي من الحلول." : "المعادلتان متناقضتان؛ لا يوجد زوج (x, y) يحقق المعادلتين معاً.",
        ] } as const;
      }
      const x = detX / det;
      const y = detY / det;
      return { status: "unique", answer: `x = ${fmt(x)} ، y = ${fmt(y)}`, steps: [
        `المعادلتان: ${fmt(a)}x + ${fmt(b)}y = ${fmt(c)}، و${fmt(d)}x + ${fmt(e)}y = ${fmt(f)}.`,
        `D = ae − db = ${fmt(a)}×${fmt(e)} − ${fmt(d)}×${fmt(b)} = ${fmt(det)}.`,
        `Dₓ = ce − fb = ${fmt(c)}×${fmt(e)} − ${fmt(f)}×${fmt(b)} = ${fmt(detX)}.`,
        `Dᵧ = af − dc = ${fmt(a)}×${fmt(f)} − ${fmt(d)}×${fmt(c)} = ${fmt(detY)}.`,
        `حسب قاعدة كرامر: x = Dₓ÷D = ${fmt(x)}، وy = Dᵧ÷D = ${fmt(y)}.`,
        `التحقق: المعادلة الأولى تعطي ${fmt(a * x + b * y)} = ${fmt(c)}، والثانية تعطي ${fmt(d * x + e * y)} = ${fmt(f)}.`,
      ] } as const;
    }
    if (v[0] === null || v[1] === null) return { error: "أدخل القيم العددية المطلوبة." } as const;
    const [n, result] = v as number[];
    let coefficient = 1, constant = 0, equation = "", explanation = "";
    if (wordKind === "add") { constant = n; equation = `x + ${fmt(n)} = ${fmt(result)}`; explanation = "عدد أضفنا إليه مقداراً ثابتاً فكانت النتيجة معروفة."; }
    if (wordKind === "subtract") { constant = -n; equation = `x − ${fmt(n)} = ${fmt(result)}`; explanation = "عدد طرحنا منه مقداراً ثابتاً فكانت النتيجة معروفة."; }
    if (wordKind === "multiply") { coefficient = n; equation = `${fmt(n)}x = ${fmt(result)}`; explanation = "عدد ضُرب في معامل معلوم فأعطى الناتج المعطى."; }
    if (wordKind === "double-add") { coefficient = 2; constant = n; equation = `2x + ${fmt(n)} = ${fmt(result)}`; explanation = "ضعف عدد أضيف إليه مقدار معلوم فأعطى الناتج."; }
    if (coefficient === 0) return { error: "لا يمكن القسمة على صفر في هذا النموذج. اختر معاملاً غير صفري." } as const;
    const x = (result - constant) / coefficient;
    return { status: "unique", answer: `x = ${fmt(x)}`, steps: [
      `نص المسألة: ${story.trim() || explanation}`,
      `نفرض أن العدد المجهول هو x. نمثل المسألة بالمعادلة: ${equation}.`,
      `ننقل المقدار الثابت: ${fmt(coefficient)}x = ${fmt(result - constant)}.`,
      `نقسم على ${fmt(coefficient)}: x = ${fmt(result - constant)} ÷ ${fmt(coefficient)} = ${fmt(x)}.`,
      `التحقق بالتعويض: ${equation.replace("x", `(${fmt(x)})`)}؛ الطرفان متساويان.`,
    ] } as const;
  }, [values, mode, wordKind, story]);

  return <aside className="algebra-problem-builder" dir="rtl">
    <button type="button" className="algebra-problem-trigger" onClick={() => setOpen((v) => !v)} aria-expanded={open}>معادلات ومسائل لفظية</button>
    {open && <section className="algebra-problem-panel" aria-label="منشئ المعادلات الجبرية">
      <header><div><strong>منشئ المعادلات الجبرية</strong><p>كوّن معادلة أو نظاماً من معادلتين، وشاهد خطوات الحل.</p></div><button type="button" onClick={() => setOpen(false)} aria-label="إغلاق">×</button></header>
      <label>نوع التمرين<select value={mode} onChange={(e) => { setMode(e.target.value as Mode); setComputedResult(null); setSuggestedEquation(""); setParseFeedback(""); }}><option value="linear">معادلة خطية بمجهول واحد</option><option value="system">نظام معادلتين بمجهولين</option><option value="word">مسألة لفظية تتحول إلى معادلة</option></select></label>
      {mode === "linear" && <>
        <div className="algebra-equation-preview">ax + b = cx + d</div>
        <div className="algebra-fields">{field("معامل a", values[0], (v) => set(0,v))}{field("الثابت b", values[1], (v) => set(1,v))}{field("معامل c", values[2], (v) => set(2,v))}{field("الثابت d", values[3], (v) => set(3,v))}</div>
      </>}
      {mode === "system" && <>
        <div className="algebra-equation-preview">a₁x + b₁y = c₁<br/>a₂x + b₂y = c₂</div>
        <div className="algebra-fields">{field("a₁", values[0], (v) => set(0,v))}{field("b₁", values[1], (v) => set(1,v))}{field("c₁", values[2], (v) => set(2,v))}{field("a₂", values[3], (v) => set(3,v))}{field("b₂", values[4], (v) => set(4,v))}{field("c₂", values[5], (v) => set(5,v))}</div>
      </>}
      {mode === "word" && <>
        <label>نموذج المسألة<select value={wordKind} onChange={(e) => setWordKind(e.target.value as typeof wordKind)}><option value="add">عدد زائد مقدار معلوم</option><option value="subtract">عدد ناقص مقدار معلوم</option><option value="multiply">عدد مضروب في معامل</option><option value="double-add">ضعف عدد زائد مقدار معلوم</option></select></label>
        <div className="algebra-equation-preview">{suggestedEquation || (wordKind === "add" ? "x + n = r" : wordKind === "subtract" ? "x − n = r" : wordKind === "multiply" ? "n × x = r" : "2x + n = r")}</div>
        {!computedResult && <div className="algebra-fields">{field(wordKind === "multiply" ? "المعامل n" : "المقدار n", values[0], (v) => set(0,v))}{field("الناتج r", values[1], (v) => set(1,v))}</div>}
        <label>اكتب نص المسألة<textarea rows={3} value={story} onChange={(e) => { setStory(e.target.value); setParseFeedback(""); setSuggestedEquation(""); setComputedResult(null); }} /></label>
        <button type="button" className="algebra-analyze-button" onClick={analyzeStory}>تحليل النص واقتراح المعادلة</button>
        {parseFeedback && <p className="algebra-parse-feedback" role="status">{parseFeedback}</p>}
      </>}
      {computedResult ? <div className="algebra-solution" aria-live="polite"><h4>تحليل المسألة وتطبيق القانون</h4><div className="algebra-equation-preview">{computedResult.equation.split("\\n").map((line) => <div key={line}>{line}</div>)}</div>{(computedResult.givens || computedResult.unknowns) && <div className="algebra-extracted-data">{computedResult.givens && <section><strong>المعطيات</strong><ul>{computedResult.givens.map((item) => <li key={item}>{item}</li>)}</ul></section>}{computedResult.unknowns && <section><strong>المجهولات</strong><ul>{computedResult.unknowns.map((item) => <li key={item}>{item}</li>)}</ul></section>}</div>}{computedResult.equations && <div className="algebra-equation-list"><strong>نظام المعادلات</strong>{computedResult.equations.map((equation) => <div key={equation}>{equation}</div>)}</div>}<ol>{computedResult.steps.map((step, i) => <li key={i}>{step}</li>)}</ol><div className="algebra-answer"><span>{computedResult.label}</span><strong>{computedResult.answer}</strong></div></div> : "error" in solution ? <p className="algebra-error" role="alert">{solution.error}</p> : <div className="algebra-solution" aria-live="polite"><h4>الحل خطوة بخطوة</h4><ol>{solution.steps.map((step, i) => <li key={i}>{step}</li>)}</ol><div className="algebra-answer"><span>النتيجة</span><strong>{solution.status === "unique" ? solution.answer : solution.status === "infinite" ? "عدد لا نهائي من الحلول" : "لا يوجد حل"}</strong></div></div>}
      <footer><small>محلل محلي لقوالب محددة؛ راجع المعطيات والمعادلة المقترحة قبل اعتماد النتيجة.</small><button type="button" onClick={() => { setValues(["2","3","1","9","1","2"]); setMode("linear"); setWordKind("add"); }}>إعادة ضبط</button></footer>
    </section>}
  </aside>;
}
