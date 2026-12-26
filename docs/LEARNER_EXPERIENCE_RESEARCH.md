# Learner Experience Research and Product Guardrails

Last reviewed: 26 December 2026

This document converts recurring public user feedback about learning platforms and retrieval-practice tools into product requirements for Rander. Review-site summaries and individual comments are directional evidence, not representative surveys of every user.

## Observed friction in existing products

### Learning management systems

- Canvas reviews describe useful centralization of courses, assignments and due dates, alongside recurring complaints about redundant or excessive notifications, inconsistent course organization, and difficulty finding older materials.
- Google Classroom review summaries praise ease of use and centralized coursework, while noting notification timing and older-content discovery as pain points.
- Moodle reviews and student research report navigation complexity, too many clicks, dated or inconsistent mobile experiences, and content-design quality affecting usability.

### Flashcard and spaced-repetition tools

- Anki reviews and usability complaint collections repeatedly mention a steep learning curve, unclear controls and terminology, clunky card editing, difficult setup, and review backlogs after missed days.
- A 2026 cross-sectional study of medical students in Jordan reported technical issues among respondents, and identified card creation, review volume and large-deck management as practical challenges.
- User discussions comparing flashcard tools also raise concerns about feature restrictions, unreliable offline access, repetitive review behavior and the cost of premium/mobile access.

## Rander product requirements derived from this evidence

1. **Predictable information architecture:** official curriculum content must always follow a consistent hierarchy: subject → curriculum → textbook → unit → lesson → learning objective → activity. Teachers/owners control official curriculum structure.
2. **One canonical location:** a lesson, its practice, evidence, feedback and review schedule should be reachable from the lesson context. Avoid scattering the same content across announcements, files and unrelated tabs.
3. **Search that understands context:** search should include lesson title, skill, subject, curriculum, edition and status, while respecting the student's permissions.
4. **Notification restraint:** alerts should be actionable, deduplicated, grouped and configurable. A routine content edit should not create repeated noisy alerts.
5. **Low-friction practice creation:** educators should be able to create or review exercises from structured lesson content, with source traceability and explicit human approval for official material.
6. **Explainable mastery:** the learner should see why a skill is marked provisional, mastered or needing review. Assisted answers and uncertain AI grading must not silently become independent mastery evidence.
7. **Backlog recovery:** review scheduling should offer a realistic catch-up path after missed days, avoid shame-inducing counters, and prioritize weak or overdue skills without creating an unmanageable queue.
8. **Mobile-first completion:** key tasks (open lesson, resume practice, submit answer, see feedback, download a personal backup) must remain reachable with minimal steps on small screens.
9. **Offline resilience and data safety:** clearly distinguish device-local records from account-synced records; preserve recoverable history and never imply that local exports are cloud backups.
10. **Accessible controls and language:** use consistent labels, visible keyboard focus, screen-reader names, right-to-left layout where appropriate, and a single coherent icon system.

## Current implementation slice

The current progress work addresses data correctness before adding more scheduling sophistication:

- Progress records are isolated by learner, subject, curriculum and textbook edition.
- Missing curriculum or edition metadata is treated as its own scope, not as a wildcard.
- Assisted attempts and answers awaiting verification do not count as independent mastery.
- The learner can search by skill, subject, curriculum, edition and status.
- Regression tests cover cross-subject, cross-edition, unversioned and cross-learner collisions.

## Known gaps; do not claim these are solved

- The current review interval policy is a transparent baseline, not a validated adaptive learning model.
- The local learning-attempt store is not cloud synchronization and does not establish cross-device continuity.
- The research above does not establish that every reported problem occurs for all users or institutions.
- Automated test execution, typecheck, lint and production build must be run in a permitted development environment before calling this implementation verified.

## Sources reviewed

- Canvas user reviews (Capterra): https://www.capterra.com/p/127214/CANVAS/reviews/
- Google Classroom user reviews (G2): https://www.g2.com/products/google-classroom/reviews
- Moodle user reviews (Capterra): https://www.capterra.com/p/80691/Moodle/reviews/
- Student perceptions of Moodle design and use (2025): https://www.sciencedirect.com/science/article/pii/S2451958825001009
- Anki pros and cons (G2): https://www.g2.com/products/anki/reviews?qs=pros-and-cons
- Anki usability complaint collection: https://hackerfriction.org/products/anki.html
- Anki use and challenges among medical students in Jordan (2026): https://link.springer.com/article/10.1186/s12909-026-09040-x
