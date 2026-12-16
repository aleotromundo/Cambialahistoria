import type { Document } from '@gltf-transform/core';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, resample } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { MaterialFix, MaterialPalette } from './creature-model.ts';
import { CREATURE_MODEL, clipNamesOf, dropClips, fixMaterials, flatColour, flattenMaterials, holdStillClips, keepOnlyClip, missingPaletteMaterials, parsePalette, plainClipNames, recolourMaterials } from './creature-model.ts';

async function writeBody(io: NodeIO, source: string, target: string, flat: readonly [number, number, number] | null, palette: MaterialPalette | null): Promise<readonly MaterialFix[]> {
  const document: Document = await io.read(source);
  const fixed: readonly MaterialFix[] = fixMaterials(document);
  if (flat !== null) console.log(`dropped ${flattenMaterials(document, flat)} textures for a flat colour`);
  if (palette !== null) {
    const missing: readonly string[] = missingPaletteMaterials(document, palette);
    if (missing.length > 0) throw new Error(`palette matched no material for: ${missing.join(', ')}`);
    console.log(`recoloured ${recolourMaterials(document, palette)} materials`);
  }
  dropClips(document);
  await document.transform(prune({ keepLeaves: true }));
  mkdirSync(dirname(target), { recursive: true });
  await io.write(target, document);
  return fixed;
}

async function writeClip(io: NodeIO, source: string, folder: string, name: string): Promise<string> {
  const document: Document = await io.read(source);
  plainClipNames(document);
  keepOnlyClip(document, name);
  holdStillClips(document);
  await document.transform(resample({ tolerance: CREATURE_MODEL.resampleTolerance }), prune({ keepLeaves: true }));
  const target: string = join(folder, `${name}.glb`);
  await io.write(target, document);
  return target;
}

async function main(): Promise<void> {
  const [source, body, folder, ...rest] = process.argv.slice(2);
  const flatAt: number = rest.indexOf('--flat');
  const paletteAt: number = rest.indexOf('--palette');
  const flat: readonly [number, number, number] | null = flatAt === 0 ? flatColour(rest[1] ?? '') : null;
  const palette: MaterialPalette | null = paletteAt === 0 ? parsePalette(rest[1] ?? '') : null;
  const hasFlag: boolean = flatAt === 0 || paletteAt === 0;
  const flagValid: boolean = (flatAt === 0 && flat !== null) || (paletteAt === 0 && palette !== null);
  if (source === undefined || body === undefined || folder === undefined || rest.length !== (hasFlag ? 2 : 0) || (hasFlag && !flagValid)) {
    console.error('usage: node tools/build-creature.ts <creature.gltf|glb> <body.glb> <clip-folder> [--flat #rrggbb | --palette Name=#rrggbb,...]');
    process.exit(2);
  }
  await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
  const io: NodeIO = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
  const named: Document = await io.read(source);
  plainClipNames(named);
  const names: readonly string[] = [...new Set<string>(clipNamesOf(named))];
  mkdirSync(folder, { recursive: true });
  const fixed: readonly MaterialFix[] = await writeBody(io, source, body, flat, palette);
  const clips: readonly string[] = await Promise.all(names.map((name: string): Promise<string> => writeClip(io, source, folder, name)));
  for (const fix of fixed) console.log(`${fix.name}: ${fix.opacity ? 'made opaque' : ''}${fix.opacity && fix.emissive ? ', ' : ''}${fix.emissive ? 'emissive cleared' : ''}`);
  console.log(`${source} -> ${body}, ${clips.length} clips into ${folder}`);
}

await main();
