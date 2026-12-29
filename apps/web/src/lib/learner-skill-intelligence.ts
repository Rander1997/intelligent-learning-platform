import {
  isLearningProgressLedgerSafe,
  type LearningProgressLedger,
} from "./learning-progress-ledger";
import { assessLearnerSkill, type LearnerSkillAssessment } from "./learner-skill-model";

export type SkillEvidenceScope = "official-curriculum" | "learner-upload";
export type ApprovedSkillAssessment = {
  itemId: string;
  lessonId: string;
  learnerScope: SkillEvidenceScope;
  subjectId: string;
  curriculumId: string;
  textbookEditionId: string;
  skillId: string;
  skillTitle: string;
  lessonTitle: string;
  sourceBlockIds: string[];
  status: "approved" | "published";
};
export type SkillEvidenceStatus =
  | "not-started"
  | "needs-teacher-review"
  | "practice-needed"
  | "emerging"
  | "demonstrated";
export type SkillEvidenceSummary = {
  skillKey: string;
  skillId: string;
  skillTitle: string;
  subjectId: string;
  curriculumId: string;
  textbookEditionId: string;
  lessonIds: string[];
  status: SkillEvidenceStatus;
  evidence: {
    attempts: number;
    independentAttempts: number;
    independentCorrect: number;
    independentIncorrect: number;
    incorrectAttempts: number;
    assistedAttempts: number;
    unresolvedReviews: number;
    distinctQuestionIds: number;
    sourceBlockIds: string[];
    attemptEventIds: string[];
    latestItemEventIds: string[];
  };
  latestAttemptAt: string | null;
  masteryAssessment: LearnerSkillAssessment | null;
  masteryEvidenceStatus: "available" | "missing-learning-mode" | "pending-teacher-review" | "insufficient-question-diversity" | "no-attempts";
  nextAction: "start-source-lesson" | "teacher-review" | "revisit-source-lesson" | "independent-check" | "continue-to-next-skill";
};
export type LearnerSkillIntelligence = {
  schemaVersion: "learner-skill-intelligence/1.0";
  learnerId: string;
  generatedAt: string;
  contentScope: SkillEvidenceScope;
  summary: {
    registeredSkills: number;
    startedSkills: number;
    demonstratedSkills: number;
    skillsNeedingReview: number;
    skillsNeedingPractice: number;
    acceptedLedgers: number;
    rejectedLedgers: number;
    ignoredEvents: number;
    unmappedAttempts: number;
  };
  skills: SkillEvidenceSummary[];
  issues: string[];
};

const isText = (value: unknown): value is string => typeof value === "string" && value.trim().length > 0;
const dateValue = (value: string) => Date.parse(value);
export function createSkillEvidenceKey(item: {
  learnerScope: SkillEvidenceScope;
  subjectId: string;
  curriculumId: string;
  textbookEditionId: string;
  skillId: string;
}): string {
  return JSON.stringify([item.learnerScope, item.subjectId, item.curriculumId, item.textbookEditionId, item.skillId]);
}
const skillKeyOf = createSkillEvidenceKey;
const sameIds = (a: string[], b: string[]) =>
  a.length === b.length && [...a].sort().every((value, index) => value === [...b].sort()[index]);

/**
 * Builds a source-auditable, learner-scoped skill dashboard from validated ledger
 * events and a trusted registry of approved assessment items. It does not infer
 * skills from question wording, passive activity, or unapproved content.
 */
