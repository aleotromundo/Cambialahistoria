export const MALJUT_VOICE = {
  zone: 'portal_world',
  lines: 20,
  speakerPrefix: 'maljut_',
  idPrefix: 'maljut_',
  speakers: ['loco', 'mago', 'priestess', 'satan'] as const,
} as const;

export type MaljutSpeaker = (typeof MALJUT_VOICE.speakers)[number];

export function maljutSpeakerId(who: MaljutSpeaker): string {
  return `${MALJUT_VOICE.speakerPrefix}${who}`;
}

export function maljutVoiceId(who: MaljutSpeaker, index: number): string {
  const line: number = ((index % MALJUT_VOICE.lines) + MALJUT_VOICE.lines) % MALJUT_VOICE.lines;
  return `${MALJUT_VOICE.idPrefix}${who}_${String(line + 1).padStart(2, '0')}`;
}

export const MALJUT_VOICE_IDS: readonly string[] = MALJUT_VOICE.speakers.flatMap((who: MaljutSpeaker): string[] =>
  Array.from({ length: MALJUT_VOICE.lines }, (_: unknown, index: number): string => maljutVoiceId(who, index)),
);
