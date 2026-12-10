'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const D = require('../src/core/data');
const S = require('../src/core/settings-draft');
const { Store } = require('../src/core/storage');
const { moveItem, moveClass } = require('../src/shared/reorder');

// 1학년: 1반, 2반, 5반(나중에 추가) / 2학년: 3반, 4반. 반마다 체크·메모·그림·보던 차시가 모두 다름
function sample() {
  return D.normalizeData({
    classes: [
      { name: '1반', plan_id: 'a', custom_image: 'C:\\1.png', memo: '메모1', progress: [[true, false], [false]] },
      { name: '2반', plan_id: 'a', custom_image: null, memo: '메모2', progress: [[true, true], [false]] },
      { name: '3반', plan_id: 'b', custom_image: 'C:\\3.png', memo: '메모3', progress: [[true], [false], [true]] },
      { name: '4반', plan_id: 'b', custom_image: null, memo: '', progress: [[false], [true], [false]] },
      { name: '5반', plan_id: 'a', custom_image: 'C:\\5.png', memo: '메모5', progress: [[false, true], [true]] },
    ],
    plans: [
      { id: 'a', name: '1학년', lessons: [{ name: '1차시', items: [{ text: 'A' }, { text: 'B' }] }, { name: '2차시', items: [{ text: 'C' }] }] },
      { id: 'b', name: '2학년', lessons: [{ name: '1차시', items: [{ text: 'X' }] }, { name: '2차시', items: [{ text: 'Y' }] }, { name: '3차시', items: [{ text: 'Z' }] }] },
    ],
    lesson: { 0: 1, 2: 2, 3: 1 },
    view_plan: 'b',
  });
}

// 반 이름 → 그 반이 가진 모든 것 (자리와 상관없이 비교)
function byClass(d) {
  return Object.fromEntries(d.classes.map((c, i) => {
    const plan = D.planOf(d, i);
    return [c.name, { memo: c.memo, image: c.custom_image, progress: c.progress, plan: plan.name, percent: D.completion(d, i), lesson: d.lesson[String(i)] }];
  }));
}
const shownNames = (d) => D.displayOrder(d).map((i) => d.classes[i].name);

test('학년 순서를 바꿔도 체크·메모·그림·보던 차시·학년 색이 그대로다', () => {
  const d = sample();
  const draft = S.draftFromData(d);
  moveItem(draft.plans, 1, 0); // 2학년을 맨 위로
  const out = S.applySettingsDraft(d, draft);
  assert.deepEqual(out.plans.map((p) => p.name), ['2학년', '1학년']);
  assert.deepEqual(byClass(out), byClass(d));
  assert.equal(out.view_plan, 'b');
  assert.equal(D.planColor(out, 'a'), D.planColor(d, 'a'));
  assert.equal(D.planColor(out, 'b'), D.planColor(d, 'b'));
  assert.deepEqual(S.settingsWarnings(d, draft), { removed: [], losing: [] });
});

test('위젯 순서는 설정에 보이는 순서: 학년 순서 → 학년 안의 반 순서', () => {
  const d = sample();
  assert.deepEqual(shownNames(d), ['1반', '2반', '5반', '3반', '4반']);
  const draft = S.draftFromData(d);
  moveItem(draft.plans, 1, 0);
  assert.deepEqual(shownNames(S.applySettingsDraft(d, draft)), ['3반', '4반', '1반', '2반', '5반']);
});

test('진도율이 모두 같으면 보이는 순서대로 왼쪽부터 선다', () => {
  const order = [0, 1, 4, 2, 3];
  for (const percent of [0, 50, 100]) {
    const x = D.raceLayout(order.map(() => percent), 0, 1000, 60);
    for (let i = 1; i < x.length; i++) assert.ok(x[i] > x[i - 1], `${percent}%: ${x}`);
  }
});

test('같은 학년 안에서 어디로 옮겨도 모든 반의 내용이 자기 반을 따라간다', () => {
  for (let from = 0; from < 5; from++) {
    for (const before of [0, 1, 2, 3, 4, null]) {
      const d = sample();
      const draft = S.draftFromData(d);
      const plan = draft.classes[from].plan_id;
      if (before !== null && draft.classes[before].plan_id !== plan) continue;
      moveClass(draft.classes, from, plan, before);
      const out = S.applySettingsDraft(d, draft);
      assert.deepEqual(byClass(out), byClass(d), `${from} → ${before}`);
      // 저장했다 다시 읽어도 같음
      assert.deepEqual(byClass(D.normalizeData(D.toFileData(out))), byClass(d));
    }
  }
});

