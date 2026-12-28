// Stops private data or secrets from entering this public repo.
// Runs from the git hooks in .githooks/. See SETUP.md.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const BLOCKED_WORDS_FILE = 'private/blocked-words.txt';

// Anything not matched here is refused, so an unexpected file can't slip in.
const ALLOWED_PATHS = [
  /^(README|SETUP)\.md$/,
  /^(\.gitignore|\.gitattributes|package\.json)$/,
  /^\.githooks\/(pre-commit|commit-msg|pre-push)$/,
  /^scripts\/[\w.-]+\.m?js$/,
  /^docs\/\.nojekyll$/,
  /^docs\/([\w-]+\/)*[\w.-]+\.(html|css|js|svg|webmanifest)$/,
  /^docs\/icons\/[\w.-]+\.png$/,
  /^docs\/fonts\/((inter|lora)-latin(-ext)?\.woff2|LICENSE-(inter|lora)\.md)$/,
  /^test\/[\w.-]+\.mjs$/,
  /^test\/fixtures\/(?!(.*\/)?\.env).+$/,
];

const SECRETS = [
  ['Google client secret', /GOCSPX-[\w-]{10,}/],
  ['Google access token', /ya29\.[\w-]{10,}/],
  ['Google refresh token', /\b1\/\/[\w-]{30,}/],
  ['Google API key', /AIza[\w-]{30,}/],
  ['GitHub token', /\b(gh[pousr]_\w{20,}|github_pat_\w{20,})/],
  ['private key', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['client_secret value', /client_secret["']?\s*[:=]\s*["'][^"']+["']/i],
  ['Google file link', /(?:drive|docs)\.google\.com\/[^\s"']*\/d\/[\w-]{20,}/],
];

const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
const EMAIL_OK = /(@users\.noreply\.github\.com|@example\.(com|org)|^noreply@anthropic\.com|^git@github\.com)$/i;
const FILE_ID = /(?<![\w-])1[\w-]{32,43}(?![\w-])/g;

export const isNoreply = (email) => /@users\.noreply\.github\.com$/i.test(email);

export function checkPath(path) {
  return ALLOWED_PATHS.some((rule) => rule.test(path)) ? [] : ['file is not on the allowed list'];
}

export function checkText(text, blockedWords = []) {
  const problems = [];
  for (const [name, rule] of SECRETS) if (rule.test(text)) problems.push(`contains a ${name}`);
  if ((text.match(EMAIL) ?? []).some((email) => !EMAIL_OK.test(email))) {
    problems.push('contains an email address');
  }
  if ((text.match(FILE_ID) ?? []).some((id) => /[a-z]/.test(id) && /[A-Z]/.test(id) && /\d/.test(id))) {
    problems.push('contains what looks like a Google file ID');
  }
  const lower = text.toLowerCase();
  if (blockedWords.some((word) => lower.includes(word.toLowerCase()))) {
    problems.push(`contains a word listed in ${BLOCKED_WORDS_FILE}`);
  }
  return problems;
}

const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 1 << 28 });
const splitNul = (text) => text.split('\0').filter(Boolean);

function loadBlockedWords() {
  if (!existsSync(BLOCKED_WORDS_FILE)) {
    console.warn(`Note: ${BLOCKED_WORDS_FILE} is missing, so personal words are not being checked.`);
    return [];
  }
  return readFileSync(BLOCKED_WORDS_FILE, 'utf8')
    .split(/\r?\n/).map((line) => line.trim()).filter((line) => line && !line.startsWith('#'));
}

function checkFiles(paths, revision, words) {
  return paths.flatMap((path) =>
    [...checkPath(path), ...checkText(path, words), ...checkText(git('show', `${revision}:${path}`), words)]
      .map((problem) => `${path}: ${problem}`));
}

function checkStaged(words) {
  const problems = checkFiles(splitNul(git('diff', '--cached', '--name-only', '--diff-filter=d', '-z')), '', words);
  for (const role of ['GIT_AUTHOR_IDENT', 'GIT_COMMITTER_IDENT']) {
    const email = git('var', role).match(/<([^>]*)>/)?.[1] ?? '';
    if (!isNoreply(email)) problems.push(`${role}: is not a GitHub noreply address`);
  }
  return problems;
}

function checkPush(words) {
  const problems = [];
  for (const line of readFileSync(0, 'utf8').split('\n').filter(Boolean)) {
    const localSha = line.split(' ')[1];
    if (/^0+$/.test(localSha)) continue; // deleting a branch sends no content
    for (const commit of git('rev-list', localSha, '--not', '--remotes').split('\n').filter(Boolean)) {
      const label = commit.slice(0, 8);
      const [author, committer, message] = git('show', '-s', '--format=%ae%x00%ce%x00%B', commit).split('\0');
      if (!isNoreply(author) || !isNoreply(committer)) problems.push(`commit ${label}: email is not a GitHub noreply address`);
      problems.push(...checkText(message, words).map((p) => `commit ${label} message: ${p}`));
      const paths = splitNul(git('diff-tree', '--root', '-m', '-r', '--no-commit-id', '--name-only', '--diff-filter=d', '-z', commit));
      problems.push(...checkFiles([...new Set(paths)], commit, words).map((p) => `commit ${label}, ${p}`));
    }
  }
  return problems;
}

function main([mode, file]) {
  const words = loadBlockedWords();
  let problems;
  if (mode === '--staged') problems = checkStaged(words);
  else if (mode === '--message') problems = checkText(readFileSync(file, 'utf8'), words).map((p) => `commit message: ${p}`);
  else if (mode === '--push') problems = checkPush(words);
  else throw new Error('Use --staged, --message <file> or --push');

  if (problems.length) {
    // Says where the problem is, but never prints the private text itself.
    console.error(`\nSTOPPED by the privacy check:\n${problems.map((p) => `  - ${p}`).join('\n')}\n`);
    process.exit(1);
  }
  console.log('Privacy check passed.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main(process.argv.slice(2));
