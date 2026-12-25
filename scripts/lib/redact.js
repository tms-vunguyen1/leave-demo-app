/**
 * Masks secrets in free text (logs, assertion messages, stack traces, request dumps) before it is
 * quoted in a report. `evidence.maskSelectors` only blurs video / screenshots; nothing else in the
 * repo covers text, so failure-analysis (and the bug report that reads it) use this.
 *
 * Best effort on purpose: it removes what a pattern can recognise (password / token / cookie /
 * authorization values, JWTs, credentials inside a URL). A secret with no label is not recognised,
 * so QC still reads a report before it leaves the team.
 */

const MASK = '[REDACTED]';

/** A key whose value must never be quoted. Matched on word parts, case-insensitive. */
const SECRET_KEY =
  '(?:pass(?:word|wd|phrase)?|pwd|secret|token|access[_-]?token|refresh[_-]?token|id[_-]?token|api[_-]?key|apikey|auth(?:orization)?|cookie|set-cookie|session(?:[_-]?id)?|csrf|xsrf|private[_-]?key|client[_-]?secret)';

/** Labels of a password field on a Japanese / Vietnamese screen (`I fill field "パスワード", "…"`). */
const SECRET_LABEL = '(?:パスワード|暗証番号|[mM][ậẬ][tT] [kK][hH][ẩẨ][uU])';

/**
 * SECRET_KEY as one part of a field name: alone (`#password`), after `_` / `-` (`#user_password`, the Rails default
 * id), as a camelCase hump (`#loginPassword`, `passwordConfirm`) or in capitals (`PASSWORD_CONFIRM`) — but not inside
 * a longer word (`Passed`, `bypass`, `tokens`). Case is spelled out letter by letter instead of the `i` flag, so that a
 * camelCase hump can be told from the middle of a word. Use these rules WITHOUT the `i` flag.
 */
const KEY_PART = `(?:(?<![A-Za-z0-9])|(?<=[a-z])(?=[A-Z]))(?:${SECRET_KEY.replace(
  /[a-z]/g,
  (c) => `[${c}${c.toUpperCase()}]`
)})(?![a-z0-9])(?!(?<=[A-Z])[A-Z])`;
const KEY_IN_NAME = `(?:${KEY_PART}|${SECRET_LABEL})`;

const RULES = [
  // Authorization header: the whole value (any scheme, any case)
  [/(\bauthorization\s*[:=]\s*).*$/gim, `$1${MASK}`],
  // Bearer abc / Basic abc anywhere else
  [/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{6,}/gi, `$1 ${MASK}`],
  // curl -u user:pass / --user user:pass
  [/(\s(?:-u|--user)[\s=]+)[^\s:]+:\S+/g, `$1${MASK}`],
  // JWT
  [/\beyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]*/g, MASK],
  // https://user:pass@host
  [/(\b[a-z][a-z0-9+.-]*:\/\/)([^\s/:@]+):([^\s/@]+)@/gi, `$1${MASK}:${MASK}@`],
  // "password": "value"  /  'token': 'value'  /  password = 'value'  (quoted value, `:` or `=`)
  [new RegExp(`(["']?${SECRET_KEY}["']?\\s*[:=]\\s*)(["'])(?:\\\\.|(?!\\2).)*\\2`, 'gi'), `$1"${MASK}"`],
  // fillField('#password', 'value')  /  I fill field "Confirm password", "value": the secret is the next quoted argument.
  // No whitespace between the key and the comma: 'Session expired', '.msg' is text, not a secret. A label that ENDS
  // with the key ("Confirm password") is still masked: leaking a typed secret is worse than masking a harmless string.
  [new RegExp(`(${KEY_IN_NAME}[^,\\s]{0,40},\\s*)(["'])(?:\\\\.|(?!\\2).)*\\2`, 'g'), `$1"${MASK}"`],
  // I.fillField(#password,value): unquoted call arguments (subtitles, CLI step lines). The argument starts after a
  // non-word, non-space character (`(`, `#`) — never in the middle of prose.
  [
    new RegExp(
      `((?<![\\w\\s])[^\\s,()]{0,40}?${KEY_IN_NAME}[^,\\s)]{0,40},)(?!\\s*["']?\\[REDACTED\\])[^)\\n]{1,500}(?=\\))`,
      'g'
    ),
    `$1${MASK}`,
  ],
  // password=value  /  token: value  /  user_password=value  (stops at whitespace, quote, & or ;)
  [new RegExp(`(${KEY_IN_NAME}\\s*[=:]\\s*)(?!\\[REDACTED\\])[^\\s"'&;]+`, 'g'), `$1${MASK}`],
  // Cookie: a=b; c=d  (whole header value)
  [/^(\s*(?:set-)?cookie\s*:\s*).*$/gim, `$1${MASK}`],
];

function redactText(value) {
  let text = String(value ?? '');
  for (const [pattern, replacement] of RULES) text = text.replace(pattern, replacement);
  return text;
}

function countMasks(text) {
  return String(text).split(MASK).length - 1;
}

/**
 * Same as redactText, plus how many masks were added. A mask can hit a harmless UI string
 * ("Password: required" quoted in an assertion), so a reader must know the text was altered and must not
 * take a masked value for what the app really showed.
 */
function redactCounted(value) {
  const original = String(value ?? '');
  const text = redactText(original);
  return { text, count: Math.max(0, countMasks(text) - countMasks(original)) };
}

module.exports = { redactText, redactCounted, MASK };
