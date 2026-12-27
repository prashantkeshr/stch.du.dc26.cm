// Add-on packs are data only (brushes, colours, actions), never code. Also the Hindi words.
import { cleanAction, type Action } from './actions';
import { parseHex } from './colour';
import type { Tip } from './retouch';

export interface Brushes { name: string; size: number; hardness: number; opacity: number; tip: Tip }
export interface Pack { app: 'dhurta-sketch-pack'; brushes: Brushes[]; colours: string[]; actions: Action[] }

const inRange = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && v >= min && v <= max;
export function cleanBrush(raw: unknown): Brushes | null {
  const r = (raw ?? {}) as Record<string, unknown>;
  if (typeof r.name !== 'string' || !inRange(r.size, 1, 200) || !inRange(r.hardness, 0, 100) || !inRange(r.opacity, 1, 100) || !['round', 'square', 'spray', 'grain'].includes(r.tip as string)) return null;
  return { name: r.name.slice(0, 40), size: r.size, hardness: r.hardness, opacity: r.opacity, tip: r.tip as Tip };
}

export function cleanPack(raw: unknown): Pack | null {
  const r = (raw ?? {}) as Record<string, unknown>;
  if (r.app !== 'dhurta-sketch-pack') return null;
  const list = (v: unknown) => (Array.isArray(v) ? v.slice(0, 40) : []);
  const keep = <T>(v: (T | null)[]) => v.filter((x): x is T => x !== null);
  return {
    app: 'dhurta-sketch-pack',
    brushes: keep(list(r.brushes).map(cleanBrush)),
    colours: keep(list(r.colours).map((c) => parseHex(String(c)) || null)),
    actions: keep(list(r.actions).map(cleanAction)),
  };
}

export type Lang = 'en' | 'hi';
const HINDI: Record<string, string> = {
  Select: 'चुनें', 'Lasso select': 'घेरकर चुनें', Pan: 'खिसकाएँ', Pencil: 'पेंसिल', Highlighter: 'हाइलाइटर', Eraser: 'रबर', 'Cut tool': 'हिस्सा काटें', 'Cut out part': 'हिस्सा काटें', 'Restore erased parts': 'मिटाया हिस्सा लौटाएँ', 'Fill bucket': 'रंग भरें', 'Laser pointer': 'लेज़र',
  Rectangle: 'आयत', Ellipse: 'अंडाकार', Polygon: 'बहुभुज', Star: 'तारा', Line: 'रेखा', Arrow: 'तीर', 'Pen (Bézier)': 'कलम (वक्र)', Text: 'लिखावट', 'Sticky note': 'नोट', Connector: 'जोड़', Frame: 'फ़्रेम',
  Undo: 'पूर्ववत करें', Redo: 'फिर करें', Cut: 'काटें', Copy: 'कॉपी', Paste: 'चिपकाएँ', Duplicate: 'दोहराएँ', Delete: 'हटाएँ', Export: 'निर्यात', 'Zoom in': 'बड़ा करें', 'Zoom out': 'छोटा करें',
  'Main menu': 'मुख्य मेनू', Help: 'मदद', Customise: 'अपने अनुसार', 'Save version': 'संस्करण सहेजें', 'Version history': 'पुराने संस्करण', 'Save as a copy': 'प्रति सहेजें', 'Share by link or QR': 'लिंक या QR से साझा करें',
  'Present frames': 'प्रस्तुति दिखाएँ', 'Add comment': 'टिप्पणी जोड़ें', 'Insert table': 'तालिका जोड़ें', 'Chart from data': 'आँकड़ों से चार्ट', 'Undo history': 'बदलावों का इतिहास', 'Pen and touch': 'कलम और स्पर्श', Actions: 'क्रियाएँ',
  'Flip sideways': 'बाएँ-दाएँ पलटें', 'Flip upside down': 'ऊपर-नीचे पलटें', 'Bring to front': 'सबसे आगे लाएँ', 'Send to back': 'सबसे पीछे भेजें', Group: 'समूह बनाएँ', Ungroup: 'समूह खोलें',
  Layers: 'परतें', Colour: 'रंग', Fill: 'भराव', Stroke: 'किनारा', Opacity: 'पारदर्शिता', Settings: 'सेटिंग', Share: 'साझा करें', 'Import a PSD': 'PSD खोलें', 'Export page as PSD': 'PSD में सहेजें',
  'Download project (.zip)': 'परियोजना डाउनलोड (.zip)', 'Download project (.json)': 'परियोजना डाउनलोड (.json)', 'Export frames as a web page': 'फ़्रेम वेब पेज के रूप में', 'Import SVG as shapes': 'SVG को आकृतियों में खोलें',
  'Import a PDF': 'PDF खोलें', 'Attach a file, audio or video': 'फ़ाइल, ऑडियो या वीडियो जोड़ें', 'Timer and voting': 'घड़ी और मतदान', 'Diagram from text': 'लिखावट से आरेख', 'Colour ideas': 'रंग के सुझाव',
  'Import draw.io or Excalidraw': 'draw.io या Excalidraw खोलें', 'Export page for draw.io': 'draw.io के लिए सहेजें', 'Brand kit': 'ब्रांड किट', 'Export each as PNG (.zip)': 'हर एक PNG में (.zip)',
  'Join pictures as panorama': 'चित्र जोड़कर पैनोरमा', 'Focus stack pictures': 'फ़ोकस जोड़ें', 'Merge exposures (HDR)': 'रोशनी जोड़ें (HDR)', 'Join into a network': 'रेखाएँ जोड़ें',
  'Arrange notes by colour': 'नोट रंग से सजाएँ', 'Hide note words': 'नोट के शब्द छिपाएँ', 'Save selection to My shapes': 'मेरी आकृतियों में रखें', 'Turn drawing into text': 'हाथ की लिखावट को टाइप करें',
  'Cut with selected line': 'चुनी रेखा से काटें', 'Trace picture into shapes': 'चित्र से आकृति बनाएँ', 'Insert and make': 'जोड़ें और बनाएँ', 'Find and replace': 'खोजें और बदलें', 'Replay, video and recording': 'दोहराव, वीडियो और रिकॉर्डिंग',
  'Voice typing': 'बोलकर लिखें', 'Read aloud': 'पढ़कर सुनाएँ', 'Export my shapes': 'मेरी आकृतियाँ सहेजें', 'Import shapes': 'आकृतियाँ खोलें', 'Scan with camera': 'कैमरे से स्कैन', 'Check board': 'बोर्ड जाँचें', 'Show tips': 'सुझाव दिखाएँ', 'Keyboard shortcuts': 'कीबोर्ड शॉर्टकट',
};
export const t = (word: string, lang: Lang = currentLang()) => (lang === 'hi' ? HINDI[word] ?? word : word);
export function currentLang(): Lang {
  return typeof localStorage !== 'undefined' && localStorage.getItem('dsketch:lang') === 'hi' ? 'hi' : 'en';
}
