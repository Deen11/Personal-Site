# Personal Site

Deen Al Eusuf's personal site at [eusuf.dev](https://eusuf.dev), built with [Astro](https://astro.build). It's a static site built around four coloured threads, one per skill, that run unbroken down the homepage: they weave through the name, plug into the projects that used that skill, become a timeline and tool shelves, and braid into the contact button. You can pluck them, and the dock follows a single thread. Each project also has its own page. With reduced motion on, the threads are drawn in full and hold still.

## Run it

```sh
npm install
npm run dev      # http://localhost:4321
npm run build    # static site in dist/
```

Needs Node 22.12 or newer.

## Where things live

| What | Where |
| --- | --- |
| Projects | `src/content/projects/*.md` (frontmatter drives the posters; the body is the case study and the project page) |
| The threads, intro, about, timeline, tools and contact text | `src/home.ts` |
| Name, email, links and page description | `src/site.ts` |
| Homepage | `src/pages/index.astro` |
| Thread engine | `src/scripts/threads/` (`layout.js` routes the threads through the page, `strands.js` draws and simulates them, `art.js` paints the posters, `main.js` wires it up) |
| Project pages | `src/pages/projects/[slug].astro` |
| Colors, fonts, spacing | `src/styles/global.css` (every page) and `src/styles/home.css` (homepage) |

To add a project, copy one of the files in `src/content/projects/`. Set `featured: true` and list its `threads` for a poster on the homepage; others are listed under "Also built". `art` picks the poster animation (`tide`, `queue`, `blocks` or `bloom`), `image` swaps in a screenshot from `public/`, and `short` gives the poster a shorter name.

## Resume and demo videos

- Drop your resume at `public/resume.pdf`. The Resume links in the nav, hero and contact section appear on the next build once the file exists.
- For a demo video, put the file in `public/videos/` (for example `public/videos/pailot.mp4`) and add `video: /videos/pailot.mp4` to that project's frontmatter. Keep videos under 25 MB, which is Cloudflare's per-file limit, or host them on YouTube and add a `links` entry instead.

## Deploy (Cloudflare)

The domain is registered at Cloudflare, so the site is hosted there too, as a Worker that serves the static build. `wrangler.jsonc` points it at `dist/`. One-time setup:

1. In the Cloudflare dashboard, open **Workers & Pages → Create → Import a repository**, and pick `Deen11/personal-site`.
2. Name the project `personal-site` (it must match `name` in `wrangler.jsonc`). Keep **Build command** `npm run build`, **Deploy command** `npx wrangler deploy`, and **Root directory** `/`. The `.node-version` file tells Cloudflare to use Node 22.
3. Save and deploy. You get a `*.workers.dev` URL.
4. In the Worker, open **Settings → Domains & Routes → Add → Custom domain**, and add `eusuf.dev`, then `www.eusuf.dev`. Cloudflare creates the DNS records itself because the domain is in the same account.

After that, every push to `main` goes live.

Pull requests get a preview too: Workers Builds runs `npm run build` and then `npx wrangler preview`, and posts the preview link on the PR. The `previews` block in `wrangler.jsonc` is what lets `wrangler preview` run, so keep it even though it is empty. Previews have their own build settings: in **Settings → Builds**, the **Previews Base** tab needs **Build command** `npm run build` as well. Each branch also gets its own preview, listed under the **Production** switcher at the top of the Worker, and it copies the Base settings when it is first made. If a preview fails with "assets.directory does not exist", the Build command is empty in the Base settings or in that branch's own settings.
