"use client";
import { useEffect,useState } from "react";
import type { NotesPreferences,NotesPreferenceKey,NotesPreferenceValue } from "@/lib/notes/types";
import { DEFAULT_NOTES_PREFERENCES,NOTES_STORAGE_KEY,normalizeNotesPreferences } from "@/lib/notes/storage";
export function useNotesPreferences(){
 const [preferences,setPreferences]=useState<NotesPreferences>(DEFAULT_NOTES_PREFERENCES);
 const [ready,setReady]=useState(false);
 useEffect(()=>{try{const raw=window.localStorage.getItem(NOTES_STORAGE_KEY);if(raw)setPreferences(normalizeNotesPreferences(JSON.parse(raw)));}catch{/* Keep safe defaults when storage is blocked or malformed. */}finally{setReady(true);}},[]);
 useEffect(()=>{if(!ready)return;try{window.localStorage.setItem(NOTES_STORAGE_KEY,JSON.stringify(preferences));}catch{/* UI remains usable without persistence. */}},[preferences,ready]);
 function updatePreference<K extends NotesPreferenceKey>(key:K,value:NotesPreferenceValue<K>){setPreferences(current=>({...current,[key]:value}));}
 return {preferences,updatePreference,ready};
}