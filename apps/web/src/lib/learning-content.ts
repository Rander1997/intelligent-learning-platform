import type { LessonPresentation } from "./lesson-presentation-engine";

/**
 * Subject-neutral learning content model.
 *
 * A lesson is a sequence of typed blocks with source citations. Subject-specific
 * engines may add capabilities, but the core lesson format stays open-ended.
 */
export type LearningCapability =
  | "explanation"
  | "worked-examples"
  | "practice"
  | "language-skills"
  | "vocabulary"
  | "grammar"
  | "formulas"
  | "calculations"
  | "experiments"
  | "lab-safety"
  | "diagrams"
  | "models"
  | "classification"
  | "timelines"
  | "maps"
  | "source-analysis"
  | "data-interpretation"
  | "writing"
  | "reading"
  | "listening"
  | "speaking"
  | "research"
  | "custom";

export type LearningCitation = {
  sourceId: string;
  sourceTitle: string;
  pageNumber?: number;
  section?: string;
  extractionMethod?: "native" | "ocr" | "manual" | "teacher-authored";
  bookRole?: "student" | "activity" | "workbook" | "reference";
  edition?: string;
  ocrConfidence?: number;
  /** Exact teacher-reviewed OCR page/session and the regions supporting this citation. */
  ocrReview?: {
    sessionId: string;
    sourcePageRef: string;
    revision: number;
    regionIds: string[];
  };
};

export type LearningBlock =
  | { id: string; type: "explanation"; title?: string; body: string; citations: LearningCitation[] }
  | { id: string; type: "vocabulary"; term: string; meaning?: string; pronunciation?: string; examples?: string[]; citations: LearningCitation[] }
  | { id: string; type: "formula"; expression: string; variables?: Array<{ symbol: string; meaning: string; unit?: string }>; conditions?: string[]; citations: LearningCitation[] }
  | { id: string; type: "worked-example"; prompt: string; steps: string[]; answer?: string; citations: LearningCitation[] }
  | { id: string; type: "experiment"; objective?: string; materials?: string[]; procedure: string[]; safety?: string[]; observations?: string[]; citations: LearningCitation[] }
  | { id: string; type: "timeline"; events: Array<{ date?: string; title: string; description?: string }>; citations: LearningCitation[] }
  | { id: string; type: "map"; title?: string; description?: string; labels?: string[]; assetRef?: string; citations: LearningCitation[] }
  | { id: string; type: "diagram"; title?: string; description?: string; assetRef?: string; labels?: string[]; citations: LearningCitation[] }
  | { id: string; type: "table"; columns: string[]; rows: string[][]; citations: LearningCitation[] }
  | { id: string; type: "exercise"; prompt: string; responseType?: "text" | "choice" | "numeric" | "drawing" | "oral" | "custom"; choices?: string[]; answerKey?: string; acceptedAnswers?: string[]; numericTolerance?: number; skillIds?: string[]; /** Exact lesson block IDs that substantiate this exercise; never inferred from book citations. */ evidenceBlockIds?: string[]; /** Authored instructional intent; omitted legacy exercises cannot claim long-term mastery mode. */ learningMode?: "retrieval" | "practice" | "transfer"; citations: LearningCitation[] }
  | { id: string; type: "media"; mediaType: "image" | "audio" | "video" | "document"; assetRef: string; caption?: string; citations: LearningCitation[] }
  | { id: string; type: "source-analysis"; sourceText: string; questions: string[]; context?: string; citations: LearningCitation[] }
  | { id: string; type: "custom"; renderer: string; payload: Record<string, unknown>; citations: LearningCitation[] };

