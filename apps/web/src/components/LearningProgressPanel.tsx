"use client";

import { useCallback, useEffect, useState } from "react";
import { loadLocalLearningAttempts } from "@/lib/local-learning-attempt-store";
import {
  buildLearningProgressOverview,
  type LearningProgressOverview,
  type SkillProgressCard,
} from "@/lib/learning-progress";
import styles from "./LearningProgressPanel.module.css";

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("ar-IQ", {
    day: "numeric", month: "long", year: "numeric",
  }).format(new Date(value));
}

function statusLabel(skill: SkillProgressCard): string {
  switch (skill.progress.status) {
    case "mastered": return "متقنة";
    case "provisional": return "تقدم أولي";
    case "practicing": return "قيد التدريب";
    case "needs-review": return "تحتاج مراجعة";
    default: return "لم تبدأ";
  }
}

export default function LearningProgressPanel() {
  const [overview, setOverview] = useState<LearningProgressOverview | null>(null);
  const [loadError, setLoadError] = useState("");

  const refresh = useCallback(() => {
    try {
      const stored = loadLocalLearningAttempts();
      setOverview(buildLearningProgressOverview(
        stored.attempts, new Date().toISOString(), stored.recoveryRequired,
      ));
      setLoadError("");
    } catch {
      setLoadError("تعذر قراءة سجل التعلّم من هذا الجهاز.");
    }
  }, []);

  useEffect(() => {
    refresh();
    const onStorage = () => refresh();
    const onFocus = () => refresh();
    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", onFocus);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", onFocus);
    };
  }, [refresh]);

  return (
    <section className={styles.panel} aria-labelledby="learning-progress-title" dir="rtl">
      <div className={styles.heading}>
        <div>
          <span className={styles.kicker}>تقدّمك الفعلي</span>
          <h2 id="learning-progress-title">ما الذي أتقنته؟</h2>
          <p>نقيس الفهم من المحاولات المستقلة المتكررة، لا من إجابة صحيحة واحدة.</p>
        </div>
        <button className={styles.refresh} type="button" onClick={refresh}>تحديث السجل</button>
      </div>

      {loadError && <p className={styles.warning} role="alert">{loadError}</p>}
      {!overview ? (
        <p className={styles.muted}>جارٍ قراءة سجل التعلّم...</p>
      ) : overview.recoveryRequired ? (
        <div className={styles.warning} role="alert">
          <strong>سجل المحاولات يحتاج إلى استعادة.</strong>
          <p>لم نغيّر البيانات المتضررة أو نستبدلها. أوقفنا إضافة محاولات جديدة حتى تُراجع نسخة الاستعادة.</p>
        </div>
      ) : overview.totalAttempts === 0 ? (
        <div className={styles.empty}>
          <strong>ستظهر مهاراتك هنا بعد أول تمرين.</strong>
          <p>ابدأ من مكتبة المناهج، وحاول حل التمارين دون مساعدة حتى نبني صورة دقيقة عن تقدمك.</p>
          <a href="/curriculum">اذهب إلى المناهج</a>
        </div>
      ) : (
        <>
          <div className={styles.metrics}>
            <div><strong>{overview.masteredSkills}</strong><span>مهارات متقنة</span></div>
            <div><strong>{overview.practicingSkills}</strong><span>مهارات قيد التعلّم</span></div>
            <div><strong>{overview.dueReviews}</strong><span>مراجعات مستحقة</span></div>
            <div><strong>{overview.totalAttempts}</strong><span>إجمالي المحاولات</span></div>
          </div>

          {overview.skillsNeedingReview > 0 && (
            <p className={styles.reviewNotice}>
              توجد {overview.skillsNeedingReview} مهارة مرتبطة بإجابة تحتاج إلى مراجعة. لن نحتسبها إتقاناً قبل التحقق منها.
            </p>
          )}

          <div className={styles.skillList}>
            {overview.skills.slice(0, 8).map((skill) => (
              <article className={styles.skill} key={skill.skillId}>
                <div className={styles.skillTop}>
                  <strong>{skill.displayName}</strong>
                  <span className={skill.progress.status === "mastered" ? styles.mastered : skill.progress.status === "needs-review" ? styles.needsReview : styles.status}>
                    {statusLabel(skill)}
                  </span>
                </div>
                <div className={styles.evidence}>
                  <span>{skill.progress.independentCorrect}/{skill.progress.masteryEvidence.requiredIndependentCorrect} إجابات مستقلة صحيحة</span>
                  <span>{skill.progress.distinctIndependentStudyDays}/{skill.progress.masteryEvidence.requiredStudyDays} أيام تدريب</span>
                </div>
                <p className={styles.explanation}>
                  {skill.progress.status === "mastered"
                    ? "تحققت شروط الإتقان الحالية. استمر بالمراجعة للحفاظ على المهارة."
                    : skill.progress.status === "needs-review"
                      ? "هناك إجابة تنتظر التحقق؛ لا تُحتسب ضمن الإتقان."
                      : skill.reviewDue
                        ? "حان موعد مراجعة هذه المهارة."
                        : "الإجابات التي تستخدم تلميحات أو أمثلة لا تُحتسب دليلاً على الإتقان المستقل."}
                </p>
                <small className={styles.lastAttempt}>آخر محاولة: {formatDate(skill.latestAttempt.submittedAt)}</small>
              </article>
            ))}
          </div>
          {overview.skills.length > 8 && (
            <p className={styles.more}>يعرض الملخص أحدث 8 مهارات من أصل {overview.skills.length}.</p>
          )}
          <p className={styles.privacy}>سجل التعلّم المعروض محفوظ محلياً على هذا الجهاز، وليس متزامناً مع حساب سحابي.</p>
        </>
      )}
    </section>
  );
}
