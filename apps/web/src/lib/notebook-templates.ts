export type NotebookTemplateId =
  | "lined" | "grid" | "dotted" | "blank"
  | "arabic" | "english-four-line" | "math" | "graph-paper" | "science"
  | "cornell" | "weekly-planner" | "class-timetable" | "to-do-list"
  | "sketchbook" | "music-staff" | "arabic-calligraphy";

export type NotebookTemplateCategory = "Basic" | "Study" | "Planning" | "Creative";
export type NotebookTemplateDefinition = {
  id: NotebookTemplateId; name: string; category: NotebookTemplateCategory;
  description: string; subject: string; backgroundClass: string;
};

export const NOTEBOOK_TEMPLATE_GROUPS: Array<{
  id: NotebookTemplateCategory; title: string; description: string; templates: NotebookTemplateDefinition[];
}> = [
  { id: "Basic", title: "Basic", description: "Clean paper for everyday notes.", templates: [
    { id: "lined", name: "Lined", category: "Basic", description: "Comfortable ruled writing lines.", subject: "Personal notes", backgroundClass: "template-lined" },
    { id: "grid", name: "Grid", category: "Basic", description: "Even square grid for structured notes.", subject: "Personal notes", backgroundClass: "template-grid" },
    { id: "dotted", name: "Dotted", category: "Basic", description: "Subtle dots for flexible layouts.", subject: "Personal notes", backgroundClass: "template-dotted" },
    { id: "blank", name: "Blank", category: "Basic", description: "An uncluttered white page.", subject: "Personal notes", backgroundClass: "template-blank" },
  ]},
  { id: "Study", title: "Study", description: "Purpose-built layouts for school subjects.", templates: [
    { id: "arabic", name: "Arabic", category: "Study", description: "Wide Arabic writing guides and margin.", subject: "Arabic", backgroundClass: "template-arabic" },
    { id: "english-four-line", name: "English · Four-line", category: "Study", description: "Four-line handwriting practice guides.", subject: "English", backgroundClass: "template-english-four-line" },
    { id: "math", name: "Math", category: "Study", description: "Fine square grid for calculations.", subject: "Mathematics", backgroundClass: "template-math" },
    { id: "graph-paper", name: "Graph paper", category: "Study", description: "Major and minor graph divisions.", subject: "Mathematics", backgroundClass: "template-graph-paper" },
    { id: "science", name: "Science", category: "Study", description: "Ruled notes with a measurement margin.", subject: "Science", backgroundClass: "template-science" },
  ]},
  { id: "Planning", title: "Planning", description: "Organize lessons, tasks and the week.", templates: [
    { id: "cornell", name: "Cornell", category: "Planning", description: "Cue column, notes area and summary.", subject: "Study notes", backgroundClass: "template-cornell" },
    { id: "weekly-planner", name: "Weekly planner", category: "Planning", description: "Seven day columns with planning rows.", subject: "Weekly plan", backgroundClass: "template-weekly-planner" },
    { id: "class-timetable", name: "Class timetable", category: "Planning", description: "A structured timetable grid.", subject: "Class timetable", backgroundClass: "template-class-timetable" },
    { id: "to-do-list", name: "To-do list", category: "Planning", description: "Ruled tasks with checkbox guides.", subject: "Tasks", backgroundClass: "template-to-do-list" },
  ]},
  { id: "Creative", title: "Creative", description: "Open space for drawing, music and lettering.", templates: [
    { id: "sketchbook", name: "Sketchbook", category: "Creative", description: "Open drawing space with a quiet frame.", subject: "Sketchbook", backgroundClass: "template-sketchbook" },
    { id: "music-staff", name: "Music staff", category: "Creative", description: "Five-line music staves with generous spacing.", subject: "Music", backgroundClass: "template-music-staff" },
    { id: "arabic-calligraphy", name: "Arabic calligraphy", category: "Creative", description: "Baseline and proportion guides for lettering.", subject: "Arabic calligraphy", backgroundClass: "template-arabic-calligraphy" },
  ]},
];

export const NOTEBOOK_TEMPLATES = NOTEBOOK_TEMPLATE_GROUPS.flatMap((group) => group.templates);

export function getNotebookTemplate(id: string | null | undefined): NotebookTemplateDefinition | null {
  if (!id) return null;
  if (id === "ruled") id = "lined";
  if (id === "english") id = "english-four-line";
  if (id === "lesson") id = "cornell";
  return NOTEBOOK_TEMPLATES.find((item) => item.id === id) ?? null;
}
