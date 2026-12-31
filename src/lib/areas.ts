import { CalendarEvent } from './types';

// Áreas da agenda: cada agenda do Google é uma área. A ligação é pelo nome da agenda.

export interface Area {
  name: string;
  color: string;
  own: boolean; // agenda do próprio Thiago (entra na checagem de conflitos)
  match: RegExp; // nome da agenda, sem acentos e em minúsculas
}

// A ordem também decide qual cópia fica quando o mesmo evento está em duas agendas.
export const AREAS: Area[] = [
  { name: 'Sítio-Escola', color: '#0B8043', own: true, match: /^sitio-escola$/ },
  { name: 'Orgânicos', color: '#F4511E', own: true, match: /^organicos$/ },
  { name: 'Pessoal', color: '#039BE5', own: true, match: /^(pessoal|compromissos)$/ },
  { name: 'Família', color: '#D81B60', own: true, match: /^familia$/ },
  { name: 'Contas a pagar', color: '#D50000', own: true, match: /^contas (a pagar|mensais)$/ },
  { name: 'Rotina', color: '#616161', own: true, match: /^rotina$/ },
  { name: 'Luana', color: '#8E24AA', own: false, match: /^luana/ },
];

export const normalize = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

export const areaOf = (calendarName: string): Area | null => {
  const n = normalize(calendarName);
  return AREAS.find(a => a.match.test(n)) || null;
};

/** Horário de fundo: outras coisas podem acontecer ao mesmo tempo. */
const isBackground = (e: CalendarEvent) => normalize(e.title) === 'hrsam';

const rank = (e: CalendarEvent) => {
  const i = AREAS.findIndex(a => a.name === e.area);
  if (i < 0) return AREAS.length; // Equipe 13, feriados…
  return AREAS[i].own ? i : AREAS.length + 1; // Luana por último
};

const localDay = (e: CalendarEvent) => {
  if (e.allDay) return e.start;
  const d = new Date(e.start);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** "Aniversário Clara" e "Aniversário Clara - Luana e Thiago" no mesmo dia são o mesmo aniversário. */
const sameBirthday = (a: CalendarEvent, b: CalendarEvent) => {
  const ta = normalize(a.title);
  const tb = normalize(b.title);
  if (!ta.startsWith('aniversario ') || !tb.startsWith('aniversario ') || localDay(a) !== localDay(b)) return false;
  const base = (t: string) => t.split(/ - | \(/)[0].trim();
  return ta === tb || ta === base(tb) || tb === base(ta);
};

/** Tira cópias do mesmo evento em agendas diferentes. */
export const dedupeEvents = (events: CalendarEvent[]): CalendarEvent[] => {
  const kept: CalendarEvent[] = [];
  for (const e of [...events].sort((a, b) => rank(a) - rank(b))) {
    const repeated = kept.some(
      k => (normalize(k.title) === normalize(e.title) && k.start === e.start) || sameBirthday(k, e),
    );
    if (!repeated) kept.push(e);
  }
  return kept;
};

/**
 * Conflitos: só entre os próprios compromissos com hora marcada.
 * Ficam de fora o HRSAM, a agenda da Luana, as agendas sem área e os eventos marcados como "livre".
 */
export const conflictsOf = (events: CalendarEvent[]): Record<string, string[]> => {
  const own = events.filter(
    e => !e.allDay && !e.free && !isBackground(e) && AREAS.some(a => a.own && a.name === e.area),
  );
  const out: Record<string, string[]> = {};
  own.forEach((a, i) =>
    own.slice(i + 1).forEach(b => {
      if (Date.parse(a.start) < Date.parse(b.end) && Date.parse(b.start) < Date.parse(a.end)) {
        (out[a.id] ||= []).push(b.title);
        (out[b.id] ||= []).push(a.title);
      }
    }),
  );
  return out;
};
