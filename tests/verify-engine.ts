import assert from 'assert';
import { execFile, spawn } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import {
  clampCameraCenter,
  generateAutoZoomSegments,
  sampleBakedCamera,
  simulateCameraTrack,
} from '../src/engine/cameraPhysics';
import {
  sampleBakedCursor,
  sampleCursorHistory,
  simulateCursorTrack,
} from '../src/engine/cursorPhysics';
import { createDemoProject } from '../src/engine/demoGenerator';
import {
  createDefaultCameraSettings,
  createDefaultCursorSettings,
  type MouseSample,
} from '../src/types/studio';

const ROOT = process.cwd();
const FFMPEG = path.join(ROOT, 'resources', 'bin', 'ffmpeg.exe');
const WIN_HELPER = path.join(ROOT, 'resources', 'bin', 'win-helper.exe');

function probe(filePath: string): Promise<string> {
  return new Promise((resolve) => {
    execFile(FFMPEG, ['-hide_banner', '-i', filePath], (_err, _stdout, stderr) => {
      resolve(stderr || '');
    });
  });
}

async function testCursorPhysics() {
  console.log('[1/5] Testing 120Hz critically-damped cursor spring physics...');
  const samples: MouseSample[] = [
    { t: 0, x: 100, y: 100, cursor: 'arrow', visible: true, event: 'move', buttons: 0 },
    { t: 400, x: 1100, y: 600, cursor: 'pointer', visible: true, event: 'move', buttons: 0 },
    { t: 500, x: 1100, y: 600, cursor: 'pointer', visible: true, event: 'ldown', buttons: 1 },
    { t: 600, x: 1100, y: 600, cursor: 'pointer', visible: true, event: 'lup', buttons: 0 },
    { t: 1800, x: 1100, y: 600, cursor: 'arrow', visible: true, event: 'move', buttons: 0 },
  ];

  const settings = createDefaultCursorSettings('macos-black');
  const baked = simulateCursorTrack(samples, 2000, 1920, 1080, settings);

  assert(baked.frames.length >= 240, 'Expected >= 240 baked 120Hz frames');
  for (const f of baked.frames) {
    assert(Number.isFinite(f.x) && Number.isFinite(f.y), 'Cursor coordinates must be finite');
    assert(Number.isFinite(f.speed) && f.speed >= 0, 'Cursor speed must be finite & non-negative');
    // Critically damped -> no wild overshoot past target 1100
    assert(f.x <= 1105, `Unexpected X overshoot: ${f.x}`);
  }

  // Should converge closely to (1100, 600) by t=1500ms
  const endFrame = sampleBakedCursor(baked, 1500);
  assert(Math.abs(endFrame.x - 1100) < 2, `Expected convergence to 1100, got ${endFrame.x}`);
  assert(Math.abs(endFrame.y - 600) < 2, `Expected convergence to 600, got ${endFrame.y}`);
  assert(endFrame.speed < 5, `Expected stationary speed < 5, got ${endFrame.speed}`);

  // Fast movement around t=300ms should have high speed & trail history
  const fastFrame = sampleBakedCursor(baked, 300);
  assert(fastFrame.speed > 400, `Expected fast speed > 400, got ${fastFrame.speed}`);
  const history = sampleCursorHistory(baked, 300, 65, 7);
  assert.strictEqual(history.length, 7, 'Expected 7 trail history samples');

  // Click ripple recorded
  assert.strictEqual(baked.ripples.length, 1, 'Expected 1 click ripple event');
  assert.strictEqual(baked.ripples[0].button, 'left');
  console.log('  PASS: Cursor physics converged cleanly with zero overshoot & 1 ripple.');
}

