/** Hand the main thread back between long synchronous slices, in the browser
 * (macrotask) and in node scripts (setImmediate). */
export function yieldToUi(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window !== "undefined" && typeof requestAnimationFrame === "function") {
      requestAnimationFrame(() => resolve());
    } else if (typeof setImmediate === "function") {
      setImmediate(resolve);
    } else {
      setTimeout(resolve, 0);
    }
  });
}
