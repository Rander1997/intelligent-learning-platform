export type NotesView = "grid" | "list";
export type NotesFontFamily = "modern" | "book" | "clear";
export type NotesPreferences = { view: NotesView; fontFamily: NotesFontFamily; fontSize: number };
export type NotesPreferenceKey = keyof NotesPreferences;
export type NotesPreferenceValue<K extends NotesPreferenceKey> = NotesPreferences[K];
export type SubjectIconName = "math" | "physics" | "chemistry" | "biology" | "arabic" | "english" | "history" | "geography";
export type NotebookSubject = { id: string; name: string; description: string; color: string; softColor: string; icon: SubjectIconName };