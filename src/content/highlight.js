// Tiny, safe syntax highlighter for the fake files the agent "writes".
// Input is HTML-escaped FIRST; markup is only ever added around safe text.

function esc(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

const span = (cls, text) => `<span class="tok-${cls}">${text}</span>`;

export function highlight(body, lang) {
  return String(body).split('\n').map((line) => {
    const e = esc(line);
    if (/^\s*#/.test(line)) return span('comment', e);
    if (lang === 'yaml') {
      return e
      .replace(/^(\s*[\w./-]+)(:)/, (m, k, c) => span('key', k) + c)
      .replace(/(&quot;[^&]*&quot;|'[^']*')(\s*(#.*))?$/, (m, s) => span('string', s));
    }
    if (lang === 'hcl') {
      return e
      .replace(/(&quot;[^&]*&quot;)/g, (m, s) => span('string', s))
      .replace(/\b(resource|module|variable|output)\b/g, (m) => span('key', m));
    }
    return e;
  }).join('\n');
}
