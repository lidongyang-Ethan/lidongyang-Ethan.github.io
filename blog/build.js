#!/usr/bin/env node
'use strict';

/**
 * Static blog generator for dongyang.tech.
 *
 *   posts/2026-12-06-slug.md   →   blog/slug.html
 *                              →   blog/index.html
 *                              →   blog/feed.xml
 *
 * No dependencies. Run with: node blog/build.js
 */

const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const REPO = path.resolve(ROOT, '..');
const POSTS_DIR = path.join(REPO, 'posts');
const OUT_DIR = ROOT;

const SITE = {
  name: 'Ethan Li',
  url: 'https://dongyang.tech',
  blogUrl: 'https://dongyang.tech/blog/',
  description: 'Notes on building small developer tools.',
  author: 'Ethan Li',
  email: 'dongyangdev@163.com'
};

/* ------------------------------------------------------------------ */
/* Markdown → HTML (deliberately small: the subset a blog actually uses) */
/* ------------------------------------------------------------------ */

function escapeHtml(s) {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function inline(text) {
  const codeSpans = [];
  let s = text.replace(/`([^`]+)`/g, (_, code) => {
    codeSpans.push('<code>' + escapeHtml(code) + '</code>');
    return '\u0000' + (codeSpans.length - 1) + '\u0000';
  });

  s = escapeHtml(s);

  s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g,
    (_, alt, src) => '<img src="' + src + '" alt="' + alt + '" loading="lazy" />');

  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g,
    (_, label, href) => {
      const external = /^https?:\/\//.test(href);
      const attrs = external ? ' target="_blank" rel="noopener"' : '';
      return '<a href="' + href + '"' + attrs + '>' + label + '</a>';
    });

  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/(^|[^*])\*([^*]+)\*/g, '$1<em>$2</em>');

  s = s.replace(/\u0000(\d+)\u0000/g, (_, i) => codeSpans[Number(i)]);
  return s;
}

function markdown(src) {
  const lines = src.replace(/\r\n/g, '\n').split('\n');
  const out = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (/^\s*$/.test(line)) { i++; continue; }

    // fenced code
    const fence = line.match(/^```(\w*)\s*$/);
    if (fence) {
      const lang = fence[1];
      const buf = [];
      i++;
      while (i < lines.length && !/^```\s*$/.test(lines[i])) { buf.push(lines[i]); i++; }
      i++;
      out.push(
        '<pre class="code"><code' + (lang ? ' class="lang-' + lang + '"' : '') + '>' +
        escapeHtml(buf.join('\n')) + '</code></pre>'
      );
      continue;
    }

    // heading
    const h = line.match(/^(#{1,6})\s+(.*)$/);
    if (h) {
      const level = h[1].length;
      out.push('<h' + level + '>' + inline(h[2].trim()) + '</h' + level + '>');
      i++;
      continue;
    }

    // horizontal rule
    if (/^(---|\*\*\*|___)\s*$/.test(line)) { out.push('<hr />'); i++; continue; }

    // blockquote
    if (/^>\s?/.test(line)) {
      const buf = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) {
        buf.push(lines[i].replace(/^>\s?/, ''));
        i++;
      }
      out.push('<blockquote>' + markdown(buf.join('\n')) + '</blockquote>');
      continue;
    }

    // unordered list
    if (/^\s*[-*]\s+/.test(line)) {
      const buf = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        buf.push('<li>' + inline(lines[i].replace(/^\s*[-*]\s+/, '')) + '</li>');
        i++;
      }
      out.push('<ul>' + buf.join('') + '</ul>');
      continue;
    }

    // ordered list
    if (/^\s*\d+\.\s+/.test(line)) {
      const buf = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        buf.push('<li>' + inline(lines[i].replace(/^\s*\d+\.\s+/, '')) + '</li>');
        i++;
      }
      out.push('<ol>' + buf.join('') + '</ol>');
      continue;
    }

    // paragraph
    const buf = [];
    while (
      i < lines.length &&
      !/^\s*$/.test(lines[i]) &&
      !/^```/.test(lines[i]) &&
      !/^#{1,6}\s/.test(lines[i]) &&
      !/^>\s?/.test(lines[i]) &&
      !/^\s*[-*]\s+/.test(lines[i]) &&
      !/^\s*\d+\.\s+/.test(lines[i]) &&
      !/^(---|\*\*\*|___)\s*$/.test(lines[i])
    ) {
      buf.push(lines[i].trim());
      i++;
    }
    out.push('<p>' + inline(buf.join(' ')) + '</p>');
  }

  return out.join('\n');
}

/* ------------------------------------------------------------------ */
/* Layout                                                              */
/* ------------------------------------------------------------------ */

