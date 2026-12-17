/** Pan and zoom an SVG through its viewBox: drag or scroll moves, pinch or ctrl+scroll zooms. */

// Fitting never zooms in past this, so a small view keeps readable text.
const MAX_FIT_SCALE = 1.4;
const MAX_SCALE = 3;

type Point = { x: number; y: number };

/** Wires `svg`, fits it once it has a size; returns the functions that fit it again and stop watching its size. */
export function panZoom(svg: SVGSVGElement) {
  const { width, height } = svg.viewBox.baseVal;
  // Pixels per SVG unit, and the visible top-left corner in SVG units.
  let scale = 0;
  let x = 0;
  let y = 0;
  // Pressed pointers: one drags, two pinch.
  const pointers = new Map<number, Point>();

  const fitScale = () =>
    Math.min(MAX_FIT_SCALE, svg.clientWidth / width, svg.clientHeight / height);

  const apply = () => {
    const box = `${x} ${y} ${svg.clientWidth / scale} ${svg.clientHeight / scale}`;

    svg.setAttribute("viewBox", box);
  };

  const fit = () => {
    scale = fitScale();
    x = (width - svg.clientWidth / scale) / 2;
    y = (height - svg.clientHeight / scale) / 2;
    apply();
  };

  // Keeps the SVG point under client point `at` in place.
  const zoom = (at: Point, factor: number) => {
    const box = svg.getBoundingClientRect();
    const [px, py] = [at.x - box.left, at.y - box.top];
    const next = Math.max(fitScale() / 2, Math.min(MAX_SCALE, scale * factor));

    x += px / scale - px / next;
    y += py / scale - py / next;
    scale = next;
  };

  // The middle of the first two pointers and their distance; one pointer has distance 0.
  const gesture = () => {
    const [a, b = a] = pointers.values();

    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, span: Math.hypot(a.x - b.x, a.y - b.y) };
  };

  const resized = new ResizeObserver(() => {
    if (svg.clientWidth === 0) {
      return;
    }

    if (scale === 0) {
      fit();
    } else {
      apply();
    }
  });

  svg.removeAttribute("width");
  svg.removeAttribute("height");
  resized.observe(svg);

  svg.addEventListener(
    "wheel",
    (event) => {
      event.preventDefault();

      if (event.ctrlKey) {
        const delta = Math.max(-50, Math.min(50, event.deltaY));

        zoom({ x: event.clientX, y: event.clientY }, Math.exp(-delta * 0.01));
      } else {
        x += event.deltaX / scale;
        y += event.deltaY / scale;
      }

      apply();
    },
    { passive: false },
  );

  svg.addEventListener("pointerdown", (event) => {
    svg.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  });

  svg.addEventListener("pointermove", (event) => {
    if (!pointers.has(event.pointerId)) {
      return;
    }

    const before = gesture();

    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

    const after = gesture();

    x -= (after.x - before.x) / scale;
    y -= (after.y - before.y) / scale;

    if (before.span > 0) {
      zoom(after, after.span / before.span);
    }

    apply();
  });

  const release = (event: PointerEvent) => pointers.delete(event.pointerId);

  svg.addEventListener("pointerup", release);
  svg.addEventListener("pointercancel", release);

  return { fit, stop: () => resized.disconnect() };
}
