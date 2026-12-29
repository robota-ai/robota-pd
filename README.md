# Robota-PD

Project page of **Robota-PD: Compressing Reasoning and Accelerating Training in Robot-Use Agents via Privileged Distillation** (NVIDIA).

https://robota-ai.github.io/robota-pd/

Static site, no build step. The `?v=` codes behind the asset addresses in `index.html` keep browsers from mixing old and new files: change the code when you change the file. After cloning, `index.html` can be opened directly with a double-click. No server and no network connection are needed.

- `index.html`: page content. One story per section: film, core idea, Robota-PD-Fast (method, results, case study), Robota-PD-Lite (method, training), results, citation. `data-nav` names the menu entry a section belongs to.
- `assets/css/site.css`: styles, light and dark.
- `assets/js/engine.js`: small timeline engine. Every figure is a function of its own time. It loops while it is on screen, can be paused and scrubbed, and has a still state for reduced motion.
- `assets/js/method.js`: the three method figures: the PD algorithm, Robota-PD-Fast, and the two-stage training of Robota-PD-Lite. They share cards, step chips and captions.
- `assets/js/figures.js`: thinking length, training progress, reward close-ups and comparisons.
- `assets/js/case.js`: side-by-side case player and turn inspector.
- `assets/js/page.js`: reveal on scroll, the film and the copy button.
- `assets/data/curves.js`: per-step points of the paper's training-curve figure.
- `assets/data/cot_training.js`: thinking tokens per turn over the 40 training steps of Robota-PD-Fast.
- `assets/data/case.js`: per-turn reasoning, robot state, actions and token counts of the LIBERO-Spatial case (task 6, trial 15).
- `assets/case/<model>/`: front and wrist camera videos and per-turn keyframes, re-rendered in LIBERO from the logged actions.
- `assets/video/`: the film before the core idea and its first frame as the poster. It loads when it is near the screen, plays without sound while it is in view, and loops.
- `assets/img/icon.svg`, `icon-48.png`, `icon-180.png`: the tab and home-screen icon.
- `assets/fonts/`: Inter and Inter Tight, under the SIL Open Font License (`OFL.txt`).
