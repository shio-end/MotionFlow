<h1 align="center">MotionFlow</h1>

<p align="center">
  <img
    src="icons/motionflow-512.png"
    width="150"
    alt="MotionFlow Logo"
  />
</p>

<p align="center">
  <strong>Free and open-source browser-based animation and video editing project.</strong>
</p>

<p align="center">
  <a href="index.html">MotionFlow source</a>
  ·
  <a href="LICENSE">GNU General Public License v3.0</a>
</p>

MotionFlow is based on [Open Motion](https://github.com/Hada45/Open-Motion) by Hada45 and contributors.

## Android

[Download MotionFlow.apk](https://github.com/shio-end/MotionFlow/raw/refs/heads/main/dist/MotionFlow.apk) · [Build instructions and storage notes](android/README.md)

Android 8.0+ test build 1.2.0. Use a current Android System WebView. This preview installs alongside 1.0. Follow the [project transfer steps](android/README.md#moving-projects-from-10) to move your work before uninstalling the older build.

### MotionFlow 1.2

Tap **✦ AI** to cut clips, detect pauses on-device, sequence video layers and add captions or keyframes. Cloud planning and paired MCP clients can propose edits for approval on the device. [คู่มือภาษาไทยและการเชื่อม MCP](android/AI.md) · [Android setup](android/README.md#ai-editing-and-mcp)

## Project Status

**🟨 PROTOTYPE / WORK IN PROGRESS**

MotionFlow is still under active development and is **not production-ready yet**.
Features, project formats, UI behavior, and internal systems may continue to change.

---



---

## Try MotionFlow

MotionFlow currently runs directly in a modern web browser:

Open the local [index.html](index.html) in Chrome to start MotionFlow.

**Recommended browser:** Google Chrome.

Some features may not work correctly in other browsers.

No installation, build step, or development server is required.

---

## About MotionFlow

**MotionFlow** is a free and open-source browser-based animation and video
editing project designed with a strong focus on mobile workflows.

The project currently focuses on keyframe animation, vector editing,
layer-based editing, 3D transforms, timeline controls, and experimental
high-performance rendering.

More advanced motion graphics and visual effects features are still under
active development.

---

## Features

### ⌨️ Keyframe Animation

Animate layer properties using timeline-based keyframes with interpolation
controls.

### 📈 Curve & Easing Editing

Fine-tune animation timing using easing controls and curve editing tools.

### ✒️ Vector Path Editing

Create and edit vector paths with anchors, Bézier handles, point insertion,
open and closed paths, and touch-oriented editing controls.

### 🧭 3D Transform Controls

Work with position and rotation in 3D space, including camera-oriented
transform workflows.

### 🧱 Layer-Based Editing

Build compositions using multiple editable layers with timeline controls,
visibility, ordering, and contextual property editing.

### 🎚️ Timeline Editing

Control layer timing, keyframes, playback position, duration, and animation
properties through the timeline interface.

### ⚡ Rendering & Playback

MotionFlow includes experimental rendering and playback systems focused on
performance, GPU acceleration, export quality, and mobile hardware.

### 📱 Mobile-First Interface

The editor is designed around touch interaction while remaining usable on
desktop browsers.

### 🌐 Browser Based

MotionFlow currently runs directly in a modern web browser without requiring
a traditional installation or build process.

### 📲 Progressive Web App

MotionFlow includes PWA support and can be installed from supported browsers
for a more app-like experience.

### 🆓 Free & Open Source

MotionFlow is released as open-source software under the GNU General Public License v3.0.

---

## In Development

MotionFlow is still evolving. Areas under active development include:

- Motion graphics workflows
- Visual effects
- Rendering quality and performance
- Advanced vector editing
- 3D editing and camera workflows
- Export and media processing
- Timeline and keyframe tools
- Mobile editing experience
- Project management and persistence
- Browser compatibility



---

## Future Native Architecture

MotionFlow is currently developed as a web-based application. This makes it
faster to experiment with new ideas, test editor workflows, and iterate on
features while the project is still in an early stage.

In the future, there are plans to explore a native version of MotionFlow,
including an Android application, once suitable native technologies are mature
enough for the project.

### Opus Framework

MotionFlow may use [Opus Framework](https://youtu.be/bB4_B7TCoMY?si=6yFhzkhmmRT1DMR5)
as one possible foundation for a future native version once it becomes publicly available.


## Technology

The current prototype is primarily built with:

- HTML
- CSS
- JavaScript
- Canvas
- WebGL
- Browser media APIs
- Progressive Web App technologies

The current prototype intentionally remains largely self-contained while
the architecture continues to evolve.

---

## Browser Compatibility

Google Chrome is currently the recommended browser for testing MotionFlow.

Because MotionFlow uses modern browser APIs for rendering, media processing,
GPU acceleration, fullscreen behavior, and local project storage, some features
may behave differently or may not yet work in other browsers.

Mobile Chrome is currently one of the primary development targets.

---

## Contributing

Contributions, testing, bug reports, ideas, and technical discussions are welcome.

If you use an AI coding agent, start with the [AI contributor guide](https://github.com/Hada45/Open-Motion/blob/ai-docs/ai-contributors/README.md).

Because MotionFlow is still under active development, major parts of the
codebase, architecture, project format, and user interface may change.

If you find a bug or have an idea for an improvement, feel free to open an
Issue or contribute to the repository.

---

## License

MotionFlow is licensed under the [GNU General Public License v3.0 only](LICENSE) (`GPL-3.0-only`). See [third-party notices](THIRD_PARTY_NOTICES.txt) for bundled components and the prior MIT notice.
