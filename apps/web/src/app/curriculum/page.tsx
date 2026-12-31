"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Icon } from "../../components/icon";
import { curriculumCatalog, getLinkedBook, toPublishedCurriculumCatalog } from "@/lib/curriculum";
import { inspectCurriculumRegistry, loadCurriculumRegistry, type CurriculumRegistry } from "@/lib/curriculum-registry";
import "./catalog.css";

const steps = [
  ["01", "Curriculum", "Country and education system"],
  ["02", "Grade", "Stage and grade"],
  ["03", "Subject", "Choose a subject"],
  ["04", "Book", "Student or activity book"],
  ["05", "Book structure", "Part, unit, chapter or topic"],
  ["06", "Lesson", "Learning topic"],
];

export default function CurriculumPage() {
  const [catalog, setCatalog] = useState(curriculumCatalog);
  const [managedRegistryLoaded, setManagedRegistryLoaded] = useState(false);
  const [systemId, setSystemId] = useState(curriculumCatalog[0]?.id ?? "");
  const system = catalog.find((item) => item.id === systemId) ?? catalog[0];
  const [gradeId, setGradeId] = useState("");
  const allSubjectOptions = (system?.grades ?? []).flatMap((gradeItem) => gradeItem.subjects.map((subjectItem) => ({ ...subjectItem, gradeId: gradeItem.id, gradeTitle: gradeItem.title })));
  const subjectOptions = gradeId ? allSubjectOptions.filter((item) => item.gradeId === gradeId) : allSubjectOptions;
  const [subjectId, setSubjectId] = useState(allSubjectOptions[0]?.id ?? "");
  const selectedSubjectOption = subjectOptions.find((item) => item.id === subjectId) ?? subjectOptions[0];
  const grade = system?.grades.find((item) => item.id === (gradeId || selectedSubjectOption?.gradeId)) ?? system?.grades[0];
  const subject = grade?.subjects.find((item) => item.id === subjectId) ?? grade?.subjects[0];
  const [bookId, setBookId] = useState(subject?.books[0]?.id ?? "");
  const book = subject?.books.find((item) => item.id === bookId) ?? subject?.books[0];
  const [unitId, setUnitId] = useState(book?.units[0]?.id ?? "");
  const unit = book?.units.find((item) => item.id === unitId) ?? book?.units[0];
  const [lessonId, setLessonId] = useState(unit?.lessons[0]?.id ?? "");
  useEffect(() => {
    const applyCatalog = (publishedCatalog: typeof curriculumCatalog) => {
      if (!publishedCatalog.length) return;
      const firstSubject = publishedCatalog[0]?.grades.flatMap((item) => item.subjects)[0];
      const firstBook = firstSubject?.books[0];
      const firstUnit = firstBook?.units[0];
      setCatalog(publishedCatalog);
      setManagedRegistryLoaded(true);
      setSystemId(publishedCatalog[0]?.id ?? "");
      setGradeId("");
      setSubjectId(firstSubject?.id ?? "");
      setBookId(firstBook?.id ?? "");
      setUnitId(firstUnit?.id ?? "");
      setLessonId(firstUnit?.lessons[0]?.id ?? "");
    };
    const localRegistry = loadCurriculumRegistry();
    const localCatalog = localRegistry.systems.length ? toPublishedCurriculumCatalog(localRegistry) : [];
    const basePath = window.location.pathname.startsWith("/intelligent-learning-platform/")
      ? "/intelligent-learning-platform" : "";
    void (async () => {
      try {
        const response = await fetch(basePath + "/curricula/registry.json", { cache: "no-store" });
        if (response.ok) {
          const value: unknown = await response.json();
          const issues = inspectCurriculumRegistry(value);
          if (!issues.some((item) => item.severity === "error")) {
            const publishedCatalog = toPublishedCurriculumCatalog(value as CurriculumRegistry);
            if (publishedCatalog.length) {
              applyCatalog(publishedCatalog);
              return;
            }
          }
        }
      } catch {
        // A missing static registry is expected until the owner publishes the first curriculum.
      }
      applyCatalog(localCatalog);
    })();
  }, []);
  const lesson = unit?.lessons.find((item) => item.id === lessonId) ?? unit?.lessons[0];
  const linkedBook = useMemo(() => book ? getLinkedBook(book, grade?.subjects ?? []) : undefined, [book, grade]);

  const chooseSystem = (id: string) => {
    const next = catalog.find((item) => item.id === id);
    setSystemId(id);
    setGradeId("");
    const firstSubject = next?.grades.flatMap((item) => item.subjects)[0];
    setSubjectId(firstSubject?.id ?? "");
    setBookId(firstSubject?.books[0]?.id ?? "");
    setUnitId(firstSubject?.books[0]?.units[0]?.id ?? "");
    setLessonId(firstSubject?.books[0]?.units[0]?.lessons[0]?.id ?? "");
  };
  const chooseGrade = (id: string) => {
    setGradeId(id);
    if (!id) {
      const current = allSubjectOptions.find((item) => item.id === subjectId) ?? allSubjectOptions[0];
      setSubjectId(current?.id ?? "");
      setBookId(current?.books[0]?.id ?? "");
      setUnitId(current?.books[0]?.units[0]?.id ?? "");
      setLessonId(current?.books[0]?.units[0]?.lessons[0]?.id ?? "");
      return;
    }
    const next = system?.grades.find((item) => item.id === id);
    setSubjectId(next?.subjects[0]?.id ?? "");
    setBookId(next?.subjects[0]?.books[0]?.id ?? "");
    setUnitId(next?.subjects[0]?.books[0]?.units[0]?.id ?? "");
    setLessonId(next?.subjects[0]?.books[0]?.units[0]?.lessons[0]?.id ?? "");
  };
  const chooseSubject = (id: string) => {
    const next = allSubjectOptions.find((item) => item.id === id);
    setSubjectId(id);
    setBookId(next?.books[0]?.id ?? "");
    setUnitId(next?.books[0]?.units[0]?.id ?? "");
    setLessonId(next?.books[0]?.units[0]?.lessons[0]?.id ?? "");
  };
  const chooseBook = (id: string) => {
    const next = subject?.books.find((item) => item.id === id);
    setBookId(id);
    setUnitId(next?.units[0]?.id ?? "");
    setLessonId(next?.units[0]?.lessons[0]?.id ?? "");
  };
  const chooseUnit = (id: string) => {
    const next = book?.units.find((item) => item.id === id);
    setUnitId(id);
    setLessonId(next?.lessons[0]?.id ?? "");
  };
  const structureLabels: Record<string, string> = { part: "Part", unit: "Unit", chapter: "Chapter", topic: "Topic", section: "Section" };
  const structureLabel = unit?.kind ? structureLabels[unit.kind] ?? "Section" : "Unit or chapter";
  const structurePath = unit?.path?.length ? unit.path : unit?.title ? [unit.title] : [];
  const path = [system?.title, grade?.title, subject?.title, book?.title, ...structurePath, lesson?.title].filter(Boolean);
  const stepComplete = [Boolean(system), Boolean(gradeId), Boolean(subject), Boolean(book), Boolean(unit), Boolean(lesson)];
  const selectedCount = stepComplete.filter(Boolean).length;

  return (
    <main className="catalog-page" dir="ltr">
      <header className="catalog-header">
        <Link className="catalog-brand" href="/dashboard"><span className="catalog-brand-mark"><Icon name="brand" size={23} /></span><span>Rander<small>Learning workspace</small></span></Link>
        <nav className="catalog-header-links" aria-label="Main navigation">
           
          <Link className="catalog-header-link" href="/gallery"><Icon name="book" size={15} /> Books</Link>
          <Link className="catalog-header-link" href="/notebooks"><Icon name="pen" size={15} /> Workspace</Link>
          <Link className="catalog-back" href="/dashboard"><Icon name="arrow-left" size={14} /> Home</Link>
        </nav>
      </header>
      <div className="catalog-content">
        <section className="catalog-intro">
          <span className="catalog-eyebrow"><Icon name="library" size={14} /> Curriculum library</span>
          <h1>Where would you like to begin?</h1>
          <p>Explore the available curriculum, then choose a subject, book and lesson to study.</p>
        </section>
        {system ? <div className="catalog-layout">
          <section className="catalog-picker" aria-labelledby="picker-title">
            <div className="catalog-picker-heading">
              <div><span className="catalog-overline">CONTENT SELECTION</span><h2 id="picker-title">Choose a lesson</h2><p>Change any selection to update the available options.</p></div>
              <span className="catalog-progress-count">{selectedCount} <small>/ 6</small></span>
            </div>
            <div className="catalog-progress-track" aria-hidden="true"><span style={{ width: String((selectedCount / 6) * 100) + "%" }} /></div>
            <div className="catalog-step-list" aria-label="Lesson selection steps">
              {steps.map((step, index) => <div className="catalog-step-item" key={step[0]}><span className={stepComplete[index] ? "catalog-step-number complete" : "catalog-step-number"}>{stepComplete[index] ? <Icon name="check" size={13} /> : step[0]}</span><span><strong>{step[1]}</strong><small>{step[2]}</small></span></div>)}
            </div>
            <div className="catalog-fields">
              <label><span><b>1</b> Country and curriculum</span><div className="catalog-input-wrap"><Icon name="globe" size={16} /><select value={system?.id ?? ""} onChange={(event) => chooseSystem(event.target.value)} disabled={!catalog.length} aria-label="Country and curriculum">{catalog.map((item) => <option key={item.id} value={item.id}>{item.countryName} — {item.title}</option>)}</select><Icon name="chevron-down" size={15} /></div></label>
              <label><span><b>2</b> Grade</span><div className="catalog-input-wrap"><Icon name="graduation-cap" size={16} /><select value={gradeId} onChange={(event) => chooseGrade(event.target.value)}><option value="">All grades (optional)</option>{system?.grades.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select><Icon name="chevron-down" size={15} /></div></label>
              <label><span><b>3</b> Subject</span><div className="catalog-input-wrap"><Icon name="book-open" size={16} /><select value={subjectId} onChange={(event) => chooseSubject(event.target.value)}>{subjectOptions.map((item) => <option key={`${item.gradeId}:${item.id}`} value={item.id}>{item.title}{!gradeId ? ` · ${item.gradeTitle}` : ""}</option>)}</select><Icon name="chevron-down" size={15} /></div></label>
              <label><span><b>4</b> Book</span><div className="catalog-input-wrap"><Icon name="book" size={16} /><select value={bookId} onChange={(event) => chooseBook(event.target.value)}>{subject?.books.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select><Icon name="chevron-down" size={15} /></div></label>
              <label><span><b>5</b> {structureLabel}</span><div className="catalog-input-wrap"><Icon name="layers" size={16} /><select value={unitId} onChange={(event) => chooseUnit(event.target.value)}>{book?.units.map((item) => <option key={item.id} value={item.id}>{item.path?.join(" › ") ?? item.title}</option>)}</select><Icon name="chevron-down" size={15} /></div></label>
              <label><span><b>6</b> Lesson</span><div className="catalog-input-wrap"><Icon name="file-text" size={16} /><select value={lessonId} onChange={(event) => setLessonId(event.target.value)}>{unit?.lessons.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select><Icon name="chevron-down" size={15} /></div></label>
            </div>
            {!managedRegistryLoaded && <div className="catalog-demo-note"><Icon name="info" size={15} /><span>This is sample content, not a complete official curriculum catalogue.</span></div>}
          </section>
          <aside className="catalog-summary">
            <div className="catalog-summary-top"><span className="catalog-summary-icon"><Icon name="bookmark" size={20} /></span><span className="catalog-summary-label">YOUR SELECTION</span></div>
            <h2>{lesson?.title ?? "No lesson selected"}</h2>
            <p className="catalog-summary-subject">{subject?.title ?? "Subject"} · {grade?.title ?? "Grade"}</p>
            <div className="catalog-breadcrumb">{path.map((part, index) => <span key={part + index}>{index > 0 && <Icon name="chevron-left" size={12} />}{part}</span>)}</div>
            <div className="catalog-summary-divider" />
            <div className="catalog-related-book"><span className="catalog-related-icon"><Icon name="book-open" size={17} /></span><div><small>RELATED BOOK</small><strong>{linkedBook?.title ?? "No linked book"}</strong><p>{linkedBook ? "Its exercises will appear after editorial matching and approval." : "No approved companion book is linked to this title."}</p></div></div>
            {lesson?.contentPath && <Link className="catalog-start-lesson" href={`/curriculum/lesson?path=${encodeURIComponent(lesson.contentPath)}`}><Icon name="book-open" size={16} /> Open generated lesson</Link>}
            <Link className="catalog-start-lesson" href={lesson ? `/notebooks?new=lesson&subject=${encodeURIComponent(subject?.title ?? "Study notes")}&title=${encodeURIComponent(lesson.title)}&grade=${encodeURIComponent(grade?.title ?? "Grade not selected")}` : "/notebooks?new=blank"}><Icon name="plus" size={16} /> Create notebook for this lesson</Link>
            <div className="catalog-summary-foot"><Icon name="shield-check" size={15} /><span>Explanations require review and traceable source references.</span></div>
          </aside>
        </div> : <section className="catalog-picker"><h2>No lessons published yet</h2><p>Curriculum records exist, but they have not yet passed content review, source-rights approval and lesson-page verification.</p></section>}
        <footer className="catalog-footer"><span>Rander — structured learning for every subject and curriculum.</span><span>Sample data does not represent an official textbook edition.</span></footer>
      </div>
    </main>
  );
}
