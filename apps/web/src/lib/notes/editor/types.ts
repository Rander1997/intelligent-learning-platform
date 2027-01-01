export type PageBackground = "plain" | "dotted" | "lined" | "grid" | "night";
export type TextAlignment = "right" | "center" | "left";
export type NotebookTextPreset = "title" | "heading" | "body" | "caption" | "custom";

export type TextElement = {
  id: string;
  type: "text";
  x: number;
  y: number;
  width: number;
  height: number;
  text: string;
  fontSize: number;
  fontFamily?: string;
  lineHeight: number;
  fontWeight: 400 | 600 | 700;
  stylePreset: NotebookTextPreset;
  color: string;
  align: TextAlignment;
  italic: boolean;
  underline: boolean;
  background: string | null;
  rotationDeg?: number;
};

export type InkStroke = {
  id: string;
  type: "ink";
  points: Array<{ x: number; y: number; pressure?: number }>;
  color: string;
  width: number;
};

export type RecognizedShape = "line" | "arrow" | "arc" | "curve" | "ellipse" | "circle" | "rectangle" | "square" | "triangle" | "diamond" | "pentagon" | "hexagon";

export type ShapeElement = {
  id: string;
  type: "shape";
  shape: RecognizedShape;
  x: number;
  y: number;
  width: number;
  height: number;
  controlPoints: Array<{ x: number; y: number }>;
  color: string;
  strokeWidth: number;
  confidence: number;
  sourceStroke: InkStroke;
  rotationDeg?: number;
};

export type NotePage = {
  id: string;
  background: PageBackground;
  elements: Array<TextElement | InkStroke | ShapeElement>;
};

export type NoteDocument = {
  schemaVersion: 1;
  subjectId: string;
  subjectName: string;
  updatedAt: number;
  activePageId: string;
  pages: NotePage[];
};
