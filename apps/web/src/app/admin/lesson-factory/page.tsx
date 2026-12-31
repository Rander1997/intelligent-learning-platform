"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Icon } from "../../../components/icon";
import { compileLessonPresentation, inspectLessonPresentation } from "@/lib/lesson-presentation-engine";
import LessonPresentationEditor from "../../../components/LessonPresentationEditor";
import {
  buildLessonDraft, convertGeneratedDraftToUniversalLesson, inspectDraftQuality,
  validateGeneratedLessonDraft, type GeneratedLessonDraft, type LessonPageRange,
} from "@/lib/lesson-factory";
import {
  approveLesson, createLessonLifecycle, publishLesson, returnLessonToDraft,
  submitLessonForReview, reviseLesson, normalizeLessonLifecycle, type LessonLifecycleRecord,
} from "@/lib/lesson-lifecycle";
import { approveLessonForPublication } from "../../../lib/lesson-evidence-review";
import { inspectLessonFactoryEngines } from "../../../lib/lesson-factory-engine-orchestrator";
import { projectReviewedCurriculumQuestionsToBank, finalizeReviewedCurriculumQuestionBank, type CurriculumQuestionBankProjectionOptions } from "../../../lib/curriculum-question-bank-bridge";
import "./factory.css";

const STORAGE_KEY = "rander.lesson-factory.review.v1";
const LIFECYCLE_KEY = "rander.lesson-factory.lifecycle.v1";
type TeacherDecision = "confirmed" | "rejected";
type QuestionDecision = "approved" | "rejected";
type ExerciseLearningMode = "retrieval" | "practice" | "transfer";
type SavedReview = {
  version: 1;
  savedAt: string;
  draft: GeneratedLessonDraft;
  decisions: Record<string, TeacherDecision>;
  questionDecisions?: Record<string, QuestionDecision>;
  lessonTitle?: string;
  lessonId?: string;
  subjectId?: string;
  language?: string;
  objectivesText?: string;
  teacherName?: string;
  studentPageRange?: string;
  activityPageRange?: string;
  ocrReviewSessionsText?: string;
  exerciseSectionLinks?: Record<string, string[]>;
  exerciseLearningModes?: Record<string, ExerciseLearningMode>;
  exerciseSkillIds?: Record<string, string[]>;
  manualExerciseTargets?: Record<string, string>;
  manualExerciseSkills?: Record<string, string>;
  manualExerciseLearningModes?: Record<string, ExerciseLearningMode>;
  questionBankReviewJson?: string;
};
function isTeacherDecision(value: unknown): value is TeacherDecision {
  return value === "confirmed" || value === "rejected";
}
function eventInput(actor: string, note?: string) {
  return { actor, at: new Date().toISOString(), eventId: crypto.randomUUID(), ...(note?.trim() ? { note } : {}) };
}
const lifecycleLabels: Record<string, string> = {
  draft: "مسودة", "needs-review": "بانتظار مراجعة المعلم", approved: "معتمد", published: "منشور",
};

