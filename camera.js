// カメラ + 姿勢推定(MediaPipe)で回数を数える。映像は端末内でのみ処理される。
const POSE_CDN = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14";
const POSE_MODEL =
  "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task";

// 各関節の角度を (A, 頂点B, C) の3点で定義。左右それぞれ。
const CAM_JOINTS = {
  elbow: { label: "ひじ", minRange: 40, sides: [[11, 13, 15], [12, 14, 16]] },
  knee: { label: "ひざ", minRange: 40, sides: [[23, 25, 27], [24, 26, 28]] },
  hip: { label: "股関節", minRange: 30, sides: [[11, 23, 25], [12, 24, 26]] },
  shoulder: { label: "肩", minRange: 40, sides: [[23, 11, 13], [24, 12, 14]] },
};

let poseLandmarker = null;
let poseConnections = [];
let stream = null;
let running = false;
let rafId = 0;
let facing = "user";
let multi = null;
let camSets = [];
let lastVideoTime = -1;
let wakeLock = null;
let phase = "set"; // "set"=カウント中 / "rest"=休憩中
let restStart = 0;
let restTimer = 0;
let restAlerted = false;

const fmtMmSs = (ms) => {
  const s = Math.floor(ms / 1000);
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};

function renderPhase() {
  const resting = phase === "rest";
  $("camPhaseBtn").textContent = resting ? "セット開始" : "休憩開始";
  $("camPhaseBtn").classList.toggle("rest", resting);
  $("camPhase").classList.toggle("rest", resting);
  $("camPhase").textContent = resting ? `休憩 ${fmtMmSs(performance.now() - restStart)}` : `セット${camSets.length + 1}`;
}

function startRest() {
  if (multi.reps > 0) camSets.push(multi.reps);
  multi.resetCount();
  phase = "rest";
  restStart = performance.now();
  restAlerted = false;
  clearInterval(restTimer);
  restTimer = setInterval(() => {
    const target = (Number($("camRest").value) || 0) * 1000;
    if (target && !restAlerted && performance.now() - restStart >= target) {
      restAlerted = true;
      speak("休憩終了。次のセットを始めましょう");
      if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
    }
    renderPhase();
  }, 250);
  speak("休憩開始");
  renderCamCount();
  renderPhase();
}

function startSet() {
  clearInterval(restTimer);
  phase = "set";
  multi.resetCount();
  speak(`セット${camSets.length + 1}、スタート`);
  renderCamCount();
  renderPhase();
}

function newCounter() {
  const joint = $("camJoint").value;
  const minRanges = Object.fromEntries(Object.entries(CAM_JOINTS).map(([k, v]) => [k, v.minRange]));
  multi = new MultiRepCounter(joint === "auto" ? Object.keys(CAM_JOINTS) : [joint], minRanges);
}

function angleDeg(a, b, c) {
  const v1 = [a.x - b.x, a.y - b.y];
  const v2 = [c.x - b.x, c.y - b.y];
  const norm = Math.hypot(...v1) * Math.hypot(...v2);
  if (!norm) return null;
  const cos = (v1[0] * v2[0] + v1[1] * v2[1]) / norm;
  return (Math.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI;
}

// 見えている側の角度を平均する。縦横比を補正するため座標は画素単位にする。
function jointAngles(lm, w, h) {
  const px = (i) => ({ x: lm[i].x * w, y: lm[i].y * h, v: lm[i].visibility ?? 1 });
  const out = {};
  for (const [key, def] of Object.entries(CAM_JOINTS)) {
    const angles = [];
    for (const idx of def.sides) {
      const pts = idx.map(px);
      if (pts.every((p) => p.v >= 0.6)) {
        const a = angleDeg(...pts);
        if (a !== null) angles.push(a);
      }
    }
    if (angles.length) out[key] = angles.reduce((s, x) => s + x, 0) / angles.length;
  }
  return out;
}

let posePromise = null;
// アプリ起動時に先読みしておき、カメラ開始時の待ち時間をなくす
function getPose() {
  posePromise ||= loadPose().catch((e) => {
    posePromise = null;
    throw e;
  });
  return posePromise;
}

async function loadPose() {
  const { PoseLandmarker, FilesetResolver } = await import(`${POSE_CDN}/vision_bundle.mjs`);
  const fileset = await FilesetResolver.forVisionTasks(`${POSE_CDN}/wasm`);
  poseConnections = PoseLandmarker.POSE_CONNECTIONS.filter((c) => c.start >= 11 && c.end >= 11);
  for (const delegate of ["GPU", "CPU"]) {
    try {
      poseLandmarker = await PoseLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: POSE_MODEL, delegate },
        runningMode: "VIDEO",
        numPoses: 1,
      });
      return poseLandmarker;
    } catch (e) {
      if (delegate === "CPU") throw e;
    }
  }
}

const camStatus = (text) => ($("camStatus").textContent = text);

function speak(text) {
  if (!$("camVoice").checked || !("speechSynthesis" in window)) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "ja-JP";
  speechSynthesis.speak(u);
}

function renderCamCount() {
  $("camCount").textContent = multi ? multi.reps : 0;
  $("camSets").textContent = camSets.length ? `完了したセット: ${camSets.join(" / ")} 回` : "";
  renderPhase();
}

