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
const TIP_OFFSET: number = 14;
const TIP_EDGE: number = 12;

function svgEl<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Readonly<Record<string, string>>): SVGElementTagNameMap[K] {
  const el: SVGElementTagNameMap[K] = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
  return el;
}

function div(className: string, text: string = ''): HTMLDivElement {
  const node: HTMLDivElement = document.createElement('div');
  node.className = className;
  if (text !== '') node.textContent = text;
  return node;
}

export function createTreeCanvas(options: TreeCanvasOptions): TreeCanvasHandle {
  const { host, graph, onSelect, onToggle } = options;
  const { bounds } = graph;
  let viewX: number = bounds.left;
  let viewY: number = bounds.top;
  let viewW: number = bounds.width;
  let viewH: number = bounds.height;
  let planning: boolean = false;
  let latestAllocated: ReadonlySet<string> = new Set<string>();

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

  const tip: HTMLDivElement = div('tree-hover-tip');
  tip.setAttribute('aria-hidden', 'true');

  svg.append(edgeLayer, nodeLayer, labelLayer);
  host.replaceChildren(svg, tip);

  let tipNodeId: string | null = null;
  let tipNodeAllocated: boolean = false;
  let tipClientX: number = 0;
  let tipClientY: number = 0;

  const hideTip = (): void => {
    tipNodeId = null;
    tipNodeAllocated = false;
    tip.classList.remove('visible');
  };

  const positionTip = (clientX: number, clientY: number): void => {
    tipClientX = clientX;
    tipClientY = clientY;
    const hostRect: DOMRect = host.getBoundingClientRect();
    if (hostRect.width <= 0 || hostRect.height <= 0) return;
    const tipW: number = tip.offsetWidth > 0 ? tip.offsetWidth : 260;
    const tipH: number = tip.offsetHeight > 0 ? tip.offsetHeight : 110;
    let left: number = clientX - hostRect.left + TIP_OFFSET;
    let top: number = clientY - hostRect.top + TIP_OFFSET;
    if (left + tipW + TIP_EDGE > hostRect.width) {
      left = Math.max(TIP_EDGE, clientX - hostRect.left - tipW - TIP_OFFSET);
    }
    if (top + tipH + TIP_EDGE > hostRect.height) {
      top = Math.max(TIP_EDGE, clientY - hostRect.top - tipH - TIP_OFFSET);
    }
    tip.style.left = `${Math.round(left)}px`;
    tip.style.top = `${Math.round(top)}px`;
  };

  const renderTipContent = (node: TreeNodeView): void => {
    const held: boolean = latestAllocated.has(node.id);
    tipNodeId = node.id;
    tipNodeAllocated = held;
    tip.replaceChildren();
    const head: HTMLDivElement = div('tree-hover-meta');
    const pathSpan: HTMLSpanElement = document.createElement('span');
    pathSpan.className = 'tree-hover-path';
    pathSpan.style.color = node.pathTint;
    pathSpan.textContent = node.pathName;
    const kindSpan: HTMLSpanElement = document.createElement('span');
    kindSpan.className = 'tree-hover-kind';
    kindSpan.textContent = node.specialty !== null ? `${node.kind} · ${node.specialty}` : node.kind;
    head.append(pathSpan, kindSpan);
    if (held) {
      const heldSpan: HTMLSpanElement = document.createElement('span');
      heldSpan.className = 'tree-hover-held';
      heldSpan.textContent = 'Allocated';
      head.append(heldSpan);
    }
    const titleEl: HTMLParagraphElement = document.createElement('p');
    titleEl.className = 'tree-hover-name';
    titleEl.textContent = node.name;
    const descEl: HTMLParagraphElement = document.createElement('p');
    descEl.className = 'tree-hover-desc';
    descEl.textContent = node.description;
    tip.append(head, titleEl, descEl);
    const generatedSummary: string = node.bonuses.join(' · ');
    if (node.bonuses.length > 0 && node.description !== generatedSummary) {
      const list: HTMLUListElement = document.createElement('ul');
      list.className = 'tree-hover-bonuses';
      for (const bonus of node.bonuses) {
        const item: HTMLLIElement = document.createElement('li');
        item.textContent = bonus;
        list.append(item);
      }
      tip.append(list);
    } else if (node.bonuses.length === 0 && node.weapon !== null) {
      const reqEl: HTMLParagraphElement = document.createElement('p');
      reqEl.className = 'tree-hover-req';
      reqEl.textContent = `Requires ${node.weapon}`;
      tip.append(reqEl);
    }
  };

  const showTip = (node: TreeNodeView, clientX: number, clientY: number): void => {
    tipClientX = clientX;
    tipClientY = clientY;
    const held: boolean = latestAllocated.has(node.id);
    if (tipNodeId !== node.id || tipNodeAllocated !== held) {
      renderTipContent(node);
    }
    tip.classList.add('visible');
    positionTip(clientX, clientY);
  };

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
    hideTip();
    svg.classList.add('dragging');
  });

  svg.addEventListener('pointermove', (event: PointerEvent): void => {
    if (dragging) {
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
      return;
    }
    if (tipNodeId !== null) positionTip(event.clientX, event.clientY);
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
      hideTip();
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
    if (!(target instanceof Element)) {
      hideTip();
      return;
    }
    const id: string | null = target.getAttribute('data-node-id');
    if (id === null) {
      hideTip();
      return;
    }
    const found = nodeEls.get(id);
    if (found !== undefined) {
      onSelect(found.node);
      if (event.pointerType !== 'touch') showTip(found.node, event.clientX, event.clientY);
    }
  });

  svg.addEventListener('pointerleave', hideTip);

  const update = (state: TreeCanvasState): void => {
    planning = state.planning;
    latestAllocated = state.allocated;
    if (tipNodeId !== null && tip.classList.contains('visible')) {
      const nextHeld: boolean = latestAllocated.has(tipNodeId);
      if (nextHeld !== tipNodeAllocated) {
        const activeTipNode = nodeEls.get(tipNodeId);
        if (activeTipNode !== undefined) {
          renderTipContent(activeTipNode.node);
          positionTip(tipClientX, tipClientY);
        }
      }
    }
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
