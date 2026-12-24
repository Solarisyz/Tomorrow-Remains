import type Phaser from "phaser";

const storageKey = "tomorrow-remains.master-volume";
const sliderKeys = new Set([
  "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End", "PageUp", "PageDown", "Enter", " ",
]);

function readMasterVolume(): number {
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved?.trim()) {
      const percent = Number(saved);
      if (Number.isFinite(percent)) return Math.round(Math.max(0, Math.min(100, percent)));
    }
  } catch (error) {
    if (!(error instanceof DOMException)) throw error;
  }
  return 100;
}

export function bindMasterVolume(sound: Phaser.Sound.BaseSoundManager): () => void {
  const slider = document.querySelector<HTMLInputElement>("#master-volume");
  const readout = document.querySelector("#master-volume-value");
  if (!slider || !readout) throw new Error("缺少全局音量控件");

  const controller = new AbortController();
  const { signal } = controller;
  const update = () => {
    sound.volume = slider.valueAsNumber / 100;
    const display = `${slider.value}%`;
    readout.textContent = display;
    slider.setAttribute("aria-valuetext", display);
  };

  slider.value = String(readMasterVolume());
  update();
  slider.addEventListener("input", update, { signal });
  slider.addEventListener("change", () => {
    try {
      localStorage.setItem(storageKey, slider.value);
    } catch (error) {
      if (!(error instanceof DOMException)) throw error;
    }
  }, { signal });
  slider.addEventListener("keydown", (event) => {
    if (sliderKeys.has(event.key)) event.stopPropagation();
  }, { signal });

  return () => controller.abort();
}