async function testCameraAutoZoomAndClamping() {
  console.log('[2/5] Testing Auto-Zoom clustering & Continuous Mouse-Follow boundary clamping...');
  const demo = createDemoProject();
  const segments = generateAutoZoomSegments(demo.mouseSamples, demo.durationMs, 2.2);
  assert(segments.length >= 1, 'Expected auto-zoom to generate >= 1 segment from demo clicks');

  const bakedCursor = simulateCursorTrack(
    demo.mouseSamples,
    demo.durationMs,
    demo.width,
    demo.height,
    demo.cursor
  );

  // Test always-follow mode even with extreme corner mouse coordinates
  const cornerSamples: MouseSample[] = [
    { t: 0, x: 0, y: 0, cursor: 'arrow', visible: true, event: 'move', buttons: 0 },
    { t: 1000, x: 1920, y: 1080, cursor: 'arrow', visible: true, event: 'move', buttons: 0 },
    { t: 2000, x: 0, y: 1080, cursor: 'arrow', visible: true, event: 'move', buttons: 0 },
  ];
  const cornerCursor = simulateCursorTrack(cornerSamples, 2000, 1920, 1080, demo.cursor);
  const camSettings = createDefaultCameraSettings('always-follow');
  camSettings.defaultZoom = 2.5;
  const bakedCam = simulateCameraTrack(cornerCursor, 2000, 1920, 1080, camSettings);

  for (const f of bakedCam.frames) {
    const halfW = 1920 / (2 * f.zoom);
    const halfH = 1080 / (2 * f.zoom);
    assert(
      f.cx >= halfW - 0.01 && f.cx <= 1920 - halfW + 0.01,
      `Camera cx=${f.cx} out of bounds for zoom=${f.zoom}`
    );
    assert(
      f.cy >= halfH - 0.01 && f.cy <= 1080 - halfH + 0.01,
      `Camera cy=${f.cy} out of bounds for zoom=${f.zoom}`
    );
  }

  const clamped = clampCameraCenter(-500, 9999, 2.0, 1920, 1080);
  assert.strictEqual(clamped.cx, 480);
  assert.strictEqual(clamped.cy, 810);

  const midCam = sampleBakedCamera(
    simulateCameraTrack(bakedCursor, demo.durationMs, demo.width, demo.height, demo.camera),
    1100
  );
  assert(midCam.zoom > 1.2, `Expected zoomed-in camera around first click, got ${midCam.zoom}`);
  console.log(`  PASS: Auto-zoom generated ${segments.length} segments; all camera frames strictly clamped.`);
}

async function testWinHelperTrack() {
  console.log('[3/5] Testing WinHelper 120Hz mouse tracker + graceful STOP...');
  const proc = spawn(WIN_HELPER, ['track', '--hz', '120'], {
    windowsHide: true,
    stdio: ['pipe', 'pipe', 'pipe'],
  });

  const lines: string[] = [];
  proc.stdout.on('data', (chunk: Buffer) => {
    for (const line of chunk.toString('utf-8').split(/\r?\n/)) {
      if (line.trim()) lines.push(line.trim());
    }
  });

  await new Promise((r) => setTimeout(r, 900));
  proc.stdin.write('STOP\n');
  proc.stdin.end();

  const exitCode = await new Promise<number | null>((resolve) => {
    proc.once('close', (code) => resolve(code));
  });

  assert.strictEqual(exitCode, 0, `Expected win-helper track exit 0, got ${exitCode}`);
  assert(lines.length >= 2, `Expected >= 2 NDJSON lines, got ${lines.length}`);
  const header = JSON.parse(lines[0]);
  assert.strictEqual(header.type, 'ready', 'First line must be ready header');
  const firstSample = JSON.parse(lines[1]);
  assert(typeof firstSample.x === 'number' && typeof firstSample.y === 'number');
  console.log(`  PASS: WinHelper emitted ${lines.length - 1} samples in 0.9s and exited cleanly (0).`);
}

