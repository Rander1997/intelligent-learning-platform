# Notebook template library and continuous pages

## Template library

The workspace sidebar's **New notebook** action opens a template library grouped into:

- Basic: lined, grid, dotted, blank.
- Study: Arabic, English four-line, math, graph paper, science.
- Planning: Cornell, weekly planner, class timetable, to-do list.
- Creative: sketchbook, music staff, Arabic calligraphy.

Each template has a CSS paper preview and a page background style. Legacy identifiers (ruled, english, lesson) are normalized to the matching new visual templates; existing notebook records are not rewritten just to rename their template.

New notebooks created from this library or the existing template query flow start with 100 pages. Existing notebooks are expanded to at least 100 pages without changing their saved content; existing page counts and the highest page number found in saved content are never truncated. New page creation and duplication are guarded at 10000 pages as a practical local UI limit.

## Continuous scrolling and virtualization

`VirtualizedNotebookPages` keeps a five-page window around the current scroll position (two pages before and after). Only the current page mounts the interactive editor surface; adjacent page shells render static previews of their saved ink and annotations. Spacer elements preserve the full scroll height without creating a DOM node for every page.

The page-thumbnail navigator is independently bounded to 41 nearby pages (or a 41-item window within the saved bookmark list), so opening it does not mount thousands of thumbnails. Page offsets use the measured outer page height, including paper padding, plus the page gap. The viewport is vertical-scroll only and the drawing surface ignores touch pointers while accepting pen pointers. The existing shared `InkBar` remains the only editing toolbar.

## Local-first page persistence

- Notebook metadata (notebooks, folders, page count, bookmarks, and progress) remains in the existing local learner workspace. Existing notebook IDs are preserved.
- Drawings and annotations are stored in IndexedDB as one record per non-empty notebook page.
- Untouched empty pages do not create content records; the 100-page starting count is metadata only.
- Autosave compares each existing page payload and only writes changed page records, avoiding full-book rewrites after every stroke.
- Existing localStorage drawing and annotation maps are migrated to IndexedDB before the metadata snapshot is reduced to empty page maps. When a legacy snapshot and an IndexedDB record conflict, their timestamps are compared so a newer local fallback is not silently discarded.
- If IndexedDB is unavailable or a write fails, the existing localStorage persistence path remains as a fallback. If IndexedDB reports a quota error and the fallback succeeds, the save status explicitly recommends exporting a backup and freeing device storage.
- Storage usage is estimated after IndexedDB writes. Near-quota usage is surfaced in the workspace save status. The app requests persistent browser storage when the workspace starts and when a notebook is created; browser support and approval vary by device.
- IndexedDB is durable across ordinary app closes and reloads, but browser storage can still be cleared by the user or reclaimed by a browser when persistence is not granted.

## Future cloud-sync foundation (inactive)

- IndexedDB schema version 2 adds per-page revisions, a stable local device ID, base revisions, and a compact sync outbox.
- Page edits become `upsert` mutations; deleting a page creates a metadata-only `delete` tombstone. Untouched empty pages still have no content record.
- Repeated unsent edits are compacted by page identity. The outbox stores mutation metadata only; page payloads are read atomically from IndexedDB when a future sync worker requests a batch, avoiding a second persistent copy of large drawings.
- Acknowledgements remove only the exact revision that was sent. A newer edit made during a future upload remains queued.
- Tombstone metadata is retained after a deletion acknowledgement, without retaining page content, so recreating the same page identity does not reset its revision or resurrect stale cloud content.
- A provider-neutral sync contract defines push, pull, acknowledgement, and remote-apply boundaries. No cloud provider, account connection, credentials, or network sync is configured or active. Nothing is transmitted off-device by this foundation.

## Automated coverage added

`apps/web/tests/notebook-template-library.test.mjs` contains 22 tests covering:

- all 16 template IDs and the four group counts;
- legacy template aliases and existing-workspace schema validation;
- migration of legacy page data and protection against older snapshots overwriting newer content;
- non-empty page persistence, empty-page handling, and differential autosaves;
- all 16 templates retaining drawings and annotations on pages 1 and 100 after a fresh IndexedDB read;
- virtual page windows, continuous scroll offsets, and bounded thumbnail navigation;
- Apple Pencil (`pen`) input acceptance while touch input remains available for finger scrolling;
- sync outbox compaction, revision-aware acknowledgements, page deletion tombstones, and revision continuity after page recreation;
- non-destructive upgrade of existing v1 IndexedDB records;
- preservation of existing page counts above the former 500-page limit.

## Required verification still outstanding

A complete local checkout is required to run:

```bash
npm test
npm run typecheck
npm run build
```

Then, on an iPad-class browser, open each of the 16 templates and verify:

1. The notebook opens with pages 1 through 100.
2. Writing on page 1 and page 100 works with Apple Pencil.
3. Finger drag scrolls vertically without creating ink.
4. Eraser and undo work on both pages.
5. Close and reload the app, then verify both page drawings remain.
6. Add page 101 and verify scrolling and persistence continue.
7. Existing notebooks still open with their original content.

These browser checks and the full build/test commands must be run in a complete local checkout before this branch is considered ready to merge.