export type UniversalLesson = {
  schemaVersion: "universal-lesson/1.0";
  id: string;
  status: "draft" | "needs-review" | "approved" | "published";
  curriculum: {
    countryCode?: string;
    curriculumId?: string;
    gradeId?: string;
    subjectId: string;
    subjectTitle: string;
    language: string;
    textbookIds: string[];
  };
  title: string;
  learningObjectives: string[];
  capabilities: LearningCapability[];
  blocks: LearningBlock[];
  /** Optional synchronized visual sequence; validated by lesson-presentation-engine. */
  presentation?: LessonPresentation;
  review: {
    required: boolean;
    reviewedBy?: string;
    reviewedAt?: string;
    notes?: string[];
  };
};

export type SubjectEngineDescriptor = {
  id: string;
  title: string;
  capabilities: LearningCapability[];
  supportedBlockTypes: LearningBlock["type"][];
};

/**
 * Built-in engine descriptors are capability profiles, not a closed subject
 * catalogue. Any curriculum may register a new subjectId and select capabilities.
 */
export const subjectEngineProfiles: SubjectEngineDescriptor[] = [
  {
    id: "language-learning",
    title: "محرك تعلم اللغات",
    capabilities: ["explanation", "language-skills", "vocabulary", "grammar", "reading", "writing", "listening", "speaking", "practice"],
    supportedBlockTypes: ["explanation", "vocabulary", "worked-example", "exercise", "media", "table", "custom"],
  },
  {
    id: "mathematical-reasoning",
    title: "محرك التفكير الرياضي",
    capabilities: ["explanation", "worked-examples", "formulas", "calculations", "diagrams", "practice", "data-interpretation"],
    supportedBlockTypes: ["explanation", "formula", "worked-example", "diagram", "table", "exercise", "custom"],
  },
  {
    id: "experimental-sciences",
    title: "محرك العلوم التجريبية",
    capabilities: ["explanation", "formulas", "calculations", "experiments", "lab-safety", "diagrams", "models", "classification", "data-interpretation", "practice"],
    supportedBlockTypes: ["explanation", "formula", "worked-example", "experiment", "diagram", "table", "media", "exercise", "custom"],
  },
  {
    id: "humanities",
    title: "محرك المواد الإنسانية",
    capabilities: ["explanation", "timelines", "maps", "source-analysis", "writing", "research", "data-interpretation", "practice"],
    supportedBlockTypes: ["explanation", "timeline", "map", "source-analysis", "table", "media", "exercise", "custom"],
  },
  {
    id: "general-learning",
    title: "المحرك التعليمي العام",
    capabilities: ["explanation", "worked-examples", "practice", "diagrams", "research", "custom"],
    supportedBlockTypes: ["explanation", "worked-example", "diagram", "table", "exercise", "media", "custom"],
  },
];

const SUBJECT_SPECIFIC_CAPABILITIES = new Set<LearningCapability>([
  "language-skills", "vocabulary", "grammar", "reading", "writing", "listening", "speaking",
  "formulas", "calculations", "experiments", "lab-safety", "models", "classification",
  "timelines", "maps", "source-analysis",
]);

/**
 * Selects specialist engines by their subject-specific capabilities.
 * Shared capabilities such as explanation/practice must never cause every
 * lesson to be misclassified as the first specialist profile in the list.
 * All matched specialist engines are retained for interdisciplinary lessons.
 */
export function getSubjectEngineProfiles(capabilities: LearningCapability[]): SubjectEngineDescriptor[] {
  const requested = new Set(capabilities);
  const ranked = subjectEngineProfiles
    .filter((profile) => profile.id !== "general-learning")
    .map((profile) => ({
      profile,
      score: profile.capabilities.filter((capability) =>
        SUBJECT_SPECIFIC_CAPABILITIES.has(capability) && requested.has(capability),
      ).length,
    }))
    .filter((entry) => entry.score > 0)
    .sort((left, right) => right.score - left.score);
  if (!ranked.length) return [subjectEngineProfiles[subjectEngineProfiles.length - 1]];
  return ranked.map((entry) => entry.profile);
}

export function getSubjectEngineProfile(capabilities: LearningCapability[]): SubjectEngineDescriptor {
  return getSubjectEngineProfiles(capabilities)[0];
}
