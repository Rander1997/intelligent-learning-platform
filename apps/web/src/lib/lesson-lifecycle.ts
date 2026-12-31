import type { UniversalLesson } from "./learning-content";
import { getLessonApprovalBlockers, validateUniversalLesson } from "./lesson-validation";

export type LessonLifecycleEvent = {
  id: string;
  action: "created" | "submitted" | "approved" | "published" | "returned" | "revised";
  from: UniversalLesson["status"] | null;
  to: UniversalLesson["status"];
  actor: string;
  at: string;
  version: number;
  note?: string;
};

export type LessonLifecycleRecord = {
  schemaVersion: "lesson-lifecycle/1.0";
  lesson: UniversalLesson;
  version: number;
  events: LessonLifecycleEvent[];
};

export type LessonTransitionInput = {
  actor: string;
  at: string;
  eventId: string;
  note?: string;
};

function assertActorAndTime(input: LessonTransitionInput): void {
  if (!input || typeof input.actor !== "string" || !input.actor.trim() ||
      typeof input.eventId !== "string" || !input.eventId.trim() ||
      typeof input.at !== "string" || !Number.isFinite(Date.parse(input.at))) {
    throw new Error("يلزم تحديد هوية المنفذ ومعرّف الحدث ووقت صالح بصيغة تاريخ.");
  }
}

function assertRecord(value: LessonLifecycleRecord): void {
  if (!value || value.schemaVersion !== "lesson-lifecycle/1.0" ||
      !Number.isInteger(value.version) || value.version < 1 ||
      !Array.isArray(value.events) || !validateUniversalLesson(value.lesson)) {
    throw new Error("سجل دورة حياة الدرس غير صالح أو لا يجتاز التحقق البنيوي.");
  }
  const eventIds = new Set<string>();
  let expectedStatus: UniversalLesson["status"] | null = null;
  let previousVersion = 0;
  for (const [index, event] of value.events.entries()) {
    if (!event || typeof event.id !== "string" || !event.id.trim() || eventIds.has(event.id) ||
        typeof event.actor !== "string" || !event.actor.trim() ||
        typeof event.at !== "string" || !Number.isFinite(Date.parse(event.at)) ||
        !Number.isInteger(event.version) || event.version < 1 ||
        !["created", "submitted", "approved", "published", "returned", "revised"].includes(event.action) ||
        !["draft", "needs-review", "approved", "published"].includes(event.to) ||
        (event.from !== null && !["draft", "needs-review", "approved", "published"].includes(event.from)) ||
        (index === 0
          ? event.action !== "created" || event.from !== null || event.to !== "draft" || event.version !== 1
          : event.from !== expectedStatus ||
            event.version !== previousVersion + (event.action === "revised" ? 1 : 0)) ||
        (event.note !== undefined && typeof event.note !== "string")) {
      throw new Error("يحتوي سجل المراجعة على حدث غير صالح أو تسلسل حالات غير متطابق.");
    }
    const validTransition =
      (event.action === "created" && event.from === null && event.to === "draft") ||
      (event.action === "submitted" && event.from === "draft" && event.to === "needs-review") ||
      (event.action === "approved" && event.from === "needs-review" && event.to === "approved") ||
      (event.action === "published" && event.from === "approved" && event.to === "published") ||
      (event.action === "returned" && (event.from === "needs-review" || event.from === "approved") && event.to === "draft") ||
      (event.action === "revised" && event.from !== null && event.from !== "published" && event.to === "draft" && event.version === previousVersion + 1);
    if (!validTransition) throw new Error("انتقال غير مسموح في سجل تدقيق الدرس.");
    eventIds.add(event.id);
    expectedStatus = event.to;
    previousVersion = event.version;
  }
  if (!value.events.length || expectedStatus !== value.lesson.status || previousVersion !== value.version) {
    throw new Error("حالة الدرس أو إصداره لا تطابق آخر حدث في سجل المراجعة.");
  }
  if (value.lesson.status === "approved" || value.lesson.status === "published") {
    if ((value.lesson.review.required !== true && value.lesson.review.required !== false) ||
        typeof value.lesson.review.reviewedBy !== "string" || !value.lesson.review.reviewedBy.trim() ||
        !Number.isFinite(Date.parse(value.lesson.review.reviewedAt ?? ""))) {
      throw new Error("حالة الاعتماد أو النشر لا تطابق بيانات اعتماد المعلم.");
    }
    let approvalEvent: LessonLifecycleEvent | undefined;
    for (const event of value.events) {
      if (event.action === "approved") approvalEvent = event;
    }
    if (!approvalEvent ||
        approvalEvent.actor !== value.lesson.review.reviewedBy ||
        approvalEvent.at !== value.lesson.review.reviewedAt) {
      throw new Error("بيانات المراجع وتوقيت الاعتماد يجب أن تطابق حدث الاعتماد المسجل في سجل التدقيق.");
    }
  }
  if ((value.lesson.status === "draft" || value.lesson.status === "needs-review") &&
      ((value.lesson.review.required !== true && value.lesson.review.required !== false) ||
       value.lesson.review.reviewedBy !== undefined ||
       value.lesson.review.reviewedAt !== undefined)) {
    throw new Error("المسودة أو الدرس قيد المراجعة لا يجوز أن يحتفظا ببيانات اعتماد قديمة.");
  }
}

