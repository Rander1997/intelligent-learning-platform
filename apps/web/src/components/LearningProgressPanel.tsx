"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { exportLocalLearningAttemptsArchive, loadLocalLearningAttempts, readLocalLearningAttemptsBackup, restoreLocalLearningAttemptsFromBackupSafely } from "@/lib/local-learning-attempt-store";
import {
  buildLearningProgressOverview,
  type LearningProgressOverview,
  type SkillProgressCard,
} from "@/lib/learning-progress";
import styles from "./LearningProgressPanel.module.css";

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("ar-IQ-u-nu-latn", {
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
  const [hasBackup, setHasBackup] = useState(false);
  const [recoveryMessage, setRecoveryMessage] = useState("");
  const [skillQuery, setSkillQuery] = useState("");
  const [showAllSkills, setShowAllSkills] = useState(false);

  const refresh = useCallback(() => {
    try {
      const stored = loadLocalLearningAttempts();
      setHasBackup(Boolean(readLocalLearningAttemptsBackup()));
      setOverview(buildLearningProgressOverview(
        stored.attempts, new Date().toISOString(), stored.recoveryRequired,
      ));
      setLoadError("");
    } catch {
      setLoadError("تعذر قراءة سجل التعلّم من هذا الجهاز.");
    }
  }, []);

  const downloadArchive = useCallback(() => {
    try {
      const archive = exportLocalLearningAttemptsArchive();
      const blob = new Blob([archive], { type: "application/json;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "rander-learning-history-" + new Date().toISOString().slice(0, 10) + ".json";
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setRecoveryMessage("تم تجهيز نسخة التصدير على جهازك.");
    } catch {
      setRecoveryMessage("تعذر إنشاء ملف التصدير؛ تحقق من مساحة التخزين وحاول مجدداً.");
    }
  }, []);

  const visibleSkills = useMemo(() => {
    const query = skillQuery.trim().toLocaleLowerCase();
    if (!overview) return [];
    if (!query) return overview.skills;
    return overview.skills.filter((skill) =>
      skill.displayName.toLocaleLowerCase().includes(query) ||
      skill.skillId.toLocaleLowerCase().includes(query) ||
      skill.subjectId.toLocaleLowerCase().includes(query) ||
      (skill.curriculumId ?? "").toLocaleLowerCase().includes(query) ||
      (skill.textbookEditionId ?? "").toLocaleLowerCase().includes(query) ||
      statusLabel(skill).toLocaleLowerCase().includes(query)
    );
  }, [overview, skillQuery]);

  const restoreBackup = useCallback(() => {
    try {
      const result = restoreLocalLearningAttemptsFromBackupSafely();
      setRecoveryMessage(result.preservedCorruptSnapshot
        ? "استُعيدت آخر نسخة سليمة، واحتُفظ بالسجل التالف في مساحة الاسترداد."
        : "استُعيدت آخر نسخة سليمة بنجاح.");
      refresh();
    } catch (error) {
      setRecoveryMessage(error instanceof Error ? error.message : "تعذرت استعادة النسخة.");
    }
  }, [refresh]);

  useEffect(() => {
    refresh();
    const onStorage = () => refresh();
    const onFocus = () => refresh();
    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", onFocus);
    window.addEventListener("rander:learning-attempts-changed", onFocus);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("rander:learning-attempts-changed", onFocus);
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
        <div className={styles.actions}><button className={styles.export} type="button" onClick={downloadArchive}>تنزيل نسخة احتياطية</button><button className={styles.refresh} type="button" onClick={refresh}>تحديث السجل</button></div>
      </div>

      {loadError && <p className={styles.warning} role="alert">{loadError}</p>}
      {recoveryMessage && <p className={styles.recoveryMessage} role="status">{recoveryMessage}</p>}
      {!overview ? (
        <p className={styles.muted}>جارٍ قراءة سجل التعلّم...</p>
      ) : overview.recoveryRequired ? (
        <div className={styles.warning} role="alert">
          <strong>سجل المحاولات يحتاج إلى استعادة.</strong>
          <p>لم نغيّر البيانات المتضررة أو نستبدلها. أوقفنا إضافة محاولات جديدة حتى تُراجع نسخة الاستعادة.</p>
          <div className={styles.recoveryActions}>
            {hasBackup && <button className={styles.restore} type="button" onClick={restoreBackup}>استعادة آخر نسخة سليمة</button>}
            <button className={styles.export} type="button" onClick={downloadArchive}>تنزيل السجل وبيانات الاسترداد</button>
          </div>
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

          <div className={styles.skillTools}>
            <label className={styles.searchWrap}>
              <span className={styles.srOnly}>ابحث عن مهارة</span>
              <input
                type="search"
                value={skillQuery}
                onChange={(event) => { setSkillQuery(event.target.value); setShowAllSkills(false); }}
                placeholder="ابحث بالمهارة أو المادة أو المنهج أو الطبعة"
                aria-label="ابحث بالمهارة أو المادة أو المنهج أو الطبعة"
              />
            </label>
            {visibleSkills.length > 8 && (
              <button className={styles.showAll} type="button" onClick={() => setShowAllSkills((value) => !value)}>
                {showAllSkills ? "عرض أقل" : "عرض جميع المهارات (" + visibleSkills.length + ")"}
              </button>
            )}
          </div>
          {visibleSkills.length === 0 ? (
            <p className={styles.muted}>لا توجد مهارات تطابق بحثك.</p>
          ) : (
          <div className={styles.skillList}>
            {visibleSkills.slice(0, showAllSkills ? visibleSkills.length : 8).map((skill) => (
              <article className={styles.skill} key={skill.key}>
                <div className={styles.skillTop}>
                  <div>
                    <strong>{skill.displayName}</strong>
                    <small className={styles.lastAttempt}>
                      {skill.subjectId.replace(/[_-]+/g, " ")}
                      {skill.curriculumId ? " · " + skill.curriculumId : ""}
                      {skill.textbookEditionId ? " · " + skill.textbookEditionId : ""}
                    </small>
                  </div>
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
          )}
          {visibleSkills.length > 8 && !showAllSkills && (
            <p className={styles.more}>تظهر أول 8 نتائج مرتبة حسب أولوية المراجعة. استخدم البحث للوصول إلى مهارة محددة.</p>
          )}
          <p className={styles.privacy}>تُحفظ المحاولات محلياً أولاً، ثم تُزامن تلقائياً مع حسابك عند تسجيل الدخول والاتصال بالإنترنت. من دون حساب تبقى على هذا الجهاز.</p>
        </>
      )}
    </section>
  );
}
