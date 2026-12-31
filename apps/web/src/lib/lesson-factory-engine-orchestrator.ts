import type { LearningBlock, UniversalLesson } from "./learning-content";
import type { GeneratedLessonDraft, LessonSourceBlock } from "./lesson-factory";
import { validateGeneratedLessonDraft } from "./lesson-factory";
import { validateUniversalLesson } from "./lesson-validation";
import { generateCurriculumQuestionCandidates } from "./curriculum-question-engine.js";
import { createCurriculumLessonPipelineReport, type OfficialTextbookPage, type CurriculumLessonPipelineReport } from "./curriculum-learning-pipeline.js";
import { inspectLessonReadiness, type LessonReadinessReport } from "./lesson-readiness-pipeline.js";
import type { CurriculumScope, GroundedContentUnit } from "./source-grounding.js";

export type LessonFactoryEngineIssue = {
  engine: "scope" | "curriculum" | "readiness";
  code: string;
  message: string;
  itemId?: string;
  sourceId?: string;
  pageNumber?: number;
};

export type LessonFactoryEngineReport = {
  schemaVersion: "rander-lesson-factory-engines/1.0";
  lessonId: string;
  readyForTeacherReview: boolean;
  scope: CurriculumScope | null;
  curriculum?: CurriculumLessonPipelineReport;
  readiness?: LessonReadinessReport;
  issues: LessonFactoryEngineIssue[];
  warnings: string[];
};

export type LessonFactoryEngineOptions = {
  ocrReviewSessions?: unknown[];
  minimumOcrConfidence?: number;
  /** Explicitly rejected candidates are removed from the readiness gate. Accepted candidates remain fully audited. */
  questionDecisions?: Record<string, "approved" | "rejected">;
};

function sourceIdFor(citation: { sourceId?: string; bookRole: string; bookTitle: string }): string {
  return citation.sourceId?.trim() || citation.bookRole + ":" + citation.bookTitle;
}

function pageKey(sourceId: string, pageNumber: number): string {
  return sourceId + "#" + pageNumber;
}

function blockText(block: LearningBlock): string {
  switch (block.type) {
    case "explanation": return block.body;
    case "vocabulary": return [block.term, block.meaning, block.pronunciation, ...(block.examples ?? [])].filter(Boolean).join("\n");
    case "formula": return [block.expression, ...(block.variables ?? []).map(item => item.symbol + " " + item.meaning), ...(block.conditions ?? [])].join("\n");
    case "worked-example": return [block.prompt, ...block.steps, block.answer].filter(Boolean).join("\n");
    case "experiment": return [block.objective, ...(block.materials ?? []), ...(block.procedure ?? []), ...(block.observations ?? [])].filter(Boolean).join("\n");
    case "timeline": return block.events.map(item => [item.date, item.title, item.description].filter(Boolean).join(" ")).join("\n");
    case "map": case "diagram": return [block.title, block.description, ...(block.labels ?? [])].filter(Boolean).join("\n");
    case "table": return [block.columns.join(" | "), ...block.rows.map(row => row.join(" | "))].join("\n");
    case "exercise": return block.prompt;
    case "media": return block.caption ?? "";
    case "source-analysis": return [block.context, block.sourceText, ...block.questions].filter(Boolean).join("\n");
    case "custom": return JSON.stringify(block.payload) ?? "";
  }
}

function sourceBlocks(draft: GeneratedLessonDraft): LessonSourceBlock[] {
  return [...draft.sections, ...draft.exercises];
}

function fail(lessonId: string, code: string, message: string): LessonFactoryEngineReport {
  return {
    schemaVersion: "rander-lesson-factory-engines/1.0",
    lessonId,
    readyForTeacherReview: false,
    scope: null,
    issues: [{ engine: "scope", code, message }],
    warnings: [],
  };
}

/**
 * Connects source extraction, official-book scope, typed lesson blocks, question
 * grounding, OCR review and lesson-readiness checks in one authoring boundary.
 * This remains a deterministic review gate; it does not grant approval or publish.
 */
