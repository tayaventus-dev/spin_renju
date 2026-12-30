import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RotatingRenju, SIZE } from "./game.js";

// -------------------------
// ゲーム本体
// -------------------------

let game = new RotatingRenju();

const container = document.getElementById("game-container");
const statusElement = document.getElementById("game-status");
const messageElement = document.getElementById("message");

const turnActionsElement =
  document.getElementById("turn-actions");

const dropButton = document.getElementById("drop-button");
const dropGrid = document.getElementById("drop-grid");
const positionGuide = document.getElementById("position-guide");
const selectedPositionElement =
  document.getElementById("selected-position");

const resetViewButton =
  document.getElementById("reset-view-button");

let selectedPosition = null;
let isAnimating = false;
let matchMode = "pvp";
let cpuLoopRunning = false;
let gameStarted = false;

const homeScreen = document.getElementById("home-screen");
const resultScreen = document.getElementById("result-screen");
const gameLayout = document.getElementById("game-layout");
const startGameButton = document.getElementById("start-game-button");
const resultTitle = document.getElementById("result-title");
const resultDetail = document.getElementById("result-detail");
const matchModeLabel = document.getElementById("match-mode-label");
const modeButtons = [...document.querySelectorAll("[data-mode]")];


// -------------------------
// Three.js 基本設定
// -------------------------

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x202431);

const camera = new THREE.PerspectiveCamera(
  45,
  container.clientWidth / container.clientHeight,
  0.1,
  100
);

camera.position.set(0, 10, 14);

const renderer = new THREE.WebGLRenderer({
  antialias: true
});

renderer.setSize(
  container.clientWidth,
  container.clientHeight
);

renderer.setPixelRatio(
  Math.min(window.devicePixelRatio, 2)
);

container.appendChild(renderer.domElement);

// -------------------------
// カメラ操作
// -------------------------

const controls = new OrbitControls(camera, renderer.domElement);

controls.enableDamping = true;
controls.target.set(0, 0, 0);
controls.minDistance = 7;
controls.maxDistance = 25;

// ホイールによるズームを無効化
controls.enableZoom = false;

// スマホでは視点回転を無効化し、スワイプをゲーム内回転に割り当てる。
const mobileInputQuery = window.matchMedia("(max-width: 760px)");
function syncInputMode() {
  controls.enableRotate = !mobileInputQuery.matches;
}
syncInputMode();

// この位置を視点リセットの基準にする
controls.update();
controls.saveState();

// 番号付け専用のカメラを初期視点で固定
const numberingCamera = camera.clone();
numberingCamera.updateMatrixWorld(true);

// ゲーム開始時のカメラ視点を固定保存
camera.lookAt(controls.target);
camera.updateMatrixWorld(true);

// -------------------------
// 視点リセット
// -------------------------

resetViewButton.addEventListener("click", () => {
  controls.reset();
});

// -------------------------
// ズーム操作
// -------------------------

document.getElementById("zoom-in-button")
  .addEventListener("click", () => {
    camera.position.sub(
      controls.target
    ).multiplyScalar(0.85).add(
      controls.target
    );

    controls.update();
  });

document.getElementById("zoom-out-button")
  .addEventListener("click", () => {
    camera.position.sub(
      controls.target
    ).multiplyScalar(1.15).add(
      controls.target
    );

    controls.update();
  });

// -------------------------
// ライト
// -------------------------

scene.add(
  new THREE.AmbientLight(0xffffff, 1.5)
);

const directionalLight = new THREE.DirectionalLight(
  0xffffff,
  2
);

directionalLight.position.set(5, 10, 7);
scene.add(directionalLight);

// -------------------------
// 盤面グループ
// -------------------------

const boardGroup = new THREE.Group();
scene.add(boardGroup);

// -------------------------
// 回転方向ガイド（立方体の外側）
// -------------------------

// ガイドはboardGroupの外に配置する。
// 立方体が回転しても方向表示は初期視点を基準に固定し、
// 回転ボタン「前・後・左・右」と対応させる。
const directionGuideGroup = new THREE.Group();
scene.add(directionGuideGroup);

const guideArrowMaterial = new THREE.MeshBasicMaterial({
  color: 0x8fc8ff,
  depthTest: false,
  depthWrite: false
});

const directionGuides = [];

