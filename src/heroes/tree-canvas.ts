import type { TreeEdgeView, TreeGraph, TreeNodeView } from './tree-planner.ts';

export interface TreeCanvasOptions {
  readonly host: HTMLElement;
  readonly graph: TreeGraph;
  readonly onSelect: (node: TreeNodeView) => void;
  readonly onToggle: (node: TreeNodeView) => void;
}

export interface TreeCanvasState {
  readonly allocated: ReadonlySet<string>;
  readonly reachable: ReadonlySet<string>;
  readonly matches: ReadonlySet<string>;
  readonly selectedId: string | null;
  readonly planning: boolean;
}

export interface TreeCanvasHandle {
  update(state: TreeCanvasState): void;
  zoomBy(factor: number): void;
  fit(): void;
  focusNode(nodeId: string): void;
}

const SVG_NS = 'http://www.w3.org/2000/svg' as const;
const MIN_SCALE: number = 0.65;
const MAX_SCALE: number = 8;
const DRAG_THRESHOLD: number = 5;

function svgEl<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Readonly<Record<string, string>>): SVGElementTagNameMap[K] {
  const el: SVGElementTagNameMap[K] = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
  return el;
}

export function createTreeCanvas(options: TreeCanvasOptions): TreeCanvasHandle {
  const { host, graph, onSelect, onToggle } = options;
  const { bounds } = graph;
  let viewX: number = bounds.left;
  let viewY: number = bounds.top;
  let viewW: number = bounds.width;
  let viewH: number = bounds.height;
  let planning: boolean = false;

  const svg: SVGSVGElement = svgEl('svg', {
    class: 'tree-svg',
    viewBox: `${viewX} ${viewY} ${viewW} ${viewH}`,
    role: 'img',
    'aria-label': `Interactive Skill Tree with ${graph.nodes.length} places`,
  });

  const edgeLayer: SVGGElement = svgEl('g', { class: 'tree-edges' });
  const nodeLayer: SVGGElement = svgEl('g', { class: 'tree-nodes' });
  const labelLayer: SVGGElement = svgEl('g', { class: 'tree-labels' });

  const edgeEls: Map<string, { readonly el: SVGLineElement; readonly edge: TreeEdgeView }> = new Map();
  for (const edge of graph.edges) {
    const line: SVGLineElement = svgEl('line', {
      x1: String(edge.x1),
      y1: String(edge.y1),
      x2: String(edge.x2),
      y2: String(edge.y2),
      class: 'tree-edge',
    });
    edgeLayer.append(line);
    edgeEls.set(edge.key, { el: line, edge });
  }

  const nodeEls: Map<string, { readonly el: SVGCircleElement; readonly node: TreeNodeView }> = new Map();
  for (const node of graph.nodes) {
    const circle: SVGCircleElement = svgEl('circle', {
      cx: String(node.x),
      cy: String(node.y),
      r: String(node.radius),
      class: `tree-node tree-node-${node.kind}`,
      'data-node-id': node.id,
      style: `--node-tint: ${node.pathTint}`,
    });
    const title: SVGTitleElement = svgEl('title', {});
    title.textContent = `${node.name} (${node.pathName})`;
    circle.append(title);
    nodeLayer.append(circle);
    nodeEls.set(node.id, { el: circle, node });
  }

  for (const label of graph.labels) {
    const text: SVGTextElement = svgEl('text', {
      x: String(label.x),
      y: String(label.y),
      fill: label.tint,
      class: 'tree-path-label',
      'text-anchor': 'middle',
    });
    text.textContent = label.name;
    labelLayer.append(text);
  }

  svg.append(edgeLayer, nodeLayer, labelLayer);
  host.replaceChildren(svg);

  const applyViewBox = (): void => {
    svg.setAttribute('viewBox', `${viewX.toFixed(1)} ${viewY.toFixed(1)} ${viewW.toFixed(1)} ${viewH.toFixed(1)}`);
  };

  const clampZoom = (nextW: number, nextH: number, anchorX: number, anchorY: number): void => {
    const minW: number = bounds.width / MAX_SCALE;
    const maxW: number = bounds.width / MIN_SCALE;
    const clampedW: number = Math.min(maxW, Math.max(minW, nextW));
    const ratio: number = clampedW / nextW;
    const clampedH: number = nextH * ratio;
    const fracX: number = (anchorX - viewX) / viewW;
    const fracY: number = (anchorY - viewY) / viewH;
    viewW = clampedW;
    viewH = clampedH;
    viewX = anchorX - fracX * viewW;
    viewY = anchorY - fracY * viewH;
    applyViewBox();
  };

  const fit = (): void => {
    viewX = bounds.left;
    viewY = bounds.top;
    viewW = bounds.width;
    viewH = bounds.height;
    applyViewBox();
  };

  const zoomBy = (factor: number): void => {
    const cx: number = viewX + viewW / 2;
    const cy: number = viewY + viewH / 2;
    clampZoom(viewW / factor, viewH / factor, cx, cy);
  };

  const focusNode = (nodeId: string): void => {
    const entry = nodeEls.get(nodeId);
    if (entry === undefined) return;
    const targetW: number = Math.min(viewW, bounds.width / 2.6);
    const targetH: number = bounds.height * (targetW / bounds.width);
    viewW = targetW;
    viewH = targetH;
    viewX = entry.node.x - viewW / 2;
    viewY = entry.node.y - viewH / 2;
    applyViewBox();
  };

  let dragging: boolean = false;
  let moved: boolean = false;
  let startClientX: number = 0;
  let startClientY: number = 0;
  let startViewX: number = 0;
  let startViewY: number = 0;

  svg.addEventListener('pointerdown', (event: PointerEvent): void => {
    if (event.button !== 0) return;
    dragging = true;
    moved = false;
    startClientX = event.clientX;
    startClientY = event.clientY;
    startViewX = viewX;
    startViewY = viewY;
    svg.classList.add('dragging');
  });

  svg.addEventListener('pointermove', (event: PointerEvent): void => {
    if (!dragging) return;
    const dx: number = event.clientX - startClientX;
    const dy: number = event.clientY - startClientY;
    if (!moved && Math.hypot(dx, dy) > DRAG_THRESHOLD) {
      moved = true;
      svg.setPointerCapture(event.pointerId);
    }
    if (!moved) return;
    const rect: DOMRect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    viewX = startViewX - (dx / rect.width) * viewW;
    viewY = startViewY - (dy / rect.height) * viewH;
    applyViewBox();
  });

  const endDrag = (event: PointerEvent): void => {
    if (!dragging) return;
    dragging = false;
    svg.classList.remove('dragging');
    if (svg.hasPointerCapture(event.pointerId)) svg.releasePointerCapture(event.pointerId);
  };

  svg.addEventListener('pointerup', endDrag);
  svg.addEventListener('pointercancel', endDrag);
  window.addEventListener('pointerup', endDrag);
  window.addEventListener('pointercancel', endDrag);

  svg.addEventListener(
    'wheel',
    (event: WheelEvent): void => {
      event.preventDefault();
      const rect: DOMRect = svg.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const anchorX: number = viewX + ((event.clientX - rect.left) / rect.width) * viewW;
      const anchorY: number = viewY + ((event.clientY - rect.top) / rect.height) * viewH;
      const factor: number = event.deltaY < 0 ? 1.18 : 1 / 1.18;
      clampZoom(viewW / factor, viewH / factor, anchorX, anchorY);
    },
    { passive: false },
  );

  svg.addEventListener('click', (event: MouseEvent): void => {
    if (moved) return;
    const target: EventTarget | null = event.target;
    if (!(target instanceof Element)) return;
    const nodeEl: Element | null = target.closest('[data-node-id]');
    if (nodeEl === null) return;
    const id: string | null = nodeEl.getAttribute('data-node-id');
    if (id === null) return;
    const found = nodeEls.get(id);
    if (found === undefined) return;
    onSelect(found.node);
    if (planning) onToggle(found.node);
  });

  svg.addEventListener('pointerover', (event: PointerEvent): void => {
    if (dragging) return;
    const target: EventTarget | null = event.target;
    if (!(target instanceof Element)) return;
    const id: string | null = target.getAttribute('data-node-id');
    if (id === null) return;
    const found = nodeEls.get(id);
    if (found !== undefined) onSelect(found.node);
  });

  const update = (state: TreeCanvasState): void => {
    planning = state.planning;
    svg.classList.toggle('planning', planning);
    const hasSearch: boolean = state.matches.size > 0;
    for (const { el, edge } of edgeEls.values()) {
      const lit: boolean = state.allocated.has(edge.from) && state.allocated.has(edge.to);
      const near: boolean =
        !lit &&
        planning &&
        ((state.allocated.has(edge.from) && state.reachable.has(edge.to)) ||
          (state.allocated.has(edge.to) && state.reachable.has(edge.from)));
      el.classList.toggle('lit', lit);
      el.classList.toggle('near', near);
    }
    for (const { el, node } of nodeEls.values()) {
      const held: boolean = state.allocated.has(node.id);
      const reach: boolean = planning && !held && state.reachable.has(node.id);
      const matched: boolean = hasSearch && state.matches.has(node.id);
      const dimmed: boolean = hasSearch && !matched && !held;
      el.classList.toggle('held', held);
      el.classList.toggle('reach', reach);
      el.classList.toggle('match', matched);
      el.classList.toggle('dim', dimmed);
      el.classList.toggle('selected', state.selectedId === node.id);
    }
  };

  return { update, zoomBy, fit, focusNode };
}
