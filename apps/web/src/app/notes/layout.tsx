import type { Metadata } from "next";
export const metadata: Metadata = {
  title: "دفاتري",
  description: "مساحة الدفاتر الدراسية في راندَر. نظّم دفاترك حسب المادة.",
};
export default function NotesLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}