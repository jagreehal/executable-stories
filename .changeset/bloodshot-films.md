---
'executable-stories-bloodshot': minor
'executable-stories-core': minor
'executable-stories-remotion': patch
---

New experimental package: `executable-stories-bloodshot` turns a recorded test into a [bloodshot](https://github.com/anomalyco/bloodshot) film, with a camera that moves to each click, step captions and a title card. Set its look with `--options`, change any clip with `--edits`, or build on the plain object `recordingFilm()` returns.

The camera, pointer and caption timing behind the Remotion videos moved to `executable-stories-core/recording/*`. `executable-stories-remotion` still exports them.
