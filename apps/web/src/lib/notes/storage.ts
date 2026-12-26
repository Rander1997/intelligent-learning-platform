import type { NotesFontFamily, NotesPreferences, NotesView } from "./types";
export const NOTES_STORAGE_KEY = "rander.notes.preferences.v1";
export const DEFAULT_NOTES_PREFERENCES: NotesPreferences = { view:"grid",fontFamily:"modern",fontSize:16 };
export function normalizeNotesPreferences(value: unknown): NotesPreferences {
 if (!value || typeof value !== "object") return DEFAULT_NOTES_PREFERENCES;
 const v=value as Record<string,unknown>;
 const view:NotesView=v.view==="list"?"list":"grid";
 const fontFamily:NotesFontFamily=v.fontFamily==="book"||v.fontFamily==="clear"?v.fontFamily:"modern";
 const size=typeof v.fontSize==="number"&&Number.isFinite(v.fontSize)?Math.round(v.fontSize):16;
 return {view,fontFamily,fontSize:Math.min(22,Math.max(14,size))};
}