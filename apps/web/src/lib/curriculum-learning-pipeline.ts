import type { LearningCitation, UniversalLesson } from "./learning-content";
import { validateUniversalLesson } from "./lesson-validation";
import {
  createLessonReviewReport,
  submitLessonForReview,
  type LessonReviewReport,
} from "./lesson-evidence-review.js";
import {
  generateCurriculumQuestionCandidates,
  type CurriculumQuestionCandidate,
} from "./curriculum-question-engine.js";
import { auditCurriculumQuestionGrounding, type QuestionGroundingReport } from "./curriculum-question-grounding.js";
import { auditCurriculumQuestionEvidence, type QuestionEvidenceAuditReport } from "./curriculum-question-evidence-audit.js";
import { inspectCurriculumOcrReviewEvidence, type CurriculumOcrReviewGateReport } from "./curriculum-ocr-review-gate.js";
import {
  inspectSourceGrounding,
  type CurriculumScope,
  type GroundedContentUnit,
  type SourceGroundingIssue,
  type SourcePage,
} from "./source-grounding.js";

export type OfficialBookRole = "student" | "activity" | "workbook";

export type OfficialTextbookPage = SourcePage & {
  textbookId: string;
  edition: string;
  bookRole: OfficialBookRole;
  section?: string;
};

export type CurriculumPipelineIssueCode =
  | "lesson-scope-mismatch"
  | "official-textbooks-missing"
  | "official-page-invalid"
  | "official-page-duplicate"
  | "official-page-not-linked"
  | "official-page-edition-mismatch"
  | "citation-not-in-official-book"
  | "citation-edition-mismatch"
  | "citation-book-role-mismatch"
  | "citation-section-ambiguous"
  | "block-content-unit-missing"
  | "block-content-unit-not-textbook"
  | "block-evidence-citation-mismatch"
  | "duplicate-content-unit"
  | "orphan-content-unit"
  | "question-grounding-failed"
  | "question-evidence-audit-failed"
  | "ocr-review-failed"
  | "activity-exercise-unlinked"
  | "activity-exercise-learning-mode-missing"
  | "activity-exercise-evidence-invalid";

export type CurriculumPipelineIssue = {
  code: CurriculumPipelineIssueCode;
  message: string;
  itemId?: string;
  sourceId?: string;
  pageNumber?: number;
};

export type CurriculumLessonPipelineInput = {
  scope: CurriculumScope;
  lesson: UniversalLesson;
  officialPages: OfficialTextbookPage[];
  /** One source-grounded unit for every lesson block, plus optional analogies. */
  contentUnits: GroundedContentUnit[];
  /** Omit to generate conservative candidates from the lesson's typed blocks. */
  questions?: CurriculumQuestionCandidate[];
  /** Exact teacher-confirmed OCR review sessions referenced by lesson citations. */
  ocrReviewSessions?: unknown[];
  generatedAt?: string;
};

