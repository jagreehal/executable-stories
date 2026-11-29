# executable-stories-backdrops

Backgrounds for executable-stories videos: 22 images, 1920×1080. They live in their own package so `executable-stories-formatters` stays small for anyone who never frames a video.

```bash
npm i -D executable-stories-backdrops
executable-stories video reports/raw-run.json --frame-background dusk-corners
```

`--frame-background` takes a file's name without `.jpg`. For the Remotion `backdrop` prop, copy an image from `images/` into `public/` and pass `staticFile('dusk-corners.jpg')`.

## Credits

Ported from [product-demo-agent-toolkit](https://github.com/chapter-dev-pty-ltd/product-demo-agent-toolkit) (MIT). The `*-halo` images are rendered with [ShaderGradient](https://shadergradient.co) (MIT), the `*-mesh`, `*-corners`, `*-wave`, `*-warp` and `graphite-sphere` ones with [Paper Shaders](https://shaders.paper.design) (Apache-2.0), and the fades and skies are SVG noise and gradients.