function appendEvent(
  record: LessonLifecycleRecord,
  action: LessonLifecycleEvent["action"],
  from: UniversalLesson["status"] | null,
  to: UniversalLesson["status"],
  input: LessonTransitionInput,
  version = record.version,
): LessonLifecycleRecord {
  assertActorAndTime(input);
  if (record.events.length) assertRecord(record);
  else if (record.version !== 1 || record.lesson.status !== "draft" || !validateUniversalLesson(record.lesson)) {
    throw new Error("لا يمكن بدء سجل مراجعة من حالة أو إصدار غير صالح.");
  }
  if (record.events.some((event) => event.id === input.eventId)) {
    throw new Error("معرّف حدث المراجعة مستخدم مسبقاً.");
  }
  const event: LessonLifecycleEvent = {
    id: input.eventId,
    action,
    from,
    to,
    actor: input.actor.trim(),
    at: new Date(input.at).toISOString(),
    version,
    ...(input.note?.trim() ? { note: input.note.trim() } : {}),
  };
  return { ...record, events: [...record.events, event] };
}

/** Start an auditable lifecycle for a structurally valid, subject-neutral lesson. */
export function createLessonLifecycle(
  lesson: UniversalLesson,
  input: LessonTransitionInput,
): LessonLifecycleRecord {
  assertActorAndTime(input);
  if (!validateUniversalLesson(lesson) || lesson.status !== "draft") {
    throw new Error("لا يمكن بدء دورة المراجعة إلا لدرس سليم في حالة مسودة.");
  }
  const initialLesson: UniversalLesson = {
    ...lesson,
    review: { ...lesson.review, required: true, reviewedBy: undefined, reviewedAt: undefined },
  };
  const record: LessonLifecycleRecord = {
    schemaVersion: "lesson-lifecycle/1.0",
    lesson: initialLesson,
    version: 1,
    events: [],
  };
  return appendEvent(record, "created", null, "draft", input);
}

/** Submit a draft to the teacher review queue without implying approval. */
export function submitLessonForReview(
  record: LessonLifecycleRecord,
  input: LessonTransitionInput,
): LessonLifecycleRecord {
  assertRecord(record);
  if (record.lesson.status !== "draft") {
    throw new Error("يمكن إرسال الدرس للمراجعة من حالة المسودة فقط.");
  }
  const lesson: UniversalLesson = {
    ...record.lesson,
    status: "needs-review",
    review: {
      ...record.lesson.review,
      required: true,
      reviewedBy: undefined,
      reviewedAt: undefined,
    },
  };
  return { ...appendEvent(record, "submitted", "draft", "needs-review", input), lesson };
}

/** Approve only after a named teacher has reviewed a structurally valid lesson. */
export function approveLesson(
  record: LessonLifecycleRecord,
  input: LessonTransitionInput,
): LessonLifecycleRecord {
  assertActorAndTime(input);
  assertRecord(record);
  if (record.lesson.status !== "needs-review") {
    throw new Error("لا يمكن اعتماد الدرس قبل إرساله إلى قائمة المراجعة.");
  }
  const reviewedLesson: UniversalLesson = {
    ...record.lesson,
    status: "approved",
    review: {
      ...record.lesson.review,
      required: false,
      reviewedBy: input.actor.trim(),
      reviewedAt: new Date(input.at).toISOString(),
      ...(input.note?.trim()
        ? { notes: [...(record.lesson.review.notes ?? []), input.note.trim()] }
        : {}),
    },
  };
  if (!validateUniversalLesson(reviewedLesson)) {
    throw new Error("بيانات اعتماد المعلم أو بنية الدرس غير صالحة.");
  }
  const blocking = getLessonApprovalBlockers(reviewedLesson);
  if (blocking.length) {
    throw new Error("تعذر اعتماد الدرس: " + blocking.map((issue) => issue.message).join(" "));
  }
  return {
    ...appendEvent(record, "approved", "needs-review", "approved", input),
    lesson: reviewedLesson,
  };
}