export function buildLearnerSkillIntelligence(input: {
  learnerId: string;
  now: string;
  contentScope: SkillEvidenceScope;
  ledgers: LearningProgressLedger[];
  assessmentRegistry: ApprovedSkillAssessment[];
}): LearnerSkillIntelligence {
  const issues: string[] = [];
  const empty = (issue: string): LearnerSkillIntelligence => ({
    schemaVersion: "learner-skill-intelligence/1.0",
    learnerId: isText(input?.learnerId) ? input.learnerId : "",
    generatedAt: isText(input?.now) ? input.now : "",
    contentScope: input?.contentScope === "learner-upload" ? "learner-upload" : "official-curriculum",
    summary: { registeredSkills: 0, startedSkills: 0, demonstratedSkills: 0, skillsNeedingReview: 0,
      skillsNeedingPractice: 0, acceptedLedgers: 0, rejectedLedgers: 0, ignoredEvents: 0, unmappedAttempts: 0 },
    skills: [], issues: [issue],
  });
  if (!input || !isText(input.learnerId) || !isText(input.now) || !Number.isFinite(dateValue(input.now)) ||
      !["official-curriculum", "learner-upload"].includes(input.contentScope) ||
      !Array.isArray(input.ledgers) || !Array.isArray(input.assessmentRegistry)) {
    return empty("مدخلات لوحة المهارات أو نطاقها غير صالحة.");
  }

  const registry = new Map<string, ApprovedSkillAssessment>();
  const registryKeys = new Set<string>();
  for (const item of input.assessmentRegistry) {
    if (!item || !isText(item.itemId) || !isText(item.lessonId) || !isText(item.subjectId) ||
        !isText(item.curriculumId) || !isText(item.textbookEditionId) || !isText(item.skillId) ||
        !isText(item.skillTitle) || !isText(item.lessonTitle) ||
        !["official-curriculum", "learner-upload"].includes(item.learnerScope) ||
        !["approved", "published"].includes(item.status) ||
        !Array.isArray(item.sourceBlockIds) || item.sourceBlockIds.length === 0 ||
        item.sourceBlockIds.some((id) => !isText(id)) ||
        new Set(item.sourceBlockIds).size !== item.sourceBlockIds.length) {
      issues.push("تم تجاهل عنصر تقييم لا يملك ربطاً موثقاً بمهارة ومصدر معتمد.");
      continue;
    }
    const registryKey = JSON.stringify([item.learnerScope, item.lessonId, item.itemId]);
    if (registryKeys.has(registryKey)) {
      issues.push("تعارض في سجل الأسئلة المعتمدة؛ استُبعدت العناصر ذات المعرّفات المكررة.");
      registry.delete(registryKey);
      continue;
    }
    registryKeys.add(registryKey);
    registry.set(registryKey, item);
  }

  const groups = new Map<string, {
    item: ApprovedSkillAssessment;
    attempts: { eventId: string; itemId: string; lessonId: string; occurredAt: string; result: string; assistance: string;
      sourceBlockIds: string[]; learningMode?: "retrieval" | "practice" | "transfer"; responseTimeMs?: number; selfConfidence?: number }[];
  }>();
  for (const item of registry.values()) {
    if (item.learnerScope !== input.contentScope) continue;
    const key = skillKeyOf(item);
    if (!groups.has(key)) groups.set(key, { item, attempts: [] });
  }

  let acceptedLedgers = 0, rejectedLedgers = 0, ignoredEvents = 0, unmappedAttempts = 0;
  const seenLedgerScopes = new Set<string>();
  for (const ledger of input.ledgers) {
    if (!ledger || ledger.learnerId !== input.learnerId || ledger.contentScope !== input.contentScope ||
        !isLearningProgressLedgerSafe(ledger, input.now)) {
      rejectedLedgers++;
      issues.push("رُفض سجل لا يطابق هوية الطالب أو نطاق المحتوى أو سلامة التسلسل الزمني.");
      continue;
    }
    const ledgerKey = JSON.stringify([ledger.learnerId, ledger.lessonId, ledger.contentScope]);
    if (seenLedgerScopes.has(ledgerKey)) {
      rejectedLedgers++;
      issues.push("رُفض سجل مكرر للدرس نفسه منعاً لاحتساب الدليل مرتين.");
      continue;
    }
    seenLedgerScopes.add(ledgerKey);
    acceptedLedgers++;
    const decisions = new Map<string, (typeof ledger.events)[number]>();
    for (const event of ledger.events) {
      if (event.eventType === "teacher-review-recorded") decisions.set(event.payload.targetEventId, event);
      else if (event.eventType !== "assessment-attempt-recorded") ignoredEvents++;
    }
    for (const event of ledger.events) {
      if (event.eventType !== "assessment-attempt-recorded") continue;
      const item = registry.get(JSON.stringify([input.contentScope, ledger.lessonId, event.payload.itemId]));
      if (!item || !sameIds(event.payload.sourceBlockIds, item.sourceBlockIds)) {
        unmappedAttempts++;
        issues.push("استُبعدت محاولة لا تطابق سؤالاً معتمداً ومصادره المحددة للدرس.");
        continue;
      }
      const group = groups.get(skillKeyOf(item));
      if (!group) continue;
      const decision = decisions.get(event.eventId);
      const result = decision?.eventType === "teacher-review-recorded"
        ? decision.payload.decision === "needs-review" ? "needs-review" : decision.payload.resolvedResult ?? event.payload.result
        : event.payload.result;
      group.attempts.push({
        eventId: event.eventId, itemId: event.payload.itemId, lessonId: event.lessonId, occurredAt: event.occurredAt,
        result, assistance: event.payload.assistance, sourceBlockIds: event.payload.sourceBlockIds,
        ...(event.payload.learningMode ? { learningMode: event.payload.learningMode } : {}),
        ...(event.payload.responseTimeMs !== undefined ? { responseTimeMs: event.payload.responseTimeMs } : {}),
        ...(event.payload.selfConfidence !== undefined ? { selfConfidence: event.payload.selfConfidence } : {}),
      });
    }
  }

  const skills: SkillEvidenceSummary[] = [...groups.entries()].map(([skillKey, group]) => {
    const attempts = group.attempts.sort((a, b) => dateValue(a.occurredAt) - dateValue(b.occurredAt) || a.eventId.localeCompare(b.eventId));
    const latestByItem = new Map<string, (typeof attempts)[number]>();
    for (const attempt of attempts) latestByItem.set(JSON.stringify([attempt.lessonId, attempt.itemId]), attempt);
    const currentAttempts = [...latestByItem.values()];
    // A pending human review is an unresolved event, not merely the latest answer for an item.
    // A later learner submission must never silently erase a teacher-review requirement.
    const unresolvedReviews = attempts.filter((attempt) => attempt.result === "needs-review").length;
    const independent = currentAttempts.filter((attempt) => attempt.assistance === "none");
    const independentCorrect = independent.filter((attempt) => attempt.result === "correct").length;
    const independentIncorrect = independent.filter((attempt) => attempt.result === "incorrect" || attempt.result === "partially-correct").length;
    const incorrectAttempts = currentAttempts.filter((attempt) => attempt.result === "incorrect" || attempt.result === "partially-correct").length;
    const assistedAttempts = currentAttempts.length - independent.length;
    const distinctQuestionIds = new Set(independent.filter((attempt) => attempt.result === "correct").map((attempt) => JSON.stringify([attempt.lessonId, attempt.itemId]))).size;
    const masteryEvidenceStatus: SkillEvidenceSummary["masteryEvidenceStatus"] = !attempts.length ? "no-attempts"
      : unresolvedReviews > 0 ? "pending-teacher-review"
      : distinctQuestionIds < 2 ? "insufficient-question-diversity"
      : attempts.some((attempt) => !attempt.learningMode) ? "missing-learning-mode" : "available";
    const masteryAssessment = masteryEvidenceStatus === "available"
      ? assessLearnerSkill({
          schemaVersion: "rander-skill-evidence/1.0",
          learnerId: input.learnerId,
          skillId: group.item.skillId,
          attempts: attempts.map((attempt) => ({
            id: attempt.eventId, skillId: group.item.skillId, lessonId: attempt.lessonId,
            sourceBlockIds: attempt.sourceBlockIds, occurredAt: attempt.occurredAt,
            outcome: attempt.result as "correct" | "partially-correct" | "incorrect",
            assistance: attempt.assistance === "none" ? "none" : "hint",
            mode: attempt.learningMode!,
            ...(attempt.responseTimeMs !== undefined ? { responseTimeMs: attempt.responseTimeMs } : {}),
            ...(attempt.selfConfidence !== undefined ? { selfConfidence: attempt.selfConfidence } : {}),
          })),
        }, { now: input.now })
      : null;
    // The dashboard must not label two distinct correct answers as demonstrated
    // when the stronger mastery model has not established repeated independent
    // performance. Legacy attempts without learning-mode metadata remain emerging.
    let status: SkillEvidenceStatus = "not-started";
    if (unresolvedReviews > 0) status = "needs-teacher-review";
    else if (incorrectAttempts > 0 || masteryAssessment?.level === "needs-review") status = "practice-needed";
    else if (masteryAssessment && ["proficient", "mastered"].includes(masteryAssessment.level)) status = "demonstrated";
    else if (attempts.length > 0) status = "emerging";
    const nextAction: SkillEvidenceSummary["nextAction"] = status === "not-started" ? "start-source-lesson"
      : status === "needs-teacher-review" ? "teacher-review"
      : status === "practice-needed" ? "revisit-source-lesson"
      : status === "emerging" ? "independent-check" : "continue-to-next-skill";
    return {
      skillKey, skillId: group.item.skillId, skillTitle: group.item.skillTitle,
      subjectId: group.item.subjectId, curriculumId: group.item.curriculumId,
      textbookEditionId: group.item.textbookEditionId,
      lessonIds: [...new Set([...registry.values()].filter((item) => skillKeyOf(item) === skillKey).map((item) => item.lessonId))].sort(),
      status,
      evidence: {
        attempts: attempts.length, independentAttempts: independent.length,
        independentCorrect, independentIncorrect, incorrectAttempts, assistedAttempts, unresolvedReviews,
        distinctQuestionIds, sourceBlockIds: [...new Set(attempts.flatMap((attempt) => attempt.sourceBlockIds))].sort(),
        attemptEventIds: attempts.map((attempt) => attempt.eventId),
        latestItemEventIds: currentAttempts.map((attempt) => attempt.eventId).sort(),
      },
      latestAttemptAt: attempts.length ? attempts[attempts.length - 1].occurredAt : null,
      masteryAssessment, masteryEvidenceStatus,
      nextAction,
    };
  }).sort((a, b) => a.subjectId.localeCompare(b.subjectId) || a.curriculumId.localeCompare(b.curriculumId) ||
    a.textbookEditionId.localeCompare(b.textbookEditionId) || a.skillTitle.localeCompare(b.skillTitle));

  return {
    schemaVersion: "learner-skill-intelligence/1.0",
    learnerId: input.learnerId, generatedAt: input.now, contentScope: input.contentScope,
    summary: {
      registeredSkills: skills.length,
      startedSkills: skills.filter((skill) => skill.status !== "not-started").length,
      demonstratedSkills: skills.filter((skill) => skill.status === "demonstrated").length,
      skillsNeedingReview: skills.filter((skill) => skill.status === "needs-teacher-review").length,
      skillsNeedingPractice: skills.filter((skill) => skill.status === "practice-needed").length,
      acceptedLedgers, rejectedLedgers, ignoredEvents, unmappedAttempts,
    },
    skills, issues,
  };
}
