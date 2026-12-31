const assert = require("node:assert");
const { RepCounter, MultiRepCounter, cheerMessage } = require("./counter.js");

// top↔bottom を reps 回往復する角度列（ノイズ付き）
function wave(reps, top, bottom, framesPerRep = 40, noise = 2) {
  const out = [top];
  for (let r = 0; r < reps; r++) {
    for (let i = 1; i <= framesPerRep; i++) {
      const phase = (i / framesPerRep) * 2 * Math.PI;
      out.push(top - ((top - bottom) * (1 - Math.cos(phase))) / 2 + (Math.random() - 0.5) * noise * 2);
    }
  }
  return out;
}
const run = (counter, series) => series.forEach((a) => counter.push(a));

// スクワット相当
let c = new RepCounter({ minRange: 40 });
run(c, wave(10, 170, 90));
assert.strictEqual(c.reps, 10, "10回の往復を10回と数える");

// 可動域が小さい揺れ（手ブレ）は数えない
c = new RepCounter({ minRange: 40 });
run(c, wave(10, 170, 150, 20, 3));
assert.strictEqual(c.reps, 0, "小さな揺れは数えない");

// 速い動き
c = new RepCounter({ minRange: 40 });
run(c, wave(8, 160, 50, 12, 2));
assert.strictEqual(c.reps, 8, "速い動きも数える");

// 複数関節: 動かない関節に惑わされず、動いた関節に固定される
const m = new MultiRepCounter(["elbow", "knee", "hip"]);
const knee = wave(5, 170, 90);
knee.forEach((k) => m.push({ elbow: 170, knee: k, hip: 170 }));
assert.strictEqual(m.reps, 5);
assert.strictEqual(m.locked, "knee");

// 同時に動く関節があっても二重に数えない
const m2 = new MultiRepCounter(["knee", "hip"]);
wave(5, 170, 90).forEach((k) => m2.push({ knee: k, hip: k - 10 }));
assert.strictEqual(m2.reps, 5, "二重カウントしない");

assert.strictEqual(cheerMessage(7, 10), "7。あと3回！");
assert.strictEqual(cheerMessage(9, 10), "9。あと1回！ラスト！");
assert.strictEqual(cheerMessage(5), "5。ナイス！");
assert.strictEqual(cheerMessage(3), "3");
assert.strictEqual(cheerMessage(10, 10), "目標達成！お疲れさま！");

console.log("ok");

// 二重カウント対策: 大きな可動域の後の小さな揺れは数えない
{
  const c = new RepCounter({ smoothing: 1 });
  let t = 0;
  const feed = (arr) => arr.reduce((n, a) => n + (c.push(a, (t += 100)) ? 1 : 0), 0);
  const full = [170, 150, 120, 90, 60, 90, 120, 150, 170];
  assert.strictEqual(feed(full) + feed(full), 2);
  assert.strictEqual(feed([170, 150, 130, 150, 170]), 0); // 浅い揺れ
  assert.strictEqual(feed(full), 1);
}

{
  const m = new MultiRepCounter(["elbow"]);
  m.adjust(1);
  m.adjust(1);
  m.adjust(-1);
  assert.strictEqual(m.reps, 1);
  m.adjust(-5);
  assert.strictEqual(m.reps, 0);
}
