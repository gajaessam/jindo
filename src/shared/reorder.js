// 설정 창에서 학년·반을 끌어서 순서를 바꾸는 계산. Node(테스트)와 화면(브라우저) 양쪽에서 씁니다.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.reorder = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // 목록에서 from번째를 insertAt 자리(옮기기 전 기준의 끼워 넣을 위치)로. 바뀌었으면 true
  function moveItem(list, from, insertAt) {
    if (!(from >= 0 && from < list.length)) return false;
    let to = Math.max(0, Math.min(list.length, insertAt));
    if (to > from) to -= 1;
    if (to === from) return false;
    const [m] = list.splice(from, 1);
    list.splice(to, 0, m);
    return true;
  }

  // 반 옮기기: from번째 반을 planId 학년의 before번째 반(전체 번호) 앞으로. before가 null이면 그 학년 맨 뒤.
  // 반마다 가진 정보는 그대로 두고 자리와 학년만 바꿉니다. 보이는 순서가 바뀌었으면 true
  function moveClass(classes, from, planId, before) {
    const cls = classes[from];
    if (!cls) return false;
    const target = before === null || before === undefined ? null : classes[before];
    if (target === cls) return false;
    const rest = classes.filter((c) => c !== cls);
    let at = rest.length;
    if (target && target.plan_id === planId) at = rest.indexOf(target);
    else rest.forEach((c, i) => { if (c.plan_id === planId) at = i + 1; });
    const next = [...rest.slice(0, at), cls, ...rest.slice(at)];
    if (cls.plan_id === planId) {
      const group = (list) => list.filter((c) => c.plan_id === planId);
      const now = group(classes);
      if (group(next).every((c, i) => c === now[i])) return false;
    }
    cls.plan_id = planId;
    classes.splice(0, classes.length, ...next);
    return true;
  }

  return { moveItem, moveClass };
});
