/** Free Google Fonts (open licences). Each one is downloaded only when first used. */
export const ARABIC_FONTS = ["Amiri", "Amiri Quran", "Alexandria", "Alkalami", "Almarai", "Aref Ruqaa", "Baloo Bhaijaan 2", "Beiruti", "Cairo", "Changa", "El Messiri", "Gulzar", "Harmattan", "IBM Plex Sans Arabic", "Jomhuria", "Kufam", "Lalezar", "Lateef", "Lemonada", "Mada", "Markazi Text", "Marhey", "Mirza", "Noto Kufi Arabic", "Noto Naskh Arabic", "Noto Nastaliq Urdu", "Noto Sans Arabic", "Rakkas", "Readex Pro", "Reem Kufi", "Rubik", "Scheherazade New", "Tajawal", "Vazirmatn"];
export const ENGLISH_FONTS = ["Inter", "Roboto", "Open Sans", "Lato", "Montserrat", "Poppins", "Nunito", "Raleway", "Oswald", "Merriweather", "Playfair Display", "Lora", "PT Serif", "Source Sans 3", "Work Sans", "Quicksand", "Ubuntu", "Fira Sans", "Crimson Text", "EB Garamond", "Libre Baskerville", "Bebas Neue", "Anton", "Caveat", "Dancing Script", "Pacifico", "Patrick Hand", "Indie Flower", "Shadows Into Light", "Kalam", "Comic Neue", "Roboto Mono", "Fira Code", "Special Elite"];

export function isNoteFont(name: unknown): name is string {
  return typeof name === "string" && (ARABIC_FONTS.includes(name) || ENGLISH_FONTS.includes(name));
}

export function loadNoteFont(name: string | undefined): void {
  if (!isNoteFont(name)) return;
  const id = `note-font-${name.replace(/ /g, "-")}`;
  if (document.getElementById(id)) return;
  const link = document.createElement("link");
  link.id = id;
  link.rel = "stylesheet";
  link.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(name)}&display=swap`;
  link.onerror = () => link.remove(); // allow a retry when back online
  document.head.appendChild(link);
}
