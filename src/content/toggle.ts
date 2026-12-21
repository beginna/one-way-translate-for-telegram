/**
 * The small icon next to a translated message that switches between the
 * translation and the original text.
 */

const SVG_NS = 'http://www.w3.org/2000/svg';
const ICON_PATHS = [
  'M3 5h9M7.5 3v2M5 5c.5 3.5 2.5 6.5 6 8M10 5c-.8 3.8-3 6.8-6.5 8.5',
  'M12.5 21l4.25-9 4.25 9M14 18h5.5',
];

/** Builds the "translate" icon with DOM methods (no innerHTML, as required by the stores). */
function createIcon(): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  const attributes: Record<string, string> = {
    viewBox: '0 0 24 24', width: '18', height: '18', fill: 'none', stroke: 'currentColor',
    'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true',
  };
  for (const [name, value] of Object.entries(attributes)) svg.setAttribute(name, value);
  for (const d of ICON_PATHS) {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', d);
    svg.appendChild(path);
  }
  return svg;
}

export type ShowMode = 'translated' | 'original';

export function createToggle(onToggle: () => void): HTMLElement {
  const button = document.createElement('span');
  button.className = 'tgot-toggle';
  button.dataset.tgotUi = '';
  button.setAttribute('role', 'button');
  button.tabIndex = 0;
  button.appendChild(createIcon());

  const stop = (event: Event) => {
    event.stopPropagation();
  };
  // Keep Telegram from reacting to clicks on the icon (selection, context menu).
  button.addEventListener('mousedown', stop);
  button.addEventListener('pointerdown', stop);
  button.addEventListener('dblclick', stop);
  button.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    onToggle();
  });
  button.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onToggle();
    }
  });
  return button;
}

export function updateToggle(button: HTMLElement, mode: ShowMode): void {
  button.dataset.showing = mode;
  const label = browser.i18n.getMessage(mode === 'translated' ? 'toggleShowOriginal' : 'toggleShowTranslation');
  button.title = label;
  button.setAttribute('aria-label', label);
}