const COMMON_CSS = `
  *,*::before,*::after{box-sizing:border-box}
  :root{
    --bg:#08090b; --surface:#0d0f13; --line:rgba(255,255,255,.075);
    --line-strong:rgba(255,255,255,.14);
    --text:#eceef2; --muted:#9ba2ae; --dim:#727a87;
    --accent:#7c9cff; --accent-2:#a78bfa;
  }
  html{scroll-behavior:smooth}
  body{
    margin:0;background:var(--bg);color:var(--text);
    font-family:'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;
    font-size:16px;line-height:1.7;-webkit-font-smoothing:antialiased;
  }
  a{color:var(--accent);text-decoration:none}
  a:hover{text-decoration:underline}
  .wrap{max-width:720px;margin:0 auto;padding:0 24px}
  nav{border-bottom:1px solid var(--line);position:sticky;top:0;z-index:10;
      background:rgba(8,9,11,.8);backdrop-filter:blur(14px)}
  .nav-in{display:flex;align-items:center;gap:20px;height:58px;max-width:720px;margin:0 auto;padding:0 24px}
  .brand{display:flex;align-items:center;gap:10px;font-weight:600;font-size:14.5px;color:var(--text)}
  .mark{width:26px;height:26px;border-radius:7px;display:grid;place-items:center;
    background:linear-gradient(140deg,rgba(124,156,255,.22),rgba(167,139,250,.14));
    border:1px solid rgba(124,156,255,.32);
    font-family:'JetBrains Mono',monospace;font-size:10.5px;color:var(--accent);font-weight:700}
  .nav-links{display:flex;gap:20px;margin-left:auto;font-size:13.5px}
  .nav-links a{color:var(--muted)}
  .nav-links a:hover{color:var(--text);text-decoration:none}
  h1{font-size:2rem;line-height:1.2;letter-spacing:-.03em;font-weight:600;margin:0 0 8px}
  h2{font-size:1.25rem;letter-spacing:-.02em;font-weight:600;margin:2em 0 .6em}
  h3{font-size:1.05rem;font-weight:600;margin:1.6em 0 .5em}
  p{margin:0 0 1.1em;color:#c9ced6}
  ul,ol{margin:0 0 1.2em;padding-left:1.3em;color:#c9ced6}
  li{margin:.35em 0}
  code{font-family:'JetBrains Mono',ui-monospace,Menlo,monospace;font-size:.875em;
    background:rgba(255,255,255,.06);border:1px solid var(--line);border-radius:5px;padding:1px 5px;color:#d7dcea}
  pre.code{background:#0b0d11;border:1px solid var(--line);border-radius:10px;
    padding:16px 18px;overflow-x:auto;margin:0 0 1.4em}
  pre.code code{background:none;border:0;padding:0;font-size:13px;line-height:1.65;color:#c9d1e0}
  blockquote{margin:0 0 1.4em;padding:2px 0 2px 18px;border-left:2px solid var(--accent);
    color:var(--muted)}
  blockquote p{margin:0;color:var(--muted)}
  hr{border:0;border-top:1px solid var(--line);margin:2.4em 0}
  img{max-width:100%;border-radius:10px;border:1px solid var(--line)}
  footer{border-top:1px solid var(--line);margin-top:64px;padding:28px 0 48px;
    font-size:13px;color:var(--dim)}
  .meta{font-family:'JetBrains Mono',monospace;font-size:11.5px;letter-spacing:.04em;
    color:var(--dim);text-transform:uppercase}
  .mono{font-family:'JetBrains Mono',ui-monospace,Menlo,monospace}
`;

function page({ title, description, body, headExtra }) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(title)}</title>
<meta name="description" content="${escapeHtml(description)}" />
<link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><rect width='100' height='100' rx='22' fill='%230a0b0e'/><text y='70' x='50' text-anchor='middle' font-size='54' font-family='sans-serif' fill='%237c9cff'>DL</text></svg>" />
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&display=swap" rel="stylesheet" />
<style>${COMMON_CSS}</style>
${headExtra || ''}
</head>
<body>
<nav>
  <div class="nav-in">
    <a class="brand" href="/"><span class="mark">EL</span> Ethan Li</a>
    <div class="nav-links">
      <a href="/">Products</a>
      <a href="/blog/">Writing</a>
      <a href="https://github.com/lidongyang-Ethan" target="_blank" rel="noopener">GitHub</a>
    </div>
  </div>
</nav>
<main>
${body}
</main>
<footer>
  <div class="wrap">
    © ${new Date().getFullYear()} Ethan Li · <a href="mailto:${SITE.email}">${SITE.email}</a>
  </div>