async function testRealDdagrabCapture() {
  console.log('[4/5] Testing real 2s DXGI ddagrab (draw_mouse=0) capture + clean q finalization...');
  const tmpMp4 = path.join(os.tmpdir(), `lumina_test_capture_${Date.now()}.mp4`);
  const proc = spawn(
    FFMPEG,
    [
      '-y',
      '-hide_banner',
      '-loglevel',
      'info',
      '-f',
      'lavfi',
      '-i',
      'ddagrab=output_idx=0:framerate=30:draw_mouse=0:dup_frames=1,hwdownload,format=bgra,format=yuv420p',
      '-c:v',
      'libx264',
      '-preset',
      'ultrafast',
      '-tune',
      'zerolatency',
      '-crf',
      '18',
      '-g',
      '15',
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
      tmpMp4,
    ],
    { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] }
  );

  await new Promise((r) => setTimeout(r, 2200));
  proc.stdin.write('q\n');
  proc.stdin.end();

  const exitCode = await new Promise<number | null>((resolve) => {
    proc.once('close', (code) => resolve(code));
  });

  try {
    assert.strictEqual(exitCode, 0, `Expected FFmpeg capture exit 0, got ${exitCode}`);
    assert(fs.existsSync(tmpMp4), 'Captured MP4 file does not exist');
    const size = fs.statSync(tmpMp4).size;
    assert(size > 10000, `Captured MP4 unexpectedly small: ${size} bytes`);
    const info = await probe(tmpMp4);
    assert(info.includes('Video: h264'), 'Captured MP4 missing h264 video stream');
    console.log(`  PASS: Real DXGI cursor-less MP4 captured (${(size / 1024).toFixed(1)} KB, valid H.264).`);
  } finally {
    if (fs.existsSync(tmpMp4)) fs.unlinkSync(tmpMp4);
  }
}

async function testRawVideoExportPipe() {
  console.log('[5/5] Testing FFmpeg rawvideo RGBA -> H.264 MP4 export pipeline (30 frames @ 1280x720)...');
  const tmpMp4 = path.join(os.tmpdir(), `lumina_test_export_${Date.now()}.mp4`);
  const w = 1280;
  const h = 720;
  const proc = spawn(
    FFMPEG,
    [
      '-y',
      '-hide_banner',
      '-loglevel',
      'error',
      '-f',
      'rawvideo',
      '-pix_fmt',
      'rgba',
      '-s',
      `${w}x${h}`,
      '-r',
      '30',
      '-i',
      'pipe:0',
      '-c:v',
      'libx264',
      '-preset',
      'fast',
      '-crf',
      '18',
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
      tmpMp4,
    ],
    { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] }
  );

  const frameBuf = Buffer.alloc(w * h * 4);
  for (let f = 0; f < 30; f++) {
    frameBuf.fill((f * 8) & 255);
    const ok = proc.stdin.write(frameBuf);
    if (!ok) {
      await new Promise<void>((resolve) => proc.stdin.once('drain', () => resolve()));
    }
  }
  proc.stdin.end();

  const exitCode = await new Promise<number | null>((resolve) => {
    proc.once('close', (code) => resolve(code));
  });

  try {
    assert.strictEqual(exitCode, 0, `Expected FFmpeg export exit 0, got ${exitCode}`);
    const size = fs.statSync(tmpMp4).size;
    assert(size > 2000, `Exported MP4 too small: ${size}`);
    const info = await probe(tmpMp4);
    assert(info.includes('1280x720'), 'Exported MP4 missing 1280x720 resolution');
    assert(info.includes('30 fps'), 'Exported MP4 missing 30 fps');
    console.log(`  PASS: Export pipeline produced valid 1280x720@30fps H.264 MP4 (${(size / 1024).toFixed(1)} KB).`);
  } finally {
    if (fs.existsSync(tmpMp4)) fs.unlinkSync(tmpMp4);
  }
}

async function main() {
  await testCursorPhysics();
  await testCameraAutoZoomAndClamping();
  await testWinHelperTrack();
  await testRealDdagrabCapture();
  await testRawVideoExportPipe();
  console.log('\nALL 5 VERIFICATION SUITES PASSED SUCCESSFULLY!');
}

main().catch((err) => {
  console.error('\nVERIFICATION FAILED:', err);
  process.exit(1);
});
