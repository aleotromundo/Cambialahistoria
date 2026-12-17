export interface ActorsTuning {
  readonly monsterFlash: number;
  readonly burnFlash: number;
  readonly playerFlash: number;
  readonly defaultHeight: number;
  readonly npcAppearRate: number;
  readonly npcSettledWithin: number;
  readonly blockTime: number;
  readonly reelTime: number;
  readonly echoMix: number;
  readonly echoOpacity: number;
  readonly turnRim: number;
  readonly leaveTime: number;
  readonly pooledPerKind: number;
  readonly sparesPerFrame: number;
  readonly warnWearAfter: number;
}

export const ACTORS: ActorsTuning = {
  monsterFlash: 1,
  burnFlash: 0.35,
  playerFlash: 0.4,
  defaultHeight: 2.2,
  npcAppearRate: 3.4,
  npcSettledWithin: 0.01,
  blockTime: 0.35,
  reelTime: 0.85,
  echoMix: 0.85,
  echoOpacity: 0.78,
  turnRim: 4,
  leaveTime: 1.2,
  pooledPerKind: 8,
  sparesPerFrame: 1,
  warnWearAfter: 4,
};
