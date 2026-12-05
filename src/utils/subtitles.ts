export interface Cue {
  start: number;
  end: number;
  text: string;
}

const LEGACY_ENCODING: Record<string, string> = {
  heb: 'windows-1255', he: 'windows-1255',
  ara: 'windows-1256', ar: 'windows-1256',
  rus: 'windows-1251', ru: 'windows-1251', ukr: 'windows-1251', bul: 'windows-1251',
  gre: 'windows-1253', ell: 'windows-1253', el: 'windows-1253',
  tur: 'windows-1254', tr: 'windows-1254',
  pol: 'windows-1250', cze: 'windows-1250', hun: 'windows-1250', rum: 'windows-1250', hrv: 'windows-1250',
};

/** Subtitle files are often not UTF-8 (Hebrew ones are commonly Windows-1255). */
export function decodeSubtitle(buf: ArrayBuffer, lang?: string): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buf);
  } catch {
    const enc = (lang && LEGACY_ENCODING[lang.toLowerCase()]) || 'windows-1252';
    return new TextDecoder(enc).decode(buf);
  }
}

function parseTime(t: string): number {
  const parts = t.trim().replace(',', '.').split(':');
  let s = 0;
  for (const p of parts) s = s * 60 + parseFloat(p);
  return s;
}

const TIME_LINE = /((?:\d+:)?\d{1,2}:\d{1,2}[.,]\d{1,3})\s*-->\s*((?:\d+:)?\d{1,2}:\d{1,2}[.,]\d{1,3})/;

/** Parses SRT and WebVTT into plain-text cues (formatting tags removed). */
export function parseSubtitles(raw: string): Cue[] {
  const text = raw.replace(/^﻿/, '').replace(/\r\n?/g, '\n');
  const cues: Cue[] = [];
  for (const block of text.split(/\n{2,}/)) {
    const lines = block.split('\n');
    const idx = lines.findIndex((l) => TIME_LINE.test(l));
    if (idx < 0) continue;
    const m = lines[idx].match(TIME_LINE)!;
    const body = lines
      .slice(idx + 1)
      .join('\n')
      .replace(/\{\\[^}]*\}/g, '') // ASS overrides like {\an8}
      .replace(/<[^>]+>/g, '') // <i>, <b>, <font>, <c.x> …
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&nbsp;/g, ' ')
      .trim();
    if (body) cues.push({ start: parseTime(m[1]), end: parseTime(m[2]), text: body });
  }
  return cues.sort((a, b) => a.start - b.start);
}

/** Active cue texts at time t (binary search on start, cues may overlap). */
export function cuesAt(cues: Cue[], t: number): string[] {
  let lo = 0;
  let hi = cues.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (cues[mid].start <= t) lo = mid + 1;
    else hi = mid;
  }
  const out: string[] = [];
  for (let i = lo - 1; i >= 0 && i >= lo - 20; i--) if (cues[i].end > t) out.unshift(cues[i].text);
  return out;
}

const LANG_NAMES: Record<string, [string, string]> = {
  heb: ['עברית', 'Hebrew'], eng: ['אנגלית', 'English'], ara: ['ערבית', 'Arabic'], rus: ['רוסית', 'Russian'],
  fre: ['צרפתית', 'French'], fra: ['צרפתית', 'French'], spa: ['ספרדית', 'Spanish'], ger: ['גרמנית', 'German'],
  deu: ['גרמנית', 'German'], ita: ['איטלקית', 'Italian'], por: ['פורטוגזית', 'Portuguese'], pob: ['פורטוגזית (ברזיל)', 'Portuguese (BR)'],
  jpn: ['יפנית', 'Japanese'], kor: ['קוריאנית', 'Korean'], chi: ['סינית', 'Chinese'], zho: ['סינית', 'Chinese'],
  tur: ['טורקית', 'Turkish'], pol: ['פולנית', 'Polish'], dut: ['הולנדית', 'Dutch'], nld: ['הולנדית', 'Dutch'],
  gre: ['יוונית', 'Greek'], hun: ['הונגרית', 'Hungarian'], rum: ['רומנית', 'Romanian'], ukr: ['אוקראינית', 'Ukrainian'],
  he: ['עברית', 'Hebrew'], en: ['אנגלית', 'English'],
};

export function langName(code: string | undefined, ui: 'he' | 'en'): string {
  if (!code) return ui === 'he' ? 'לא ידוע' : 'Unknown';
  const n = LANG_NAMES[code.toLowerCase()];
  return n ? n[ui === 'he' ? 0 : 1] : code;
}
