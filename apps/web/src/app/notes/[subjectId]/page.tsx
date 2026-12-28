import { NOTEBOOK_SUBJECTS } from "@/lib/notes/subjects";
import NotebookSubjectEditor from "./NotebookSubjectEditor";

export const dynamicParams = false;

export function generateStaticParams() {
  return NOTEBOOK_SUBJECTS.map((subject) => ({ subjectId: subject.id }));
}

export default function NotebookSubjectPage() {
  return <NotebookSubjectEditor />;
}
