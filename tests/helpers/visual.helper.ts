import fs from 'fs';
import path from 'path';

import { Helper } from 'codeceptjs';

class VisualHelper extends Helper {
  private baselineDir = path.resolve(process.cwd(), 'tests/visual/baselines');
  private outputDir = path.resolve(process.cwd(), 'output/visual');

  _before() {
    fs.mkdirSync(this.baselineDir, { recursive: true });
    fs.mkdirSync(this.outputDir, { recursive: true });
  }

  /**
   * Save a visual checkpoint screenshot.
   * Baselines live in tests/visual/baselines/ (commit after QC approval).
   * Actuals go to output/visual/ (gitignored via output/).
   */
  async captureVisualCheckpoint(name: string, fullPage = true) {
    const { Playwright } = this.helpers;
    const safeName = name.replace(/[^a-zA-Z0-9_-]/g, '-');
    const actualPath = path.join(this.outputDir, `${safeName}.png`);
    const baselinePath = path.join(this.baselineDir, `${safeName}.png`);

    await Playwright.page.screenshot({ path: actualPath, fullPage });

    if (fs.existsSync(baselinePath) && process.env.VISUAL_COMPARE === 'true') {
      // Playwright native pixel compare requires @playwright/test — boilerplate stores
      // baseline + actual side-by-side for manual diff or future Percy/Applitools integration.
      const { size: baselineSize } = fs.statSync(baselinePath);
      const { size: actualSize } = fs.statSync(actualPath);
      if (Math.abs(baselineSize - actualSize) > baselineSize * 0.15) {
        throw new Error(
          `Visual checkpoint "${safeName}" size differs significantly from baseline. ` +
            `Compare output/visual/${safeName}.png vs tests/visual/baselines/${safeName}.png`
        );
      }
    }

    return { actualPath, baselinePath, hasBaseline: fs.existsSync(baselinePath) };
  }
}

export = VisualHelper;
