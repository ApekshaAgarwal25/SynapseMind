// chrome-extension/src/popup/MindMapView.jsx
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Network, Download, Maximize2, Minimize2, ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';

// ---------- Layout constants (SVG units) ----------
const COLUMN_WIDTH = [100, 100, 150]; // central, branches, details (deeper levels reuse the last)
const GAP_X = 30;
const GAP_Y = 8;
const LINE_HEIGHT = 13.5;
const PADDING = 14;
const MAX_LINES = [3, 3, 4];

const NODE_STYLE = {
  central: { fill: '#3b82f6', stroke: '#93c5fd', text: '#ffffff', weight: 600, size: 12 },
  branch: { fill: '#a855f7', stroke: '#d8b4fe', text: '#ffffff', weight: 500, size: 11 },
  detail: { fill: '#334155', stroke: '#64748b', text: '#e2e8f0', weight: 400, size: 10.5 },
};

const columnWidth = (depth) => COLUMN_WIDTH[Math.min(depth, COLUMN_WIDTH.length - 1)];
const maxLines = (depth) => MAX_LINES[Math.min(depth, MAX_LINES.length - 1)];

// Break a label into lines that fit a node of the given width
const wrapLabel = (label, width, linesAllowed) => {
  const maxChars = Math.max(8, Math.floor((width - 14) / 6));
  const words = String(label || '').split(/\s+/).filter(Boolean);
  const lines = [];
  let current = '';

  words.forEach((rawWord) => {
    const word = rawWord.length > maxChars ? rawWord.slice(0, maxChars - 1) + '…' : rawWord;
    const next = current ? `${current} ${word}` : word;
    if (next.length > maxChars && current) {
      lines.push(current);
      current = word;
    } else {
      current = next;
    }
  });
  if (current) lines.push(current);

  if (lines.length > linesAllowed) {
    const kept = lines.slice(0, linesAllowed);
    const last = kept[linesAllowed - 1];
    kept[linesAllowed - 1] = (last.length > maxChars - 1 ? last.slice(0, maxChars - 1) : last) + '…';
    return kept;
  }
  return lines.length ? lines : [''];
};

// Left-to-right tree: centre on the left, branches in the middle, details on the right.
// Every node gets its own row, so nothing can overlap, and the whole map is sized from its contents.
const buildLayout = (nodes, edges) => {
  if (!nodes || nodes.length === 0) return null;

  const byId = new Map(nodes.map((n) => [n.id, n]));
  const root = nodes.find((n) => n.type === 'central') || nodes[0];

  // Hierarchy comes from the normal edges; dashed edges are cross-links drawn separately
  const childrenOf = new Map();
  const claimed = new Set([root.id]);
  edges
    .filter((e) => !e.dashed)
    .forEach((e) => {
      if (!byId.has(e.source) || !byId.has(e.target)) return;
      if (claimed.has(e.target)) return;
      claimed.add(e.target);
      if (!childrenOf.has(e.source)) childrenOf.set(e.source, []);
      childrenOf.get(e.source).push(e.target);
    });

  // Anything not connected to the tree hangs off the root so it is still shown
  nodes.forEach((n) => {
    if (!claimed.has(n.id)) {
      claimed.add(n.id);
      if (!childrenOf.has(root.id)) childrenOf.set(root.id, []);
      childrenOf.get(root.id).push(n.id);
    }
  });

  const boxes = new Map();
  let cursorY = 0;

  const place = (id, depth) => {
    const node = byId.get(id);
    const width = columnWidth(depth);
    const lines = wrapLabel(node.label, width, maxLines(depth));
    const height = lines.length * LINE_HEIGHT + 14;
    const kids = childrenOf.get(id) || [];

    let y;
    if (kids.length === 0) {
      y = cursorY;
      cursorY += height + GAP_Y;
    } else {
      const kidBoxes = kids.map((kid) => place(kid, depth + 1));
      const top = kidBoxes[0].y;
      const bottom = kidBoxes[kidBoxes.length - 1].y + kidBoxes[kidBoxes.length - 1].height;
      y = (top + bottom) / 2 - height / 2;
      // A parent can be taller than its children's span: keep following rows clear of it
      cursorY = Math.max(cursorY, y + height + GAP_Y);
    }

    const box = { id, node, depth, width, height, lines, y, x: 0 };
    boxes.set(id, box);
    return box;
  };

  place(root.id, 0);

  // Column x positions
  const maxDepth = Math.max(...[...boxes.values()].map((b) => b.depth));
  const columnX = [];
  let x = 0;
  for (let d = 0; d <= maxDepth; d += 1) {
    columnX[d] = x;
    x += columnWidth(d) + GAP_X;
  }
  boxes.forEach((b) => {
    b.x = columnX[b.depth];
  });

  // Overall size, shifted so everything starts at PADDING
  const all = [...boxes.values()];
  const minY = Math.min(...all.map((b) => b.y));
  const maxY = Math.max(...all.map((b) => b.y + b.height));
  all.forEach((b) => {
    b.x += PADDING;
    b.y += PADDING - minY;
  });

  return {
    boxes,
    width: x - GAP_X + PADDING * 2,
    height: maxY - minY + PADDING * 2,
  };
};