/** Publish is a separate gate; an approved lesson is not automatically public. */
export function publishLesson(
  record: LessonLifecycleRecord,
  input: LessonTransitionInput,
): LessonLifecycleRecord {
  const normalizedRecord = normalizeLessonLifecycle(record);
  if (!normalizedRecord) {
    throw new Error("سجل دورة الحياة غير صالح؛ لا يمكن النشر قبل استعادة سجل المراجعة.");
  }
  assertRecord(normalizedRecord);
  if (normalizedRecord.lesson.status !== "approved") {
    throw new Error("النشر محظور: يجب اعتماد الدرس من معلم أولاً.");
  }
  if (normalizedRecord.lesson.review.required ||
      !normalizedRecord.lesson.review.reviewedBy ||
      !Number.isFinite(Date.parse(normalizedRecord.lesson.review.reviewedAt ?? ""))) {
    throw new Error("النشر محظور: يجب إغلاق بوابة المراجعة وتوثيق اعتماد المعلم.");
  }
  const published: UniversalLesson = {
    ...normalizedRecord.lesson,
    status: "published",
    review: { ...normalizedRecord.lesson.review, required: false },
  };
  if (!validateUniversalLesson(published)) {
    throw new Error("تعذر النشر: الدرس لا يجتاز التحقق النهائي.");
  }
  const blocking = getLessonApprovalBlockers(published);
  if (blocking.length) {
    throw new Error("النشر محظور بسبب مشكلات تحريرية: " + blocking.map((issue) => issue.message).join(" "));
  }
  return {
    ...appendEvent(normalizedRecord, "published", "approved", "published", input),
    lesson: published,
  };
}
/** Return a reviewed lesson to draft; previous review events remain in the audit trail. */
export function returnLessonToDraft(
  record: LessonLifecycleRecord,
  input: LessonTransitionInput,
): LessonLifecycleRecord {
  assertRecord(record);
  if (record.lesson.status !== "needs-review" && record.lesson.status !== "approved") {
    throw new Error("يمكن إرجاع الدرس من المراجعة أو الاعتماد فقط.");
  }
  const lesson: UniversalLesson = {
    ...record.lesson,
    status: "draft",
    review: { ...record.lesson.review, required: true, reviewedBy: undefined, reviewedAt: undefined },
  };
  return {
    ...appendEvent(record, "returned", record.lesson.status, "draft", input),
    lesson,
  };
}

/** A content revision invalidates approval and increments the immutable content version. */
export function reviseLesson(
  record: LessonLifecycleRecord,
  revisedLesson: UniversalLesson,
  input: LessonTransitionInput,
): LessonLifecycleRecord {
  assertRecord(record);
  if (record.lesson.status === "published") {
    throw new Error("لا تعدّل نسخة منشورة مباشرة؛ أنشئ إصداراً جديداً بمراجعة مستقلة.");
  }
  const nextLesson: UniversalLesson = {
    ...revisedLesson,
    id: record.lesson.id,
    status: "draft",
    review: { ...revisedLesson.review, required: true, reviewedBy: undefined, reviewedAt: undefined },
  };
  if (!validateUniversalLesson(nextLesson)) {
    throw new Error("الإصدار المعدّل لا يجتاز التحقق البنيوي.");
  }
  const nextVersion = record.version + 1;
  return {
    ...appendEvent(record, "revised", record.lesson.status, "draft", input, nextVersion),
    lesson: nextLesson,
    version: nextVersion,
  };
}

/** Validate an imported lifecycle record before displaying or persisting it. */
export function validateLessonLifecycle(value: unknown): value is LessonLifecycleRecord {
  try {
    assertRecord(value as LessonLifecycleRecord);
    return true;
  } catch {
    return false;
  }
}

/**
 * Upgrade legacy device-local records created before the review-flag invariant.
 * The immutable event log is preserved; only the derived pending-review flag
 * is normalized when the recorded create/approval event proves the real state.
 */
export function normalizeLessonLifecycle(value: unknown): LessonLifecycleRecord | null {
  try {
    assertRecord(value as LessonLifecycleRecord);
    const record = value as LessonLifecycleRecord;
    const required = record.lesson.status === "approved" || record.lesson.status === "published"
      ? false
      : true;
    if (record.lesson.review.required === required) return record;
    return {
      ...record,
      lesson: {
        ...record.lesson,
        review: { ...record.lesson.review, required },
      },
    };
  } catch {
    return null;
  }
}
