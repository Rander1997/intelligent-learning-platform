import Link from "next/link";
import type { CSSProperties } from "react";
import type { NotebookSubject, NotesView } from "@/lib/notes/types";
import { SubjectIcon } from "./SubjectIcon";
import styles from "@/app/notes/notes.module.css";

type Props = { subject: NotebookSubject; index: number; view: NotesView };
type CardStyle = CSSProperties & { [key: `--${string}`]: string | number };

export function NotebookCard({ subject, index, view }: Props) {
  const style: CardStyle = {
    "--subject": subject.color,
    "--subject-soft": subject.softColor,
    "--card-index": index,
    color: "inherit",
    textDecoration: "none",
  };
  return (
    <Link href={"/notes/" + subject.id} className={view === "grid" ? styles.notebookCard : styles.notebookRow} style={style}>
      <span className={styles.cardCover} aria-hidden="true" />
      <span className={styles.cardMark} aria-hidden="true"><SubjectIcon name={subject.icon} /></span>
      <div className={styles.cardContent}>
        <h3>{subject.name}</h3>
        <p>{subject.description}</p>
      </div>
    </Link>
  );
}
