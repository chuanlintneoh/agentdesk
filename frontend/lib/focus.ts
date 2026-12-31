// Where the keyboard goes when the thing it was on disappears. Without this it falls back to the top of the page.

export const lessMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export const isIdle = () => {
  const { activeElement } = document;
  return !activeElement || activeElement === document.body || activeElement.getAttribute("tabindex") === "-1";
};

export const moveFocus = (to: HTMLElement | null) => to?.focus({ preventScroll: true });

/** Goes to a part of the page. A plain `#link` would add an entry to the history, and Back would have to undo it first. */
export function goTo(id: string) {
  const part = document.getElementById(id);
  if (!part) return;
  if (part.tabIndex < 0) part.tabIndex = -1;
  part.scrollIntoView();
  moveFocus(part);
}
