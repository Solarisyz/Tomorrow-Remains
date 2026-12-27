import { audioMix } from "../core/AudioMix";

const sliderKeys = new Set([
  "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End", "PageUp", "PageDown", "Enter", " ",
]);

export function savedPercent(value: string | null, fallback = 100): number {
  if (!value?.trim() || !Number.isFinite(Number(value))) return fallback;
  return Math.round(Math.max(0, Math.min(100, Number(value))));
}

function readVolume(key: string): number {
  try {
    return savedPercent(localStorage.getItem(key), savedPercent(localStorage.getItem("tomorrow-remains.master-volume")));
  } catch (error) {
    if (!(error instanceof DOMException)) throw error;
    return 100;
  }
}

export function bindVolumeControls(): () => void {
  const controller = new AbortController();
  const { signal } = controller;
  for (const channel of ["music", "effects"] as const) {
    const id = channel + "-volume";
    const key = "tomorrow-remains." + id;
    const slider = document.querySelector<HTMLInputElement>("#" + id);
    const readout = document.querySelector("#" + id + "-value");
    if (!slider || !readout) throw Error("缺少音量控件 " + id);
    const update = () => {
      audioMix.set(channel, slider.valueAsNumber / 100);
      const display = slider.value + "%";
      readout.textContent = display;
      slider.setAttribute("aria-valuetext", display);
    };

    slider.value = String(readVolume(key));
    update();
    slider.addEventListener("input", update, { signal });
    slider.addEventListener("change", () => {
      update();
      try {
        localStorage.setItem(key, slider.value);
      } catch (error) {
        if (!(error instanceof DOMException)) throw error;
      }
    }, { signal });
    slider.addEventListener("keydown", event => {
      if (sliderKeys.has(event.key)) event.stopPropagation();
    }, { signal });
  }
  return () => controller.abort();
}
