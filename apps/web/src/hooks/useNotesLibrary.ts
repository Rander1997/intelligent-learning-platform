"use client";
import { useEffect,useState } from "react";
import { NOTEBOOKS_STORAGE_KEY,NOTEBOOK_SUBJECTS,normalizeNotebookSubjects } from "@/lib/notes/subjects";
import type { NotebookSubject } from "@/lib/notes/types";

export function useNotesLibrary(){
 const [subjects,setSubjects]=useState<NotebookSubject[]>(()=>NOTEBOOK_SUBJECTS.map(item=>({...item})));
 const [ready,setReady]=useState(false);
 useEffect(()=>{
  try{const raw=window.localStorage.getItem(NOTEBOOKS_STORAGE_KEY);if(raw)setSubjects(normalizeNotebookSubjects(JSON.parse(raw)));}
  catch{/* A damaged local catalogue falls back to the built-in subject list. */}
  finally{setReady(true);}
 },[]);
 useEffect(()=>{
  if(!ready)return;
  try{window.localStorage.setItem(NOTEBOOKS_STORAGE_KEY,JSON.stringify(subjects));}
  catch{/* The catalogue remains available for this session if storage is unavailable. */}
 },[subjects,ready]);
 return {subjects,ready};
}