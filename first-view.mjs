import { readFile } from "node:fs/promises";

// Keep the first view independent of the application's module downloads.
// React replaces these children when it mounts. No extra request is needed.
export async function firstView(directory, html, base, date, home = false) {
  const thumb = await readFile(directory + "/images/thumb/" + date + ".webp");
  const full = base + "images/large/" + date + ".webp";
  const seed = "data:image/webp;base64," + thumb.toString("base64");
  const markup = `<section class="first-landscape" aria-label="日境风景预览">
    <img width="480" height="270" src="${seed}" alt="" />
    <div><strong>日 境</strong><small>DAYSCAPE</small></div>
    <footer><time datetime="${date}">${date.replaceAll("-", " . ")}</time>
      <a href="${full}">查看高清图片 ↗</a></footer>
  </section>`;
  const css = `<style>
    .first-landscape{position:fixed;inset:0;overflow:hidden;background:#0c1114;color:#f6efe3}
    .first-landscape img,.first-landscape:after{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
    .first-landscape img{opacity:.78;filter:blur(2px);transform:scale(1.025)}
    .first-landscape:after{content:"";background:linear-gradient(#090b0dcc,transparent 42%,transparent 64%,#090b0dcc)}
    .first-landscape div,.first-landscape footer{position:absolute;z-index:1;inset:5% 5% auto;display:flex;align-items:center;gap:20px}
    .first-landscape strong{font:26px Georgia,"Songti SC",serif}
    .first-landscape small,.first-landscape footer{font:12px Georgia,serif;letter-spacing:.28em}
    .first-landscape footer{inset:auto 5% 6%;justify-content:space-between;letter-spacing:.13em}
    .first-landscape a{color:inherit;padding:12px 0;text-underline-offset:5px}
  </style>`;
  // On the home page inline the small stylesheet so that a slow CSS fetch
  // cannot hold back the first photo. Other routes reuse the CDN stylesheet.
  if (home) {
    const link = html.match(/<link rel="stylesheet"[^>]+href="\/dayscape\/(assets\/index-[\w-]+\.css)"[^>]*>/);
    if (link) {
      const rules = await readFile(directory + "/" + link[1], "utf8");
      if (!/<\/style/i.test(rules))
        html = html.replace(link[0], () => "<style>" + rules + "</style>");
    }
    // Deep links open a different photograph or a different room.
    html = html.replace("</head>", `<script>if(["date","view","show","scene"].some(k=>new URLSearchParams(location.search).has(k))||location.hash==="#screenings")document.documentElement.classList.add("date-link")</script><style>.date-link .first-landscape{display:none}</style></head>`);
  }
  return html.replace("</head>", css + "</head>")
    .replace('<div id="root"></div>', () => '<div id="root">' + markup + '</div>');
}
