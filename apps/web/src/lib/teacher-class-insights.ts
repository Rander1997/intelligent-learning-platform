import type { LearnerSkillIntelligence, SkillEvidenceSummary } from "./learner-skill-intelligence";

export type TeacherClassSkillInsight = {
  skillKey: string;
  skillId: string;
  skillTitle: string;
  subjectId: string;
  curriculumId: string;
  textbookEditionId: string;
  learnersWithEvidence: number;
  learnersNeedingPractice: number;
  learnersNeedingReview: number;
  independentCorrect: number;
  independentIncorrect: number;
  unresolvedReviews: number;
  sourceBlockIds: string[];
  learnerIdsNeedingPractice: string[];
  learnerIdsNeedingReview: string[];
  patternStatus: "insufficient-cohort" | "no-common-concern" | "class-support-needed";
  supportReason: "pending-human-review" | "repeated-independent-errors" | "mixed-or-insufficient-evidence";
};

export type TeacherClassInsights = {
  schemaVersion: "teacher-class-insights/1.0";
  classId: string;
  generatedAt: string;
  contentScope: "official-curriculum" | "learner-upload";
  summary: {
    learnersIncluded: number;
    learnersExcluded: number;
    skillsMonitored: number;
    classSupportSkills: number;
    unresolvedReviewCases: number;
    excludedDuplicateLearners: number;
  };
  skills: TeacherClassSkillInsight[];
  reviewQueue: Array<{
    learnerId: string;
    skillId: string;
    skillTitle: string;
    lessonIds: string[];
    sourceBlockIds: string[];
    unresolvedReviews: number;
  }>;
  issues: string[];
};

type ClassInput = {
  classId: string;
  now: string;
  contentScope: "official-curriculum" | "learner-upload";
  learnerReports: LearnerSkillIntelligence[];
  minimumLearnersForPattern?: number;
  minimumConcernRatio?: number;
};

const isText = (value: unknown): value is string => typeof value === "string" && value.trim().length > 0;
const validDate = (value: unknown): value is string => isText(value) && Number.isFinite(Date.parse(value));

/**
 * Aggregates already-validated learner evidence for a teacher's class view.
 * It never merges student-upload evidence into official curriculum reporting,
 * invents diagnoses, or turns a small cohort into a class-wide conclusion.
 */