function addDirectionGuide(label, position, direction) {
  const arrow = new THREE.ArrowHelper(
    direction.clone().normalize(),
    position,
    1.15,
    0x8fc8ff,
    0.34,
    0.22
  );

  // 矢印はカメラから見て奥側でも表示し、透明度で前後関係を表現する
  for (const material of [arrow.line.material, arrow.cone.material]) {
    material.transparent = true;
    material.depthTest = false;
    material.depthWrite = false;
    material.opacity = 1;
  }
  arrow.line.renderOrder = 30;
  arrow.cone.renderOrder = 30;
  directionGuideGroup.add(arrow);

  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 96;
  const context = canvas.getContext("2d");
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = "rgba(15, 20, 32, 0.88)";
  context.strokeStyle = "rgba(143, 200, 255, 0.95)";
  context.lineWidth = 5;
  context.beginPath();
  context.roundRect(5, 5, 246, 86, 18);
  context.fill();
  context.stroke();
  context.fillStyle = "#ffffff";
  context.font = "bold 48px sans-serif";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(label, 128, 49);

  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const spriteMaterial = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    opacity: 1
  });
  const sprite = new THREE.Sprite(spriteMaterial);
  sprite.position.copy(position).addScaledVector(direction, 1.42);
  sprite.scale.set(1.08, 0.42, 1);
  sprite.renderOrder = 31;
  directionGuideGroup.add(sprite);

  directionGuides.push({
    direction: direction.clone().normalize(),
    materials: [arrow.line.material, arrow.cone.material, spriteMaterial]
  });
}

// 初期カメラ視点を基準とした前後左右。
addDirectionGuide("前", new THREE.Vector3(0, 0, 3.35), new THREE.Vector3(0, 0, 1));
addDirectionGuide("後", new THREE.Vector3(0, 0, -3.35), new THREE.Vector3(0, 0, -1));
addDirectionGuide("左", new THREE.Vector3(-3.35, 0, 0), new THREE.Vector3(-1, 0, 0));
addDirectionGuide("右", new THREE.Vector3(3.35, 0, 0), new THREE.Vector3(1, 0, 0));

// カメラに対する各方向の向きから、立方体の奥側にあるガイドを薄くする。
function updateDirectionGuideVisibility() {
  const cameraDirection = camera.position.clone()
    .sub(controls.target)
    .normalize();

  for (const guide of directionGuides) {
    const facing = guide.direction.dot(cameraDirection);

    let opacity = 1;
    if (facing < -0.15) {
      opacity = 0.22;
    } else if (facing < 0.15) {
      opacity = 0.55;
    }

    for (const material of guide.materials) {
      material.opacity = opacity;
      material.needsUpdate = true;
    }
  }
}

const ballGroup = new THREE.Group();
boardGroup.add(ballGroup);

// 投入位置番号の表示グループ
const dropLabelGroup = new THREE.Group();
boardGroup.add(dropLabelGroup);

const dropLabels = [];

// -------------------------
// 格子の作成
// -------------------------

const outerMaterial = new THREE.LineBasicMaterial({
  color: 0xffffff
});

function addLine(start, end, material = outerMaterial) {
  // 論理座標 (X,Y,Z) をThree.js座標 (X,Z,Y) に変換
  const geometry = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(start[0], start[2], start[1]),
    new THREE.Vector3(end[0], end[2], end[1])
  ]);

  const line = new THREE.Line(geometry, material);
  boardGroup.add(line);
}

// 外側6面の格子線のみを作成する。
// 立方体の内部を通る線は描画しない。

// X方向：Y面またはZ面の外側にある線
for (let y = 0; y <= SIZE; y++) {
  for (let z = 0; z <= SIZE; z++) {
    if (y !== 0 && y !== SIZE && z !== 0 && z !== SIZE) {
      continue;
    }

    addLine(
      [-3, y - 3, z - 3],
      [3, y - 3, z - 3]
    );
  }
}

// Y方向：X面またはZ面の外側にある線
for (let x = 0; x <= SIZE; x++) {
  for (let z = 0; z <= SIZE; z++) {
    if (x !== 0 && x !== SIZE && z !== 0 && z !== SIZE) {
      continue;
    }

    addLine(
      [x - 3, -3, z - 3],
      [x - 3, 3, z - 3]
    );
  }
}

// Z方向：X面またはY面の外側にある線
for (let x = 0; x <= SIZE; x++) {
  for (let y = 0; y <= SIZE; y++) {
    if (x !== 0 && x !== SIZE && y !== 0 && y !== SIZE) {
      continue;
    }

    addLine(
      [x - 3, y - 3, -3],
      [x - 3, y - 3, 3]
    );
  }
}

// -------------------------
// 球の設定
// -------------------------

const ballGeometry = new THREE.SphereGeometry(
  0.38,
  32,
  32
);