test('반 끌기: 원하는 반 앞, 맨 뒤, 제자리', () => {
  const names = (draft, plan) => draft.classes.filter((c) => c.plan_id === plan).map((c) => c.name);
  const draft = S.draftFromData(sample());
  assert.equal(moveClass(draft.classes, 4, 'a', 0), true);
  assert.deepEqual(names(draft, 'a'), ['5반', '1반', '2반']);
  assert.equal(moveClass(draft.classes, 0, 'a', null), true);
  assert.deepEqual(names(draft, 'a'), ['1반', '2반', '5반']);
  assert.deepEqual(names(draft, 'b'), ['3반', '4반'], '다른 학년은 그대로');

  const same = S.draftFromData(sample());
  assert.equal(moveClass(same.classes, 0, 'a', 0), false);
  assert.equal(moveClass(same.classes, 0, 'a', 1), false, '바로 뒤 반 앞 = 제자리');
  assert.equal(moveClass(same.classes, 4, 'a', null), false, '이미 맨 뒤');
  assert.deepEqual(same.classes, S.draftFromData(sample()).classes, '아무것도 안 바뀜');
});

test('다른 학년의 원하는 자리로 옮기면 그 반만 체크가 처음부터, 나머지는 그대로', () => {
  const d = sample();
  const draft = S.draftFromData(d);
  moveClass(draft.classes, 0, 'b', 3); // 1반을 2학년 4반 앞으로
  assert.deepEqual(S.settingsWarnings(d, draft).losing, ['1반']);
  const out = S.applySettingsDraft(d, draft);
  assert.deepEqual(shownNames(out), ['2반', '5반', '3반', '1반', '4반']);
  const now = byClass(out);
  const old = byClass(d);
  assert.equal(now['1반'].memo, '메모1');
  assert.equal(now['1반'].percent, 0);
  for (const n of ['2반', '3반', '4반', '5반']) assert.deepEqual(now[n], old[n]);
});

test('반이 없는 학년으로도 옮길 수 있다', () => {
  const draft = S.draftFromData(sample());
  draft.plans.push({ id: 'c', name: '3학년', lessons: [{ name: '1차시', items: [] }] });
  assert.equal(moveClass(draft.classes, 1, 'c', null), true);
  assert.deepEqual(draft.classes.filter((c) => c.plan_id === 'c').map((c) => c.name), ['2반']);
  assert.equal(draft.classes.length, 5);
});

test('학년 색: 예전 파일은 지금 보이던 색 그대로, 새 학년은 안 쓴 색', () => {
  const d = sample();
  assert.deepEqual(d.plans.map((p) => p.color), D.PLAN_COLORS.slice(0, 2));
  const draft = S.draftFromData(d);
  draft.plans.splice(0, 1); // 1학년(살구) 삭제
  draft.reassign = { a: 'b' };
  for (const c of draft.classes) c.plan_id = 'b';
  draft.plans.push({ id: 'n', name: '3학년', lessons: [] }); // 색 없이 들어와도
  const out = S.applySettingsDraft(d, draft);
  assert.equal(out.plans[0].color, D.PLAN_COLORS[1], '남은 2학년은 민트 그대로');
  assert.equal(new Set(out.plans.map((p) => p.color)).size, 2, '색이 겹치지 않음');
  const bad = D.normalizeData({ ...D.toFileData(d), plans: d.plans.map((p) => ({ ...p, color: 'url(x)' })) });
  assert.deepEqual(bad.plans.map((p) => p.color), D.PLAN_COLORS.slice(0, 2), '이상한 색은 버림');
});

test('직전 백업이 필요한 저장만 골라낸다', () => {
  const d = sample();
  const check = (fn) => { const draft = S.draftFromData(d); fn(draft); return S.structureChanged(d, draft); };
  assert.equal(check(() => {}), false);
  assert.equal(check((x) => { x.scale = 120; x.classes[0].name = '하늘반'; x.plans[0].name = '1학년 가정'; }), false);
  assert.equal(check((x) => x.classes.push({ src: null, name: '6반', plan_id: 'a' })), false);
  assert.equal(check((x) => x.plans.push({ id: 'c', name: '3학년', lessons: [] })), false);
  assert.equal(check((x) => moveItem(x.plans, 1, 0)), true);
  assert.equal(check((x) => moveClass(x.classes, 1, 'a', 0)), true);
  assert.equal(check((x) => moveClass(x.classes, 1, 'b', null)), true);
  assert.equal(check((x) => x.classes.splice(4, 1)), true);
});

test('바꾸기 직전 백업: 방금 한 체크까지 남고, 목록에서 복원할 수 있고, 14개만 보관', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jindo-reorder-'));
  try {
    let t = new Date(2026, 11, 10, 9, 0, 0).getTime();
    const store = new Store({ dataDir: dir, now: () => new Date(t) });
    const d = sample();
    store.save(d);
    d.classes[3].progress[0][0] = true; // 방금 한 체크
    store.save(d);
    store.keepBeforeClasses();
    const draft = S.draftFromData(d);
    moveClass(draft.classes, 0, 'b', null);
    const out = S.applySettingsDraft(d, draft);
    store.save(out);
    const entry = store.listBackups().find((e) => e.beforeClasses);
    assert.match(entry.label, /반·학년 바꾸기 직전/);
    assert.deepEqual(byClass(store.restore(entry, out)), byClass(d));
    for (let i = 0; i < 20; i++) { t += 1000; store.keepBeforeClasses(); }
    assert.equal(store.listBackups().filter((e) => e.beforeClasses).length, 14);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
