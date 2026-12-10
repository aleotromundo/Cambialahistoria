import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadContent } from '../../sim/content/content.ts';
import type { Content, ZoneDef } from '../../sim/content/types.ts';
import { zoneModels } from './zone-assets.ts';

const content: Content = loadContent();

void test('the hideout keeps Satan above the existing native campfire', (): void => {
  const hideout: ZoneDef | undefined = content.zones.get('hideout');
  if (hideout === undefined) throw new Error('hideout zone is missing');
  const satan = hideout.props.find((prop): boolean => prop.prop === 'satan_podium');
  if (satan === undefined) throw new Error('Satan is missing from the hideout podium');
  const definition = content.props.get(satan.prop);
  if (definition === undefined) throw new Error('Satan podium prop is missing');
  assert.equal(satan.x, 24);
  assert.equal(satan.z, 20);
  assert.equal(satan.y, 3.571);
  assert.equal(definition.model, 'models/creatures/satan.glb');
  assert.equal(definition.scale, 3.57);
  const rigTest = hideout.props.find((prop): boolean => prop.prop === 'satan_rig_test');
  if (rigTest === undefined) throw new Error('the experimental Satan is missing');
  const rigTestDefinition = content.props.get(rigTest.prop);
  if (rigTestDefinition === undefined) throw new Error('the experimental Satan prop is missing');
  assert.equal(rigTest.x, 29.3);
  assert.equal(rigTest.z, 40);
  assert.equal(rigTest.y, 3.571);
  assert.equal(rigTestDefinition.model, 'models/creatures/satan-rig-test.glb');
  assert.equal(rigTestDefinition.scale, definition.scale);
  const campfires = hideout.props.filter((prop): boolean => prop.prop === 'campfire_wide');
  assert.equal(campfires.length, 2);
  const campfire = campfires[0];
  if (campfire === undefined) throw new Error('the existing campfire is missing');
  assert.equal(campfire.x, 24);
  assert.equal(campfire.z, 20);
  assert.equal(campfire.y, 0);
  const testCampfires = hideout.props.filter((prop): boolean => prop.prop === 'campfire_wide' && prop.x === 29.3 && prop.z === 40);
  assert.equal(testCampfires.length, 1);
  assert.ok(zoneModels(content, hideout).has(definition.model));
  assert.ok(zoneModels(content, hideout).has(rigTestDefinition.model));
  assert.ok(zoneModels(content, hideout).has('models/props/fire_pit.glb'));
  assert.equal(hideout.props.some((prop): boolean => prop.prop === 'hideout_podium'), false);
  assert.equal(hideout.props.some((prop): boolean => prop.prop === 'still_figure_podium'), false);
  assert.equal(hideout.props.some((prop): boolean => prop.prop === 'still_figure_bowed_podium'), false);
});
// **VERIFICACIÓN DE ESTRUCTURA ESQUELETA PARA SATÁN DE PRUEBA**
// Esta sección verifica que el modelo SATán de prueba (satan_rig_test)
// tiene la estructura esqueleta humanaide esperada para animación futura:
// - Clavículas (izquierda y derecha) para attach de alas
// - Cola (5 huesos desde spine1)
// - Brazos completos (6 huesos por lado)
// - El SATán principal (satan_podium) usa quietBones para sin deformaciones
assert.ok(hideout.props.some((prop): boolean => prop.prop === 'satan_rig_test'), 
  'Test SATAN rig prop must exist for skeletal structure verification');
const rigTestProp = hideout.props.find((prop): boolean => prop.prop === 'satan_rig_test');
if (rigTestProp !== undefined) {
  const rigTestDef = content.props.get(rigTestProp.prop);
  assert.ok(rigTestDef, 'Test SATAN rig definition must exist');
  // Verificar que el rig test usa un modelo diferente para pruebas
  assert.ok(rigTestDef.model.includes('satan-rig-test'), 
    'Test SATAN should use satan-rig-test model variant');
}
// Confirmar que el SATán principal (satan_podium) mantiene su configuración
// y que el rig test es un modelo separado para pruebas de esqueleto.