const playerMaterials = {
  1: new THREE.MeshStandardMaterial({
    color: 0x3182ce,
    roughness: 0.3
  }),

  2: new THREE.MeshStandardMaterial({
    color: 0xed8936,
    roughness: 0.3
  })
};

// -------------------------
// アニメーション共通処理
// -------------------------

function easeInOutCubic(t) {
  return t < 0.5
    ? 4 * t * t * t
    : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function animateValue(duration, onUpdate) {
  return new Promise(resolve => {
    const start = performance.now();

    function frame(now) {
      const raw = Math.min((now - start) / duration, 1);
      onUpdate(easeInOutCubic(raw));

      if (raw < 1) {
        requestAnimationFrame(frame);
      } else {
        resolve();
      }
    }

    requestAnimationFrame(frame);
  });
}

function setAnimationLock(locked) {
  isAnimating = locked;
  controls.enabled = !locked;

  document.querySelectorAll("[data-rotation]").forEach(button => {
    button.disabled = locked || game.gameOver || game.turnActions.rotation;
  });

  dropButton.disabled =
    locked || game.gameOver || game.turnActions.drop ||
    selectedPosition === null;

  dropGrid.querySelectorAll("button").forEach(button => {
    button.disabled = locked || button.disabled;
  });
}

function getBoardTargets() {
  const targets = [];

  for (let z = 0; z < SIZE; z++) {
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        const player = game.board[z][y][x];

        if (player !== null) {
          targets.push({
            player,
            position: new THREE.Vector3(x - 2.5, z - 2.5, y - 2.5)
          });
        }
      }
    }
  }

  return targets;
}

async function animateBallsToBoard() {
  const targets = getBoardTargets();
  const balls = [...ballGroup.children];
  const usedTargets = new Set();
  const moves = [];

  // 同じ色の球のうち、現在位置に最も近いマスへ対応付ける
  for (const ball of balls) {
    let bestIndex = -1;
    let bestDistance = Infinity;

    for (let i = 0; i < targets.length; i++) {
      if (usedTargets.has(i) || targets[i].player !== ball.userData.player) {
        continue;
      }

      const distance = ball.position.distanceToSquared(targets[i].position);

      if (distance < bestDistance) {
        bestDistance = distance;
        bestIndex = i;
      }
    }

    if (bestIndex >= 0) {
      usedTargets.add(bestIndex);
      moves.push({
        ball,
        start: ball.position.clone(),
        end: targets[bestIndex].position.clone()
      });
    }
  }

  await animateValue(480, t => {
    for (const move of moves) {
      move.ball.position.lerpVectors(move.start, move.end, t);
    }
  });
}

async function animateCubeRotation(previousMatrix, targetMatrix) {
  const startPosition = new THREE.Vector3();
  const startQuaternion = new THREE.Quaternion();
  const startScale = new THREE.Vector3();
  const endPosition = new THREE.Vector3();
  const endQuaternion = new THREE.Quaternion();
  const endScale = new THREE.Vector3();

  previousMatrix.decompose(startPosition, startQuaternion, startScale);
  targetMatrix.decompose(endPosition, endQuaternion, endScale);

  boardGroup.position.copy(startPosition);
  boardGroup.quaternion.copy(startQuaternion);
  boardGroup.scale.copy(startScale);
  boardGroup.matrixAutoUpdate = true;
  boardGroup.updateMatrix();

  await animateValue(650, t => {
    boardGroup.position.lerpVectors(startPosition, endPosition, t);
    boardGroup.quaternion.slerpQuaternions(
      startQuaternion,
      endQuaternion,
      t
    );
    boardGroup.scale.lerpVectors(startScale, endScale, t);
  });

  boardGroup.position.copy(endPosition);
  boardGroup.quaternion.copy(endQuaternion);
  boardGroup.scale.copy(endScale);
  boardGroup.updateMatrix();
  boardGroup.matrix.copy(targetMatrix);
  boardGroup.matrixAutoUpdate = false;

  // 回転後の重力方向に合わせ、必要な球だけを新しい配置へ移動
  await animateBallsToBoard();
}

async function animateNewBall(player, targetPosition) {
  const ball = new THREE.Mesh(
    ballGeometry,
    playerMaterials[player]
  );

  ball.userData.player = player;

  const gravity = game.gravity;
  const outward = new THREE.Vector3(
    -gravity.x,
    -gravity.z,
    -gravity.y
  ).normalize();

  ball.position.copy(targetPosition).addScaledVector(outward, 3.2);
  ballGroup.add(ball);

  const start = ball.position.clone();

  await animateValue(550, t => {
    ball.position.lerpVectors(start, targetPosition, t);
  });

  ball.position.copy(targetPosition);
}

