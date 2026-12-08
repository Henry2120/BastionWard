import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  EXCLUDED_MODEL_ASSETS,
  STUDENT_ROSTER,
  formatSoldierDisplayName,
  getModelUrl,
  getStudentById,
  getStudentVariant,
} from './studentRegistry.ts';

test('all compatible models in public/models are registered with unique student entries', () => {
  const modelsDir = path.resolve(process.cwd(), 'public/models');
  const diskFiles = fs
    .readdirSync(modelsDir)
    .filter((f) => f.endsWith('.glb'))
    .sort();

  const studentIds = new Set<string>();
  const studentNames = new Set<string>();
  const variantIds = new Set<string>();
  const registryFiles: string[] = [];

  for (const student of STUDENT_ROSTER) {
    assert.equal(studentIds.has(student.id), false, `Duplicate student id: ${student.id}`);
    assert.equal(studentNames.has(student.name), false, `Duplicate student name: ${student.name}`);
    studentIds.add(student.id);
    studentNames.add(student.name);
    assert.ok(student.variants.length >= 1);

    for (const variant of student.variants) {
      assert.equal(variantIds.has(variant.id), false, `Duplicate variant id: ${variant.id}`);
      variantIds.add(variant.id);
      registryFiles.push(variant.fileName);
    }
  }

  assert.equal(STUDENT_ROSTER.length, 144);
  assert.equal(registryFiles.length, 299);
  assert.deepEqual(registryFiles.slice().sort(), diskFiles);

  const excludedSet = new Set(EXCLUDED_MODEL_ASSETS.map((e) => e.fileName));
  for (const f of registryFiles) {
    assert.equal(excludedSet.has(f), false, `Excluded file leaked into roster: ${f}`);
  }
});

test('preserves existing Serika and Airi IDs and paths', () => {
  const serika = getStudentVariant('serika');
  assert.ok(serika);
  assert.equal(serika.student.name, 'Serika');
  assert.equal(serika.variant.label, 'Original');
  assert.equal(getModelUrl(serika.variant.fileName), '/models/Serika.glb');
  assert.equal(formatSoldierDisplayName('serika'), 'Serika');

  const airi = getStudentVariant('airi');
  assert.ok(airi);
  assert.equal(airi.student.name, 'Airi');
  assert.equal(airi.variant.label, 'Original');
  assert.equal(getModelUrl(airi.variant.fileName), '/models/Airi.glb');
  assert.equal(formatSoldierDisplayName('airi'), 'Airi');
});

test('groups costume variants under one student and keeps distinct students separate', () => {
  const hina = getStudentById('hina');
  assert.ok(hina);
  assert.deepEqual(
    hina.variants.map((v) => v.label),
    ['Original', 'Dress', 'Dress (Piano)', 'Swimsuit'],
  );
  assert.equal(formatSoldierDisplayName('hina__dress'), 'Hina (Dress)');

  const shiroko = getStudentById('shiroko');
  const shirokoTerror = getStudentById('shiroko_terror');
  assert.ok(shiroko);
  assert.ok(shirokoTerror);
  assert.notEqual(shiroko.id, shirokoTerror.id);
  assert.deepEqual(
    shirokoTerror.variants.map((v) => v.label),
    ['Original', 'Violin'],
  );
});
