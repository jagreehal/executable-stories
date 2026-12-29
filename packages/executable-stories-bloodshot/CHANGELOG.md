# executable-stories-bloodshot

## 0.1.0

### Minor Changes

- 7fff8bb: New experimental package: `executable-stories-bloodshot` turns a recorded test into a [bloodshot](https://github.com/anomalyco/bloodshot) film, with a camera that moves to each click, step captions and a title card. Set its look with `--options`, change any clip with `--edits`, or build on the plain object `recordingFilm()` returns.

  The camera, pointer and caption timing behind the Remotion videos moved to `executable-stories-core/recording/*`. `executable-stories-remotion` still exports them.

### Patch Changes

- Updated dependencies [7fff8bb]
  - executable-stories-core@0.37.0