// -------------------------
// ゲーム盤面を3D表示
// -------------------------

function updateBalls() {
  // 古い球を削除
  while (ballGroup.children.length > 0) {
    ballGroup.remove(ballGroup.children[0]);
  }

  // game.js の盤面を読み取る
  for (let z = 0; z < SIZE; z++) {
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        const player = game.board[z][y][x];

        if (player === null) {
          continue;
        }

        const ball = new THREE.Mesh(
          ballGeometry,
          playerMaterials[player]
        );

        ball.userData.player = player;

        ball.position.set(
          x - 2.5,
          z - 2.5,
          y - 2.5
        );

        ballGroup.add(ball);
      }
    }
  }
}

// -------------------------
// 立方体の向きを3D表示に反映
// -------------------------

function updateOrientation() {
  const O = game.orientation;

  // 論理座標からThree.js座標への変換
  function logicalToThree(v) {
    return new THREE.Vector3(v.x, v.z, v.y);
  }

  function multiplyVector(matrix, v) {
    return {
      x: matrix[0][0] * v.x +
         matrix[0][1] * v.y +
         matrix[0][2] * v.z,

      y: matrix[1][0] * v.x +
         matrix[1][1] * v.y +
         matrix[1][2] * v.z,

      z: matrix[2][0] * v.x +
         matrix[2][1] * v.y +
         matrix[2][2] * v.z
    };
  }

  // Three.jsのX軸は論理X軸
  const xAxis = logicalToThree(
    multiplyVector(O, { x: 1, y: 0, z: 0 })
  );

  // Three.jsのY軸は論理Z軸
  const yAxis = logicalToThree(
    multiplyVector(O, { x: 0, y: 0, z: 1 })
  );

  // Three.jsのZ軸は論理Y軸
  const zAxis = logicalToThree(
    multiplyVector(O, { x: 0, y: 1, z: 0 })
  );

  const matrix = new THREE.Matrix4();

  matrix.set(
    xAxis.x, yAxis.x, zAxis.x, 0,
    xAxis.y, yAxis.y, zAxis.y, 0,
    xAxis.z, yAxis.z, zAxis.z, 0,
    0,       0,       0,       1
  );

  boardGroup.matrix.copy(matrix);
  boardGroup.matrixAutoUpdate = false;
}

// -------------------------
// 3D投入位置番号の作成
// -------------------------

function createDropLabels() {
  while (dropLabelGroup.children.length > 0) {
    const label = dropLabelGroup.children[0];
    dropLabelGroup.remove(label);

    label.geometry.dispose();
    label.material.map?.dispose();
    label.material.dispose();
  }

  dropLabels.length = 0;

  for (let i = 0; i < SIZE * SIZE; i++) {
    const canvas = document.createElement("canvas");
    // 画面上で拡大しても数字がぼやけにくい解像度にする
    canvas.width = 512;
    canvas.height = 512;

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.anisotropy = renderer.capabilities.getMaxAnisotropy();

    const material = new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide
    });

    // カメラを向くSpriteではなく、盤面の面に沿う平面メッシュにする
    const label = new THREE.Mesh(
      new THREE.PlaneGeometry(0.78, 0.78),
      material
    );

    label.userData.number = i + 1;

    dropLabelGroup.add(label);
    dropLabels.push(label);
  }
}


// -------------------------
// 投入位置番号の並び順を取得
// -------------------------

function getNumberedEntries() {
  const entries = [];

  // 盤面の回転を最新状態に更新
  boardGroup.updateMatrixWorld(true);
  numberingCamera.updateMatrixWorld(true);

  // 36か所の投入位置を取得
  for (let a = 0; a < SIZE; a++) {
    for (let b = 0; b < SIZE; b++) {
      const positions = game.getLinePositions(a, b);
      const entry = positions[0];

      const localPosition = new THREE.Vector3(
        entry.x - 2.5,
        entry.z - 2.5,
        entry.y - 2.5
      );

      // 立方体の回転を反映したワールド座標
      const worldPosition = boardGroup.localToWorld(
        localPosition.clone()
      );

      // 初期カメラ視点での画面座標
      const screenPosition = worldPosition.clone()
        .project(numberingCamera);

      entries.push({
        a,
        b,
        entry,
        localPosition,
        screenX: screenPosition.x,
        screenY: screenPosition.y
      });
    }
  }

  // 画面上の左上から右下へ並べる
  entries.sort((p1, p2) => {
    if (Math.abs(p1.screenY - p2.screenY) > 0.001) {
      return p2.screenY - p1.screenY;
    }

    return p1.screenX - p2.screenX;
  });

  return entries;
}

