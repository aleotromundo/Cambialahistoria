import type { BookDef } from '../../sim/content/story-types.ts';

export const MALHUT_WELCOME: BookDef = {
  id: 'malhut_welcome',
  title: 'Maljut',
  pages: [{
    id: 'gate',
    lines: [
      'Por mí se va hasta la ciudad doliente,',
      'por mí se va al eterno sufrimiento,',
      'por mí se va a la gente condenada.',
      '',
      'La justicia movió a mi alto arquitecto.',
      'Hízome la divina potestad,',
      'el saber sumo y el amor primero.',
      '',
      'Antes de mí no fue cosa creada',
      'sino lo eterno y duro eternamente.',
      'Dejad, los que aquí entráis, toda esperanza.',
    ],
    address: 'Dante Alighieri · Infierno, Canto III',
    unnamed: 'Dante Alighieri · Infierno, Canto III',
    voice: null,
    when: [],
    sets: {},
  }],
};

export function enteredMalhut(previousZone: string, currentZone: string): boolean {
  return previousZone !== 'portal_world' && currentZone === 'portal_world';
}
