# Assessment source traceability research

**Date:** December 26, 2026  
**Scope:** Lesson-aligned assessment feedback across all school subjects.  
**Purpose:** Translate established LMS design guidance and reported user friction into a small, testable Rander capability. This is directional research, not a representative survey of all users.

## Findings from specialist platforms and guidance

- Canvas course-design guidance emphasizes consistent module structure, clear expectations, visible learning outcomes, and rubrics/assessment criteria. When course structures vary widely, students spend effort learning navigation instead of learning the subject. Sources: [Canvas course consistency guidance](https://canvas.hi.is/en/home/teachers/consistency-across-canvas-course-sites/), [University of Newcastle course-site quality principles](https://www.newcastle.edu.au/current-staff/teaching-and-research/teaching-resources/ldti/ldti-teaching-resources/resources/course-site-quality-principles).
- University of Technology Sydney's Canvas guidance recommends explicitly mapping course outcomes to content and assessments, and making rubrics and expectations visible. Source: [Guiding principles for your Canvas course](https://educationexpress.uts.edu.au/collections/planning-your-canvas-course/resources/guiding-principles-for-your-canvas-course/).
- 1EdTech QTI 3.0 provides an interoperability standard for exchanging assessment items, tests, usage data and results, including accessibility-oriented delivery capabilities. Rander should keep stable identifiers and source metadata so future import/export does not depend on display text. Source: [QTI 3.0 implementation guide](https://www.imsglobal.org/spec/qti/v3p0/impl/).
- A 2026 study of teachers using Canvas reports the efficiency of auto-graded quizzes and question banks, while noting fixed-response formats can underrepresent student reasoning. It describes using error-finding and work-process evidence to surface misconceptions. Source: [Frontiers in Education, 2026](https://www.frontiersin.org/journals/education/articles/10.3389/feduc.2026.1763058/full).

## User-reported friction signals

Public discussions include recurring complaints about inconsistent course layouts, too many navigation steps, hard-to-find textbooks and feedback, and quiz authoring or grading workflows that are slow or confusing. Examples:
- [Canvas course organization and inconsistent navigation discussion, October 2025](https://www.reddit.com/r/canvas/comments/1o60oza).
- [Canvas quiz authoring and grading friction, September 2025](https://www.reddit.com/r/Adjuncts/comments/1nfrts4).
- [Canvas navigation and hidden course materials, June 2025](https://www.reddit.com/r/canvas/comments/1ldg5j4).
- [Moodle configuration and navigation friction, June 2025](https://www.reddit.com/r/moodle/comments/1l220cg).

These posts are anecdotal and self-selected. They identify failure modes worth testing, not prevalence estimates or proof that every institution experiences them.

## Product decisions for Rander

1. Keep the learner's subject → book → unit → lesson path stable and visible.
2. Use stable IDs rather than titles as the binding between a criterion and the exact lesson/source evidence.
3. Require every assessment criterion to resolve to a block in the lesson or a source document cited by that lesson before a result is treated as source-traceable.
4. Reject dangling references instead of silently attaching feedback to a similarly named lesson or another textbook edition.
5. Keep reasoning-step and final-answer criteria separate for worked solutions; fixed-response scores alone are insufficient evidence of reasoning.
6. Preserve teacher review as the escalation path; source-link validation is not a factuality verifier and cannot prove the grader's interpretation is correct.
7. Keep the new check subject-neutral; Mathematics, English, Physics, Chemistry, Biology, History and future subjects share the same stable-reference contract.

## Implemented in this slice

- Added `assessment-source-traceability.ts`.
- Added strict resolution of criterion `sourceRefs` against the current lesson's stable block IDs and citation source IDs.
- Added a fail-closed finalization helper that requires both existing evidence-consistency checks and successful source resolution.
- Added regression tests for valid block references, valid source-document references, missing references, dangling references, and invalid input.

## Boundaries

- This is a pure validation layer. It is not yet wired into a live student submission page or a persistent grading service.
- A valid reference proves only that the ID exists in this lesson; it does not prove the assessment statement is factually correct.
- The repository still lacks production authentication, role enforcement, database persistence, and a complete official textbook ingestion pipeline.
- Tests are committed as source but must not be described as executed unless a permitted test environment reports results.


## Exercise-runtime compatibility refinement

The existing deterministic exercise runtime encodes page-level citations as `sourceId:page:pageNumber`. The traceability resolver now recognizes this exact stable form in addition to block IDs and source document IDs. It does not accept a different page number, and regression tests cover both the matching and mismatching page cases. This closes an identifier-format mismatch between the existing runtime and the new traceability contract; it does not by itself wire the contract into the live submission path.
