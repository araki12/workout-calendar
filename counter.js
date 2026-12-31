// 関節角度の往復から回数を数える。姿勢推定やDOMには依存しない純粋なロジック。
class RepCounter {
  constructor({ minRange = 40, reversal = 15, smoothing = 0.4, minInterval = 500 } = {}) {
    this.minInterval = minInterval;
    this.minRange = minRange;
    this.reversal = reversal;
    this.smoothing = smoothing;
    this.reset();
  }

  reset() {
    this.reps = 0;
    this.smoothed = null;
    this.dir = 0; // 0:未確定 1:上昇中 -1:下降中
    this.ext = null;
    this.lo = null;
    this.hi = null;
    this.lastPeak = null;
    this.pending = false;
    this.target = 0;
    this.avgDepth = null;
    this.lastRepT = -Infinity;
  }

  // 角度を1フレーム分入力し、1回完了したら true を返す
  // t: 時刻(ms)。省略時は連続カウントの間隔チェックをしない
  push(raw, t = null) {
    const a = this.smoothed === null ? raw : this.smoothed + this.smoothing * (raw - this.smoothed);
    this.smoothed = a;

    if (this.dir === 0) {
      this.lo = this.lo === null ? a : Math.min(this.lo, a);
      this.hi = this.hi === null ? a : Math.max(this.hi, a);
      if (a - this.lo > this.reversal) {
        this.dir = 1;
        this.ext = a;
      } else if (this.hi - a > this.reversal) {
        this.dir = -1;
        this.lastPeak = this.hi;
        this.ext = a;
      }
    } else if (this.dir === 1) {
      if (a > this.ext) this.ext = a;
      else if (this.ext - a > this.reversal) {
        this.lastPeak = this.ext;
        this.pending = false;
        this.dir = -1;
        this.ext = a;
      }
    } else if (a < this.ext) {
      this.ext = a;
    } else if (a - this.ext > this.reversal) {
      // 谷を確定。十分な可動域があれば、頂上近くまで戻った時点で1回とする
      // 直近の可動域の半分に満たない小さな揺れは1回と数えない（二重カウント対策）
      const depth = this.lastPeak === null ? 0 : this.lastPeak - this.ext;
      const need = Math.max(this.minRange, this.avgDepth === null ? 0 : 0.5 * this.avgDepth);
      this.pending = depth >= need;
      if (this.pending) {
        this.target = this.ext + 0.8 * depth;
        this.depth = depth;
      }
      this.dir = 1;
      this.ext = a;
    }

    if (this.pending && a >= this.target) {
      this.pending = false;
      if (t !== null && t - this.lastRepT < this.minInterval) return false;
      this.avgDepth = this.avgDepth === null ? this.depth : 0.7 * this.avgDepth + 0.3 * this.depth;
      if (t !== null) this.lastRepT = t;
      this.reps++;
      return true;
    }
    return false;
  }
}

// 複数の関節を同時に見て、最初に1回数えた関節に固定する（種目が分からないとき用）
class MultiRepCounter {
  constructor(joints, minRanges = {}) {
    this.counters = {};
    joints.forEach((j) => (this.counters[j] = new RepCounter({ minRange: minRanges[j] ?? 40 })));
    this.locked = joints.length === 1 ? joints[0] : null;
    this.reps = 0;
  }

  push(angles, t = null) {
    const keys = this.locked ? [this.locked] : Object.keys(this.counters);
    let rep = false;
    for (const k of keys) {
      if (typeof angles[k] !== "number") continue;
      if (this.counters[k].push(angles[k], t) && !rep) {
        rep = true;
        this.locked = k;
      }
    }
    if (rep) this.reps++;
    return rep;
  }

  // 次のセット用。検出状態は保ったまま回数だけ戻す
  resetCount() {
    this.reps = 0;
  }

  // 手動補正（二重カウント・見逃しの修正用）
  adjust(delta) {
    this.reps = Math.max(0, this.reps + delta);
  }
}

// target を省略すると「限界までやる」モード
function cheerMessage(count, target) {
  if (!target) {
    if (count % 10 === 0) return `${count}回！すごい！まだいける！`;
    if (count % 5 === 0) return `${count}。ナイス！`;
    return String(count);
  }
  const left = target - count;
  if (left <= 0) return "目標達成！お疲れさま！";
  if (left === 1) return `${count}。あと1回！ラスト！`;
  if (left <= 3) return `${count}。あと${left}回！`;
  if (count === Math.floor(target / 2)) return `${count}。折り返し！`;
  return String(count);
}

if (typeof module !== "undefined") module.exports = { RepCounter, MultiRepCounter, cheerMessage };