</footer>
</body>
</html>
`;
}

/* ------------------------------------------------------------------ */
/* Build                                                               */
/* ------------------------------------------------------------------ */

function readPosts() {
  if (!fs.existsSync(POSTS_DIR)) return [];

  return fs.readdirSync(POSTS_DIR)
    .filter(f => f.endsWith('.md'))
    .map(file => {
      const m = file.match(/^(\d{4}-\d{2}-\d{2})-(.+)\.md$/);
      if (!m) {
        console.warn('跳过（文件名需为 YYYY-MM-DD-slug.md）:', file);
        return null;
      }
      const source = fs.readFileSync(path.join(POSTS_DIR, file), 'utf8');
      const titleMatch = source.match(/^#\s+(.+)$/m);
      if (!titleMatch) {
        console.warn('跳过（缺少 # 标题）:', file);
        return null;
      }
      const title = titleMatch[1].trim();
      const body = source.replace(/^#\s+.+\n?/, '');

      let firstPara = body
        .split('\n')
        .filter(l => l.trim() && !/^[#>\-\d`]/.test(l.trim()))
        .join(' ')
        .replace(/[*_`\[\]]/g, '');

      if (firstPara.length > 180) {
        const cut = firstPara.slice(0, 180);
        const stop = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('? '), cut.lastIndexOf('! '));
        firstPara = stop > 80 ? cut.slice(0, stop + 1) : cut.slice(0, cut.lastIndexOf(' ')) + '…';
      }

      return {
        file,
        slug: m[2],
        date: m[1],
        title,
        excerpt: firstPara,
        html: markdown(body)
      };
    })
    .filter(Boolean)
    .sort((a, b) => (a.date < b.date ? 1 : -1));
}

function formatDate(iso) {
  const d = new Date(iso + 'T00:00:00Z');
  return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });
}

function build() {
  if (!fs.existsSync(OUT_DIR)) fs.mkdirSync(OUT_DIR, { recursive: true });

  const posts = readPosts();

  for (const post of posts) {
    const url = SITE.blogUrl + post.slug + '.html';
    const body = `<article class="wrap" style="padding-top:56px">
  <div class="meta">${formatDate(post.date)}</div>
  <h1 style="margin-top:6px">${escapeHtml(post.title)}</h1>
  <div style="margin-top:36px">${post.html}</div>
  <p style="margin-top:48px"><a href="/blog/">← All posts</a></p>
</article>`;

    fs.writeFileSync(
      path.join(OUT_DIR, post.slug + '.html'),
      page({
        title: post.title + ' — ' + SITE.author,
        description: post.excerpt,
        body,
        headExtra: `<link rel="canonical" href="${url}" />
<meta property="og:title" content="${escapeHtml(post.title)}" />
<meta property="og:type" content="article" />
<meta property="og:url" content="${url}" />`
      })
    );
    console.log('  ✓ blog/' + post.slug + '.html');
  }

  const listItems = posts.map(p => `  <li style="margin:0 0 26px;list-style:none">
    <div class="meta">${formatDate(p.date)}</div>
    <a href="/blog/${p.slug}.html" style="display:block;font-size:1.15rem;font-weight:600;
       color:var(--text);letter-spacing:-.02em;margin:4px 0 6px">${escapeHtml(p.title)}</a>
    <p style="margin:0;color:var(--muted);font-size:14.5px">${escapeHtml(p.excerpt)}</p>
  </li>`).join('\n');

  const indexBody = `<div class="wrap" style="padding-top:64px">
  <h1>Writing</h1>
  <p style="color:var(--muted);margin-bottom:44px">Notes on building small developer tools, and the details that bite.</p>
  <ul style="padding:0;margin:0">
${listItems}
  </ul>
</div>`;

  fs.writeFileSync(
    path.join(OUT_DIR, 'index.html'),
    page({
      title: 'Writing — ' + SITE.author,
      description: SITE.description,
      body: indexBody
    })
  );
  console.log('  ✓ blog/index.html');

  const items = posts.map(p => `  <item>
    <title>${escapeHtml(p.title)}</title>
    <link>${SITE.blogUrl}${p.slug}.html</link>
    <guid>${SITE.blogUrl}${p.slug}.html</guid>
    <pubDate>${new Date(p.date + 'T00:00:00Z').toUTCString()}</pubDate>
    <description>${escapeHtml(p.excerpt)}</description>
  </item>`).join('\n');

  const feed = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
<channel>
  <title>${escapeHtml(SITE.name)} — Writing</title>
  <link>${SITE.blogUrl}</link>
  <description>${escapeHtml(SITE.description)}</description>
  <language>en</language>
${items}
</channel>
</rss>
`;
  fs.writeFileSync(path.join(OUT_DIR, 'feed.xml'), feed);
  console.log('  ✓ blog/feed.xml');

  /* 把最新文章同步进主页的标记区块 */
  const hubPath = path.join(REPO, 'index.html');
  if (fs.existsSync(hubPath)) {
    const START = '<!-- BLOG:START -->';
    const END = '<!-- BLOG:END -->';
    const hub = fs.readFileSync(hubPath, 'utf8');
    const a = hub.indexOf(START);
    const b = hub.indexOf(END);

    if (a !== -1 && b !== -1) {
      const latest = posts.slice(0, 3).map(p => `      <a class="card" href="/blog/${p.slug}.html">
        <div class="card-top"><h3>${escapeHtml(p.title)}</h3><span class="tag">${formatDate(p.date)}</span></div>
        <p>${escapeHtml(p.excerpt)}</p>
        <div class="card-foot"><span class="go">Read →</span></div>
      </a>`).join('\n');

      const block = START + '\n    <div class="cards">\n' + latest + '\n    </div>\n    ' + END;
      fs.writeFileSync(hubPath, hub.slice(0, a) + block + hub.slice(b + END.length));
      console.log('  ✓ index.html (latest posts synced)');
    }
  }

  console.log('\n' + posts.length + ' post(s) built.');
}

build();