export type CurriculumLessonPipelineReport = {
  scope: CurriculumScope;
  questions: CurriculumQuestionCandidate[];
  questionGroundingReports: QuestionGroundingReport[];
  questionEvidenceAudit: QuestionEvidenceAuditReport;
  ocrReview: CurriculumOcrReviewGateReport;
  lessonReview: LessonReviewReport;
  issues: CurriculumPipelineIssue[];
  groundingIssues: SourceGroundingIssue[];
  officialPageCount: number;
  contentUnitCount: number;
  readyForReview: boolean;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function isCitationInput(value: unknown): value is LearningCitation {
  if (!isRecord(value) || typeof value.sourceId !== "string" ||
      typeof value.sourceTitle !== "string") return false;
  return (value.pageNumber === undefined ||
      (Number.isSafeInteger(value.pageNumber) && Number(value.pageNumber) > 0)) &&
    (value.section === undefined || typeof value.section === "string");
}

function isQuestionCandidateInput(value: unknown): value is CurriculumQuestionCandidate {
  if (!isRecord(value) || typeof value.id !== "string" || !value.id.trim() ||
      typeof value.sourceBlockId !== "string" || !value.sourceBlockId.trim() ||
      typeof value.prompt !== "string" || typeof value.evidenceExcerpt !== "string" ||
      !isCitationInput(value.citation) ||
      (value.citations !== undefined &&
        (!Array.isArray(value.citations) || !value.citations.every(isCitationInput)))) return false;
  return true;
}

function isValidScope(value: unknown): value is CurriculumScope {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const scope = value as Record<string, unknown>;
  return ["subjectId", "curriculumId", "gradeId", "textbookEditionId", "lessonId"]
    .every((key) => typeof scope[key] === "string" && (scope[key] as string).trim().length > 0);
}

function assertPipelineInput(value: unknown): asserts value is CurriculumLessonPipelineInput {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("مدخلات محرك المنهج يجب أن تكون كائناً صالحاً.");
  }
  const input = value as Record<string, unknown>;
  if (!isValidScope(input.scope)) {
    throw new Error("يجب تحديد المادة والمنهج والصف والطبعة والدرس قبل تشغيل محرك المنهج.");
  }
  if (!validateUniversalLesson(input.lesson)) {
    throw new Error("بيانات الدرس لا تجتاز التحقق البنيوي؛ تم إيقاف المحرك قبل قراءة محتواه.");
  }
  if (!Array.isArray(input.officialPages) || !Array.isArray(input.contentUnits) ||
      (input.questions !== undefined && (!Array.isArray(input.questions) ||
        !input.questions.every(isQuestionCandidateInput))) ||
      (input.ocrReviewSessions !== undefined && (!Array.isArray(input.ocrReviewSessions) ||
        input.ocrReviewSessions.length > 1000))) {
    throw new Error("صفحات الكتب الرسمية ووحدات المحتوى والأسئلة يجب أن تكون قوائم صالحة، وأن تحتوي الأسئلة على مراجع سليمة.");
  }

  // Bound untrusted batch sizes before any repeated page, citation or evidence scans.
  // These are safety ceilings, not generation targets; larger books must be processed in lesson-sized batches.
  const limits = { officialPages: 20_000, contentUnits: 10_000, questions: 500, lessonBlocks: 2_000 } as const;
  if ((input.officialPages as unknown[]).length > limits.officialPages) {
    throw new Error("تجاوزت صفحات المصدر الحد الآمن للدفعة؛ قسّم الكتاب إلى نطاقات دروس أصغر.");
  }
  if ((input.contentUnits as unknown[]).length > limits.contentUnits) {
    throw new Error("تجاوزت وحدات المحتوى الحد الآمن للدفعة؛ قسّم المعالجة حسب الدرس.");
  }
  if (input.questions !== undefined && (input.questions as unknown[]).length > limits.questions) {
    throw new Error("تجاوزت الأسئلة الحد الآمن للدفعة؛ قسّم التوليد والمراجعة إلى دفعات أصغر.");
  }
  const lesson = input.lesson as UniversalLesson;
  if (lesson.blocks.length > limits.lessonBlocks) {
    throw new Error("تجاوز الدرس الحد الآمن لعدد كتل المحتوى.");
  }
  if (lesson.blocks.some((block) => (block.citations?.length ?? 0) > 100)) {
    throw new Error("تجاوزت إحدى كتل الدرس الحد الآمن للاستشهادات.");
  }
}

function pageKey(sourceId: string, pageNumber: number): string {
  return sourceId + "#" + pageNumber;
}

