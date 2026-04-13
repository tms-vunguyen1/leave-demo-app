/**
 * Register a new Page Object: create page file, update codecept.conf.ts and steps.d.ts.
 * Usage: node scripts/register-page.js <PageName>
 * Example: node scripts/register-page.js ApplyJob  -> applyJob.page.ts, applyJobPage
 */

const fs = require('fs');
const path = require('path');

const pageName = process.argv[2];
if (!pageName || !/^[a-zA-Z]+$/.test(pageName)) {
  console.error('Usage: node scripts/register-page.js <PageName> (e.g. ApplyJob or SearchFilter)');
  process.exit(1);
}

const pascalCase = pageName.charAt(0).toUpperCase() + pageName.slice(1).replace(/page$/i, '');
const baseName = pascalCase.charAt(0).toLowerCase() + pascalCase.slice(1);
const varName = baseName + 'Page';
const fileName = baseName + '.page.ts';
const pagePath = path.join(__dirname, '..', 'tests', 'e2e', 'pages', fileName);
const configPath = path.join(__dirname, '..', 'codecept.conf.ts');
const stepsPath = path.join(__dirname, '..', 'steps.d.ts');

const pageContent = `import { BasePage } from './base.page';

class ${pascalCase}Page extends BasePage {
  constructor(I: CodeceptJS.I) {
    super(I, '/path'); // TODO: set URL
  }
}
export default ${pascalCase}Page;
`;

if (fs.existsSync(pagePath)) {
  console.error('Page file already exists:', pagePath);
  process.exit(1);
}

fs.writeFileSync(pagePath, pageContent, 'utf8');
console.log('Created:', pagePath);

// Update codecept.conf.ts: add to include
let config = fs.readFileSync(configPath, 'utf8');
const includeEntry = `    ${varName}: './tests/e2e/pages/${fileName}',`;
if (config.includes(`'./tests/e2e/pages/${fileName}'`)) {
  console.log('codecept.conf.ts already has', varName);
} else {
  // Insert before "  }," that closes include
  config = config.replace(
    /(\s+\w+Page: '\.\/tests\/e2e\/pages\/[^']+',)\n(\s+\},)\n(\s+plugins:)/,
    (_, lastLine, closeBrace, plugins) => `${lastLine}\n${includeEntry}\n${closeBrace}\n${plugins}`
  );
  fs.writeFileSync(configPath, config);
  console.log('Updated codecept.conf.ts:', varName);
}

// Update steps.d.ts: add type and SupportObject
let steps = fs.readFileSync(stepsPath, 'utf8');
const typeLine = `type ${varName} = typeof import('./tests/e2e/pages/${fileName.replace('.ts', '')}');`;
const supportLine = `    ${varName}: ${varName};`;

if (steps.includes(`type ${varName} =`)) {
  console.log('steps.d.ts already has type for', varName);
} else {
  steps = steps.replace(
    /(type \w+Page = typeof import\('\.\/tests\/e2e\/pages\/[^']+'\);)\n(type ChaiWrapper)/,
    `$1\n${typeLine}\n$2`
  );
  steps = steps.replace(/(\s+\w+Page: \w+Page;)\n(\s+\}\n\s+interface Methods)/, `$1\n${supportLine}\n$2`);
  fs.writeFileSync(stepsPath, steps);
  console.log('Updated steps.d.ts:', varName);
}

console.log('Done. Edit', pagePath, 'to add locators and URL.');
