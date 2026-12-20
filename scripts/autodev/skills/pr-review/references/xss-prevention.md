# XSS — Review Reference

The rule: **escape on output, in the context you are outputting into.** Modern
frameworks do this automatically. Review effort belongs on the escape hatches
that turn it off.

## Escape hatches by framework

| Framework | Safe by default | Audit these |
|---|---|---|
| React | JSX `{value}` | `dangerouslySetInnerHTML`, `ref.innerHTML` |
| Vue | `{{ value }}` | `v-html`, `:innerHTML` |
| Angular | `{{ value }}` | `bypassSecurityTrustHtml/Script/Url/ResourceUrl`, `[innerHTML]` |
| Svelte | `{value}` | `{@html value}` |
| Django | template `{{ }}` | `mark_safe`, `\|safe`, `autoescape off` |
| Jinja2 | `{{ }}` | `\|safe`, `Markup()` |
| Rails | ERB `<%= %>` | `html_safe`, `raw()` |

```tsx
// ❌ User content straight into the DOM
<div dangerouslySetInnerHTML={{ __html: comment.body }} />

// ✅ Sanitize first, with an allowlist
import DOMPurify from 'dompurify';
<div dangerouslySetInnerHTML={{
  __html: DOMPurify.sanitize(comment.body, { ALLOWED_TAGS: ['b','i','a','p'] })
}} />

// ✅ Better still — render as text if markup isn't required
<div>{comment.body}</div>
```

Angular's `bypassSecurityTrustHtml` is the one most often misused: the name
reads like a safety feature, but it *disables* sanitization. Any call taking
user input is a finding.

## Context matters — HTML escaping is not universal

Escaping for HTML text does not make a value safe in other positions.

```html
<!-- ❌ HTML-escaped but still injectable: attribute without quotes -->
<div class={{ userInput }}>        <!-- userInput = "x onmouseover=alert(1)" -->

<!-- ❌ Inside a script block, HTML escaping is irrelevant -->
<script>var name = "{{ userInput }}";</script>

<!-- ✅ Serialize as JSON for a script context -->
<script>var name = {{ userInput|json_script }};</script>
```

```typescript
// ❌ javascript: URLs survive HTML escaping
<a href={userUrl}>link</a>     // userUrl = "javascript:alert(1)"

// ✅ Validate the scheme
const safe = /^https?:\/\//.test(userUrl) ? userUrl : '#';
```

Four distinct contexts, four different rules: HTML text, HTML attribute, URL,
and JavaScript. A reviewer should ask which context the value lands in before
accepting "it's escaped."

## DOM-based XSS

No server involved; the sink is in client code.

```typescript
// ❌ Dangerous sinks fed from user-controlled sources
el.innerHTML = location.hash.slice(1);
document.write(params.get('q'));
eval(userInput);
new Function(userInput);
setTimeout(userInput);            // string form executes as code
el.setAttribute('href', userUrl); // javascript: scheme

// ✅ Text-only assignment
el.textContent = location.hash.slice(1);
```

Sources to trace: `location.*`, `document.referrer`, `window.name`,
`postMessage` data, and anything out of `localStorage` that another origin or an
earlier XSS could have written.

## Input validation vs output encoding

These solve different problems and neither replaces the other.

- **Input validation** rejects malformed data at the boundary — a business-rule
  concern. It cannot know every context the value will later appear in.
- **Output encoding** makes data inert at the point of rendering — the actual
  XSS defense.

Sanitizing on input is an anti-pattern when it's the *only* control: the stored
value is now lossy and still unsafe in a context you didn't anticipate.
Store raw, encode on output.

## Content Security Policy

Defense in depth — CSP limits the damage when escaping fails.

```typescript
// ✅ Nonce-based CSP
const nonce = crypto.randomBytes(16).toString('base64');
res.setHeader('Content-Security-Policy',
  `default-src 'self'; ` +
  `script-src 'self' 'nonce-${nonce}'; ` +
  `object-src 'none'; ` +
  `base-uri 'none'`
);
// <script nonce="${nonce}">...</script>
```

Review notes:
- `'unsafe-inline'` in `script-src` defeats the purpose — flag it
- `'unsafe-eval'` likewise, and it's usually a bundler config artifact worth questioning
- A nonce must be regenerated per response; a constant nonce is decorative
- `object-src 'none'` and `base-uri 'none'` close common bypasses

## Cookies

```typescript
res.cookie('session', id, {
  httpOnly: true,   // keeps XSS from reading the session
  secure: true,
  sameSite: 'strict',
});
```

`httpOnly` does not prevent XSS — it limits what a successful XSS can steal.
A missing `httpOnly` on a session cookie is a 🟡 finding on its own.

## Review checklist

- [ ] Every escape-hatch API reviewed; user input into any of them sanitized
- [ ] Sanitizer uses an allowlist (DOMPurify), not a hand-rolled blocklist
- [ ] Output context identified — HTML / attribute / URL / JS each handled
- [ ] URL-typed values validated for scheme (`javascript:`, `data:` rejected)
- [ ] No `eval`, `new Function`, or string-form `setTimeout` on user data
- [ ] CSP present without `unsafe-inline` / `unsafe-eval`
- [ ] Session cookies `httpOnly` + `secure` + `sameSite`
- [ ] Markdown/rich-text renderers configured to escape raw HTML

## Detection

```bash
semgrep --config 'p/xss'
eslint --plugin security --plugin react   # react/no-danger
npm audit
```

Grep is effective here because the sinks are a short, known list:
`innerHTML`, `dangerouslySetInnerHTML`, `v-html`, `{@html`, `bypassSecurityTrust`,
`mark_safe`, `html_safe`, `eval(`.
