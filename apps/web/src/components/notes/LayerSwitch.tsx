type Props = {
  active: number;
  hidden: number[];
  onSelect: (layer: number) => void;
  onToggle: (layer: number) => void;
};

export default function LayerSwitch({ active, hidden, onSelect, onToggle }: Props) {
  return (
    <div role="group" aria-label="الطبقات" dir="rtl" style={{ position: "absolute", bottom: 12, insetInlineStart: 12, zIndex: 8, display: "flex", gap: 6, padding: 6, borderRadius: 999, background: "#fff", boxShadow: "0 2px 12px rgba(0,0,0,.14)" }}>
      {[1, 2, 3].map((layer) => (
        <span key={layer} style={{ display: "flex", borderRadius: 999, overflow: "hidden", background: layer === active ? "#242832" : "#eef0f4", color: layer === active ? "#fff" : "#242832", opacity: hidden.includes(layer) ? 0.45 : 1 }}>
          <button type="button" aria-pressed={layer === active} onClick={() => onSelect(layer)} style={{ border: 0, background: "none", color: "inherit", padding: "8px 10px" }}>طبقة {layer}</button>
          <button type="button" aria-label={hidden.includes(layer) ? `إظهار الطبقة ${layer}` : `إخفاء الطبقة ${layer}`} onClick={() => onToggle(layer)} disabled={layer === active} style={{ border: 0, background: "none", color: "inherit", padding: "8px 8px 8px 10px" }}>{hidden.includes(layer) ? "○" : "●"}</button>
        </span>
      ))}
    </div>
  );
}
