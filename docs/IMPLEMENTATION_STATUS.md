# Implementation Status

## Completed in this branch

- Created a pnpm workspace.
- Added a Next.js App Router web application using TypeScript.
- Added an Arabic RTL landing/dashboard foundation with responsive styles.
- Added a minimal health endpoint at `/api/health`.
- Added environment-variable template and ignore rules.
- Kept the virtual teacher area explicitly labeled as a visual placeholder; no real avatar animation, speech, or motion engine is implemented yet.

## Not implemented yet

- Database, migrations, authentication, or role-based access.
- PDF upload/storage, malware scanning, OCR, or extraction workers.
- Curriculum registry and textbook edition management.
- AI generation, retrieval, tutoring, or provider integrations.
- Audio generation, synchronization, or animated character runtime.
- Student assessment persistence and progress analytics.
- Production deployment, monitoring, and automated test pipeline.

## Local development

Requirements: Node.js 20.9+ and pnpm 10+.

```bash
pnpm install
pnpm dev
```

Open `http://localhost:3000`.

Useful checks:

```bash
pnpm typecheck
pnpm lint
pnpm build
```

Health check: `GET http://localhost:3000/api/health`.

## Next engineering gate

Before adding AI or PDF processing, approve the storage/database design and textbook rights workflow. Then implement the first vertical slice:

1. Admin-only textbook upload with strict file validation.
2. Private object storage and upload metadata.
3. Background ingestion job and page-level extraction records.
4. OCR fallback and extraction confidence.
5. Reviewable extracted text linked to original page numbers.

Do not expose an upload control that appears functional until the server-side upload, storage, validation, and authorization path exists.
