export function protectTourScreen(screen: HTMLElement) {
  const controller = new AbortController();

  function block(event: Event) {
    if (!(event.target instanceof Node) || !screen.contains(event.target)) return;

    event.preventDefault();
    event.stopImmediatePropagation();
  }

  // Capture before React and any document-level navigation handlers.
  for (const type of ['click', 'auxclick', 'keydown', 'beforeinput', 'input', 'change', 'submit', 'drop']) {
    window.addEventListener(type, block, { capture: true, signal: controller.signal });
  }

  return controller;
}