// -------------------------
// 投入位置番号の更新
// -------------------------

function updateDropLabels() {
  const gravity = game.gravity;

  let outward;

  if (gravity.x !== 0) {
    outward = new THREE.Vector3(-gravity.x, 0, 0);
  } else if (gravity.y !== 0) {
    outward = new THREE.Vector3(0, 0, -gravity.y);
  } else {
    outward = new THREE.Vector3(0, -gravity.z, 0);
  }

  const entries = getNumberedEntries();

  for (let i = 0; i < dropLabels.length; i++) {
    const label = dropLabels[i];
    const item = entries[i];

    const { a, b, entry } = item;

    const blocked = game.getCell(entry) !== null;

    const selected = selectedPosition === i + 1;

    label.position.copy(item.localPosition);
    label.position.addScaledVector(outward, 0.55);

    // 平面の表側を投入面の外側へ向ける。
    // さらに、数字の上方向が初期カメラの画面上方向と一致するように
    // 面内の回転も補正する。これにより立方体を回転しても数字が逆さにならない。
    const normal = outward.clone().normalize();

    // 初期カメラの「画面上方向」を盤面ローカル座標へ変換
    const cameraUpWorld = new THREE.Vector3(0, 1, 0)
      .applyQuaternion(numberingCamera.quaternion)
      .normalize();

    const inverseBoardMatrix = boardGroup.matrixWorld.clone().invert();
    const upLocal = cameraUpWorld
      .transformDirection(inverseBoardMatrix);

    // 上方向をラベル面に投影
    upLocal.addScaledVector(normal, -upLocal.dot(normal));

    // カメラ上方向と面の法線がほぼ平行な場合の代替方向
    if (upLocal.lengthSq() < 0.0001) {
      upLocal.set(0, 1, 0);
      upLocal.addScaledVector(normal, -upLocal.dot(normal));

      if (upLocal.lengthSq() < 0.0001) {
        upLocal.set(1, 0, 0);
        upLocal.addScaledVector(normal, -upLocal.dot(normal));
      }
    }

    upLocal.normalize();

    // Three.jsの平面ローカル軸を、右・上・表向きの順で設定
    const rightLocal = upLocal.clone().cross(normal).normalize();
    const correctedUp = normal.clone().cross(rightLocal).normalize();
    const labelBasis = new THREE.Matrix4().makeBasis(
      rightLocal,
      correctedUp,
      normal
    );

    label.quaternion.setFromRotationMatrix(labelBasis);

    // 番号と投入位置の対応を保存
    label.userData.a = a;
    label.userData.b = b;
    label.userData.number = i + 1;

    const canvas = label.material.map.image;
    const ctx = canvas.getContext("2d");

    ctx.clearRect(0, 0, 512, 512);

    // 円形ではなく角丸プレートにして、遠近感があっても数字を読み取りやすくする
    const plateX = 24;
    const plateY = 24;
    const plateSize = 464;
    const radius = 92;

    ctx.beginPath();
    ctx.moveTo(plateX + radius, plateY);
    ctx.lineTo(plateX + plateSize - radius, plateY);
    ctx.quadraticCurveTo(plateX + plateSize, plateY, plateX + plateSize, plateY + radius);
    ctx.lineTo(plateX + plateSize, plateY + plateSize - radius);
    ctx.quadraticCurveTo(plateX + plateSize, plateY + plateSize, plateX + plateSize - radius, plateY + plateSize);
    ctx.lineTo(plateX + radius, plateY + plateSize);
    ctx.quadraticCurveTo(plateX, plateY + plateSize, plateX, plateY + plateSize - radius);
    ctx.lineTo(plateX, plateY + radius);
    ctx.quadraticCurveTo(plateX, plateY, plateX + radius, plateY);
    ctx.closePath();

    ctx.fillStyle = blocked
      ? "rgba(48, 55, 68, 0.98)"
      : selected
        ? "#1769d2"
        : "rgba(12, 20, 34, 0.98)";
    ctx.fill();

    ctx.strokeStyle = blocked ? "#8993a3" : selected ? "#b9dcff" : "#ffffff";
    ctx.lineWidth = 18;
    ctx.stroke();

    ctx.fillStyle = blocked ? "#c5ccd6" : "#ffffff";
    ctx.font = "800 300px Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.shadowColor = "rgba(0, 0, 0, 0.45)";
    ctx.shadowBlur = 10;
    ctx.fillText(String(i + 1), 256, 260);
    ctx.shadowBlur = 0;

    label.material.map.needsUpdate = true;

    // 盤面上の番号は表示専用
    label.userData.disabled = true;
    label.renderOrder = 20;
  }
}

