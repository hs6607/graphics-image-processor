# Graphics Image Processor

An interactive image processing and panoramic stitching application built with JavaScript and p5.js. It demonstrates real time pixel buffer manipulation, convolution filters, image transformations, and panorama assembly from image pairs.

## Run locally

The project has no package installation step. From the project folder, start a local static server:

```bash
python -m http.server 8000
```

Then open `http://localhost:8000` and use the on-screen controls to explore the image processing and panorama workflows. Opening `index.html` directly may prevent local image assets from loading in some browsers.

## Tech

- JavaScript
- p5.js
- Pixel level image processing and convolution filters

## Engineering notes

- Image effects operate on pixel buffers directly, making the convolution and transformation steps visible rather than hiding them behind a third-party image-processing API.
- The panorama workflow works from paired image inputs and exposes the intermediate processing through browser controls.
- Keeping the project as a static p5.js application makes it easy to inspect and run without a build toolchain.
