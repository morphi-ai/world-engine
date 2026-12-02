# MoraWorld

Project website at [morphi-ai.github.io/world-engine](https://morphi-ai.github.io/world-engine/).

The site is static. GitHub Pages publishes the repository root on `main`. The viewpoint memory comparison uses the original paired recordings.

For a local preview, run `python3 -m http.server 8000` in your checkout and open `http://localhost:8000/`. To propose an edit, create your own branch, commit the change, and open a pull request to `main`.

Article paragraphs use `mw-prose` from `editorial/prose.css`, loaded after chapter/theme styles in both the homepage and embedded pages. The shared measure is 960px, with Montserrat at 18px, 1.75 line height and 1em paragraph gaps. Paragraphs use justified text with a naturally aligned final line and normal letter/word spacing. Use `mw-prose-group` for a prose block with a shared reading width. Keep one idea per paragraph, usually two to four sentences of comparable length within a section. Do not force equal heights or insert manual line breaks to shape prose. Captions, labels, tables, and interactive controls retain their own styles.

Use the shared OMP Harness wordmark from `editorial/brand.css` in prose and demo labels: `<span class="omp-harness"><span class="omp-brand-name">OMP</span> <span class="omp-harness-name">Harness</span></span>`. OMP stays muted purple (`#937CBD`), Harness stays coral (`#E58161`).