// -------------------------
// 投入位置の座標軸表示
// -------------------------

function updatePositionLabels() {
  const gravity = game.gravity;

  let axisA;
  let axisB;

  if (gravity.x !== 0) {
    axisA = "Y";
    axisB = "Z";
  } else if (gravity.y !== 0) {
    axisA = "X";
    axisB = "Z";
  } else {
    axisA = "X";
    axisB = "Y";
  }

  labelA.textContent = `A（${axisA}軸）`;
  labelB.textContent = `B（${axisB}軸）`;

  positionGuide.textContent =
    `投入位置：${axisA}軸と${axisB}軸の座標を指定します。`;
}

// -------------------------
// 投入位置選択UI
// -------------------------

function getAxisLabels() {
  const gravity = game.gravity;

  if (gravity.x !== 0) {
    return { a: "Y", b: "Z" };
  }

  if (gravity.y !== 0) {
    return { a: "X", b: "Z" };
  }

  return { a: "X", b: "Y" };
}



function updateDropGrid() {
  dropGrid.innerHTML = "";

  positionGuide.textContent =
    "投入したい位置の番号を選択してください。";

  const entries = getNumberedEntries();

  entries.forEach((item, index) => {
    const number = index + 1;
    const blocked = game.getCell(item.entry) !== null;
    const selected = selectedPosition === number;

    const button = document.createElement("button");

    button.type = "button";
    button.className = "drop-cell";
    button.textContent = number;

    if (selected) {
      button.classList.add("selected");
    }

    button.disabled =
      isAnimating ||
      blocked ||
      game.gameOver ||
      isCpuPlayer(game.currentPlayer) ||
      game.turnActions.drop;

    button.addEventListener("click", () => {
      selectedPosition = number;
      updateDropGrid();
    });

    dropGrid.appendChild(button);
  });

  if (selectedPosition !== null) {
    selectedPositionElement.textContent =
      `選択中：${selectedPosition}番`;
  } else {
    selectedPositionElement.textContent =
      "投入位置：未選択";
  }

  dropButton.disabled =
    isAnimating ||
    game.gameOver ||
    game.turnActions.drop ||
    selectedPosition === null;

  updateDropLabels();
}

function getPlayerLabel(player) {
  if (matchMode === "pvc" && player === 2) return "CPU";
  if (matchMode === "cvc") return `CPU${player}`;
  return `${player}P`;
}

function showResult(result) {
  if (!result || !result.gameOver) return;
  const gameResult = result.result || game.result;
  if (!gameResult) return;

  resultTitle.textContent = gameResult.draw
    ? "引き分け！"
    : `${getPlayerLabel(gameResult.winner)}の勝利！`;

  const counts = gameResult.lines
    ? `1P側：${gameResult.lines[1].length}本 ／ 2P側：${gameResult.lines[2].length}本`
    : "";
  const reason = gameResult.reason === "board-full"
    ? "盤面が満杯になりました。"
    : gameResult.draw
      ? "勝利ライン数が同じです。"
      : "五つ以上の球が一直線に揃いました。";
  resultDetail.textContent = [reason, counts].filter(Boolean).join("\n");
  resultScreen.classList.remove("hidden");
  gameLayout.classList.add("game-finished");
}

function isCpuPlayer(player) {
  return matchMode === "cvc" || (matchMode === "pvc" && player === 2);
}

function getRandomRotation() {
  const directions = ["forward", "backward", "left", "right"];
  return directions[Math.floor(Math.random() * directions.length)];
}

function getAvailableDropNumber() {
  const entries = getNumberedEntries();
  const available = entries
    .map((entry, index) => ({ entry, number: index + 1 }))
    .filter(item => game.getCell(item.entry.entry) === null);
  if (!available.length) return null;
  return available[Math.floor(Math.random() * available.length)].number;
}

async function runCpuLoop() {
  if (cpuLoopRunning || !gameStarted || !isCpuPlayer(game.currentPlayer)) return;
  cpuLoopRunning = true;
  try {
    while (gameStarted && !game.gameOver && isCpuPlayer(game.currentPlayer)) {
      await new Promise(resolve => setTimeout(resolve, matchMode === "cvc" ? 450 : 650));
      if (game.gameOver || !gameStarted) break;
      await executeRotation(getRandomRotation());
      if (game.gameOver || !gameStarted) break;
      const number = getAvailableDropNumber();
      if (number === null) break;
      await executeDrop(number);
      if (matchMode === "cvc" && !game.gameOver) {
        await new Promise(resolve => setTimeout(resolve, 350));
      }
    }
  } finally {
    cpuLoopRunning = false;
  }
}

