# robota-sd

Project page of **Robota-SD: Accelerating Training and Compressing Reasoning in Robotic Use Agents via Self-Distillation** (NVIDIA).

https://robota-ai.github.io/robota-sd/

Static site, no build step. Serve the folder with any static server, for example `python3 -m http.server`.

- `index.html`: page content.
- `assets/css/site.css`: styles, light and dark.
- `assets/js/engine.js`: small timeline engine. Every figure is a function of its own time, with play, replay and scrubbing, and a still state for reduced motion.
- `assets/js/assembly.js`: the method, taken apart and put together.
- `assets/js/figures.js`: training race, thinking length, reward close-ups and comparisons.
- `assets/js/case.js`: side-by-side case player and turn inspector.
- `assets/data/curves.json`: per-step points of the paper's training-curve figure.
- `assets/data/cot_training.json`: thinking tokens per turn over the 40 training steps of Robota-SD-Fast.
- `assets/data/case.json`: per-turn reasoning, robot state, actions and token counts of the LIBERO-Spatial case (task 6, trial 15).
- `assets/case/<model>/`: front and wrist camera videos and per-turn keyframes, re-rendered in LIBERO from the logged actions.
