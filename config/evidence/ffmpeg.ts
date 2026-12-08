import { spawnSync } from 'child_process';
import * as fs from 'fs';

export function findFfmpeg(): string | null {
  const probe = spawnSync('ffmpeg', ['-version'], { encoding: 'utf8' });
  return probe.status === 0 ? 'ffmpeg' : null;
}

export const FFMPEG_INSTALL_HINT =
  'ffmpeg not found on PATH. Install it first: macOS `brew install ffmpeg`, Debian/Ubuntu `apt-get install ffmpeg`.';

/** Playwright's own ffmpeg only encodes VP8/webm, so a full ffmpeg is needed for mp4 (H.264). */
export function buildMp4Args(input: string, output: string): string[] {
  return [
    '-y',
    '-i',
    input,
    // H.264 needs even dimensions.
    '-vf',
    'scale=trunc(iw/2)*2:trunc(ih/2)*2',
    '-c:v',
    'libx264',
    '-pix_fmt',
    'yuv420p',
    '-crf',
    '26',
    '-preset',
    'fast',
    '-movflags',
    '+faststart',
    '-an',
    output,
  ];
}

export function convertToMp4(ffmpeg: string, input: string, output: string): void {
  const result = spawnSync(ffmpeg, buildMp4Args(input, output), { encoding: 'utf8' });
  if (result.status !== 0) {
    throw new Error(`ffmpeg failed for ${input}: ${(result.stderr || '').split('\n').slice(-6).join('\n')}`);
  }
}

/**
 * CodeceptJS calls video.saveAs() without awaiting it, so the .webm can still be growing when
 * the test ends. Wait until it exists and its size stops changing.
 */
export async function waitForStableFile(file: string, timeoutMs = 20000, intervalMs = 400): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  let lastSize = -1;
  while (Date.now() < deadline) {
    const size = fs.existsSync(file) ? fs.statSync(file).size : -1;
    if (size > 0 && size === lastSize) return true;
    lastSize = size;
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
  return false;
}