export function buildTeacherClassInsights(input: ClassInput): TeacherClassInsights {
  const empty = (issue: string): TeacherClassInsights => ({
    schemaVersion: "teacher-class-insights/1.0",
    classId: isText(input?.classId) ? input.classId : "",
    generatedAt: isText(input?.now) ? input.now : "",
    contentScope: input?.contentScope === "learner-upload" ? "learner-upload" : "official-curriculum",
    summary: { learnersIncluded: 0, learnersExcluded: 0, skillsMonitored: 0,
      classSupportSkills: 0, unresolvedReviewCases: 0, excludedDuplicateLearners: 0 },
    skills: [], reviewQueue: [], issues: [issue],
  });
  if (!input || !isText(input.classId) || !validDate(input.now) ||
      !["official-curriculum", "learner-upload"].includes(input.contentScope) ||
      !Array.isArray(input.learnerReports)) return empty("مدخلات تقارير الصف أو نطاق المحتوى غير صالحة.");
  const minimumLearners = input.minimumLearnersForPattern ?? 3;
  const concernRatio = input.minimumConcernRatio ?? 0.3;
  if (!Number.isInteger(minimumLearners) || minimumLearners < 2 || minimumLearners > 100 ||
      !Number.isFinite(concernRatio) || concernRatio <= 0 || concernRatio > 1) {
    return empty("حدود اكتشاف النمط الصفي غير صالحة.");
  }

  const issues: string[] = [];
  const learners = new Map<string, LearnerSkillIntelligence>();
  const duplicateLearnerIds = new Set<string>();
  let learnersExcluded = 0, excludedDuplicateLearners = 0;
  for (const report of input.learnerReports) {
    if (!report || report.schemaVersion !== "learner-skill-intelligence/1.0" || !isText(report.learnerId) || report.contentScope !== input.contentScope ||
        !validDate(report.generatedAt) || Date.parse(report.generatedAt) > Date.parse(input.now) ||
        !Array.isArray(report.skills)) {
      learnersExcluded++;
      issues.push("استُبعد تقرير طالب غير صالح أو من نطاق محتوى مختلف.");
      continue;
    }
    if (duplicateLearnerIds.has(report.learnerId)) {
      learnersExcluded++;
      continue;
    }
    if (learners.has(report.learnerId)) {
      learners.delete(report.learnerId);
      duplicateLearnerIds.add(report.learnerId);
      learnersExcluded++;
      excludedDuplicateLearners++;
      issues.push("استُبعدت تقارير الطالب ذات الهوية المكررة منعاً لاحتساب بيانات متعارضة.");
      continue;
    }
    learners.set(report.learnerId, report);
  }

  const grouped = new Map<string, Array<{ learnerId: string; skill: SkillEvidenceSummary }>>();
  for (const [learnerId, report] of learners) {
    const seenSkillKeys = new Set<string>();
    for (const skill of report.skills) {
      if (!skill || !isText(skill.skillKey) || !isText(skill.skillId) ||
          !isText(skill.skillTitle) || !isText(skill.subjectId) ||
          !isText(skill.curriculumId) || !isText(skill.textbookEditionId) ||
          skill.skillKey !== JSON.stringify([input.contentScope, skill.subjectId, skill.curriculumId, skill.textbookEditionId, skill.skillId]) ||
          !["not-started", "needs-teacher-review", "practice-needed", "emerging", "demonstrated"].includes(skill.status) ||
          !skill.evidence || !Array.isArray(skill.evidence.sourceBlockIds) ||
          skill.evidence.sourceBlockIds.some(id => !isText(id)) ||
          new Set(skill.evidence.sourceBlockIds).size !== skill.evidence.sourceBlockIds.length ||
          ![
            skill.evidence.attempts, skill.evidence.independentAttempts, skill.evidence.independentCorrect,
            skill.evidence.independentIncorrect, skill.evidence.incorrectAttempts, skill.evidence.assistedAttempts,
            skill.evidence.unresolvedReviews, skill.evidence.distinctQuestionIds,
          ].every(value => Number.isInteger(value) && value >= 0)) {
        issues.push("تجاهل النظام مهارة ذات بيانات غير مكتملة في تقرير أحد الطلاب.");
        continue;
      }
      const prior = grouped.get(skill.skillKey)?.[0]?.skill;
      if (prior && (prior.skillTitle !== skill.skillTitle || prior.subjectId !== skill.subjectId ||
          prior.curriculumId !== skill.curriculumId || prior.textbookEditionId !== skill.textbookEditionId)) {
        issues.push("تعارضت هوية المهارة بين تقارير الطلاب؛ استُبعدت مساهمة التقرير المتعارضة.");
        continue;
      }
      if (seenSkillKeys.has(skill.skillKey)) {
        issues.push("استُبعدت نسخة مهارة مكررة داخل تقرير الطالب.");
        continue;
      }
      seenSkillKeys.add(skill.skillKey);
      if (!grouped.has(skill.skillKey)) grouped.set(skill.skillKey, []);
      grouped.get(skill.skillKey)!.push({ learnerId, skill });
    }
  }

  const skills: TeacherClassSkillInsight[] = [];
  const reviewQueue: TeacherClassInsights["reviewQueue"] = [];
  for (const [skillKey, entries] of grouped) {
    const exemplar = entries[0].skill;
    const needsPractice = entries.filter(entry => entry.skill.status === "practice-needed");
    const needsReview = entries.filter(entry => entry.skill.status === "needs-teacher-review");
    const unresolvedReviews = entries.reduce((sum, entry) => sum + entry.skill.evidence.unresolvedReviews, 0);
    const concernCount = needsPractice.length + needsReview.length;
    const patternStatus = entries.length < minimumLearners ? "insufficient-cohort"
      : concernCount / entries.length >= concernRatio ? "class-support-needed" : "no-common-concern";
    const supportReason = needsReview.length > 0 ? "pending-human-review"
      : needsPractice.length > 0 ? "repeated-independent-errors" : "mixed-or-insufficient-evidence";
    skills.push({
      skillKey, skillId: exemplar.skillId, skillTitle: exemplar.skillTitle,
      subjectId: exemplar.subjectId, curriculumId: exemplar.curriculumId,
      textbookEditionId: exemplar.textbookEditionId,
      learnersWithEvidence: entries.filter(entry => entry.skill.evidence.attempts > 0).length,
      learnersNeedingPractice: needsPractice.length,
      learnersNeedingReview: needsReview.length,
      independentCorrect: entries.reduce((sum, entry) => sum + entry.skill.evidence.independentCorrect, 0),
      independentIncorrect: entries.reduce((sum, entry) => sum + entry.skill.evidence.independentIncorrect, 0),
      unresolvedReviews,
      sourceBlockIds: [...new Set(entries.flatMap(entry => entry.skill.evidence.sourceBlockIds))].sort(),
      learnerIdsNeedingPractice: needsPractice.map(entry => entry.learnerId).sort(),
      learnerIdsNeedingReview: needsReview.map(entry => entry.learnerId).sort(),
      patternStatus, supportReason,
    });
    for (const entry of needsReview) {
      reviewQueue.push({
        learnerId: entry.learnerId, skillId: entry.skill.skillId, skillTitle: entry.skill.skillTitle,
        lessonIds: entry.skill.lessonIds, sourceBlockIds: entry.skill.evidence.sourceBlockIds,
        unresolvedReviews: entry.skill.evidence.unresolvedReviews,
      });
    }
  }
  skills.sort((a, b) => b.learnersNeedingReview - a.learnersNeedingReview ||
    b.learnersNeedingPractice - a.learnersNeedingPractice || a.skillTitle.localeCompare(b.skillTitle));
  reviewQueue.sort((a, b) => b.unresolvedReviews - a.unresolvedReviews || a.skillTitle.localeCompare(b.skillTitle));
  return {
    schemaVersion: "teacher-class-insights/1.0", classId: input.classId,
    generatedAt: input.now, contentScope: input.contentScope,
    summary: {
      learnersIncluded: learners.size, learnersExcluded,
      skillsMonitored: skills.length,
      classSupportSkills: skills.filter(skill => skill.patternStatus === "class-support-needed").length,
      unresolvedReviewCases: reviewQueue.reduce((sum, item) => sum + item.unresolvedReviews, 0),
      excludedDuplicateLearners,
    },
    skills, reviewQueue, issues,
  };
}
