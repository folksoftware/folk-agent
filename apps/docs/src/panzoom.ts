/** Pan and zoom an SVG through its viewBox: drag or scroll moves, pinch or ctrl+scroll zooms at the pointer. */

// Fitting never zooms in past this, so a small view keeps readable text.
const MAX_FIT_SCALE = 1.4;
const MAX_SCALE = 3;

/** Wires `svg`, fits it once it has a size; returns the functions that fit it again and stop watching its size. */
export function panZoom(svg: SVGSVGElement) {
  const { width, height } = svg.viewBox.baseVal;
  // Pixels per SVG unit, and the visible top-left corner in SVG units.
  let scale = 0;
  let x = 0;
  let y = 0;
  let last: { x: number; y: number } | undefined;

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
        const box = svg.getBoundingClientRect();
        const [px, py] = [event.clientX - box.left, event.clientY - box.top];
        const factor = Math.exp(-Math.max(-50, Math.min(50, event.deltaY)) * 0.01);
        const next = Math.max(fitScale() / 2, Math.min(MAX_SCALE, scale * factor));

        x += px / scale - px / next;
        y += py / scale - py / next;
        scale = next;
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
    last = { x: event.clientX, y: event.clientY };
  });

  svg.addEventListener("pointermove", (event) => {
    if (last === undefined) {
      return;
    }

    x -= (event.clientX - last.x) / scale;
    y -= (event.clientY - last.y) / scale;
    last = { x: event.clientX, y: event.clientY };
    apply();
  });

  svg.addEventListener("pointerup", () => (last = undefined));
  svg.addEventListener("pointercancel", () => (last = undefined));

  return { fit, stop: () => resized.disconnect() };
}
