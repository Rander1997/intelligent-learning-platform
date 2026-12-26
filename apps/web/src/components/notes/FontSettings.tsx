import type { NotesFontFamily } from "@/lib/notes/types";
import styles from "@/app/notes/notes.module.css";

type Props = {
  hidden: boolean;
  fontFamily: NotesFontFamily;
  fontSize: number;
  onFontFamilyChange: (value: NotesFontFamily) => void;
  onFontSizeChange: (value: number) => void;
  onClose: () => void;
};

const options: { value: NotesFontFamily; label: string; sample: string }[] = [
  { value: "modern", label: "عصري", sample: "نص واضح ومريح" },
  { value: "book", label: "الكتاب", sample: "قراءة هادئة" },
  { value: "clear", label: "واضح", sample: "وضوح أكبر" },
];

export function FontSettings({ hidden, fontFamily, fontSize, onFontFamilyChange, onFontSizeChange, onClose }: Props) {
  return (
    <section className={styles.fontPanel} id="notes-font-settings" aria-label="إعدادات الخط" hidden={hidden}>
      <div className={styles.fontPanelHeading}>
        <div><span>تخصيص المظهر</span><h3>إعدادات الخط</h3></div>
        <button type="button" onClick={onClose} aria-label="إغلاق الإعدادات"><CloseIcon /></button>
      </div>
      <div className={styles.fontPanelBody}>
        <div className={styles.fontControl}>
          <span className={styles.controlLabel}>نوع الخط</span>
          <div className={styles.fontChoices}>
            {options.map((option) => (
              <button
                type="button"
                key={option.value}
                onClick={() => onFontFamilyChange(option.value)}
                className={fontFamily === option.value ? styles.fontChoiceActive : styles.fontChoice}
                aria-pressed={fontFamily === option.value}
              >
                <strong>{option.label}</strong><small>{option.sample}</small>
              </button>
            ))}
          </div>
        </div>
        <div className={styles.fontControl}>
          <div className={styles.sizeLabel}>
            <label htmlFor="notes-font-size">حجم الخط</label>
            <output htmlFor="notes-font-size">{fontSize.toLocaleString("ar")} px</output>
          </div>
          <input id="notes-font-size" type="range" min="14" max="22" step="1" value={fontSize} onChange={(event) => onFontSizeChange(Number(event.target.value))} />
          <div className={styles.rangeEnds}><span>صغير</span><span>كبير</span></div>
        </div>
      </div>
    </section>
  );
}

function CloseIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>;
}
