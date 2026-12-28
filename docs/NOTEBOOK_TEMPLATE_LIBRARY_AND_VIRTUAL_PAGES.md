# Notebook template library and continuous pages

## Template library

The workspace sidebar's **New notebook** action opens a template library grouped into:

- Basic: lined, grid, dotted, blank.
- Study: Arabic, English four-line, math, graph paper, science.
- Planning: Cornell, weekly planner, class timetable, to-do list.
- Creative: sketchbook, music staff, Arabic calligraphy.

Each template has a CSS paper preview and a page background style. Legacy identifiers (ruled, english, lesson) are normalized to the matching new visual templates; existing notebook records are not rewritten just to rename their template.

New notebooks created from this library or the existing template query flow start with 100 pages. Existing notebooks are expanded to at least 100 pages without changing their saved content; existing page counts and the highest page number found in saved content are never truncated. New page creation is guarded at 10000 pages as a practical local UI limit.

## Continuous scrolling and virtualization

`VirtualizedNotebookPages` keeps a five-page window around the current scroll position (two pages before and after). Only the current page mounts the interactive editor surface; adjacent page shells render static previews of their saved ink and annotations. Spacer elements preserve the full scroll height without creating a DOM node for every page. The page-thumbnail navigator is independently bounded to 41 nearby pages (or the saved bookmark list), so opening it does not mount thousands of thumbnails.

Page offsets use the measured outer page height, including paper padding, plus the page gap. The viewport is vertical-scroll only and the drawing surface ignores touch pointers while accepting pen pointers. The existing shared `InkBar` remains the only editing toolbar.

## Page persistence

- Notebook metadata remains in the existing local learner workspace.
- Drawings and annotations are stored in IndexedDB as one record per non-empty notebook page.
- Empty pages have no page-content record; the 100-page count is metadata only.
- Autosave compares each existing page payload and only writes changed page records, avoiding full-book rewrites after every stroke.\n- IndexedDB v2 adds per-page revisions and a compact sync outbox. Page edits become upsert mutations; emptied pages become delete tombstones. Repeated unsent edits are compacted by page identity.\n- Each queued mutation carries a local device ID and base revision. Acknowledgements remove only the exact revision that was sent, so a newer edit made during a future upload remains queued.
- A small tombstone record is retained after page deletion (without page content), so deleting and later recreating the same page identity cannot reset its revision or resurrect stale cloud content.\n- A provider-neutral sync contract is defined, but no transport, account connection, or network sync is active.
- Existing localStorage drawing and annotation maps are migrated to IndexedDB before the metadata snapshot is reduced to empty page maps. When a legacy snapshot and an IndexedDB record conflict, their timestamps are compared so a newer local fallback is not silently discarded.
- If IndexedDB is unavailable or a write fails, the existing localStorage persistence path is used as a fallback.
- Storage usage is estimated after IndexedDB writes. Near-quota usage is surfaced in the workspace save status.\n- The app requests persistent browser storage when the workspace starts and when a notebook is created. Browsers may deny this request; when denied, the UI warns that backups should be exported regularly.
- The app requests persistent browser storage when a new notebook is created. Browsers may deny this request; when denied, the UI warns that backups should be exported regularly.

IndexedDB is durable across ordinary app closes and reloads, but browser storage can still be cleared by the user or reclaimed by a browser when persistence is not granted.

## Automated coverage added

`apps/web/tests/notebook-template-library.test.mjs` covers:

- all 16 template IDs and the four group counts;
- legacy template aliases;
- 100-page template metadata validation;
- legacy page migration and preservation of already-migrated records;
- non-empty page persistence and deletion of empty page records;
- all 16 templates retaining drawings and annotations on pages 1 and 100 after a fresh IndexedDB read;
- differential page autosaves that avoid rewriting unchanged pages;
- bounded virtual page windows and scroll offsets;
- Apple Pencil (`pen`) input acceptance while touch input remains available for finger scrolling.

## Required browser verification still outstanding

Run from `apps/web`:

```bash
npm test
npm run typecheck
npm run build
```

Then, on an iPad-class browser, open each of the 16 templates and verify:

1. the notebook opens with pages 1 through 100;
2. writing on page 1 and page 100 works with Apple Pencil;
3. finger drag scrolls vertically without creating ink;
4. eraser and undo work on both pages;
5. close and reload the app, then verify both page drawings remain;
6. add page 101 and verify scrolling and persistence continue;
7. existing notebooks still open with their original content.

These browser checks and the full build/test commands must be run in a complete local checkout before this branch is considered ready to merge.
