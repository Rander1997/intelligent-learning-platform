"use client";

type GeometryInstrumentsProps = {
  onDrawCircle: (radiusPercent: number) => void;
  onDrawLine: () => void;
  onDrawPolygon: (shape: "triangle" | "diamond" | "pentagon" | "hexagon" | "rectangle" | "square") => void;
  onMeasureAngle: () => void;
  onCancelPlacement: () => void;
  placementMode: "line" | "circle" | "polygon" | null;
  measuringAngle?: boolean;
};

/** Manual geometry controls are retired until the unified editor is designed. */
export default function GeometryInstruments(_props: GeometryInstrumentsProps) {
  return null;
}