function resolveCitationPage(
  citation: LearningCitation,
  pages: OfficialTextbookPage[],
): { page?: OfficialTextbookPage; ambiguous: boolean } {
  const matches = pages.filter((page) => {
    if (page.sourceId !== citation.sourceId) return false;
    if (Number.isInteger(citation.pageNumber)) {
      return page.pageNumber === citation.pageNumber &&
        (!citation.section || page.section === citation.section);
    }
    return Boolean(citation.section && page.section === citation.section);
  });
  return { page: matches.length === 1 ? matches[0] : undefined, ambiguous: matches.length > 1 };
}

function addCitationIssues(
  citation: LearningCitation,
  itemId: string,
  scope: CurriculumScope,
  lesson: UniversalLesson,
  pages: OfficialTextbookPage[],
  issues: CurriculumPipelineIssue[],
): OfficialTextbookPage | undefined {
  const resolved = resolveCitationPage(citation, pages);
  if (resolved.ambiguous) {
    issues.push({
      code: "citation-section-ambiguous",
      itemId,
      sourceId: citation.sourceId,
      message: "مرجع القسم يطابق أكثر من صفحة في المصدر الرسمي؛ يجب تحديد صفحة دقيقة.",
    });
  } else if (!resolved.page) {
    issues.push({
      code: "citation-not-in-official-book",
      itemId,
      sourceId: citation.sourceId,
      pageNumber: citation.pageNumber,
      message: "الاستشهاد لا يطابق صفحة أو قسماً في الكتب الرسمية المرتبطة بهذا الدرس.",
    });
  }
  if (citation.edition !== scope.textbookEditionId) {
    issues.push({
      code: "citation-edition-mismatch",
      itemId,
      sourceId: citation.sourceId,
      pageNumber: citation.pageNumber,
      message: "طبعة الاستشهاد لا تطابق طبعة المنهج المحددة.",
    });
  }
  if (resolved.page && citation.bookRole !== resolved.page.bookRole) {
    issues.push({
      code: "citation-book-role-mismatch",
      itemId,
      sourceId: citation.sourceId,
      pageNumber: resolved.page.pageNumber,
      message: "نوع الكتاب في الاستشهاد لا يطابق نوع المصدر الرسمي.",
    });
  }
  if (resolved.page && !lesson.curriculum.textbookIds.includes(resolved.page.textbookId)) {
    issues.push({
      code: "official-page-not-linked",
      itemId,
      sourceId: resolved.page.sourceId,
      pageNumber: resolved.page.pageNumber,
      message: "المصدر موجود لكنه غير مرتبط بقائمة الكتب الرسمية لهذا الدرس.",
    });
  }
  return resolved.page;
}

/**
 * Unifies official-source scope, verbatim evidence, typed lesson blocks,
 * question generation, question-to-block checks, and editorial review.
 *
 * This is a deterministic domain gate. It does not persist data, authorize
 * users, prove semantic entailment, or replace teacher approval.
 */