function resetBoardView() {
  selectedPosition = null;
  messageElement.textContent = "";
  while (ballGroup.children.length > 0) {
    const ball = ballGroup.children[0];
    ballGroup.remove(ball);
    ball.geometry?.dispose();
  }
  updateOrientation();
  updateBalls();
  controls.reset();
  refreshDisplay();
}

function startMatch(mode = matchMode) {
  matchMode = mode;
  game = new RotatingRenju();
  gameStarted = true;
  cpuLoopRunning = false;
  selectedPosition = null;
  homeScreen.classList.add("hidden");
  resultScreen.classList.add("hidden");
  gameLayout.classList.remove("hidden", "game-finished");
  matchModeLabel.textContent = mode === "pvc" ? "1P vs CPU" :
    mode === "cvc" ? "CPU vs CPU" : "1P vs 2P";
  resetBoardView();
  if (isCpuPlayer(game.currentPlayer)) runCpuLoop();
}

// -------------------------
// ゲーム状態の画面表示
// -------------------------

function updateStatus() {
  const state = game.getGameState();

  if (state.gameOver) {
    if (state.result.draw) {
      statusElement.textContent = "引き分け";
    } else {
      statusElement.textContent =
        `プレイヤー${state.result.winner}の勝利！`;
    }

    turnActionsElement.textContent = "ゲーム終了";
  } else {
    statusElement.textContent =
      `${getPlayerLabel(state.currentPlayer)}の手番`;

    const remaining = [];

    if (!state.rotationDone) {
      remaining.push("回転");
    }

    if (!state.dropDone) {
      remaining.push("球投入");
    }

    turnActionsElement.textContent =
      `残りの操作：${remaining.join("・")}`;
  }

  // 使用済み操作ボタンを無効化
  document.querySelectorAll("[data-rotation]").forEach(button => {
    button.disabled =
      isAnimating || state.gameOver || isCpuPlayer(state.currentPlayer) || state.rotationDone;
  });

  dropButton.disabled =
    isAnimating || state.gameOver || isCpuPlayer(state.currentPlayer) || state.dropDone;

  updateDropGrid();
}

// -------------------------
// 表示をまとめて更新
// -------------------------

function refreshDisplay() {
  updateOrientation();
  updateBalls();
  updateStatus();
}

// -------------------------
// 対戦操作（人間・CPU共通）
// -------------------------

async function executeRotation(direction) {
  if (isAnimating || game.gameOver) return;
  const previousMatrix = boardGroup.matrix.clone();
  const result = game.playRotation(direction);
  messageElement.textContent = result.success
    ? (result.turnCompleted ? "" : "立方体を回転しました")
    : result.message;
  if (!result.success) {
    refreshDisplay();
    return;
  }

  updateOrientation();
  const targetMatrix = boardGroup.matrix.clone();
  boardGroup.matrix.copy(previousMatrix);
  boardGroup.matrixAutoUpdate = false;
  setAnimationLock(true);
  updateStatus();
  try {
    await animateCubeRotation(previousMatrix, targetMatrix);
  } finally {
    setAnimationLock(false);
    updateStatus();
  }
  if (result.gameOver) {
    showResult(result);
  } else if (result.turnCompleted && isCpuPlayer(game.currentPlayer)) {
    runCpuLoop();
  }
}

async function executeDrop(number) {
  if (isAnimating || game.gameOver || number === null) return;
  const previousBoard = game.board.map(layer => layer.map(row => [...row]));
  const selectedEntry = getNumberedEntries()[number - 1];
  if (!selectedEntry) return;

  const result = game.playDrop(selectedEntry.a, selectedEntry.b);
  messageElement.textContent = result.success
    ? (result.turnCompleted ? "" : "球を投入しました")
    : result.message;
  if (!result.success) {
    refreshDisplay();
    return;
  }

  selectedPosition = null;
  let newBall = null;
  for (let z = 0; z < SIZE && !newBall; z++) {
    for (let y = 0; y < SIZE && !newBall; y++) {
      for (let x = 0; x < SIZE; x++) {
        if (previousBoard[z][y][x] === null && game.board[z][y][x] !== null) {
          newBall = {
            player: game.board[z][y][x],
            position: new THREE.Vector3(x - 2.5, z - 2.5, y - 2.5)
          };
          break;
        }
      }
    }
  }

  setAnimationLock(true);
  updateStatus();
  try {
    if (newBall) await animateNewBall(newBall.player, newBall.position);
  } finally {
    setAnimationLock(false);
    updateStatus();
  }

  if (result.gameOver) {
    showResult(result);
  } else if (result.turnCompleted && isCpuPlayer(game.currentPlayer)) {
    runCpuLoop();
  }
}

