import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  CURRENT_RECRUITABLE_STUDENTS,
  CURRENT_RECRUIT_MODEL_ID,
  CURRENT_RECRUIT_STUDENT_ID,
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

test('current recruitment policy exposes only Hina (Dress) without shrinking the registry', () => {
  assert.equal(CURRENT_RECRUIT_STUDENT_ID, 'hina');
  assert.equal(CURRENT_RECRUIT_MODEL_ID, 'hina__dress');
  assert.equal(CURRENT_RECRUITABLE_STUDENTS.length, 1);

  const [student] = CURRENT_RECRUITABLE_STUDENTS;
  assert.ok(student);
  assert.equal(student.id, 'hina');
  assert.equal(student.defaultVariantId, CURRENT_RECRUIT_MODEL_ID);
  assert.deepEqual(student.variants.map((variant) => variant.id), ['hina__dress']);

  const model = getStudentVariant(CURRENT_RECRUIT_MODEL_ID);
  assert.ok(model);
  assert.equal(model.student.id, 'hina');
  assert.equal(model.variant.fileName, 'Hina (Dress).glb');
  assert.equal(getModelUrl(model.variant.fileName), '/models/Hina%20(Dress).glb');
  assert.equal(getStudentById('serika')?.name, 'Serika');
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
