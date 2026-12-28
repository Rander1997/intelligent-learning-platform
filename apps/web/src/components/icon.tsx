import type { SVGProps } from "react";

export type IconName =
  | "redo" | "copy" | "arrow-up" | "arrow-down" | "home" | "library" | "book" | "chevron-down" | "chevron-right" | "chevron-left"
  | "search" | "file" | "cursor" | "pen" | "highlighter" | "eraser" | "type"
  | "shapes" | "image" | "undo" | "sparkles" | "arrow-up-right" | "arrow-left"
  | "upload" | "minus" | "brand" | "more" | "check" | "trash" | "download" | "plus" | "x" | "rotate-ccw"
  | "globe" | "graduation-cap" | "book-open" | "layers" | "file-text" | "info" | "bookmark" | "shield-check" | "file-up" | "file-search" | "save" | "ban";

type IconProps = SVGProps<SVGSVGElement> & {
  name: IconName;
  size?: number;
  strokeWidth?: number;
};

export function Icon({ name, size = 18, strokeWidth = 1.8, ...props }: IconProps) {
  const common = {
    fill: "none",
    stroke: "currentColor",
    strokeWidth,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      {name === "home" && <><path {...common} d="m3 10 9-7 9 7" /><path {...common} d="M5 9.5V21h14V9.5M9 21v-7h6v7" /></>}
      {name === "library" && <><path {...common} d="M4 4.5h16v15H4z" /><path {...common} d="M8 4.5v15M11 8h6M11 12h6M11 16h4" /></>}
      {name === "book" && <><path {...common} d="M4 4.5A2.5 2.5 0 0 1 6.5 2H20v18H6.5A2.5 2.5 0 0 0 4 22z" /><path {...common} d="M4 4.5v15A2.5 2.5 0 0 1 6.5 17H20M8 6h8M8 10h7" /></>}
      {name === "chevron-down" && <path {...common} d="m6 9 6 6 6-6" />}
      {name === "chevron-right" && <path {...common} d="m9 5 7 7-7 7" />}
      {name === "chevron-left" && <path {...common} d="m15 5-7 7 7 7" />}
      {name === "search" && <><circle {...common} cx="10.8" cy="10.8" r="6.8" /><path {...common} d="m16 16 5 5" /></>}
      {name === "file" && <><path {...common} d="M6 2.8h8l5 5V21H6z" /><path {...common} d="M14 3v5h5M9 13h7M9 17h7" /></>}
      {name === "cursor" && <path {...common} d="m5 3 14 10-7 1.3L9 21z" />}
      {name === "pen" && <><path {...common} d="m4 20 4.5-1 11-11a2.1 2.1 0 0 0-3-3l-11 11z" /><path {...common} d="m14.8 6.2 3 3" /></>}
      {name === "highlighter" && <><path {...common} d="m4 15 9-9 6 6-9 9H4z" /><path {...common} d="m13 6 6 6M3 22h18" /></>}
      {name === "eraser" && <><path {...common} d="m7 20-4-4a2 2 0 0 1 0-2.8l8.2-8.3a2 2 0 0 1 2.8 0l7 7a2 2 0 0 1 0 2.8L15 20z" /><path {...common} d="m10 8 8 8M14 20h7" /></>}
      {name === "type" && <><path {...common} d="M4 6V4h16v2M12 4v16M8 20h8" /></>}
      {name === "shapes" && <><rect {...common} x="3" y="3" width="11" height="11" rx="1.5" /><circle {...common} cx="17.5" cy="17.5" r="4" /></>}
      {name === "image" && <><rect {...common} x="3" y="4" width="18" height="16" rx="2" /><circle {...common} cx="8.5" cy="9" r="1.5" /><path {...common} d="m4 17 5-5 4 4 3-3 4 4" /></>}
      {name === "undo" && <><path {...common} d="M9 14 4 9l5-5" /><path {...common} d="M4 9h9a7 7 0 0 1 0 14h-2" /></>}
      {name === "redo" && <><path {...common} d="m15 14 5-5-5-5" /><path {...common} d="M20 9h-9a7 7 0 0 0 0 14h2" /></>}
      {name === "copy" && <><rect {...common} x="8" y="8" width="12" height="13" rx="2" /><path {...common} d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h3" /></>}
      {name === "arrow-up" && <><path {...common} d="M12 19V5M6 11l6-6 6 6" /></>}
      {name === "arrow-down" && <><path {...common} d="M12 5v14m-6-6 6 6 6-6" /></>}
      {name === "sparkles" && <><path {...common} d="m12 3 1.6 5.4L19 10l-5.4 1.6L12 17l-1.6-5.4L5 10l5.4-1.6z" /><path {...common} d="m19 15 .8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z" /></>}
      {name === "arrow-up-right" && <><path {...common} d="M7 17 17 7M8 7h9v9" /></>}
      {name === "arrow-left" && <><path {...common} d="M19 12H5M12 19l-7-7 7-7" /></>}
      {name === "upload" && <><path {...common} d="M12 16V3m-5 5 5-5 5 5" /><path {...common} d="M4 15v5h16v-5" /></>}
      {name === "minus" && <path {...common} d="M5 12h14" />}
      {name === "brand" && <path {...common} d="M18.5 4.5c-1.8 3.6-5.1 6.3-10 8.1 4.1-.2 7.1.7 8.6 2.6 1.4 1.8.6 4.4-2.2 5.9" strokeWidth="2.6" /> }
      {name === "more" && <><circle cx="5" cy="12" r="1" fill="currentColor" /><circle cx="12" cy="12" r="1" fill="currentColor" /><circle cx="19" cy="12" r="1" fill="currentColor" /></>}
      {name === "check" && <path {...common} d="m5 12 4.5 4.5L19 7" />}
      {name === "trash" && <><path {...common} d="M4 7h16M10 11v6M14 11v6M6 7l1 14h10l1-14M9 7V4h6v3" /></>}
      {name === "download" && <><path {...common} d="M12 3v12m-5-5 5 5 5-5" /><path {...common} d="M4 17v4h16v-4" /></>}
      {name === "plus" && <path {...common} d="M12 5v14M5 12h14" />}
      {name === "x" && <path {...common} d="m6 6 12 12M18 6 6 18" />}
      {name === "rotate-ccw" && <><path {...common} d="M3 11a9 9 0 1 1 2.6 6.4" /><path {...common} d="M3 4v7h7" /></>}
      {name === "globe" && <><circle {...common} cx="12" cy="12" r="9" /><path {...common} d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" /></>}
      {name === "graduation-cap" && <><path {...common} d="m2 9 10-5 10 5-10 5z" /><path {...common} d="M6 11v5c3.5 3 8.5 3 12 0v-5M22 9v6" /></>}
      {name === "book-open" && <><path {...common} d="M3 5.5A2.5 2.5 0 0 1 5.5 3H11v17H5.5A2.5 2.5 0 0 0 3 22zM21 5.5A2.5 2.5 0 0 0 18.5 3H13v17h5.5A2.5 2.5 0 0 1 21 22z" /></>}
      {name === "layers" && <><path {...common} d="m12 3 9 5-9 5-9-5zM3 12l9 5 9-5M3 16l9 5 9-5" /></>}
      {name === "file-text" && <><path {...common} d="M6 2.8h8l5 5V21H6zM14 3v5h5" /><path {...common} d="M9 13h7M9 17h7" /></>}
      {name === "info" && <><circle {...common} cx="12" cy="12" r="9" /><path {...common} d="M12 11v5M12 8h.01" /></>}
      {name === "bookmark" && <path {...common} d="M6 3h12v18l-6-4-6 4z" />}
      {name === "shield-check" && <><path {...common} d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11z" /><path {...common} d="m9 12 2 2 4-4" /></>}
      {name === "file-up" && <><path {...common} d="M6 2.8h8l5 5V21H6zM14 3v5h5" /><path {...common} d="M12 17V11m-3 3 3-3 3 3" /></>}
      {name === "file-search" && <><path {...common} d="M6 2.8h8l5 5V14M14 3v5h5" /><circle {...common} cx="10" cy="16" r="3.5" /><path {...common} d="m12.6 18.6 3 3" /></>}
      {name === "save" && <><path {...common} d="M4 3h13l3 3v15H4zM8 3v6h8V3M8 21v-7h8v7" /></>}
      {name === "ban" && <><circle {...common} cx="12" cy="12" r="9" /><path {...common} d="m5.6 5.6 12.8 12.8" /></>}
    </svg>
  );
}