document.querySelectorAll("[data-rotation]").forEach(button => {
  button.addEventListener("click", async () => {
    if (!gameStarted || isCpuPlayer(game.currentPlayer)) return;
    await executeRotation(button.dataset.rotation);
  });
});

dropButton.addEventListener("click", async () => {
  if (!gameStarted || isCpuPlayer(game.currentPlayer) || selectedPosition === null) return;
  await executeDrop(selectedPosition);
});

// -------------------------
// スマホ操作：盤面タップで位置選択／スワイプで立方体回転
// -------------------------

const raycaster = new THREE.Raycaster();
const pointerNdc = new THREE.Vector2();
let touchStart = null;
const SWIPE_THRESHOLD = 42;

function selectDropPositionFromTap(clientX, clientY) {
  if (!gameStarted || isAnimating || game.gameOver ||
      isCpuPlayer(game.currentPlayer) || game.turnActions.drop) return;

  const rect = renderer.domElement.getBoundingClientRect();
  pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointerNdc, camera);

  // 投入面に表示している番号プレートを直接タップ対象にする。
  const intersections = raycaster.intersectObjects(dropLabels, false);
  if (!intersections.length) return;

  const label = intersections[0].object;
  const number = label.userData.number;
  if (!number) return;

  const entry = getNumberedEntries()[number - 1];
  if (!entry || game.getCell(entry.entry) !== null) return;

  selectedPosition = number;
  updateDropGrid();
}

renderer.domElement.addEventListener("pointerdown", event => {
  if (!mobileInputQuery.matches || event.pointerType === "mouse") return;
  touchStart = { x: event.clientX, y: event.clientY, pointerId: event.pointerId };
});

renderer.domElement.addEventListener("pointerup", async event => {
  if (!mobileInputQuery.matches || event.pointerType === "mouse" || !touchStart) return;
  if (event.pointerId !== touchStart.pointerId) return;

  const dx = event.clientX - touchStart.x;
  const dy = event.clientY - touchStart.y;
  touchStart = null;

  if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_THRESHOLD) {
    selectDropPositionFromTap(event.clientX, event.clientY);
    return;
  }

  if (!gameStarted || isAnimating || game.gameOver ||
      isCpuPlayer(game.currentPlayer) || game.turnActions.rotation) return;

  // 横スワイプ：左右回転／縦スワイプ：前後回転
  let direction;
  if (Math.abs(dx) >= Math.abs(dy)) {
    direction = dx > 0 ? "right" : "left";
  } else {
    direction = dy < 0 ? "forward" : "backward";
  }

  await executeRotation(direction);
});

renderer.domElement.addEventListener("pointercancel", () => {
  touchStart = null;
});

mobileInputQuery.addEventListener?.("change", syncInputMode);

// -------------------------
// ホーム画面・結果画面
// -------------------------

modeButtons.forEach(button => {
  button.addEventListener("click", () => {
    modeButtons.forEach(item => item.classList.remove("selected"));
    button.classList.add("selected");
    matchMode = button.dataset.mode;
    startGameButton.disabled = false;
  });
});

startGameButton.addEventListener("click", () => startMatch(matchMode));
document.getElementById("rematch-button").addEventListener("click", () => startMatch(matchMode));
document.getElementById("home-button").addEventListener("click", () => {
  gameStarted = false;
  cpuLoopRunning = false;
  resultScreen.classList.add("hidden");
  gameLayout.classList.add("hidden");
  homeScreen.classList.remove("hidden");
});

// -------------------------
// 画面サイズ変更
// -------------------------

window.addEventListener("resize", () => {
  const width = container.clientWidth;
  const height = container.clientHeight;

  camera.aspect = width / height;
  camera.updateProjectionMatrix();

  renderer.setSize(width, height);
});

// -------------------------
// 初期表示
// -------------------------

createDropLabels();
refreshDisplay();
gameLayout.classList.add("hidden");

// -------------------------
// 描画ループ
// -------------------------

function animate() {
  requestAnimationFrame(animate);

  controls.update();
  updateDirectionGuideVisibility();
  renderer.render(scene, camera);
}

animate();