export default function LessonFactoryPage() {
  const [studentJson, setStudentJson] = useState("");
  const [activityJson, setActivityJson] = useState("");
  const [lessonTitle, setLessonTitle] = useState("");
  const [lessonId, setLessonId] = useState("");
  const [studentPageRange, setStudentPageRange] = useState("");
  const [activityPageRange, setActivityPageRange] = useState("");
  const [ocrReviewSessionsText, setOcrReviewSessionsText] = useState("");
  const [questionBankReviewJson, setQuestionBankReviewJson] = useState("");
  const [output, setOutput] = useState("");
  const [draft, setDraft] = useState<GeneratedLessonDraft | null>(null);
  const [decisions, setDecisions] = useState<Record<string, TeacherDecision>>({});
  const [questionDecisions, setQuestionDecisions] = useState<Record<string, QuestionDecision>>({});
  const [exerciseSectionLinks, setExerciseSectionLinks] = useState<Record<string, string[]>>({});
  const [manualExerciseTargets, setManualExerciseTargets] = useState<Record<string, string>>({});
  const [exerciseLearningModes, setExerciseLearningModes] = useState<Record<string, ExerciseLearningMode>>({});
  const [exerciseSkillIds, setExerciseSkillIds] = useState<Record<string, string[]>>({});
  const [manualExerciseSkills, setManualExerciseSkills] = useState<Record<string, string>>({});
  const [manualExerciseLearningModes, setManualExerciseLearningModes] = useState<Record<string, ExerciseLearningMode>>({});
  const [lifecycle, setLifecycle] = useState<LessonLifecycleRecord | null>(null);
  const [subjectId, setSubjectId] = useState("");
  const [language, setLanguage] = useState("ar");
  const [objectivesText, setObjectivesText] = useState("");
  const [teacherName, setTeacherName] = useState("");
  const [reviewNote, setReviewNote] = useState("");
  const [error, setError] = useState("");
  const [storageReady, setStorageReady] = useState(false);
  const [storageMessage, setStorageMessage] = useState("جارٍ فحص الحفظ المحلي…");

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw) as Partial<SavedReview>;
        if (saved.version === 1 && validateGeneratedLessonDraft(saved.draft)) {
          const knownExerciseIds = new Set(saved.draft.exerciseItems.map((item) => item.id));
          const validDecisions = Object.fromEntries(
            Object.entries(saved.decisions ?? {}).filter((entry): entry is [string, TeacherDecision] =>
              knownExerciseIds.has(entry[0]) && isTeacherDecision(entry[1])),
          );
          const validQuestionDecisions = Object.fromEntries(
            Object.entries(saved.questionDecisions ?? {}).filter((entry): entry is [string, QuestionDecision] =>
              entry[1] === "approved" || entry[1] === "rejected"),
          );
          const sectionIds = new Set(saved.draft.sections.map(section => section.id));
          const exerciseIds = new Set(saved.draft.exerciseItems.map(item => item.id));
          const validExerciseSectionLinks = Object.fromEntries(
            Object.entries(saved.exerciseSectionLinks ?? {}).filter(([exerciseId, ids]) =>
              exerciseIds.has(exerciseId) && Array.isArray(ids) && ids.length > 0 &&
              ids.every(id => typeof id === "string" && sectionIds.has(id))),
          );
          const validExerciseLearningModes = Object.fromEntries(
            Object.entries(saved.exerciseLearningModes ?? {}).filter((entry): entry is [string, ExerciseLearningMode] =>
              exerciseIds.has(entry[0]) && ["retrieval", "practice", "transfer"].includes(String(entry[1]))),
          );
          const validExerciseSkillIds = Object.fromEntries(
            Object.entries(saved.exerciseSkillIds ?? {}).filter(([id, values]) =>
              exerciseIds.has(id) && Array.isArray(values) && values.length > 0 && values.length <= 20 &&
              values.every(value => typeof value === "string" && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,79}$/.test(value)) &&
              new Set(values).size === values.length),
          );
          setDraft(saved.draft);
          setDecisions(validDecisions);
          setQuestionDecisions(validQuestionDecisions);
          setExerciseSectionLinks(validExerciseSectionLinks);
          setExerciseLearningModes(validExerciseLearningModes);
          setExerciseSkillIds(validExerciseSkillIds);
          setManualExerciseSkills({
            ...Object.fromEntries(Object.entries(validExerciseSkillIds).map(([id, values]) => [id, values.join(", ")])),
            ...Object.fromEntries(Object.entries(saved.manualExerciseSkills ?? {}).filter(([id, value]) =>
              exerciseIds.has(id) && typeof value === "string" && value.length <= 2000)),
          });
          setManualExerciseTargets(Object.fromEntries(Object.entries(saved.manualExerciseTargets ?? {}).filter(([id, sectionId]) =>
            exerciseIds.has(id) && typeof sectionId === "string" && sectionIds.has(sectionId))));
          setManualExerciseLearningModes(Object.fromEntries(Object.entries(saved.manualExerciseLearningModes ?? {}).filter((entry): entry is [string, ExerciseLearningMode] =>
            exerciseIds.has(entry[0]) && ["retrieval", "practice", "transfer"].includes(String(entry[1])))));
          setLessonTitle(typeof saved.lessonTitle === "string" ? saved.lessonTitle : saved.draft.metadata.title);
          setLessonId(typeof saved.lessonId === "string" ? saved.lessonId : "");
          setSubjectId(typeof saved.subjectId === "string" ? saved.subjectId : saved.draft.metadata.subject ?? "");
          setLanguage(typeof saved.language === "string" ? saved.language : "ar");
          setObjectivesText(typeof saved.objectivesText === "string" ? saved.objectivesText : "");
          setTeacherName(typeof saved.teacherName === "string" ? saved.teacherName : "");
          setStudentPageRange(typeof saved.studentPageRange === "string" ? saved.studentPageRange : saved.draft.metadata.studentPageRange ?? "");
          setActivityPageRange(typeof saved.activityPageRange === "string" ? saved.activityPageRange : saved.draft.metadata.activityPageRange ?? "");
          setOcrReviewSessionsText(typeof saved.ocrReviewSessionsText === "string" ? saved.ocrReviewSessionsText : "");
          setQuestionBankReviewJson(typeof saved.questionBankReviewJson === "string" ? saved.questionBankReviewJson : "");
          setOutput(JSON.stringify({ ...saved.draft, teacherDecisions: validDecisions, questionDecisions: validQuestionDecisions }, null, 2));
        } else {
          window.localStorage.removeItem(STORAGE_KEY);
        }
      }
      const savedLifecycle = window.localStorage.getItem(LIFECYCLE_KEY);
      if (savedLifecycle) {
        const parsed: unknown = JSON.parse(savedLifecycle);
        const normalized = normalizeLessonLifecycle(parsed);
        if (normalized) setLifecycle(normalized);
        else window.localStorage.removeItem(LIFECYCLE_KEY);
      }
      setStorageMessage("تُحفظ المسودة وسجل المراجعة محلياً على هذا الجهاز.");
    } catch {
      setStorageMessage("تعذر قراءة الحفظ المحلي؛ يمكنك متابعة العمل وتنزيل JSON.");
    } finally {
      setStorageReady(true);
    }
  }, []);

  useEffect(() => {
    if (!storageReady) return;
    try {
      if (draft) {
        const saved: SavedReview = {
          version: 1, savedAt: new Date().toISOString(), draft, decisions, questionDecisions,
          lessonTitle, lessonId, subjectId, language, objectivesText, teacherName,
          studentPageRange, activityPageRange, ocrReviewSessionsText,
          exerciseSectionLinks, exerciseLearningModes, exerciseSkillIds,
          manualExerciseTargets, manualExerciseSkills, manualExerciseLearningModes, questionBankReviewJson,
        };
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
      }
      if (lifecycle) window.localStorage.setItem(LIFECYCLE_KEY, JSON.stringify(lifecycle));
      else window.localStorage.removeItem(LIFECYCLE_KEY);
      setStorageMessage("حُفظت المسودة وسجل دورة الاعتماد محلياً على هذا الجهاز.");
    } catch {
      setStorageMessage("تعذر الحفظ المحلي؛ نزّل ملف JSON للاحتفاظ بنسخة.");
    }
  }, [storageReady, draft, decisions, questionDecisions, exerciseSectionLinks, exerciseLearningModes,
      exerciseSkillIds, manualExerciseTargets, manualExerciseSkills, manualExerciseLearningModes,
      lessonTitle, lessonId, subjectId, language, objectivesText, teacherName,
      studentPageRange, activityPageRange, ocrReviewSessionsText, questionBankReviewJson, lifecycle]);

  function parsePageRange(value: string, label: string): LessonPageRange {
    const match = value.trim().match(/^([0-9]+)\s*[-–]\s*([0-9]+)$/);
    if (!match) throw new Error("حدد نطاق صفحات " + label + " بصيغة مثل 12-18 باستخدام أرقام 0-9.");
    const startPage = Number(match[1]);
    const endPage = Number(match[2]);
    if (!Number.isSafeInteger(startPage) || !Number.isSafeInteger(endPage) ||
        startPage < 1 || endPage < startPage || endPage > 100000) {
      throw new Error("نطاق صفحات " + label + " غير صالح.");
    }
    return { startPage, endPage };
  }

  const parsedOcrSessions = useMemo(() => {
    if (!ocrReviewSessionsText.trim()) return { sessions: [] as unknown[], error: "" };
    try {
      const parsed: unknown = JSON.parse(ocrReviewSessionsText);
      const sessions = Array.isArray(parsed) ? parsed : [parsed];
      if (sessions.length > 1000 || sessions.some(item => !item || typeof item !== "object" || Array.isArray(item))) {
        throw new Error("يجب أن تكون جلسات OCR كائناً واحداً أو قائمة جلسات صالحة لا تتجاوز 1000 جلسة.");
      }
      return { sessions, error: "" };
    } catch (cause) {
      return { sessions: [] as unknown[], error: cause instanceof Error ? cause.message : "صيغة جلسات OCR غير صالحة." };
    }
  }, [ocrReviewSessionsText]);

  const engineInspection = useMemo(() => {
    if (!draft || !lifecycle) return null;
    if (parsedOcrSessions.error) return {
      readyForTeacherReview: false,
      issues: [{ engine: "scope", code: "invalid-ocr-session-json", message: parsedOcrSessions.error }],
      warnings: [],
      curriculum: undefined,
      readiness: undefined,
    };
    return inspectLessonFactoryEngines(draft, lifecycle.lesson, {
      ocrReviewSessions: parsedOcrSessions.sessions,
      questionDecisions,
    });
  }, [draft, lifecycle, parsedOcrSessions, questionDecisions]);

  const parsedQuestionBankReview = useMemo(() => {
    if (!questionBankReviewJson.trim()) return { input: null as CurriculumQuestionBankProjectionOptions | null, error: "" };
    try {
      const parsed: unknown = JSON.parse(questionBankReviewJson);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("يجب أن تكون خريطة بنك الأسئلة كائن JSON.");
      const value = parsed as Record<string, unknown>;
      if (!Array.isArray(value.reviews) || !Array.isArray(value.allowedSkillIds) ||
          !Array.isArray(value.allowedLearningObjectiveIds) || value.reviews.length > 500 ||
          value.allowedSkillIds.length > 5000 || value.allowedLearningObjectiveIds.length > 5000) {
        throw new Error("يلزم توفير reviews وallowedSkillIds وallowedLearningObjectiveIds ضمن الحدود المسموحة.");
      }
      return { input: parsed as CurriculumQuestionBankProjectionOptions, error: "" };
    } catch (cause) {
      return { input: null as CurriculumQuestionBankProjectionOptions | null, error: cause instanceof Error ? cause.message : "تعذر قراءة خريطة بنك الأسئلة." };
    }
  }, [questionBankReviewJson]);

  const questionBankProjection = useMemo(() => {
    const candidates = engineInspection?.curriculum?.questions;
    if (!candidates || !lifecycle || !parsedQuestionBankReview.input || parsedQuestionBankReview.error) return null;
    return projectReviewedCurriculumQuestionsToBank(candidates, lifecycle.lesson, parsedQuestionBankReview.input);
  }, [engineInspection, lifecycle, parsedQuestionBankReview]);

  const questionBankFinalization = useMemo(() => {
    if (!lifecycle || (lifecycle.lesson.status !== "approved" && lifecycle.lesson.status !== "published") ||
        !engineInspection?.curriculum || !parsedQuestionBankReview.input || parsedQuestionBankReview.error) return null;
    return finalizeReviewedCurriculumQuestionBank(
      engineInspection.curriculum.questions,
      lifecycle.lesson,
      parsedQuestionBankReview.input,
      questionDecisions,
    );
  }, [lifecycle, engineInspection, parsedQuestionBankReview, questionDecisions]);

  const buildReviewPackage = useCallback((): string => {
    if (!draft || !lifecycle) return "";
    return JSON.stringify({
      ...draft,
      universalLesson: lifecycle.lesson,
      lifecycle,
      lessonTitle,
      lessonId,
      subjectId,
      language,
      learningObjectives: objectivesText.split("\n").map(value => value.trim()).filter(Boolean),
      teacherName,
      studentPageRange,
      activityPageRange,
      teacherDecisions: decisions,
      questionDecisions,
      exerciseSectionLinks,
      exerciseLearningModes,
      exerciseSkillIds,
      manualExerciseTargets,
      manualExerciseSkills,
      manualExerciseLearningModes,
      ocrReviewSessions: parsedOcrSessions.sessions,
      ocrReviewSessionsText,
      ocrReviewError: parsedOcrSessions.error,
      questionBankReviewJson,
      questionBankReviewError: parsedQuestionBankReview.error,
      questionBankProjection,
      questionBankDrafts: questionBankProjection?.projected.map(item => ({
        candidateId: item.candidateId,
        activityExerciseId: item.activityExerciseId,
        requiresManualScoring: item.requiresManualScoring,
        item: item.item,
      })) ?? [],
      ...(questionBankFinalization?.ok && questionBankFinalization.approvedQuestions.length ? {
        approvedQuestionBankItems: questionBankFinalization.approvedQuestions,
        approvedActivityBlueprint: questionBankFinalization.activityBlueprint ?? null,
        questionBankApproval: {
          approvedCount: questionBankFinalization.approvedQuestions.length,
          approvedBy: lifecycle.lesson.review.reviewedBy,
          approvedAt: lifecycle.lesson.review.reviewedAt,
        },
      } : {}),
      ...(questionBankFinalization && !questionBankFinalization.ok ? {
        questionBankFinalizationIssues: questionBankFinalization.issues,
      } : {}),
      engineInspection,
    }, null, 2);
  }, [
    draft, lifecycle, lessonTitle, lessonId, subjectId, language, objectivesText, teacherName,
    studentPageRange, activityPageRange, decisions, questionDecisions,
    exerciseSectionLinks, exerciseLearningModes, exerciseSkillIds,
    manualExerciseTargets, manualExerciseSkills, manualExerciseLearningModes,
    parsedOcrSessions, ocrReviewSessionsText, questionBankReviewJson,
    parsedQuestionBankReview, questionBankProjection, questionBankFinalization, engineInspection,
  ]);

  useEffect(() => {
    setOutput(buildReviewPackage());
  }, [buildReviewPackage]);

  function loadLocalOcrReviewSession() {
    try {
      const raw = window.localStorage.getItem("rander:pdf-ocr-review-session:v1");
      if (!raw) throw new Error("لم توجد جلسة OCR محفوظة محلياً. افتح مركز مراجعة OCR أولاً.");
      const parsed: unknown = JSON.parse(raw);
      const sessionId = (parsed as { sessionId?: unknown }).sessionId;
      const existing = parsedOcrSessions.sessions.filter(item => (item as { sessionId?: unknown }).sessionId !== sessionId);
      setOcrReviewSessionsText(JSON.stringify([...existing, parsed], null, 2));
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "تعذر استيراد جلسة OCR المحلية.");
    }
  }

  function generate() {
    setError("");
    setOutput("");
    setDraft(null);
    setDecisions({});
    setQuestionDecisions({});
    setQuestionBankReviewJson("");
    setExerciseSectionLinks({});
    setExerciseLearningModes({});
    setManualExerciseTargets({});
    setManualExerciseLearningModes({});
    setLifecycle(null);
    try {
      if (parsedOcrSessions.error) throw new Error(parsedOcrSessions.error);
      const student = JSON.parse(studentJson);
      const activity = activityJson.trim() ? JSON.parse(activityJson) : undefined;
      const nextDraft = buildLessonDraft(student, activity, {
        title: lessonTitle.trim(),
        studentPageRange: parsePageRange(studentPageRange, "كتاب الطالب"),
        ...(activity ? { activityPageRange: parsePageRange(activityPageRange, "كتاب النشاط") } : {}),
      });
      if (!validateGeneratedLessonDraft(nextDraft)) {
        throw new Error("تعذر اعتماد بنية المسودة الناتجة؛ تحقق من بيانات المصدر.");
      }
      setDraft(nextDraft);
      setOutput(JSON.stringify({ ...nextDraft, teacherDecisions: {}, questionDecisions: {}, ocrReviewSessions: parsedOcrSessions.sessions }, null, 2));
      const lesson = convertGeneratedDraftToUniversalLesson(nextDraft, {
        subjectId: subjectId.trim() || nextDraft.metadata.subject?.trim() || "unclassified",
        language,
        learningObjectives: objectivesText.split("\n").filter((item) => item.trim()),
        ...(lessonId.trim() ? { lessonId: lessonId.trim() } : {}),
        exerciseSectionLinks: {},
        exerciseLearningModes: {},
      });
      setLifecycle(createLessonLifecycle(lesson, eventInput(teacherName.trim() || "منشئ المسودة", "إنشاء أولي من مصنع الدروس")));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "تعذر إنشاء المسودة. تحقق من ملفات JSON.");
    }
  }

  const qualityIssues = draft ? inspectDraftQuality(draft) : [];
  function applyExerciseSectionLinks(
    nextLinks: Record<string, string[]>,
    nextDecisions = decisions,
    nextModes = exerciseLearningModes,
    nextSkills = exerciseSkillIds,
  ) {
    if (!draft || !lifecycle) return;
    if (lifecycle.lesson.status !== "draft") {
      setError("أعد الدرس إلى المسودة قبل تغيير روابط أو أنماط تمارين كتاب النشاط.");
      return;
    }
    try {
      const revisedLesson = convertGeneratedDraftToUniversalLesson(draft, {
        subjectId: subjectId.trim() || draft.metadata.subject?.trim() || "unclassified",
        language,
        learningObjectives: objectivesText.split("\n").filter(item => item.trim()),
        lessonId: lifecycle.lesson.id,
        exerciseSectionLinks: nextLinks,
        exerciseLearningModes: nextModes,
        exerciseSkillIds: nextSkills,
        excludedExerciseIds: Object.entries(nextDecisions)
          .filter(([id, decision]) => decision === "rejected" && draft.exerciseItems.some(item => item.id === id))
          .map(([id]) => id),
      });
      const revised = reviseLesson(
        lifecycle,
        revisedLesson,
        eventInput(teacherName.trim() || "مراجع الربط", "تحديث ربط تمرين النشاط ونمط تعلمه مع كتل كتاب الطالب"),
      );
      setExerciseSectionLinks(nextLinks);
      setExerciseLearningModes(nextModes);
      setExerciseSkillIds(nextSkills);
      setDecisions(nextDecisions);
      setQuestionDecisions({});
      setQuestionBankReviewJson("");
      setLifecycle(revised);
      setOutput(JSON.stringify({ ...draft, universalLesson: revised.lesson, lifecycle: revised,
        teacherDecisions: nextDecisions, exerciseSectionLinks: nextLinks,
        exerciseLearningModes: nextModes, exerciseSkillIds: nextSkills,
        excludedExerciseIds: Object.entries(nextDecisions).filter(([, decision]) => decision === "rejected").map(([id]) => id),
        questionDecisions: {}, ocrReviewSessions: parsedOcrSessions.sessions }, null, 2));
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "تعذر حفظ روابط وأنماط التمارين.");
    }
  }

  function recordDecision(exerciseId: string, decision: TeacherDecision) {
    if (!draft || !draft.exerciseItems.some(item => item.id === exerciseId)) return;
    const alignment = draft.exerciseAlignment.find(item => item.exerciseId === exerciseId);
    const nextDecisions = { ...decisions, [exerciseId]: decision };
    const nextLinks = { ...exerciseSectionLinks };
    const nextModes = { ...exerciseLearningModes };
    const nextSkills = { ...exerciseSkillIds };
    if (decision === "confirmed") {
      const selected = manualExerciseTargets[exerciseId] || alignment?.matchedSectionIds[0];
      const mode = manualExerciseLearningModes[exerciseId] || exerciseLearningModes[exerciseId];
      if (!selected || !draft.sections.some(section => section.id === selected)) {
        setError("حدد كتلة من كتاب الطالب لربط هذا التمرين بها.");
        return;
      }
      if (!mode) {
        setError("حدد نمط التعلم لهذا التمرين: الاسترجاع أو التدريب أو النقل.");
        return;
      }
      const skillIds = (manualExerciseSkills[exerciseId] ?? exerciseSkillIds[exerciseId]?.join(",") ?? "")
        .split(/[,;\s]+/).map(value => value.trim()).filter(Boolean);
      if (!skillIds.length || skillIds.length > 20 ||
          skillIds.some(value => !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,79}$/.test(value)) ||
          new Set(skillIds).size !== skillIds.length) {
        setError("أدخل معرف مهارة واحداً على الأقل باستخدام حروف وأرقام ASCII، وافصل المهارات المتعددة بفاصلة.");
        return;
      }
      nextLinks[exerciseId] = [selected];
      nextModes[exerciseId] = mode;
      nextSkills[exerciseId] = skillIds;
    } else {
      delete nextLinks[exerciseId];
      delete nextModes[exerciseId];
      delete nextSkills[exerciseId];
    }
    applyExerciseSectionLinks(nextLinks, nextDecisions, nextModes, nextSkills);
  }

  function setManualExerciseTarget(exerciseId: string, sectionId: string) {
    setManualExerciseTargets(current => ({ ...current, [exerciseId]: sectionId }));
  }
  function setManualExerciseSkillsForExercise(exerciseId: string, value: string) {
    setManualExerciseSkills(current => ({ ...current, [exerciseId]: value }));
  }
  function setManualExerciseLearningMode(exerciseId: string, mode: ExerciseLearningMode | "") {
    setManualExerciseLearningModes(current => {
      const next = { ...current };
      if (mode) next[exerciseId] = mode;
      else delete next[exerciseId];
      return next;
    });
  }
  function recordQuestionDecision(questionId: string, decision: QuestionDecision) {
    if (!(engineInspection?.curriculum?.questions ?? []).some(question => question.id === questionId)) return;
    if (decision === "approved" && !questionBankProjection?.projected.some(item => item.candidateId === questionId && item.activityExerciseId)) {
      const blocked = questionBankProjection?.blocked.find(item => item.candidateId === questionId);
      setError(blocked?.detail || "أكمل ربط المرشح بمهارة وهدف وتمرين نشاط محدد قبل اعتماده.");
      return;
    }
    const next = { ...questionDecisions, [questionId]: decision };
    setQuestionDecisions(next);
    setOutput(JSON.stringify({
      ...draft, universalLesson: lifecycle?.lesson, questionDecisions: next,
      exerciseSectionLinks, exerciseLearningModes, questionBankReviewJson,
      questionBankDrafts: questionBankProjection?.projected.map(item => ({ candidateId: item.candidateId, activityExerciseId: item.activityExerciseId, requiresManualScoring: item.requiresManualScoring, item: item.item })) ?? [],
      ocrReviewSessions: parsedOcrSessions.sessions,
    }, null, 2));
    setError("");
  }
  function runTransition(action: "submit" | "approve" | "publish" | "return") {
    if (!lifecycle) return;
    const actor = teacherName.trim();
    if (!actor) { setError("أدخل اسم المعلم أو مراجع المحتوى قبل تنفيذ قرار المراجعة."); return; }
    setError("");
    try {
      const input = eventInput(actor, reviewNote);
      if (action !== "return" && (!engineInspection || !engineInspection.readyForTeacherReview)) {
        const firstIssue = engineInspection?.issues?.[0];
        setError(firstIssue?.message || "لا يمكن متابعة دورة الدرس قبل اجتياز محركات المنهج والمصادر وOCR والجودة.");
        return;
      }
      const questions = engineInspection?.curriculum?.questions ?? [];
      const acceptedQuestionIds = questions.filter(question => questionDecisions[question.id] === "approved").map(question => question.id);
      const bankDraftIds = new Set(questionBankProjection?.projected.filter(item => item.activityExerciseId).map(item => item.candidateId) ?? []);
      if (action === "approve" && acceptedQuestionIds.some(id => !bankDraftIds.has(id))) {
        setError("تعذر اعتماد الدرس: يوجد سؤال مقبول لا يملك مسودة صالحة في بنك الأسئلة.");
        return;
      }
      if (action === "approve" || action === "publish") {
        const unresolved = questions.filter(question => !questionDecisions[question.id]);
        if (unresolved.length) {
          setError("راجع كل سؤال مرشح وحدد اعتماده أو رفضه قبل اعتماد الدرس. الأسئلة غير المراجعة: " + unresolved.length);
          return;
        }
      }
      if (action === "approve" || action === "publish") {
        const approvedLesson = action === "approve"
          ? approveLessonForPublication(lifecycle.lesson, questions.filter(question => questionDecisions[question.id] === "approved"), {
              reviewerId: actor,
              reviewedAt: input.at,
              reviewedQuestionIds: questions.filter(question => questionDecisions[question.id] === "approved").map(question => question.id),
              notes: questions.map(question => question.id + ": " + questionDecisions[question.id]),
            })
          : lifecycle.lesson;
        if (acceptedQuestionIds.length > 0) {
          if (!parsedQuestionBankReview.input || parsedQuestionBankReview.error) {
            setError("تعذر اعتماد الأسئلة: خريطة مراجعة بنك الأسئلة غير مكتملة أو غير صالحة.");
            return;
          }
          const finalization = finalizeReviewedCurriculumQuestionBank(
            questions, approvedLesson, parsedQuestionBankReview.input, questionDecisions,
          );
          if (!finalization.ok) {
            setError("تعذر اعتماد بنك الأسئلة: " + finalization.issues.join(" "));
            return;
          }
        }
      }
      if (action === "submit" && lifecycle.lesson.presentation) {
        const presentationIssues = [
          ...inspectLessonPresentation(lifecycle.lesson, lifecycle.lesson.presentation),
          ...compileLessonPresentation(lifecycle.lesson, lifecycle.lesson.presentation).issues,
        ];
        if (presentationIssues.length) {
          setError("لا يمكن إرسال العرض للمراجعة قبل إصلاحه: " + presentationIssues[0].message);
          return;
        }
      }
      const next = action === "submit" ? submitLessonForReview(lifecycle, input)
        : action === "approve" ? approveLesson(lifecycle, input)
        : action === "publish" ? publishLesson(lifecycle, input)
        : returnLessonToDraft(lifecycle, input);
      setLifecycle(next);
      setOutput(JSON.stringify({ ...draft, universalLesson: next.lesson, lifecycle: next, questionDecisions, exerciseSectionLinks, exerciseLearningModes,
        questionBankReviewJson, questionBankDrafts: questionBankProjection?.projected.map(item => ({ candidateId: item.candidateId, activityExerciseId: item.activityExerciseId, requiresManualScoring: item.requiresManualScoring, item: item.item })) ?? [],
        ocrReviewSessions: parsedOcrSessions.sessions }, null, 2));
      setReviewNote("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "تعذر تنفيذ انتقال حالة الدرس.");
    }
  }
  function saveLessonPresentation(presentation: NonNullable<LessonLifecycleRecord["lesson"]["presentation"]>) {
    if (!lifecycle || lifecycle.lesson.status !== "draft") return;
    const next = { ...lifecycle, lesson: { ...lifecycle.lesson, presentation } };
    setLifecycle(next);
    setOutput(JSON.stringify({ ...draft, universalLesson: next.lesson, lifecycle: next }, null, 2));
  }
  function download() {
    const packageContent = buildReviewPackage();
    if (!packageContent) return;
    setOutput(packageContent);
    const url = URL.createObjectURL(new Blob([packageContent], { type: "application/json;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "lesson-review-package.json";
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return <main className="factory-page" dir="rtl">
    <header><Link href="/">راندَر · منصة التعلّم الذكي</Link><Link href="/admin/ingest"><Icon name="arrow-left" size={14} /> العودة إلى إدخال الكتب</Link></header>
    <section className="factory-intro"><span>مصنع الدروس · مراجعة واعتماد</span><h1>إنشاء درس موثق من مصادر الكتاب</h1><p>ينظم النصوص المستخرجة إلى محتوى تعليمي قابل للمراجعة، مع الحفاظ على ارتباط كل فقرة وتمرين بصفحة المصدر.</p></section>
    <section className="factory-notice"><strong>لا ينشئ المصنع محتوى غير موجود في المصدر.</strong><p>يجب أن تكون ملفات الاستخراج مراجعة. لا تُنشر الدروس تلقائياً، ويظل قرار المعلم منفصلاً عن إنشاء المسودة.</p></section>
    <section className="factory-grid">
      <label>ملف كتاب الطالب (JSON)<textarea value={studentJson} onChange={e=>setStudentJson(e.target.value)} placeholder="الصق ملف استخراج كتاب الطالب..." /></label>
      <label>ملف كتاب النشاط / التمارين (اختياري)<textarea value={activityJson} onChange={e=>setActivityJson(e.target.value)} placeholder="الصق ملف استخراج كتاب النشاط..." /></label>
    </section>
    <section className="factory-review-fields">
      <label>عنوان الدرس<input value={lessonTitle} onChange={e=>setLessonTitle(e.target.value)} placeholder="مثال: حالات المادة" /></label>
      <label>معرّف الدرس (اختياري)<input value={lessonId} onChange={e=>setLessonId(e.target.value)} placeholder="lesson-states-of-matter" /></label>
      <label>نطاق صفحات كتاب الطالب<input value={studentPageRange} onChange={e=>setStudentPageRange(e.target.value)} placeholder="مثال: 12-18 · أرقام 0-9" /></label>
      <label>نطاق صفحات كتاب النشاط<input value={activityPageRange} onChange={e=>setActivityPageRange(e.target.value)} placeholder="مثال: 24-28 عند إرفاق كتاب النشاط" /></label>
      <label>معرّف المادة<input value={subjectId} onChange={e=>setSubjectId(e.target.value)} placeholder="مثال: english أو physics أو biology" /></label>
      <label>لغة الدرس<input value={language} onChange={e=>setLanguage(e.target.value)} placeholder="ar أو en" /></label>
      <label>الأهداف التعليمية (هدف في كل سطر)<textarea value={objectivesText} onChange={e=>setObjectivesText(e.target.value)} placeholder="اكتب أهدافاً قابلة للتحقق؛ لا تُنشأ تلقائياً من نص الكتاب." /></label>
      <label>اسم المعلم / المراجع<input value={teacherName} onChange={e=>setTeacherName(e.target.value)} placeholder="اسم الشخص الذي يتخذ قرار المراجعة" /></label>
    </section>
    <section className="factory-ocr-link">
      <div><strong>سجل مراجعة OCR للصفحات المصوّرة</strong>
        <p>استورد السجل النهائي من مركز مراجعة OCR. يجب أن تحمل كل إحالة OCR داخل ملف الاستخراج مرجع الجلسة والصفحة والمناطق نفسها؛ لا يكفي إرفاق جلسة غير مرتبطة.</p>
      </div>
      <Link href="/admin/ocr-review">فتح مركز مراجعة OCR</Link>
      <button type="button" className="secondary" onClick={loadLocalOcrReviewSession}>استيراد الجلسة المحلية الأخيرة</button>
      <textarea value={ocrReviewSessionsText} onChange={e=>setOcrReviewSessionsText(e.target.value)}
        placeholder='الصق جلسة OCR واحدة أو قائمة جلسات JSON بصيغة rander-pdf-ocr-review/1.0' />
      {parsedOcrSessions.error && <p className="factory-error">{parsedOcrSessions.error}</p>}
    </section>
    <div className="factory-actions"><button onClick={generate}>إنشاء مسودة وربطها بدورة الاعتماد</button><button className="secondary" onClick={download} disabled={!output}>تنزيل حزمة الدرس</button></div>
    {error && <p className="factory-error" role="alert">{error}</p>}
    <p role="status" aria-live="polite" className="factory-storage-status">{storageMessage}</p>
    {draft && <section className="factory-quality" aria-live="polite">
      <div className="factory-quality-heading"><h2>فحص سلامة المسودة</h2><strong>{draft.sections.length} أقسام مصدر · {draft.exerciseItems.length} عناصر تمرين · {draft.exerciseAlignment.filter((item) => item.status === "suggested").length} اقتراحات ربط</strong></div>
      <p className={engineInspection?.readyForTeacherReview ? "factory-quality-ok" : "factory-quality-blocked"}>
        {engineInspection?.readyForTeacherReview
          ? "اجتازت المسودة فحوص النطاق والمصادر وOCR والجودة التحريرية، وهي جاهزة لمراجعة المعلم فقط."
          : "المسودة ليست جاهزة للإحالة بعد. أصلح موانع محركات المنهج والمصادر والجودة أدناه."}
      </p>
      {engineInspection && <div className="factory-engine-report">
        <h3>نتائج ربط محركات المنهج</h3>
        {engineInspection.readiness?.gates.map(gate => <div className="factory-engine-gate" key={gate.id} data-status={gate.status}>
          <strong>{gate.id}</strong><span>{gate.summary}</span><b>{gate.status === "passed" ? "اجتاز" : gate.status === "blocked" ? "متوقف" : gate.status === "not-provided" ? "غير مرفق" : "لم يُفحص"}</b>
        </div>)}
        {engineInspection.issues.map((issue,index)=><p className="factory-engine-issue" key={issue.engine+"-"+issue.code+"-"+index}>{issue.message}</p>)}
        {engineInspection.warnings.map((warning,index)=><p className="factory-engine-warning" key={index}>{warning}</p>)}
        <p>صفحات المصدر: {engineInspection.curriculum?.officialPageCount ?? 0} · كتل المحتوى المرتبطة بالأدلة: {engineInspection.curriculum?.contentUnitCount ?? 0} · مرشحو الأسئلة: {engineInspection.curriculum?.questions.length ?? 0}</p>
      </div>}
      {engineInspection?.curriculum?.questions?.length ? <div className="factory-question-review">
        <h3>مراجعة مرشحي الأسئلة وربطها ببنك الأسئلة</h3>
        <p>كل مرشح يحتاج ربطاً صريحاً بمهارة وهدف وتمرين نشاط موجود داخل الدرس، ويجب أن تكون كتلة المصدر من كتل الشرح المرتبطة بهذا التمرين. الناتج مسودة بنك بحالة needs-review وليس سؤالاً منشوراً أو متاحاً للطلاب.</p>
        <label className="factory-question-bank-map">خريطة مراجعة بنك الأسئلة (JSON)
          <textarea value={questionBankReviewJson}
            onChange={event=>{setQuestionBankReviewJson(event.target.value);setQuestionDecisions({});}}
            placeholder={'{"allowedSkillIds":["skill-id"],"allowedLearningObjectiveIds":["objective-id"],"reviews":[{"candidateId":"candidate-id","activityExerciseId":"activity-exercise-id","skillIds":["skill-id"],"learningObjectiveIds":["objective-id"],"difficulty":"developing","cognitiveDemand":"understand","interaction":"choice","choices":[{"id":"choice-1","text":"Option A"},{"id":"choice-2","text":"Option B"}],"scoring":{"mode":"exact-choice","correctChoiceId":"choice-1"}}]}'}
          />
        </label>
        {parsedQuestionBankReview.error && <p className="factory-engine-issue">{parsedQuestionBankReview.error}</p>}
        {questionBankProjection && <div className="factory-bank-projection">
          <strong>مسودات بنك الأسئلة: {questionBankProjection.projected.length} · محجوب: {questionBankProjection.blocked.length}</strong>
          <p>العناصر الناتجة لا تزال بانتظار مراجعة بنك الأسئلة؛ لا يمنح هذا الإجراء صلاحية إتاحتها للطلاب.</p>
          {questionBankProjection.projected.map(item=><p key={item.candidateId}>{item.candidateId} ← {item.item.id} · التمرين: {item.activityExerciseId ?? "غير مربوط"} · {item.requiresManualScoring ? "تصحيح يدوي" : "تصحيح آلي مقيّد"}</p>)}
          {questionBankProjection.blocked.map((issue,index)=><p className="factory-engine-issue" key={issue.candidateId+"-"+issue.code+"-"+index}>{issue.candidateId}: {issue.detail}</p>)}
        </div>}
        {engineInspection.curriculum.questions.map(question=><article key={question.id}>
          <strong>{question.prompt}</strong>
          <p>الإجابة المستندة إلى المصدر: {question.answerKey || "لا يوجد مفتاح صريح؛ لا يمكن التصحيح الآلي."}</p>
          <p>كتلة المصدر: {question.sourceBlockId} · الحالة: {question.reviewState}</p>
          <p>مقتطف الدليل: {question.evidenceExcerpt}</p>
          <div className="factory-actions">
            <button type="button" onClick={()=>recordQuestionDecision(question.id,"approved")}
              disabled={!questionBankProjection?.projected.some(item => item.candidateId === question.id && item.activityExerciseId)}
              aria-pressed={questionDecisions[question.id] === "approved"}>قبول المرشح وإنشاء مسودة بنك</button>
            <button type="button" className="secondary" onClick={()=>recordQuestionDecision(question.id,"rejected")}
              aria-pressed={questionDecisions[question.id] === "rejected"}>رفض السؤال</button>
            <span>القرار: {questionDecisions[question.id] === "approved" ? "مقبول كمسودة بنك" : questionDecisions[question.id] === "rejected" ? "مرفوض من المراجع" : "لم يُراجع بعد"}</span>
          </div>
        </article>)}
      </div> : null}
      {qualityIssues.length > 0 ? <ul>{qualityIssues.map((issue, index) => <li key={issue.code + "-" + (issue.pageNumber ?? index)} data-severity={issue.severity}>{issue.message}</li>)}</ul> : <p>لم تُكتشف إشارات جودة إضافية في البيانات المتاحة.</p>}
      <p className="factory-quality-footnote">التحذيرات إرشادية، ولا تُعد حكماً آلياً على صحة OCR أو صحة المعلومة.</p>
    </section>}
    {lifecycle && <section className="factory-lifecycle">
      <div className="factory-quality-heading"><h2>دورة اعتماد الدرس</h2><strong>{lifecycleLabels[lifecycle.lesson.status]} · الإصدار {lifecycle.version}</strong></div>
      <p>المادة: {lifecycle.lesson.curriculum.subjectTitle} · اللغة: {lifecycle.lesson.curriculum.language} · المصادر: {lifecycle.lesson.curriculum.textbookIds.length}</p>
      <p>الأهداف التعليمية: {lifecycle.lesson.learningObjectives.length} · كتل الدرس: {lifecycle.lesson.blocks.length}</p>
      <label>ملاحظة المراجع<textarea value={reviewNote} onChange={e=>setReviewNote(e.target.value)} placeholder="سبب الإرجاع أو ملاحظات الاعتماد (اختياري)" /></label>
      <div className="factory-actions">
        <button onClick={()=>runTransition("submit")} disabled={lifecycle.lesson.status!=="draft" || !engineInspection?.readyForTeacherReview}>إرسال للمراجعة</button>
        <button onClick={()=>runTransition("approve")} disabled={lifecycle.lesson.status!=="needs-review" || !engineInspection?.readyForTeacherReview || (engineInspection?.curriculum?.questions ?? []).some(question => !questionDecisions[question.id])}>اعتماد الدرس</button>
        <button onClick={()=>runTransition("publish")} disabled={lifecycle.lesson.status!=="approved" || !engineInspection?.readyForTeacherReview || (engineInspection?.curriculum?.questions ?? []).some(question => !questionDecisions[question.id])}>نشر الدرس</button>
        <button className="secondary" onClick={()=>runTransition("return")} disabled={!["needs-review","approved"].includes(lifecycle.lesson.status)}>إرجاع للمسودة</button>
      </div>
      {lifecycle.lesson.status === "draft" ? <section className="factory-presentation-editor">
        <div className="factory-quality-heading"><h2>استوديو عرض الشرح والرسوم</h2><strong>مسودة · لا تنشر تلقائياً</strong></div>
        <p>أنشئ المشاهد والرسوم والحركات واربط كل عنصر بكتلة من محتوى الدرس. تُحفظ التعديلات ضمن المسودة المحلية نفسها.</p>
        <LessonPresentationEditor lesson={lifecycle.lesson} presentation={lifecycle.lesson.presentation}
          onChange={saveLessonPresentation} />
      </section> : <p className="factory-quality-footnote">تعديل العرض متاح في حالة المسودة فقط. أعد الدرس إلى المسودة قبل إجراء تغييرات على عرض درس قيد المراجعة أو معتمد أو منشور.</p>}
      <h3>سجل المراجعة والإصدارات</h3>
      <ol className="factory-audit">{lifecycle.events.map((event)=><li key={event.id}><strong>{event.action}</strong><span>{event.actor} · {new Date(event.at).toLocaleString("ar-IQ-u-nu-latn")}</span><span>{event.from ?? "—"} ← {event.to} · الإصدار {event.version}</span>{event.note&&<p>{event.note}</p>}</li>)}</ol>
      <p className="factory-quality-footnote">هذا المسار يعمل حالياً بحفظ محلي على الجهاز، وهو نموذج سير عمل إداري وليس نظام صلاحيات موثقاً أو نشراً عاماً على الخادم.</p>
    </section>}
    {draft && draft.exerciseAlignment.length > 0 && <section className="factory-output"><h2>ربط تمارين كتاب النشاط بدرس كتاب الطالب</h2><p>الاقتراح النصي مجرد مرشح. لن يدخل التمرين في مسار الدرس قبل أن تؤكد ربطه بكتلة مصدر من كتاب الطالب أو تختار كتلة أخرى يدوياً.</p>{draft.exerciseAlignment.map((item) => <article key={item.exerciseId} style={{ border: "1px solid #d7dce2", borderRadius: 12, padding: 14, margin: "12px 0" }}><strong>{item.exerciseId}</strong><p>{draft.exerciseItems.find((exercise) => exercise.id === item.exerciseId)?.text}</p><p>{item.rationale}</p><p>درجة التداخل النصي: {item.confidence}% · الحالة: {item.status === "suggested" ? "اقتراح للمراجعة" : "يتطلب ربطاً يدوياً"}</p><p>صفحة التمرين: {item.exerciseCitations.map((citation) => citation.pageNumber).join("، ") || "—"} · صفحات الدرس المرشح: {item.matchedCitations.map((citation) => citation.pageNumber).join("، ") || "—"}</p><label className="factory-link-picker">كتلة الدرس المرتبطة
        <select value={manualExerciseTargets[item.exerciseId] ?? exerciseSectionLinks[item.exerciseId]?.[0] ?? item.matchedSectionIds[0] ?? ""}
          onChange={event=>setManualExerciseTarget(item.exerciseId,event.target.value)}>
          <option value="">اختر كتلة من كتاب الطالب</option>
          {draft.sections.map(section=><option key={section.id} value={section.id}>{section.heading} · {section.citations.map(citation=>citation.pageNumber).join("، ")}</option>)}
        </select>
      </label>
      <label className="factory-link-picker">نمط التعلم المعتمد
        <select value={manualExerciseLearningModes[item.exerciseId] ?? exerciseLearningModes[item.exerciseId] ?? ""}
          onChange={event=>setManualExerciseLearningMode(item.exerciseId,event.target.value as ExerciseLearningMode | "")}>
          <option value="">اختر نمط التعلم</option>
          <option value="retrieval">استرجاع — تذكر المعلومة دون مساعدة</option>
          <option value="practice">تدريب — تطبيق ما تعلمه الطالب</option>
          <option value="transfer">نقل — توظيف المفهوم في سياق جديد داخل المنهج</option>
        </select>
      </label>
      <label className="factory-link-picker">معرّفات المهارات المقاسة (ASCII فقط)
        <input value={manualExerciseSkills[item.exerciseId] ?? exerciseSkillIds[item.exerciseId]?.join(", ") ?? ""}
          onChange={event=>setManualExerciseSkillsForExercise(item.exerciseId,event.target.value)}
          placeholder="مثال: matter-states, particle-arrangement" />
      </label>
      <p>الربط المحفوظ: {exerciseSectionLinks[item.exerciseId]?.map(id=>draft.sections.find(section=>section.id===id)?.heading || id).join("، ") || "لا يوجد ربط معتمد"}</p>
      <p>نمط التعلم المحفوظ: {exerciseLearningModes[item.exerciseId] === "retrieval" ? "استرجاع" : exerciseLearningModes[item.exerciseId] === "practice" ? "تدريب" : exerciseLearningModes[item.exerciseId] === "transfer" ? "نقل" : "غير محدد"}</p>
      <p>المهارات المحددة: {exerciseSkillIds[item.exerciseId]?.join("، ") || "لا توجد مهارات مرتبطة"}</p>
      <p>قرار المعلم: {decisions[item.exerciseId] === "confirmed" ? "مؤكد" : decisions[item.exerciseId] === "rejected" ? "مرفوض" : "لم يُراجع بعد"}</p><div className="factory-actions"><button onClick={() => recordDecision(item.exerciseId, "confirmed")} disabled={!(manualExerciseTargets[item.exerciseId] || item.matchedSectionIds[0]) || !(manualExerciseLearningModes[item.exerciseId] || exerciseLearningModes[item.exerciseId]) || !(manualExerciseSkills[item.exerciseId]?.trim() || exerciseSkillIds[item.exerciseId]?.length)}>تأكيد الربط ونمط التعلم</button><button className="secondary" onClick={() => recordDecision(item.exerciseId, "rejected")}>رفض الاقتراح</button></div></article>)}</section>}
    {output && <section className="factory-output"><h2>حزمة الدرس</h2><pre>{output}</pre></section>}
    <footer>الحفظ الحالي محلي في المتصفح وعلى هذا الجهاز فقط؛ لا تُرفع الكتب أو المسودات إلى الخادم ولا تتزامن بين الأجهزة. نزّل حزمة الدرس للاحتفاظ بنسخة قابلة للنقل.</footer>
  </main>;
}
