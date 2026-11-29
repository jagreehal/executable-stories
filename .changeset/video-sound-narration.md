---
'executable-stories-formatters': minor
'executable-stories-core': minor
'executable-stories-playwright': minor
'executable-stories-remotion': minor
'executable-stories-showcase-cli': minor
'executable-stories-backdrops': minor
'executable-stories-react': minor
---

Sound, narration and backdrops for recorded videos, and microsecond durations in traces.

- `executable-stories video --sound` adds a click to each click and a key sound to each key typed. The Playwright adapter records key presses and fills in `story.recording.keys`.
- `video --narrate` speaks each step with ElevenLabs (`ELEVENLABS_API_KEY`, `--voice`, `--voice-model`) and holds the step on screen until its line ends.
- `video --contact-sheet` writes `<scenario>.sheet.jpg`, 24 frames of the video on one image.
- `--frame-background` takes a backdrop name or an image file. The new `executable-stories-backdrops` package ships 22 named backdrops.
- `@ffmpeg-installer/ffmpeg` and `executable-stories-backdrops` are optional peers. Install them when you want them: `video` and `record` look for ffmpeg in `FFMPEG_PATH`, then that package, then `PATH`.
- executable-stories-remotion plays a clip's sound track, adds `highlight="magnify"` and takes a `backdrop` image.
- `executable-stories-showcase shoot` waits for the page to settle when a scenario has no `ready` selector and reports anything still pending as `unsettled`. `--no-settle` skips the wait.
- Durations under a millisecond read in microseconds ("26 µs"). The trace waterfall notes when spans share a start time, since OpenTelemetry records start times to the millisecond.
