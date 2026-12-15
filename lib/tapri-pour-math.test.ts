import test from "node:test";
import assert from "node:assert/strict";
import {
  KETTLE_LOCAL_METRICS,
  POUR_TOTAL_DURATION_SEC,
  computeArmAimToTarget,
  computeGravityStreamCurvePoints,
  computeKettlePourPose,
  transformKettlePoint,
} from "./tapri-pour-math";

const CUP_RIM = { x: -0.39, y: 1.383, z: -0.62 };
const REST_POS = { x: -0.69, y: 1.15, z: -0.76 };
const REST_ROT_Y = 0.45;

test("kettle starts at counter resting spot with zero tilt and stream off", () => {
  const pose = computeKettlePourPose({
    cupRimPos: CUP_RIM,
    restPos: REST_POS,
    restRotY: REST_ROT_Y,
    elapsedSec: 0,
  });

  assert.ok(Math.abs(pose.position.x - REST_POS.x) < 1e-6);
  assert.ok(Math.abs(pose.position.y - REST_POS.y) < 1e-6);
  assert.ok(Math.abs(pose.position.z - REST_POS.z) < 1e-6);
  assert.equal(pose.tiltZ, 0);
  assert.equal(pose.streamStrength, 0);
  assert.ok(pose.fillLevel < 0.25);
});

test("mid-pour kettle hovers cleanly ABOVE cup rim with spout directly over glass", () => {
  const pose = computeKettlePourPose({
    cupRimPos: CUP_RIM,
    restPos: REST_POS,
    restRotY: REST_ROT_Y,
    elapsedSec: 1.35,
  });

  // Kettle body must be strictly above the cup rim and aligned in Z
  assert.ok(pose.position.y > CUP_RIM.y + 0.2, `expected kettle above cup rim, got ${pose.position.y}`);
  assert.ok(Math.abs(pose.position.z - CUP_RIM.z) < 0.005);
  assert.ok(pose.tiltZ > 0.8 && pose.tiltZ < 1.05, `expected realistic gooseneck pour tilt, got ${pose.tiltZ}`);
  assert.equal(pose.streamStrength, 1);

  // Transform spout tip to world coordinates and verify it hovers above the cup opening
  const spoutWorld = transformKettlePoint(
    KETTLE_LOCAL_METRICS.spoutTip,
    pose.position,
    pose.tiltZ,
  );
  assert.ok(
    spoutWorld.y > CUP_RIM.y + 0.14,
    `spout tip (${spoutWorld.y.toFixed(3)}) must be cleanly above cup rim (${CUP_RIM.y})`,
  );
  assert.ok(
    Math.abs(spoutWorld.x - CUP_RIM.x) < 0.08,
    `spout tip X (${spoutWorld.x.toFixed(3)}) must hover directly over cup center (${CUP_RIM.x})`,
  );
  assert.ok(Math.abs(spoutWorld.z - CUP_RIM.z) < 0.005);

  // Kettle lowest bottom-left corner must never clip into the cup rim
  const bottomLeftWorld = transformKettlePoint({ x: -0.145, y: 0, z: 0 }, pose.position, pose.tiltZ);
  assert.ok(
    bottomLeftWorld.y > CUP_RIM.y + 0.08,
    `kettle base corner (${bottomLeftWorld.y.toFixed(3)}) must clear cup rim (${CUP_RIM.y})`,
  );
});

test("cup tea level rises monotonically from low to full over the pour", () => {
  const early = computeKettlePourPose({
    cupRimPos: CUP_RIM,
    restPos: REST_POS,
    restRotY: REST_ROT_Y,
    elapsedSec: 0.4,
  });
  const mid = computeKettlePourPose({
    cupRimPos: CUP_RIM,
    restPos: REST_POS,
    restRotY: REST_ROT_Y,
    elapsedSec: 1.4,
  });
  const done = computeKettlePourPose({
    cupRimPos: CUP_RIM,
    restPos: REST_POS,
    restRotY: REST_ROT_Y,
    elapsedSec: POUR_TOTAL_DURATION_SEC,
  });

  assert.ok(early.fillLevel < mid.fillLevel);
  assert.ok(mid.fillLevel < done.fillLevel);
  assert.equal(done.fillLevel, 1);
  assert.equal(done.streamStrength, 0);
  assert.equal(done.tiltZ, 0);
});

test("gravity tea stream starts at exact spout tip, descends monotonically, and lands inside cup center", () => {
  const spout = { x: -0.355, y: 1.66, z: -0.62 };
  const cupTeaCenter = { x: -0.39, y: 1.32, z: -0.62 };

  const pts = computeGravityStreamCurvePoints(spout, cupTeaCenter, 12);
  assert.equal(pts.length, 13);
  assert.deepEqual(pts[0], spout);
  assert.deepEqual(pts[pts.length - 1], cupTeaCenter);

  for (let i = 1; i < pts.length; i++) {
    assert.ok(
      pts[i].y < pts[i - 1].y,
      `stream Y must descend monotonically at step ${i}: ${pts[i].y} vs ${pts[i - 1].y}`,
    );
    assert.ok(
      pts[i].x <= pts[i - 1].x + 1e-9,
      `stream X must converge smoothly toward cup center at step ${i}`,
    );
  }
});

test("gravity stream supports zero-allocation in-place buffer reuse", () => {
  const buffer = Array.from({ length: 9 }, () => ({ x: 0, y: 0, z: 0 }));
  const returned = computeGravityStreamCurvePoints(
    { x: -0.34, y: 1.65, z: -0.62 },
    { x: -0.39, y: 1.30, z: -0.62 },
    8,
    buffer,
  );
  assert.strictEqual(returned, buffer);
  assert.equal(buffer[0].y, 1.65);
  assert.equal(buffer[8].y, 1.3);
});

test("Chai Wala right arm aim produces valid finite forward-raised shoulder & elbow angles", () => {
  const angles = computeArmAimToTarget(
    { x: -0.105, y: 1.38, z: -1.08 },
    { x: 0.08, y: 1.76, z: -0.62 },
    0.24,
  );
  assert.ok(Number.isFinite(angles.shoulderX));
  assert.ok(Number.isFinite(angles.shoulderZ));
  assert.ok(Number.isFinite(angles.elbowX));
  assert.ok(angles.shoulderX < -0.5, "arm must swing forward/upward toward kettle");
  assert.ok(angles.elbowX < 0, "elbow must bend naturally forward");
});
