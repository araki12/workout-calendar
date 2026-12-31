// 種目ライブラリ。初期種目（PRESET_EXERCISES）と、ユーザーが追加・編集した種目（data.exercises）を扱う。
// 計測する関節（joint）はカメラでの回数カウントで使う。none は計測しない種目。
const JOINT_LABELS = {
  auto: "自動（動いた関節）",
  elbow: "ひじ",
  knee: "ひざ",
  hip: "股関節",
  shoulder: "肩",
  none: "計測しない",
};

const ex = (category, name, joint, desc, custom = "") => ({ category, name, joint, desc, custom });
const PRESET_EXERCISES = [
  ex("chest", "ベンチプレス", "elbow", "ベンチに仰向けになりバーを胸まで下ろして押し上げる。肩甲骨を寄せて胸を張る。横から撮ると計測が安定します。"),
  ex("chest", "ダンベルプレス", "elbow", "ダンベルを両手に持ち、胸の高さから真上に押し上げる。ひじを下ろしすぎない。"),
  ex("chest", "ダンベルフライ", "shoulder", "ひじを軽く曲げたまま、腕を弧を描くように開いて閉じる。胸のストレッチを意識。正面から撮影。"),
  ex("chest", "腕立て伏せ", "elbow", "体をまっすぐ保ち、ひじを曲げて胸を床に近づけて押し戻す。横から撮影。"),
  ex("chest", "インクラインプレス", "elbow", "斜めのベンチで行うプレス。胸の上部を鍛える。"),
  ex("chest", "ディップス", "elbow", "平行棒で体を支え、ひじを曲げて体を下げ、押し上げる。胸と二の腕に効く。"),
  ex("shoulder", "ショルダープレス", "elbow", "ダンベル（バー）を肩の高さから頭上に押し上げる。腰を反らさない。"),
  ex("shoulder", "サイドレイズ", "shoulder", "ダンベルを体の横から肩の高さまで持ち上げる。反動を使わない。正面から撮影。"),
  ex("shoulder", "フロントレイズ", "shoulder", "ダンベルを体の前から肩の高さまで持ち上げる。横から撮影。"),
  ex("shoulder", "リアレイズ", "shoulder", "前かがみで、ダンベルを横に開いて肩の後ろ側を鍛える。"),
  ex("shoulder", "アップライトロウ", "elbow", "バーを体に沿って胸の高さまで引き上げる。ひじを手首より高く。"),
  ex("arm", "ダンベルカール", "elbow", "ダンベルを持ち、ひじを体の横に固定したまま持ち上げて下ろす。反動を使わない。"),
  ex("arm", "ダンベルアームカール", "elbow", "ダンベルを片手ずつ（または両手で）カールする基本の二頭筋トレ。"),
  ex("arm", "ハンマーカール", "elbow", "手のひらを向かい合わせにしたまま持ち上げる。上腕筋・腕橈骨筋に効く。"),
  ex("arm", "トライセプスエクステンション", "elbow", "ダンベルを頭上（または頭の後ろ）で曲げ伸ばし、二の腕の裏を鍛える。"),
  ex("arm", "ナローグリップ腕立て", "elbow", "手幅を狭くした腕立て伏せ。三頭筋に効く。横から撮影。"),
  ex("arm", "プレスダウン", "elbow", "ケーブルを押し下げて三頭筋を鍛える。ひじを体の横に固定。"),
  ex("back", "デッドリフト", "hip", "バーを床から腰の高さまで引き上げる。背中をまっすぐ保ち、股関節を使う。横から撮影。"),
  ex("back", "ラットプルダウン", "elbow", "バーを胸に向けて引き下げ、広背筋を鍛える。"),
  ex("back", "ベントオーバーロウ", "elbow", "前かがみでバー（ダンベル）をみぞおちに向けて引く。背中を丸めない。"),
  ex("back", "懸垂", "elbow", "バーにぶら下がり、あごがバーを越えるまで体を引き上げる。"),
  ex("back", "シーテッドロウ", "elbow", "座ってケーブルを胸に向けて引き、肩甲骨を寄せる。"),
  ex("leg", "スクワット", "knee", "足を肩幅に開き、太ももが床と平行になるまで腰を落として立ち上がる。必ず横から撮影してください。"),
  ex("leg", "レッグプレス", "knee", "マシンでプレートを押し出す。ひざを伸ばしきらない。"),
  ex("leg", "ランジ", "knee", "足を前に踏み出して腰を落とし、元に戻る。ひざがつま先より前に出すぎない。横から撮影。"),
  ex("leg", "ルーマニアンデッドリフト", "hip", "ひざを軽く曲げたまま、お尻を引いて上体を倒す。ハムストリングに効く。横から撮影。"),
  ex("leg", "カーフレイズ", "none", "かかとを持ち上げてふくらはぎを鍛える。（カメラ計測は非対応）"),
  ex("other", "プランク", "none", "ひじとつま先で体を一直線に保つ。時間で数える種目なので、カメラ計測は非対応です。", "体幹"),
  ex("other", "クランチ", "hip", "仰向けで上体を丸めて起こし、腹筋を鍛える。横から撮影。", "体幹"),
  ex("other", "レッグレイズ", "hip", "仰向けで脚を揃えて持ち上げ、下腹部を鍛える。横から撮影。", "体幹"),
  ex("other", "バーピー", "auto", "しゃがむ→腕立ての姿勢→ジャンプを繰り返す全身運動。", "有酸素"),
];

// 追加・編集した同名の種目は、初期種目より優先する（初期種目の上書き）
function allExercises() {
  const custom = (data.exercises || []).map((e) => ({ ...e, source: "custom" }));
  const overridden = new Set(custom.map((e) => norm(e.name)));
  const presets = PRESET_EXERCISES.filter((p) => !overridden.has(norm(p.name))).map((p) => ({ ...p, source: "preset" }));
  return [...custom, ...presets];
}

const findExercise = (name) => allExercises().find((e) => norm(e.name) === norm(name)) || null;
const isPresetName = (name) => PRESET_EXERCISES.some((p) => norm(p.name) === norm(name));

// ライブラリにない過去の記録の種目名も選べるようにする
function exercisesFor(category) {
  const list = allExercises().filter((e) => catOf(e.category).id === category);
  const known = new Set(allExercises().map((e) => norm(e.name)));
  const past = new Map();
  for (const entries of Object.values(data.entries)) {
    for (const e of entries) {
      if (catOf(e.category).id === category && e.name && !known.has(norm(e.name))) past.set(norm(e.name), e);
    }
  }
  past.forEach((e) => list.push({ name: e.name, category, joint: null, desc: "", custom: e.custom || "", source: "history" }));
  return list;
}

function guessJoint(name, category) {
  if (/レッグレイズ|クランチ|シットアップ|腹筋|デッドリフト/.test(name)) return "hip";
  if (/レイズ/.test(name)) return "shoulder";
  if (/スクワット|ランジ|レッグ|カーフ/.test(name)) return "knee";
  if (/プランク|バーピー/.test(name)) return "auto";
  if (["chest", "arm", "back", "shoulder"].includes(category)) return "elbow";
  if (category === "leg") return "knee";
  return "auto";
}

const jointOf = (name, category) => findExercise(name)?.joint || guessJoint(name, category);
