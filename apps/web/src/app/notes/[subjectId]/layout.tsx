import type { ReactNode } from "react";
import { NOTEBOOK_SUBJECTS } from "@/lib/notes/subjects";

export function generateStaticParams() {
  return NOTEBOOK_SUBJECTS.map(({ id }) => ({ subjectId: id }));
}

export default function NotebookSubjectLayout({ children }: { children: ReactNode }) {
  return children;
}
