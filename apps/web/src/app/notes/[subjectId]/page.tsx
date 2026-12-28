import { NOTEBOOK_SUBJECTS } from "@/lib/notes/subjects";
import Notebook2030 from "./Notebook2030";

export const dynamicParams = false;

export function generateStaticParams() {
  return NOTEBOOK_SUBJECTS.map((subject) => ({ subjectId: subject.id }));
}

export default function NotebookSubjectPage() {
  return <Notebook2030 />;
}
