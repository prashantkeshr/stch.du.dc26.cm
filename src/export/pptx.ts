// A PowerPoint file: one picture slide per frame, with its speaker notes.
import { strToU8, zipSync, type Zippable } from 'fflate';

export interface SlideImage { png: Uint8Array; width: number; height: number; notes?: string }

const A = 'http://schemas.openxmlformats.org/drawingml/2006/main';
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const P = 'http://schemas.openxmlformats.org/presentationml/2006/main';
const NS = `xmlns:a="${A}" xmlns:r="${R}" xmlns:p="${P}"`;
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const TYPE = 'application/vnd.openxmlformats-officedocument.';

const esc = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const rels = (list: [string, string, string][]) => `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list.map(([id, type, target]) => `<Relationship Id="${id}" Type="${R}/${type}" Target="${target}"/>`).join('')}</Relationships>`;
const GROUP = '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>';
const tree = (inner: string) => `<p:cSld><p:spTree>${GROUP}${inner}</p:spTree></p:cSld>`;
const MAP = 'bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"';

function theme(): string {
  const colour = (n: string, v: string) => `<a:${n}><a:srgbClr val="${v}"/></a:${n}>`;
  const colours = [['dk1', '000000'], ['lt1', 'FFFFFF'], ['dk2', '1C1D21'], ['lt2', 'EEEEEE'], ['accent1', '2F4FE0'], ['accent2', 'C2184B'], ['accent3', '1F9D68'], ['accent4', 'E0A526'], ['accent5', '8B5CF6'], ['accent6', '1EA7E0'], ['hlink', '2F4FE0'], ['folHlink', '8B5CF6']].map(([n, v]) => colour(n, v)).join('');
  const font = '<a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/>';
  const fill = '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>';
  const three = (x: string) => x.repeat(3);
  return `${HEAD}<a:theme xmlns:a="${A}" name="Sketch"><a:themeElements><a:clrScheme name="Sketch">${colours}</a:clrScheme><a:fontScheme name="Sketch"><a:majorFont>${font}</a:majorFont><a:minorFont>${font}</a:minorFont></a:fontScheme><a:fmtScheme name="Sketch"><a:fillStyleLst>${three(fill)}</a:fillStyleLst><a:lnStyleLst>${three(`<a:ln w="9525">${fill}</a:ln>`)}</a:lnStyleLst><a:effectStyleLst>${three('<a:effectStyle><a:effectLst/></a:effectStyle>')}</a:effectStyleLst><a:bgFillStyleLst>${three(fill)}</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`;
}

export function pptxBytes(slides: SlideImage[]): Uint8Array {
  const EMU = 12192000;
  const first = slides[0];
  const cx = EMU, cy = Math.round((EMU * first.height) / first.width);
  const files: Record<string, string> = {};
  const media: Zippable = {};
  const types: [string, string][] = [['ppt/presentation.xml', 'presentationml.presentation.main'], ['ppt/slideMasters/slideMaster1.xml', 'presentationml.slideMaster'], ['ppt/slideLayouts/slideLayout1.xml', 'presentationml.slideLayout'], ['ppt/theme/theme1.xml', 'theme'], ['ppt/theme/theme2.xml', 'theme'], ['ppt/notesMasters/notesMaster1.xml', 'presentationml.notesMaster']];

  slides.forEach((s, i) => {
    const n = i + 1;
    // A slide of another shape is centred with its proportions kept.
    const k = Math.min(cx / s.width, cy / s.height), w = Math.round(s.width * k), h = Math.round(s.height * k);
    media[`ppt/media/image${n}.png`] = s.png;
    files[`ppt/slides/slide${n}.xml`] = `${HEAD}<p:sld ${NS}>${tree(`<p:pic><p:nvPicPr><p:cNvPr id="2" name="Slide ${n}"/><p:cNvPicPr/><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="rId2"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm><a:off x="${Math.round((cx - w) / 2)}" y="${Math.round((cy - h) / 2)}"/><a:ext cx="${w}" cy="${h}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`)}</p:sld>`;
    files[`ppt/slides/_rels/slide${n}.xml.rels`] = rels([['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml'], ['rId2', 'image', `../media/image${n}.png`], ...(s.notes ? [['rId3', 'notesSlide', `../notesSlides/notesSlide${n}.xml`] as [string, string, string]] : [])]);
    types.push([`ppt/slides/slide${n}.xml`, 'presentationml.slide']);
    if (s.notes) {
      const paragraphs = s.notes.split('\n').map((line) => `<a:p><a:r><a:t>${esc(line)}</a:t></a:r></a:p>`).join('');
      files[`ppt/notesSlides/notesSlide${n}.xml`] = `${HEAD}<p:notes ${NS}>${tree(`<p:sp><p:nvSpPr><p:cNvPr id="2" name="Notes"/><p:cNvSpPr/><p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/>${paragraphs}</p:txBody></p:sp>`)}</p:notes>`;
      files[`ppt/notesSlides/_rels/notesSlide${n}.xml.rels`] = rels([['rId1', 'notesMaster', '../notesMasters/notesMaster1.xml'], ['rId2', 'slide', `../slides/slide${n}.xml`]]);
      types.push([`ppt/notesSlides/notesSlide${n}.xml`, 'presentationml.notesSlide']);
    }
  });

  files['_rels/.rels'] = rels([['rId1', 'officeDocument', 'ppt/presentation.xml']]);
  files['ppt/presentation.xml'] = `${HEAD}<p:presentation ${NS}><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:notesMasterIdLst><p:notesMasterId r:id="rId2"/></p:notesMasterIdLst><p:sldIdLst>${slides.map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 4}"/>`).join('')}</p:sldIdLst><p:sldSz cx="${cx}" cy="${cy}"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`;
  files['ppt/_rels/presentation.xml.rels'] = rels([['rId1', 'slideMaster', 'slideMasters/slideMaster1.xml'], ['rId2', 'notesMaster', 'notesMasters/notesMaster1.xml'], ['rId3', 'theme', 'theme/theme1.xml'], ...slides.map((_, i) => [`rId${i + 4}`, 'slide', `slides/slide${i + 1}.xml`] as [string, string, string])]);
  files['ppt/slideMasters/slideMaster1.xml'] = `${HEAD}<p:sldMaster ${NS}>${tree('')}<p:clrMap ${MAP}/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>`;
  files['ppt/slideMasters/_rels/slideMaster1.xml.rels'] = rels([['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml'], ['rId2', 'theme', '../theme/theme1.xml']]);
  files['ppt/slideLayouts/slideLayout1.xml'] = `${HEAD}<p:sldLayout ${NS} type="blank">${tree('')}</p:sldLayout>`;
  files['ppt/slideLayouts/_rels/slideLayout1.xml.rels'] = rels([['rId1', 'slideMaster', '../slideMasters/slideMaster1.xml']]);
  files['ppt/notesMasters/notesMaster1.xml'] = `${HEAD}<p:notesMaster ${NS}>${tree('')}<p:clrMap ${MAP}/></p:notesMaster>`;
  files['ppt/notesMasters/_rels/notesMaster1.xml.rels'] = rels([['rId1', 'theme', '../theme/theme2.xml']]);
  files['ppt/theme/theme1.xml'] = theme();
  files['ppt/theme/theme2.xml'] = theme();
  files['[Content_Types].xml'] = `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/>${types.map(([part, kind]) => `<Override PartName="/${part}" ContentType="${TYPE}${kind}+xml"/>`).join('')}</Types>`;
  return zipSync({ ...Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)])), ...media });
}