export function createCurriculumLessonPipelineReport(
  input: CurriculumLessonPipelineInput,
): CurriculumLessonPipelineReport {
  assertPipelineInput(input);
  const issues: CurriculumPipelineIssue[] = [];
  const lesson = input.lesson;
  const scope = input.scope;
  const textbookIds = Array.isArray(lesson.curriculum.textbookIds)
    ? lesson.curriculum.textbookIds
    : [];

  if (lesson.id !== scope.lessonId ||
      lesson.curriculum.subjectId !== scope.subjectId ||
      lesson.curriculum.curriculumId !== scope.curriculumId ||
      lesson.curriculum.gradeId !== scope.gradeId) {
    issues.push({
      code: "lesson-scope-mismatch",
      itemId: lesson.id,
      message: "هوية الدرس والمادة والمنهج والصف يجب أن تطابق النطاق المختار بالكامل.",
    });
  }
  if (!textbookIds.length) {
    issues.push({
      code: "official-textbooks-missing",
      itemId: lesson.id,
      message: "يجب ربط الدرس بكتاب رسمي واحد على الأقل قبل تشغيل محركات المحتوى.",
    });
  }

  const pageMap = new Map<string, OfficialTextbookPage>();
  const blockCitationPageKeys = new Map<string, Set<string>>();
  for (const page of input.officialPages) {
    if (!page || typeof page.sourceId !== "string" || !page.sourceId.trim() ||
        !Number.isSafeInteger(page.pageNumber) || page.pageNumber < 1 ||
        typeof page.text !== "string" || !page.text.trim() ||
        typeof page.textbookId !== "string" || !page.textbookId.trim() ||
        typeof page.edition !== "string" || !page.edition.trim() ||
        !["student", "activity", "workbook"].includes(page.bookRole)) {
      issues.push({
        code: "official-page-invalid",
        sourceId: page?.sourceId,
        pageNumber: page?.pageNumber,
        message: "صفحة المصدر الرسمي لا تطابق مخطط المصدر المعتمد.",
      });
      continue;
    }
    const key = pageKey(page.sourceId, page.pageNumber);
    if (pageMap.has(key)) {
      issues.push({
        code: "official-page-duplicate",
        sourceId: page.sourceId,
        pageNumber: page.pageNumber,
        message: "توجد نسخة مكررة من صفحة المصدر الرسمي.",
      });
      continue;
    }
    if (!textbookIds.includes(page.textbookId)) {
      issues.push({
        code: "official-page-not-linked",
        sourceId: page.sourceId,
        pageNumber: page.pageNumber,
        message: "الصفحة ليست تابعة لأي كتاب مرتبط بالدرس.",
      });
    }
    if (page.edition !== scope.textbookEditionId) {
      issues.push({
        code: "official-page-edition-mismatch",
        sourceId: page.sourceId,
        pageNumber: page.pageNumber,
        message: "صفحة المصدر لا تنتمي إلى طبعة الكتاب المحددة.",
      });
    }
    pageMap.set(key, page);
  }
  if (!pageMap.size) {
    issues.push({
      code: "official-textbooks-missing",
      itemId: lesson.id,
      message: "لم يتم توفير صفحات موثقة من الكتب الرسمية المختارة.",
    });
  }

  for (const block of lesson.blocks) {
    const citedPageKeys = new Set<string>();
    for (const citation of block.citations ?? []) {
      const page = addCitationIssues(citation, block.id, scope, lesson, [...pageMap.values()], issues);
      if (page) citedPageKeys.add(pageKey(page.sourceId, page.pageNumber));
    }
    blockCitationPageKeys.set(block.id, citedPageKeys);
  }

  const questions = input.questions ?? generateCurriculumQuestionCandidates(lesson.blocks);
  for (const question of questions) {
    const citations = question.citations?.length ? question.citations : [question.citation];
    for (const citation of citations) {
      addCitationIssues(citation, question.id, scope, lesson, [...pageMap.values()], issues);
    }
  }

  // Question candidates are not trusted merely because they carry a citation.
  // Verify their evidence, answer key and provenance against the original lesson blocks.
  // Blocked candidates remain visible to the teacher-review queue, but they are
  // not eligible for source-grounding or answer-key audits until their missing
  // evidence is supplied and reviewed. A blocked draft must never become a
  // passing question, nor should it prevent the lesson itself entering review.
  const auditableQuestions = questions.filter(question => question.reviewState !== "blocked");
  const questionGroundingReports = auditableQuestions.map((question) =>
    auditCurriculumQuestionGrounding(question, lesson.blocks),
  );
  const questionEvidenceAudit = auditCurriculumQuestionEvidence(auditableQuestions, lesson.blocks, {
    minimumOcrConfidence: 0.8,
  });
  for (const item of questionEvidenceAudit.items) {
    if (item.status === "blocked") {
      for (const auditIssue of item.issues) {
        issues.push({
          code: "question-evidence-audit-failed",
          itemId: item.candidateId,
          sourceId: item.sourceBlockId,
          message: auditIssue.detail,
        });
      }
    }
  }
  const ocrReview = inspectCurriculumOcrReviewEvidence(lesson, input.ocrReviewSessions ?? []);
  for (const auditIssue of ocrReview.issues) {
    issues.push({
      code: "ocr-review-failed",
      itemId: auditIssue.blockId,
      sourceId: auditIssue.sourceId,
      pageNumber: auditIssue.pageNumber,
      message: auditIssue.detail,
    });
  }
  for (const report of questionGroundingReports) {
    if (!report.grounded) {
      issues.push({
        code: "question-grounding-failed",
        itemId: report.candidateId,
        sourceId: report.sourceBlockId,
        message: `تعذّر إثبات ارتباط السؤال بمصدره الأصلي: ${report.issues.map((issue) => issue.code).join(", ")}`,
      });
    }
  }

  const contentUnitIds = new Map<string, GroundedContentUnit>();
  for (const unit of input.contentUnits) {
    if (!unit || typeof unit.id !== "string" || !unit.id.trim()) continue;
    if (contentUnitIds.has(unit.id)) {
      issues.push({
        code: "duplicate-content-unit",
        itemId: unit.id,
        message: "معرّف وحدة المحتوى الموثق مكرر.",
      });
    } else {
      contentUnitIds.set(unit.id, unit);
    }
  }

  const blockIds = new Set(lesson.blocks.map((block) => block.id));
  const activityExercises = lesson.blocks.filter((block): block is Extract<UniversalLesson["blocks"][number], { type: "exercise" }> =>
    block.type === "exercise" &&
    block.citations.some(citation => citation.bookRole === "activity" || citation.bookRole === "workbook"));
  for (const exercise of activityExercises) {
    if (!exercise.learningMode || !["retrieval", "practice", "transfer"].includes(exercise.learningMode)) {
      issues.push({
        code: "activity-exercise-learning-mode-missing",
        itemId: exercise.id,
        message: "كل تمرين من كتاب النشاط يحتاج نمط تعلم يحدده المراجع صراحةً قبل الاعتماد.",
      });
    }
    const evidenceIds = exercise.evidenceBlockIds ?? [];
    if (!evidenceIds.length) {
      issues.push({
        code: "activity-exercise-unlinked",
        itemId: exercise.id,
        message: "تمرين كتاب النشاط غير مربوط بكتلة شرح محددة من كتاب الطالب.",
      });
      continue;
    }
    if (new Set(evidenceIds).size !== evidenceIds.length ||
        evidenceIds.some(id => {
          const evidence = lesson.blocks.find(block => block.id === id);
          return !evidence || evidence.id === exercise.id || evidence.type === "exercise" ||
            !evidence.citations.some(citation => citation.bookRole === "student") ||
            !(blockCitationPageKeys.get(id)?.size);
        })) {
      issues.push({
        code: "activity-exercise-evidence-invalid",
        itemId: exercise.id,
        message: "روابط تمرين النشاط يجب أن تشير إلى كتل تعليمية فريدة وموثقة من كتاب الطالب، لا إلى تمرين آخر أو كتلة مجهولة.",
      });
    }
  }
  for (const block of lesson.blocks) {
    const unit = contentUnitIds.get(block.id);
    if (!unit) {
      issues.push({
        code: "block-content-unit-missing",
        itemId: block.id,
        message: "يجب توفير وحدة محتوى موثقة تقابل كل كتلة تعليمية في الدرس.",
      });
    } else if (unit.origin === "external-analogy") {
      issues.push({
        code: "block-content-unit-not-textbook",
        itemId: block.id,
        message: "لا يجوز تمثيل التشبيه الخارجي على أنه كتلة من محتوى المنهج.",
      });
    } else if (!Array.isArray(unit.evidence) || !unit.evidence.every((evidence) =>
      evidence && typeof evidence.sourceId === "string" &&
      Number.isSafeInteger(evidence.pageNumber) && typeof evidence.quote === "string")) {
      issues.push({
        code: "block-evidence-citation-mismatch",
        itemId: block.id,
        message: "بنية أدلة كتلة المحتوى غير صالحة؛ يجب توفير مصدر وصفحة واقتباس نصي لكل دليل.",
      });
    } else {
      const allowedPages = blockCitationPageKeys.get(block.id) ?? new Set<string>();
      if (unit.evidence.some((evidence) => !allowedPages.has(pageKey(evidence.sourceId, evidence.pageNumber)))) {
        issues.push({
          code: "block-evidence-citation-mismatch",
          itemId: block.id,
          message: "أدلة كتلة المحتوى يجب أن تطابق الصفحات المستشهد بها في الكتلة نفسها.",
        });
      }
    }
  }
  for (const unit of contentUnitIds.values()) {
    if (!blockIds.has(unit.id) && unit.origin !== "external-analogy") {
      issues.push({
        code: "orphan-content-unit",
        itemId: unit.id,
        message: "وحدة المحتوى غير مرتبطة بكتلة في الدرس أو بتشبيه خارجي معلن.",
      });
    }
  }

  const questionUnits: GroundedContentUnit[] = auditableQuestions.map((question) => {
    const citations = question.citations?.length ? question.citations : [question.citation];
    return {
      id: question.id,
      kind: "question",
      text: question.prompt,
      scope,
      origin: "textbook",
      assessed: true,
      evidence: citations.map((citation) => {
        const page = resolveCitationPage(citation, [...pageMap.values()]).page;
        const sourceUnit = contentUnitIds.get(question.sourceBlockId);
        const pageEvidence = sourceUnit?.evidence?.find((item) =>
          item.sourceId === citation.sourceId &&
          (item.pageNumber === undefined || item.pageNumber === page?.pageNumber),
        );
        return {
          sourceId: citation.sourceId,
          pageNumber: page?.pageNumber ?? citation.pageNumber ?? 0,
          // The source-page quote comes from verified lesson evidence;
          // the question audit separately checks the excerpt against its block.
          quote: pageEvidence?.quote ?? question.evidenceExcerpt,
        };
      }),
    };
  });

  const groundingUnits = [...input.contentUnits, ...questionUnits];
  const groundingIssues = inspectSourceGrounding(
    groundingUnits,
    scope,
    [...pageMap.values()].map(({ sourceId, pageNumber, text }) => ({ sourceId, pageNumber, text })),
  );
  const lessonReview = createLessonReviewReport(lesson, questions, input.generatedAt);
  const readyForReview = issues.length === 0 &&
    groundingIssues.length === 0 &&
    questionEvidenceAudit.blocked === 0 &&
    ocrReview.readyForTeacherReview &&
    lessonReview.readyForApproval;

  return {
    scope,
    questions,
    questionGroundingReports,
    questionEvidenceAudit,
    ocrReview,
    lessonReview,
    issues,
    groundingIssues,
    officialPageCount: pageMap.size,
    contentUnitCount: groundingUnits.length,
    readyForReview,
  };
}

/** Submit only after every deterministic source and curriculum gate passes. */
export function submitCurriculumLessonForReview(
  input: CurriculumLessonPipelineInput,
): CurriculumLessonPipelineReport & { lesson: UniversalLesson } {
  const report = createCurriculumLessonPipelineReport(input);
  if (!report.readyForReview) {
    const codes = [
      ...report.issues.map((issue) => issue.code),
      ...report.groundingIssues.map((issue) => issue.code),
      ...report.lessonReview.issues.filter((issue) => issue.severity === "blocking").map((issue) => issue.code),
    ];
    throw new Error("لا يمكن إرسال الدرس للمراجعة قبل إصلاح عيوب النطاق والمصدر والدليل: " + [...new Set(codes)].join(", "));
  }
  return {
    ...report,
    lesson: submitLessonForReview(input.lesson, report.questions),
  };
}
