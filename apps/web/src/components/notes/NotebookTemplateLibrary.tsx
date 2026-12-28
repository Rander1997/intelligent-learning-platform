"use client";

import { useEffect } from "react";
import { NOTEBOOK_TEMPLATE_GROUPS, type NotebookTemplateId } from "@/lib/notebook-templates";
import styles from "./notebook-template-library.module.css";

type Props = { onSelect: (template: NotebookTemplateId) => void; onClose: () => void };

export default function NotebookTemplateLibrary({ onSelect, onClose }: Props) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <div className={styles.backdrop} role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section className={styles.dialog} role="dialog" aria-modal="true" aria-labelledby="template-library-title" dir="ltr">
        <header className={styles.header}>
          <div>
            <span className={styles.eyebrow}>NOTEBOOK LIBRARY</span>
            <h2 id="template-library-title">Choose a notebook template</h2>
            <p>Every notebook starts with 100 continuous pages. You can add more at any time.</p>
          </div>
          <button className={styles.close} type="button" onClick={onClose} aria-label="Close template library">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
          </button>
        </header>
        <div className={styles.groups}>
          {NOTEBOOK_TEMPLATE_GROUPS.map((group) => (
            <section className={styles.group} key={group.id} aria-labelledby={"template-group-" + group.id}>
              <div className={styles.groupHeading}>
                <h3 id={"template-group-" + group.id}>{group.title}</h3>
                <p>{group.description}</p>
              </div>
              <div className={styles.grid}>
                {group.templates.map((template) => (
                  <button className={styles.card} type="button" key={template.id} onClick={() => onSelect(template.id)}>
                    <span className={styles.previewFrame}>
                      <span className={styles.preview + " " + (styles["preview-" + template.id] ?? "")} aria-hidden="true">
                        {template.id === "cornell" && <><i className={styles.cornellCue} /><i className={styles.cornellSummary} /></>}
                        {template.id === "weekly-planner" && <i className={styles.weekColumns} />}
                        {template.id === "class-timetable" && <i className={styles.timetableGrid} />}
                        {template.id === "to-do-list" && <i className={styles.todoChecks} />}
                        {template.id === "sketchbook" && <i className={styles.sketchFrame} />}
                      </span>
                    </span>
                    <span className={styles.cardCopy}>
                      <strong>{template.name}</strong>
                      <small>{template.description}</small>
                    </span>
                    <span className={styles.arrow} aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M7 17 17 7M8 7h9v9" /></svg></span>
                  </button>
                ))}
              </div>
            </section>
          ))}
        </div>
        <footer className={styles.footer}>
          <span>16 templates</span>
          <span>Saved locally on this device</span>
        </footer>
      </section>
    </div>
  );
}