const edgePath = (from, to) => {
  const x1 = from.x + from.width;
  const y1 = from.y + from.height / 2;
  const x2 = to.x;
  const y2 = to.y + to.height / 2;
  const mid = (x1 + x2) / 2;
  return `M ${x1} ${y1} C ${mid} ${y1}, ${mid} ${y2}, ${x2} ${y2}`;
};

const MindMapView = ({ selectedText, loading, generatedContent, onGenerate, onExport }) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const [zoom, setZoom] = useState(1);
  const scrollRef = useRef(null);
  const dragRef = useRef(null);

  const isUnavailable =
    selectedText.includes('No text selected') || selectedText.includes('Error loading');

  const handleGenerateClick = () => {
    if (selectedText && !isUnavailable) {
      onGenerate('mindmap');
    }
  };

  const isMindMap = generatedContent && generatedContent.type === 'mindmap';
  const nodes = isMindMap ? generatedContent.content.nodes || [] : [];
  const edges = isMindMap ? generatedContent.content.edges || [] : [];

  const layout = useMemo(() => buildLayout(nodes, edges), [generatedContent]);

  // Start every new map at normal size, scrolled to the top-left
  useEffect(() => {
    setZoom(1);
    if (scrollRef.current) {
      scrollRef.current.scrollTo({ top: 0, left: 0 });
    }
  }, [generatedContent]);

  const changeZoom = (delta) => setZoom((z) => Math.max(0.6, Math.min(3, +(z + delta).toFixed(2))));

  // Drag to pan (the map scrolls inside its box)
  const onPointerDown = (e) => {
    if (!scrollRef.current) return;
    dragRef.current = {
      x: e.clientX,
      y: e.clientY,
      left: scrollRef.current.scrollLeft,
      top: scrollRef.current.scrollTop,
    };
    scrollRef.current.setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = (e) => {
    if (!dragRef.current || !scrollRef.current) return;
    scrollRef.current.scrollLeft = dragRef.current.left - (e.clientX - dragRef.current.x);
    scrollRef.current.scrollTop = dragRef.current.top - (e.clientY - dragRef.current.y);
  };
  const onPointerUp = () => {
    dragRef.current = null;
  };

  const renderMindMap = () => {
    if (!isMindMap) return null;

    if (!layout) {
      return (
        <div className="mt-4 p-4 text-sm text-slate-400 bg-slate-800 border border-slate-700 rounded-lg">
          No concepts were found in this text. Try selecting a longer passage.
        </div>
      );
    }

    return (
      <div className="mt-4 animate-fadeIn">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-md bg-gradient-to-br from-purple-500/20 to-pink-500/20">
              <Network size={18} />
            </div>
            <h3 className="font-semibold text-slate-200">Interactive Mind Map</h3>
          </div>

          <div className="flex gap-1.5">
            <button
              onClick={() => changeZoom(-0.2)}
              className="p-2 bg-slate-700 hover:bg-slate-600 rounded-lg transition-colors"
              title="Zoom out"
            >
              <ZoomOut size={16} />
            </button>
            <button
              onClick={() => changeZoom(0.2)}
              className="p-2 bg-slate-700 hover:bg-slate-600 rounded-lg transition-colors"
              title="Zoom in"
            >
              <ZoomIn size={16} />
            </button>
            <button
              onClick={() => setZoom(1)}
              className="p-2 bg-slate-700 hover:bg-slate-600 rounded-lg transition-colors"
              title="Reset zoom"
            >
              <RotateCcw size={16} />
            </button>
            <button
              onClick={() => setIsExpanded(!isExpanded)}
              className="p-2 bg-slate-700 hover:bg-slate-600 rounded-lg transition-colors"
              title={isExpanded ? 'Collapse' : 'Expand'}
            >
              {isExpanded ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
            </button>
            <button
              onClick={() =>
                onExport(
                  JSON.stringify(generatedContent.content, null, 2),
                  `synapsemind-mindmap-${Date.now()}.json`
                )
              }
              className="p-2 bg-slate-700 hover:bg-slate-600 rounded-lg transition-colors"
              title="Export"
            >
              <Download size={16} />
            </button>
          </div>
        </div>

        <div
          ref={scrollRef}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerLeave={onPointerUp}
          className={`bg-slate-800 border border-slate-700 rounded-lg overflow-auto cursor-grab active:cursor-grabbing ${
            isExpanded ? 'max-h-[34rem]' : 'max-h-80'
          }`}
        >
          <svg
            viewBox={`0 0 ${layout.width} ${layout.height}`}
            style={{ width: `${zoom * 100}%`, height: 'auto', display: 'block', userSelect: 'none' }}
            role="img"
            aria-label="Mind map"
          >
            {/* Cross-links (dashed) and tree edges, drawn under the nodes */}
            {edges.map((edge, i) => {
              const from = layout.boxes.get(edge.source);
              const to = layout.boxes.get(edge.target);
              if (!from || !to) return null;
              return (
                <path
                  key={edge.id || i}
                  d={edgePath(from, to)}
                  fill="none"
                  stroke={edge.dashed ? '#f59e0b' : '#6366f1'}
                  strokeWidth={edge.dashed ? 1.2 : 1.6}
                  strokeDasharray={edge.dashed ? '4 3' : undefined}
                  opacity={edge.dashed ? 0.6 : 0.7}
                />
              );
            })}

            {[...layout.boxes.values()].map((box) => {
              const style = NODE_STYLE[box.node.type] || NODE_STYLE[box.depth === 0 ? 'central' : box.depth === 1 ? 'branch' : 'detail'];
              const textTop = box.height / 2 - ((box.lines.length - 1) * LINE_HEIGHT) / 2;
              return (
                <g key={box.id} transform={`translate(${box.x}, ${box.y})`}>
                  <title>{box.node.full_label || box.node.label}</title>
                  <rect
                    width={box.width}
                    height={box.height}
                    rx="8"
                    fill={style.fill}
                    stroke={style.stroke}
                    strokeWidth="1.2"
                  />
                  <text
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill={style.text}
                    fontSize={style.size}
                    fontWeight={style.weight}
                    style={{ pointerEvents: 'none' }}
                  >
                    {box.lines.map((line, i) => (
                      <tspan key={i} x={box.width / 2} y={textTop + i * LINE_HEIGHT}>
                        {line}
                      </tspan>
                    ))}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        <div className="mt-3 pt-3 border-t border-slate-700 text-xs text-slate-400 flex justify-between">
          <span>
            {nodes.length} nodes, {edges.length} connections · drag to move, hover for full text
          </span>
          <span>{new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Generate Button */}
      <button
        onClick={handleGenerateClick}
        disabled={loading || isUnavailable}
        className={`w-full py-3 rounded-lg font-semibold transition-all ${
          loading || isUnavailable
            ? 'bg-slate-700 cursor-not-allowed text-slate-400'
            : 'bg-gradient-to-r from-purple-500 to-pink-500 hover:from-purple-600 hover:to-pink-600 text-white shadow-lg hover:shadow-xl'
        }`}
      >
        {loading ? (
          <span className="flex items-center justify-center gap-2">
            <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
            Generating Mind Map...
          </span>
        ) : (
          <span className="flex items-center justify-center gap-2">
            <Network size={18} />
            Generate Mind Map
          </span>
        )}
      </button>

      {/* Mind Map Display */}
      {renderMindMap()}

      {/* Empty State */}
      {!generatedContent && !loading && (
        <div className="text-center py-8 text-slate-400">
          <div className="text-4xl mb-3">🧠</div>
          <h3 className="font-medium mb-2">Visual Learning Assistant</h3>
          <p className="text-sm">Generate interactive mind maps from selected text</p>
          <div className="mt-4 text-xs space-y-2">
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full bg-blue-500"></div>
              <span>Central topic</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full bg-purple-500"></div>
              <span>Main branches</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full bg-slate-500"></div>
              <span>Key details</span>
            </div>
          </div>
        </div>
      )}

      {/* Legend */}
      {isMindMap && layout && (
        <div className="text-xs text-slate-400 bg-slate-800/50 p-3 rounded-lg border border-slate-700">
          <div className="font-medium mb-2 text-slate-300">Legend</div>
          <div className="grid grid-cols-3 gap-2">
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full bg-blue-500"></div>
              <span>Central topic</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full bg-purple-500"></div>
              <span>Branch</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full bg-slate-500"></div>
              <span>Detail</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default MindMapView;
