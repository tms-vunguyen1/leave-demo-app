/** One stretch of the video that proves one purpose (a Page Object method, an `I.say`, a bare action). */
export interface EvidenceMark {
  label: string;
  /** Milliseconds from the start of the test; ≈ the video clock (see plugin.ts). */
  startMs: number;
  /** Screenshot file names (relative to the TC directory), in capture order. */
  shots: string[];
}

/** Written next to the screenshots by the plugin (test process); read by finalize.ts after the run. */
export interface EvidenceMeta {
  tcId: string;
  title: string;
  /** Feature folder name (tests/e2e/features/<slug>/). */
  slug: string;
  file: string;
  tags: string[];
  status: 'passed' | 'failed';
  durationMs: number;
  marks: EvidenceMark[];
  /** Raw Playwright .webm (absolute path) — converted to mp4 by finalize.ts. */
  rawVideo?: string;
  /** Set by finalize.ts once the mp4 exists (file name inside the TC directory). */
  video?: string;
  /** Command that re-records this test case. */
  rerun?: string;
  /** Short error message when the test failed. */
  error?: string;
}