export function inspectLessonFactoryEngines(
  rawDraft: unknown,
  rawLesson: unknown,
  options: LessonFactoryEngineOptions = {},
): LessonFactoryEngineReport {
  const lessonId = rawLesson && typeof rawLesson === "object" && typeof (rawLesson as { id?: unknown }).id === "string"
    ? (rawLesson as { id: string }).id : "";
  if (!validateGeneratedLessonDraft(rawDraft) || !validateUniversalLesson(rawLesson)) {
    return fail(lessonId, "invalid-factory-input", "بيانات المسودة أو الدرس غير صالحة لتشغيل سلسلة محركات المنهج.");
  }

  const draft = rawDraft as GeneratedLessonDraft;
  const lesson = rawLesson as UniversalLesson;
  const curriculumId = lesson.curriculum.curriculumId?.trim();
  const gradeId = lesson.curriculum.gradeId?.trim();
  const subjectId = lesson.curriculum.subjectId?.trim();
  if (!curriculumId || !gradeId || !subjectId) {
    return fail(lesson.id, "missing-curriculum-scope", "أكمل معرّف المنهج والصف والمادة في بيانات مصدر الكتاب قبل تشغيل محركات المراجعة.");
  }

  const citations = lesson.blocks.flatMap(block => block.citations ?? []);
  const editions = [...new Set(citations.map(citation => citation.edition?.trim()).filter((value): value is string => Boolean(value)))];
  if (citations.some(citation => !citation.edition?.trim()) || editions.length !== 1) {
    return fail(lesson.id, "edition-scope-mismatch", "يجب أن تحمل كل إحالة طبعة كتاب محددة، وأن تنتمي صفحات كتاب الطالب والنشاط إلى طبعة واحدة متوافقة قبل تجميع الدرس.");
  }

  const scope: CurriculumScope = {
    subjectId,
    curriculumId,
    gradeId,
    textbookEditionId: editions[0],
    lessonId: lesson.id,
  };
  const issues: LessonFactoryEngineIssue[] = [];
  const pageIndex = new Map<string, OfficialTextbookPage>();
  for (const block of sourceBlocks(draft)) {
    for (const citation of block.citations) {
      const sourceId = sourceIdFor(citation);
      const key = pageKey(sourceId, citation.pageNumber);
      const role = citation.bookRole;
      if (!["student", "activity", "workbook"].includes(role)) {
        issues.push({ engine: "scope", code: "unsupported-book-role", itemId: block.id, sourceId, pageNumber: citation.pageNumber,
          message: "مصدر هذا الدرس يجب أن يكون كتاب طالب أو كتاب نشاط/تمارين؛ لا يُستخدم المرجع الخارجي ككتاب منهجي دون ربط رسمي." });
        continue;
      }
      const page: OfficialTextbookPage = {
        sourceId,
        textbookId: sourceId,
        edition: citation.edition ?? "",
        bookRole: role as OfficialTextbookPage["bookRole"],
        pageNumber: citation.pageNumber,
        text: block.sourceText,
      };
      const existing = pageIndex.get(key);
      if (existing && existing.text !== page.text) {
        issues.push({ engine: "scope", code: "ambiguous-page-source", itemId: block.id, sourceId, pageNumber: citation.pageNumber,
          message: "أكثر من نص مختلف يشير إلى صفحة المصدر نفسها؛ تم إيقاف ربط هذه الصفحة منعاً لاختيار دليل ملتبس." });
      } else if (!existing) {
        pageIndex.set(key, page);
      }
    }
  }
  if (issues.length) {
    return { schemaVersion: "rander-lesson-factory-engines/1.0", lessonId: lesson.id, readyForTeacherReview: false,
      scope, issues, warnings: [] };
  }

  const officialPages = [...pageIndex.values()];
  const contentUnits: GroundedContentUnit[] = lesson.blocks.map(block => {
    const evidence = block.citations.flatMap(citation => {
      const sourceId = citation.sourceId;
      const page = pageIndex.get(pageKey(sourceId, citation.pageNumber ?? 0));
      return page ? [{ sourceId, pageNumber: page.pageNumber, quote: page.text }] : [];
    });
    return {
      id: block.id,
      kind: block.type === "exercise" ? "exercise" : "explanation",
      text: blockText(block),
      scope,
      origin: "textbook",
      assessed: block.type === "exercise",
      evidence,
    };
  });

  try {
    const generatedQuestions = generateCurriculumQuestionCandidates(lesson.blocks);
    const activeQuestions = generatedQuestions.filter(question =>
      options.questionDecisions?.[question.id] !== "rejected");
    const curriculum = createCurriculumLessonPipelineReport({
      scope,
      lesson,
      officialPages,
      contentUnits,
      questions: activeQuestions,
      ocrReviewSessions: options.ocrReviewSessions ?? [],
    });
    const readiness = inspectLessonReadiness(lesson, {
      minimumOcrConfidence: options.minimumOcrConfidence,
      requirePageOrSection: true,
      ocrReviewSessions: options.ocrReviewSessions ?? [],
    });
    for (const issue of curriculum.issues) {
      issues.push({ engine: "curriculum", code: issue.code, message: issue.message, itemId: issue.itemId, sourceId: issue.sourceId, pageNumber: issue.pageNumber });
    }
    for (const issue of curriculum.groundingIssues) {
      issues.push({ engine: "curriculum", code: issue.code, message: issue.message, itemId: issue.unitId, sourceId: issue.sourceId, pageNumber: issue.pageNumber });
    }
    for (const issue of readiness.issues) {
      issues.push({ engine: "readiness", code: issue.code, message: issue.message, itemId: issue.blockId, sourceId: issue.sourceId });
    }
    const warnings = [
      ...curriculum.lessonReview.issues.filter(issue => issue.severity === "warning").map(issue => issue.message),
      ...readiness.warnings,
      ...(curriculum.questions.length === 0
        ? ["لم ينتج محرك الأسئلة سؤالاً قابلاً للإثبات من الحقول المنظّمة الحالية؛ لم يتم اختراع سؤال أو إجابة بديلة."]
        : []),
    ];
    return {
      schemaVersion: "rander-lesson-factory-engines/1.0",
      lessonId: lesson.id,
      readyForTeacherReview: curriculum.readyForReview && readiness.readyForTeacherReview,
      scope,
      curriculum,
      readiness,
      issues,
      warnings: [...new Set(warnings)],
    };
  } catch (error) {
    return {
      schemaVersion: "rander-lesson-factory-engines/1.0",
      lessonId: lesson.id,
      readyForTeacherReview: false,
      scope,
      issues: [...issues, {
        engine: "curriculum",
        code: "engine-orchestration-failed",
        message: error instanceof Error ? error.message : "تعذر تشغيل سلسلة محركات المنهج.",
      }],
      warnings: [],
    };
  }
}