function drawPose(lm) {
  const canvas = $("camCanvas");
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (!lm) return;
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#22d3ee";
  for (const { start, end } of poseConnections) {
    ctx.beginPath();
    ctx.moveTo(lm[start].x * canvas.width, lm[start].y * canvas.height);
    ctx.lineTo(lm[end].x * canvas.width, lm[end].y * canvas.height);
    ctx.stroke();
  }
  ctx.fillStyle = "#facc15";
  for (let i = 11; i < lm.length; i++) {
    ctx.beginPath();
    ctx.arc(lm[i].x * canvas.width, lm[i].y * canvas.height, 4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function adjustCount(delta) {
  if (!multi || phase !== "set") return;
  multi.adjust(delta);
  if (navigator.vibrate) navigator.vibrate(30);
  renderCamCount();
}

function onRep() {
  speak(cheerMessage(multi.reps));
  if (navigator.vibrate) navigator.vibrate(50);
  renderCamCount();
}

function onFrame() {
  if (!running) return;
  const video = $("camVideo");
  if (video.readyState >= 2 && video.currentTime !== lastVideoTime) {
    lastVideoTime = video.currentTime;
    const lm = poseLandmarker.detectForVideo(video, performance.now()).landmarks?.[0];
    drawPose(lm);
    if (!lm) camStatus("体が映っていません。全身が映る位置に調整してください");
    else {
      const angles = jointAngles(lm, video.videoWidth, video.videoHeight);
      if (!Object.keys(angles).length) camStatus("関節が見えません。体の向きやカメラ位置を調整してください");
      else if (phase === "rest") camStatus("休憩中…（準備ができたら「セット開始」）");
      else {
        camStatus("カウント中… 限界までどうぞ！");
        if (multi.push(angles, performance.now())) onRep();
      }
    }
  }
  rafId = requestAnimationFrame(onFrame);
}

async function startCamera() {
  try {
    camStatus("カメラを起動中…");
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: facing, width: { ideal: 640 }, height: { ideal: 480 } },
      audio: false,
    });
    const video = $("camVideo");
    video.srcObject = stream;
    await video.play();
    const mirror = facing === "user";
    video.classList.toggle("mirror", mirror);
    $("camCanvas").classList.toggle("mirror", mirror);
    $("camCanvas").width = video.videoWidth;
    $("camCanvas").height = video.videoHeight;
    if (!poseLandmarker) camStatus("姿勢モデルを読み込み中…");
    await getPose();
    if (!multi) newCounter();
    running = true;
    $("camToggle").textContent = "カメラ停止";
    wakeLock = (await navigator.wakeLock?.request("screen").catch(() => null)) || null;
    if (phase === "set") speak(`セット${camSets.length + 1}、スタート`);
    onFrame();
  } catch (e) {
    stopCamera();
    const messages = {
      NotAllowedError: "カメラの使用が許可されていません。ブラウザの設定で許可してください。",
      NotFoundError: "カメラが見つかりません。",
    };
    camStatus(messages[e.name] || `開始できませんでした: ${e.message || e.name}（カメラはHTTPSでのみ使えます。姿勢モデルの読み込みにはネット接続が必要です）`);
  }
}

function stopCamera() {
  running = false;
  cancelAnimationFrame(rafId);
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
  $("camVideo").srcObject = null;
  wakeLock?.release().catch(() => {});
  wakeLock = null;
  if ("speechSynthesis" in window) speechSynthesis.cancel();
  $("camToggle").textContent = "カメラ開始";
  drawPose(null);
}

function openCamera() {
  const name = getExerciseName();
  const joint = jointOf(name, $("category").value);
  $("camName").textContent = name || "（種目名未入力）";
  $("camJoint").value = joint;
  camSets = [];
  phase = "set";
  clearInterval(restTimer);
  newCounter();
  renderCamCount();
  renderPhase();
  camStatus("全身（または動かす部位）が映るようにスマホを置いて、「開始」を押してください");
  $("camDialog").showModal();
}

function finishCamera() {
  if (phase === "set" && multi && multi.reps > 0) camSets.push(multi.reps);
  clearInterval(restTimer);
  stopCamera();
  if (camSets.length) {
    $("reps").value = Math.round(camSets.reduce((s, x) => s + x, 0) / camSets.length);
    $("sets").value = camSets.length;
  }
  $("camDialog").close();
}

function preloadPose() {
  if (!navigator.onLine || !navigator.mediaDevices?.getUserMedia) return;
  const go = () => getPose().catch(() => {});
  if ("requestIdleCallback" in window) requestIdleCallback(go, { timeout: 4000 });
  else setTimeout(go, 1500);
}

function initCamera() {
  preloadPose();
  $("camBtn").onclick = openCamera;
  $("camJoint").onchange = () => {
    newCounter();
    renderCamCount();
  };
  $("camToggle").onclick = () => (running ? stopCamera() : startCamera());
  $("camFlip").onclick = async () => {
    facing = facing === "user" ? "environment" : "user";
    if (running) {
      stopCamera();
      await startCamera();
    }
  };
  $("camMinus").onclick = () => adjustCount(-1);
  $("camPlus").onclick = () => adjustCount(1);
  $("camPhaseBtn").onclick = () => (phase === "set" ? startRest() : startSet());
  $("camDone").onclick = finishCamera;
  $("camClose").onclick = () => $("camDialog").close();
  $("camDialog").addEventListener("close", () => {
    clearInterval(restTimer);
    stopCamera();
  });
}
