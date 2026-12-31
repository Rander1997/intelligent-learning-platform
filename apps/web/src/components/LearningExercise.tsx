"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import type { LearningBlock } from "../lib/learning-content";
import { toAsciiDigits } from "../lib/numeral-policy";
import {
  submitLearningExercise,
  type ExerciseAttemptContext,
  type ExerciseSubmissionResult,
} from "../lib/exercise-runtime";
import styles from "./LearningExercise.module.css";

type ExerciseBlock = Extract<LearningBlock, { type: "exercise" }>;
type Props = {
  exercise: ExerciseBlock;
  context: Omit<ExerciseAttemptContext, "submittedAt">;
  onSubmitted?: (result: ExerciseSubmissionResult) => void;
};

export default function LearningExercise({ exercise, context, onSubmitted }: Props) {
  const inputId = useId();
  const [response, setResponse] = useState("");
  const [result, setResult] = useState<ExerciseSubmissionResult | null>(null);
  const [error, setError] = useState("");
  const [markedForReview, setMarkedForReview] = useState(false);
  const submittedRef = useRef(false);
  const submitted = result !== null;
  const kind = exercise.responseType ?? "text";
  const canRenderInput = kind === "choice" || kind === "numeric" || kind === "text";
  const sourcePages = exercise.citations
    .filter((citation) => citation.pageNumber !== undefined)
    .map((citation) => citation.pageNumber);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitted || submittedRef.current) return;
    submittedRef.current = true;
    setError("");
    let saved: ExerciseSubmissionResult;
    try {
      saved = submitLearningExercise(
        exercise,
        response,
        { ...context, submittedAt: new Date().toISOString() },
        crypto.randomUUID(),
      );
    } catch (cause) {
      submittedRef.current = false;
      setError(cause instanceof Error ? cause.message : "تعذر حفظ المحاولة. حاول مرة أخرى.");
      return;
    }
    setResult(saved);
    try {
      onSubmitted?.(saved);
    } catch {
      setError("حُفظت المحاولة، لكن تعذر تحديث الجزء المرتبط بها في الصفحة.");
    }
  };

  return (
    <section className={styles.card} aria-labelledby={inputId + "-title"} dir="rtl">
      <div className={styles.header}>
        <span className={styles.kicker}>تدريب الدرس</span>
        <span className={styles.responseKind}>
          {kind === "choice" ? "اختيار من متعدد" : kind === "numeric" ? "إجابة عددية" : kind === "text" ? "إجابة كتابية" : "إجابة متخصصة"}
        </span>
      </div>
      <h3 className={styles.prompt} id={inputId + "-title"}>{toAsciiDigits(exercise.prompt)}</h3>

      {canRenderInput ? (
        <form className={styles.form} onSubmit={submit}>
          {kind === "choice" ? (
            <fieldset className={styles.choices} disabled={submitted}>
              <legend className={styles.visuallyHidden}>اختر إجابة واحدة</legend>
              {(exercise.choices ?? []).map((choice, index) => (
                <label className={response === choice ? styles.choiceSelected : styles.choice} key={choice + "-" + index}>
                  <input
                    type="radio"
                    name={inputId}
                    value={choice}
                    checked={response === choice}
                    onChange={() => setResponse(choice)}
                  />
                  <span className={styles.choiceLetter}>{String.fromCharCode(65 + index)}</span>
                  <span>{toAsciiDigits(choice)}</span>
                </label>
              ))}
            </fieldset>
          ) : kind === "numeric" ? (
            <label className={styles.inputLabel} htmlFor={inputId}>
              إجابتك
              <input
                id={inputId}
                className={styles.textInput}
                type="text"
                inputMode="decimal"
                autoComplete="off"
                value={response}
                onChange={(event) => setResponse(event.target.value)}
                disabled={submitted}
                placeholder="اكتب الناتج مع الوحدة إذا طلبها السؤال"
                required
              />
            </label>
          ) : (
            <label className={styles.inputLabel} htmlFor={inputId}>
              إجابتك
              <textarea
                id={inputId}
                className={styles.textArea}
                value={response}
                onChange={(event) => setResponse(event.target.value)}
                placeholder="اكتب إجابتك هنا..."
                rows={4}
                required
                disabled={submitted}
              />
            </label>
          )}
          {error && <p className={styles.error} role="alert">{error}</p>}
          {!submitted ? (
            <button className={styles.submit} type="submit" disabled={!response.trim()}>
              إرسال الإجابة
            </button>
          ) : (
            <div className={styles.completedActions}>
              <span className={styles.savedLocally}>حُفظت المحاولة على هذا الجهاز فقط</span>
              <button className={styles.retry} type="button" onClick={() => {
                setResponse(""); setResult(null); setError(""); setMarkedForReview(false); submittedRef.current = false;
              }}>محاولة جديدة</button>
            </div>
          )}
        </form>
      ) : (
        <div className={styles.notice} role="status">
          هذا التمرين يحتاج إلى أداة متخصصة للإجابة. لن نستخدم حقلاً نصياً بديلاً ثم ندّعي أننا قيّمنا الرسم أو الصوت.
        </div>
      )}

      {result && (
        <div className={result.grading.status === "graded" ? styles.result : styles.review} aria-live="polite">
          <strong>{result.grading.status === "graded" ? "نتيجة المحاولة" : "تحتاج الإجابة إلى مراجعة"}</strong>
          <p>{result.grading.feedback.summary}</p>
          <p className={styles.nextStep}>{result.grading.feedback.nextStep}</p>
          <small>{result.persistence === "saved" ? "سُجلت المحاولة محلياً. لم تتم مزامنتها مع حسابك." : "هذه المحاولة مسجلة مسبقاً على هذا الجهاز."}</small>
        </div>
      )}
      <button
        type="button"
        className={markedForReview ? styles.reviewMarked : styles.markReview}
        aria-pressed={markedForReview}
        onClick={() => setMarkedForReview((value) => !value)}
      >
        {markedForReview ? "إلغاء علامة المراجعة" : "تحديد للمراجعة على هذه الصفحة"}
      </button>
      {sourcePages.length > 0 && (
        <p className={styles.source}>المصدر: صفحة {Array.from(new Set(sourcePages)).join("، ")}</p>
      )}
    </section>
  );
}
