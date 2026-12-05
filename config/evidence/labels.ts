import type { EvidenceLanguage } from './settings';

/** Fixed text of the runbook and index. A new language = one more entry here. */
export interface EvidenceLabels {
  runbook: string;
  index: string;
  result: string;
  passed: string;
  failed: string;
  feature: string;
  tags: string;
  duration: string;
  video: string;
  noVideo: string;
  steps: string;
  time: string;
  step: string;
  shots: string;
  rerun: string;
  note: string;
  noteText: string;
  error: string;
  testCase: string;
  runbookLink: string;
  generatedFrom: string;
}

export const LABELS: Record<EvidenceLanguage, EvidenceLabels> = {
  vi: {
    runbook: 'Runbook bằng chứng',
    index: 'Bằng chứng vận hành',
    result: 'Kết quả',
    passed: 'PASS',
    failed: 'FAIL',
    feature: 'Chức năng',
    tags: 'Tag',
    duration: 'Thời lượng test',
    video: 'Video',
    noVideo: 'Không có video (xem log lúc chạy)',
    steps: 'Các bước',
    time: 'Thời điểm',
    step: 'Bước',
    shots: 'Ảnh chụp',
    rerun: 'Cách quay lại',
    note: 'Lưu ý',
    noteText:
      'Mốc thời gian tính từ lúc test bắt đầu, có thể lệch vài trăm mili-giây so với video. Chỉ quay trên môi trường dữ liệu giả.',
    error: 'Lỗi',
    testCase: 'Test case',
    runbookLink: 'Runbook',
    generatedFrom: 'Sinh tự động từ test E2E bằng `npm run evidence`.',
  },
  en: {
    runbook: 'Evidence runbook',
    index: 'Operation evidence',
    result: 'Result',
    passed: 'PASS',
    failed: 'FAIL',
    feature: 'Feature',
    tags: 'Tags',
    duration: 'Test duration',
    video: 'Video',
    noVideo: 'No video (see the run log)',
    steps: 'Steps',
    time: 'Time',
    step: 'Step',
    shots: 'Screenshots',
    rerun: 'Re-record',
    note: 'Notes',
    noteText:
      'Timestamps count from the start of the test and can drift a few hundred milliseconds from the video. Record on fake data only.',
    error: 'Error',
    testCase: 'Test case',
    runbookLink: 'Runbook',
    generatedFrom: 'Generated from the E2E tests by `npm run evidence`.',
  },
};
