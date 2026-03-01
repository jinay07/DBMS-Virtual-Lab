import React, { useState, useRef, useEffect } from 'react';
import { useDatabaseContext } from '../context/DatabaseContext';
import '../styles/DiagramSection.css';

const columnActions = [
  {
    id: 'rename',
    label: 'Rename Column',
    icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z" /></svg>
  },
  {
    id: 'nullable',
    label: 'Toggle Nullable',
    icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="6" y="6" width="12" height="12" rx="1" transform="rotate(45 12 12)" /></svg>
  },
  {
    id: 'unique',
    label: 'Toggle Unique',
    icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></svg>
  },
  {
    id: 'index',
    label: 'Create Index',
    icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="8" y1="6" x2="21" y2="6" /><line x1="8" y1="12" x2="21" y2="12" /><line x1="8" y1="18" x2="21" y2="18" /><line x1="3" y1="6" x2="3.01" y2="6" /><line x1="3" y1="12" x2="3.01" y2="12" /><line x1="3" y1="18" x2="3.01" y2="18" /></svg>
  },
  {
    id: 'delete',
    label: 'Delete Column',
    icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6" /><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" /></svg>
  }
];

export default function DiagramSection() {
  const { schema = {}, sendInstructionFromDiagram, isFinalized, databaseCode, finalizeDatabaseSchema, currentHistoryId } = useDatabaseContext() || {};
  const hasTables = Array.isArray(schema.tables) && schema.tables.length > 0;

  const containerRef = useRef(null);
  const worldRef = useRef(null);
  const [welcomeBoxes, setWelcomeBoxes] = useState(null);
  const [draggingBox, setDraggingBox] = useState(null);
  const [boxDragStart, setBoxDragStart] = useState({ x: 0, y: 0 });
  const [boxDragOffset, setBoxDragOffset] = useState({ x: 0, y: 0 });

  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);

  const [tablePositions, setTablePositions] = useState({});
  const tableDrag = useRef(null);
  const panDrag = useRef(null);

  // Track if user has manually moved/zoomed to prevent auto-reset
  // Track if user has manually moved/zoomed to prevent auto-reset
  const hasInteractedRef = useRef(false);
  // Track last size to detect resizes vs schema updates
  const lastSizeRef = useRef({ width: 0, height: 0 });
  // Track previous table names to detect structural changes
  const prevTableNamesRef = useRef([]);
  // Track previous history ID to detect database context switches
  const prevHistoryIdRef = useRef(null);

  const [size, setSize] = useState({ width: 1200, height: 800 });

  const [columnMenu, setColumnMenu] = useState(null);
  const columnMenuRef = useRef(null);

  const [isFinalizing, setIsFinalizing] = useState(false);
  const [editingColumn, setEditingColumn] = useState(null); // { tableName, columnName, value }

  useEffect(() => {
    const update = () => {
      if (!containerRef.current) return;
      const r = containerRef.current.getBoundingClientRect();
      setSize({ width: r.width, height: r.height });
    };
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  /* ---------------- BEST TABLE POSITIONING ---------------- */
  useEffect(() => {
    // Detect context switch (different database loaded from history)
    const isContextSwitch = currentHistoryId !== prevHistoryIdRef.current;
    if (isContextSwitch) {
      hasInteractedRef.current = false; // Reset interaction state to allow auto-centering
      prevHistoryIdRef.current = currentHistoryId;
    }

    if (!hasTables) {
      setTablePositions({});
      // If no tables, reset zoom/pan if user hasn't interacted or if it's a context switch
      if (!hasInteractedRef.current || isContextSwitch) {
        setZoom(1);
        setPan({ x: 0, y: 0 });
      }
      return;
    }

    const tables = schema.tables;
    const rels = schema.relationships || [];

    const HEADER = 44;
    const ROW = 38;
    const GAP_Y = 40; // Increased vertical gap
    const GAP_X = 120; // Increased horizontal gap
    const START_X = 100;

    /* ---------- build graph ---------- */
    const incoming = {};
    const outgoing = {};

    tables.forEach(t => {
      incoming[t.name] = new Set();
      outgoing[t.name] = new Set();
    });

    rels.forEach(r => {
      const [from] = r.from.split('.');
      const [to] = r.to.split('.');
      if (from !== to) {
        outgoing[from]?.add(to);
        incoming[to]?.add(from);
      }
    });

    /* ---------- compute depth (topological, max-parent depth) ---------- */
    const depth = {};
    const indeg = {};
    const queue = [];

    tables.forEach(t => {
      indeg[t.name] = incoming[t.name].size;
      depth[t.name] = 0;
      if (indeg[t.name] === 0) queue.push(t.name);
    });

    while (queue.length) {
      const cur = queue.shift();
      outgoing[cur].forEach(child => {
        depth[child] = Math.max(depth[child], depth[cur] + 1);
        indeg[child]--;
        if (indeg[child] === 0) queue.push(child);
      });
    }

    /* ---------- measure widths ---------- */
    const widths = {};
    tables.forEach(t => {
      let maxRowWidth = 0;

      // Header width
      const headerWidth = 48 + (t.name.length * 9.5);

      t.columns?.forEach(c => {
        // Count icons
        let iconCount = 0;
        if (c.pk) iconCount++;
        if (c.identity) iconCount++;
        if (c.unique) iconCount++;
        if (!c.pk && !c.identity) iconCount++;

        // Constraints width
        const constraintsWidth = iconCount > 0
          ? (iconCount * 14) + ((iconCount - 1) * 5)
          : 0;

        const displayType = c.type.length > 15 ? c.type.substring(0, 15) + '...' : c.type;

        const rowWidth =
          44 +
          constraintsWidth +
          (c.name.length * 8.5) +
          (displayType.length * 7);

        maxRowWidth = Math.max(maxRowWidth, rowWidth);
      });

      widths[t.name] = Math.max(headerWidth, maxRowWidth, 250);
    });

    /* ---------- group into COLUMNS (DYNAMIC CAPACITY, SEPARATE DEPTHS) ---------- */
    // Dynamic tables per column to balance V/H span
    const maxInCol = Math.max(3, Math.ceil(Math.sqrt(tables.length)));

    const levels = {};
    tables.forEach(t => {
      const d = depth[t.name];
      if (!levels[d]) levels[d] = [];
      levels[d].push(t);
    });

    const colGroups = [];
    const sortedDepths = Object.keys(levels)
      .map(Number)
      .sort((a, b) => a - b); // Lowest depth (child) first -> Left to Right

    sortedDepths.forEach(d => {
      const levelTables = levels[d].sort((a, b) => a.name.localeCompare(b.name));
      // Split this level into multiple columns if it exceeds maxInCol
      for (let i = 0; i < levelTables.length; i += maxInCol) {
        colGroups.push(levelTables.slice(i, i + maxInCol));
      }
    });

    /* ---------- measure total dimensions (REFINED GAPS & WIDTHS) ---------- */
    const MIN_GAP_X = 140; // Enforce generous spacing
    const MIN_GAP_Y = 80;
    const FOOTER_H = 45;

    // Calculate width of each specific column group
    const colXWidths = colGroups.map(col => {
      return Math.max(...col.map(t => widths[t.name]), 250);
    });

    const totalColsWidth = colXWidths.reduce((sum, w) => sum + w, 0);

    // Fill the container width if it fits, else allow scrolling with MIN_GAP_X
    const gapX = Math.max(
      MIN_GAP_X,
      (size.width - totalColsWidth) / (colGroups.length + 1)
    );

    const usableWidth = totalColsWidth + (colGroups.length + 1) * gapX;

    let maxContentHeight = 0;
    colGroups.forEach(col => {
      let h = 0;
      col.forEach(t => h += (HEADER + (t.columns?.length || 0) * ROW + 12));
      maxContentHeight = Math.max(maxContentHeight, h);
    });

    const usableHeight = Math.max(size.height - FOOTER_H, maxContentHeight + (maxInCol + 1) * MIN_GAP_Y);

    /* ---------- position tables (BALANCED COLUMN LAYOUT) ---------- */
    const next = {};

    // Track how many tables matched existing positions
    let matchedCount = 0;

    // Track structural changes (tables added/removed)
    const currentTableNames = tables.map(t => t.name).sort();
    const prevTableNames = prevTableNamesRef.current;

    // Simple array comparison
    const isStructuralChange = isContextSwitch ||
      currentTableNames.length !== prevTableNames.length ||
      !currentTableNames.every((name, i) => name === prevTableNames[i]);

    // Update ref
    prevTableNamesRef.current = currentTableNames;

    let currentX = gapX;
    colGroups.forEach((col, colIndex) => {
      const colWidth = colXWidths[colIndex];

      // Total height of tables in this column alone
      let colTh = 0;
      col.forEach(t => {
        colTh += HEADER + (t.columns?.length || 0) * ROW + 12;
      });

      // Dynamic vertical gap for this column (space-evenly style)
      const gapY = (usableHeight - colTh) / (col.length + 1);
      let currentY = gapY;

      col.forEach(t => {
        const height = HEADER + (t.columns?.length || 0) * ROW + 12;
        const xOffset = (colWidth - widths[t.name]) / 2;

        // Preserve existing position ONLY if NO structural change
        let existingPos = null;
        if (!isStructuralChange) {
          existingPos = tablePositions[t.name];
        }

        if (existingPos) {
          matchedCount++;
        }

        next[t.name] = {
          x: existingPos ? existingPos.x : currentX + xOffset,
          y: existingPos ? existingPos.y : currentY,
          width: widths[t.name],
          height
        };

        currentY += height + gapY;
      });

      currentX += colWidth + gapX;
    });

    setTablePositions(next);

    /* ---------- auto-center + zoom (SMART) ---------- */
    // Trigger reset if:
    // 1. It's the very first load (no positions)
    // 2. The container size specifically changed (e.g. tab switch/window resize)
    // 3. We detected a "Complete Refresh" where NO tables matched previous state (context switch)
    // 4. Structural change happened (tables added/removed) - User wants reset
    // AND
    // 5. The user hasn't manually interacted yet (unless it's a forced reset scenario)

    const isFirstLoad = Object.keys(tablePositions).length === 0;
    const sizeChanged = lastSizeRef.current.width !== size.width || lastSizeRef.current.height !== size.height;

    // If we have previous tables, but NONE of the new tables match them, treat as new context
    const isCompleteRefresh = Object.keys(tablePositions).length > 0 && tables.length > 0 && matchedCount === 0;

    // Update last size ref
    lastSizeRef.current = size;

    // Force reset interaction on structural change or complete refresh
    if (isCompleteRefresh || isStructuralChange) {
      hasInteractedRef.current = false;
    }

    if (!hasInteractedRef.current && (isFirstLoad || sizeChanged || isCompleteRefresh || isStructuralChange)) {
      const footerHeight = 45;
      const vals = Object.values(next);
      if (vals.length === 0) return;

      const boundLeft = Math.min(...vals.map(p => p.x));
      const boundTop = Math.min(...vals.map(p => p.y));
      const boundRight = Math.max(...vals.map(p => p.x + p.width));
      const boundBottom = Math.max(...vals.map(p => p.y + p.height));

      const contentW = boundRight - boundLeft;
      const contentH = boundBottom - boundTop;

      const usableHeight = size.height - footerHeight;
      const PADDING = 60; // Internal padding for fit calculation

      // Calculate the scale needed to see everything
      let fitScale = Math.min(
        1,
        size.width / (contentW + PADDING * 2 || 1),
        usableHeight / (contentH + PADDING * 2 || 1)
      );

      // If we distributed specifically for this size.width, and it fits, lock scale to 1
      if (contentW + gapX * 1.5 >= size.width && contentW <= size.width + 10) {
        fitScale = 1;
      }

      if (tables.length <= 5) {
        fitScale = Math.min(fitScale, 0.85);
      }

      setZoom(fitScale);

      // Robust centering:
      // If fitScale is 1 and content was distributed across size.width, x should be 0.
      const centerX = (size.width - contentW * fitScale) / 2;
      const centerY = (usableHeight - contentH * fitScale) / 2;

      setPan({
        x: centerX - boundLeft * fitScale,
        y: centerY - boundTop * fitScale
      });
    }
  }, [schema, hasTables, size, currentHistoryId, isFinalized]);

  /* ---------------- PAN ---------------- */
  const onContainerDown = (e) => {
    if (draggingBox) return;
    setColumnMenu(null);
    setEditingColumn(null);
    if (e.target.closest('.welcome-box')) return;
    if (e.target.closest('.table-card')) return;
    e.preventDefault();

    hasInteractedRef.current = true; // Mark interaction

    panDrag.current = {
      id: e.pointerId,
      sx: e.clientX,
      sy: e.clientY,
      px: pan.x,
      py: pan.y
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  /* ---------------- TABLE DRAG ---------------- */
  const onTableDown = (e, name) => {
    setColumnMenu(null);
    setEditingColumn(null);
    e.stopPropagation();

    hasInteractedRef.current = true; // Mark interaction

    const p = tablePositions[name];
    tableDrag.current = {
      id: e.pointerId,
      name,
      sx: e.clientX,
      sy: e.clientY,
      tx: p.x,
      ty: p.y
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  /* ---------------- POINTER ---------------- */
  useEffect(() => {
    const move = (e) => {
      if (tableDrag.current?.id === e.pointerId) {
        const d = tableDrag.current;
        const dx = (e.clientX - d.sx) / zoom;
        const dy = (e.clientY - d.sy) / zoom;
        setTablePositions(p => ({
          ...p,
          [d.name]: { ...p[d.name], x: d.tx + dx, y: d.ty + dy }
        }));
      }

      if (panDrag.current?.id === e.pointerId) {
        const p = panDrag.current;
        setPan({
          x: p.px + (e.clientX - p.sx),
          y: p.py + (e.clientY - p.sy)
        });
      }
    };

    const up = (e) => {
      if (tableDrag.current?.id === e.pointerId) tableDrag.current = null;
      if (panDrag.current?.id === e.pointerId) {
        panDrag.current = null;
        containerRef.current?.releasePointerCapture(e.pointerId);
      }
    };

    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
  }, [zoom]);

  /* ---------------- PINCH ZOOM ---------------- */
  const zoomRef = useRef(zoom);
  const panRef = useRef(pan);
  useEffect(() => { zoomRef.current = zoom; }, [zoom]);
  useEffect(() => { panRef.current = pan; }, [pan]);

  useEffect(() => {
    let initialDistance = null;
    let initialZoom = 1;
    let initialPan = { x: 0, y: 0 };
    let lastMid = null;

    const getDistance = (t) => {
      const dx = t[0].clientX - t[1].clientX;
      const dy = t[0].clientY - t[1].clientY;
      return Math.hypot(dx, dy);
    };

    const getMid = (t, rect) => ({
      x: ((t[0].clientX + t[1].clientX) / 2) - rect.left,
      y: ((t[0].clientY + t[1].clientY) / 2) - rect.top
    });

    const onTouchStart = (e) => {
      if (e.touches.length === 2 && hasTables) {
        e.preventDefault();
        hasInteractedRef.current = true;
        initialDistance = getDistance(e.touches);
        initialZoom = zoomRef.current;
        initialPan = { ...panRef.current };
        if (containerRef.current) {
          const rect = containerRef.current.getBoundingClientRect();
          lastMid = getMid(e.touches, rect);
        }
      }
    };

    const onTouchMove = (e) => {
      if (e.touches.length === 2 && initialDistance && lastMid && hasTables) {
        e.preventDefault();
        const dist = getDistance(e.touches);
        const rect = containerRef.current.getBoundingClientRect();
        const currentMid = getMid(e.touches, rect);

        // Compute new zoom based on ratio from initial
        const scale = dist / initialDistance;
        const nextZoom = Math.min(2.5, Math.max(0.2, initialZoom * scale));

        // Zoom around the initial midpoint
        const wx = (lastMid.x - initialPan.x) / initialZoom;
        const wy = (lastMid.y - initialPan.y) / initialZoom;

        // Pan offset for finger movement (translation)
        const panDx = currentMid.x - lastMid.x;
        const panDy = currentMid.y - lastMid.y;

        const newPan = {
          x: lastMid.x - wx * nextZoom + panDx,
          y: lastMid.y - wy * nextZoom + panDy
        };

        setZoom(nextZoom);
        setPan(newPan);
      }
    };

    const onTouchEnd = (e) => {
      if (e.touches.length < 2) {
        initialDistance = null;
        lastMid = null;
      }
    };

    const el = containerRef.current;
    if (el) {
      el.addEventListener('touchstart', onTouchStart, { passive: false });
      el.addEventListener('touchmove', onTouchMove, { passive: false });
      el.addEventListener('touchend', onTouchEnd);
      el.addEventListener('touchcancel', onTouchEnd);
    }
    return () => {
      if (el) {
        el.removeEventListener('touchstart', onTouchStart);
        el.removeEventListener('touchmove', onTouchMove);
        el.removeEventListener('touchend', onTouchEnd);
        el.removeEventListener('touchcancel', onTouchEnd);
      }
    };
  }, [hasTables]);

  /* ---------------- ZOOM ---------------- */
  const onWheel = (e) => {
    if (!hasTables) return;
    setColumnMenu(null);

    hasInteractedRef.current = true; // Mark interaction

    e.preventDefault();
    const rect = containerRef.current.getBoundingClientRect();
    const cx = e.clientX - rect.left;
    const cy = e.clientY - rect.top;

    // RELIABLE detection
    const isTouchpad = Math.abs(e.deltaY) < 50;
    const speed = isTouchpad ? 0.009 : 0.0012;
    const delta = Math.max(-60, Math.min(60, e.deltaY));
    const nextZoom = Math.min(
      2.5,
      Math.max(0.2, zoom * Math.exp(-delta * speed))
    );
    const wx = (cx - pan.x) / zoom;
    const wy = (cy - pan.y) / zoom;
    setZoom(nextZoom);
    setPan({
      x: cx - wx * nextZoom,
      y: cy - wy * nextZoom
    });
  };

  useEffect(() => {
    const blockBrowserZoom = (e) => {
      if (e.ctrlKey) {
        e.preventDefault();
      }
    };
    window.addEventListener('wheel', blockBrowserZoom, { passive: false });
    return () => {
      window.removeEventListener('wheel', blockBrowserZoom);
    };
  }, []);

  /* ---------------- CONNECTORS ---------------- */
  const pathFor = (rel) => {
    const [ft, fc] = rel.from.split('.');
    const [tt, tc] = rel.to.split('.');
    const a = tablePositions[ft];
    const b = tablePositions[tt];
    if (!a || !b) return '';

    const fi = schema.tables.find(t => t.name === ft)?.columns.findIndex(c => c.name === fc) ?? 0;
    const ti = schema.tables.find(t => t.name === tt)?.columns.findIndex(c => c.name === tc) ?? 0;

    const ay = a.y + 44 + fi * 38 + 20;
    const by = b.y + 44 + ti * 38 + 20;

    // Force flow from Right Table [left side] to Left Table [right side]
    const leftTable = a.x < b.x ? a : b;
    const rightTable = a.x < b.x ? b : a;
    const leftTableIsSource = a.x < b.x;

    const startX = rightTable.x;
    const startY = leftTableIsSource ? by : ay;

    const endX = leftTable.x + leftTable.width;
    const endY = leftTableIsSource ? ay : by;

    const dx = Math.max(40, Math.abs(endX - startX) * 0.5);
    const cp1x = startX - dx;
    const cp2x = endX + dx;

    return `M ${startX} ${startY} C ${cp1x} ${startY}, ${cp2x} ${endY}, ${endX} ${endY}`;
  };

  /* ---------------- FOR WELCOME SCHEMA ---------------- */
  useEffect(() => {
    if (hasTables || welcomeBoxes) return;
    if (!containerRef.current) return;

    const w = size.width;
    const h = size.height;

    const cx = Math.round(w / 2);
    const cy = Math.round(h / 2);

    const b1 = { w: 170, h: 52, text: 'Build' };
    const b2 = { w: 190, h: 52, text: 'Your' };
    const b3 = { w: 300, h: 56, text: 'Database' };

    const GAP = 43;
    const staggerX = [-180, -60, 40];
    const stackTotalHeight = b1.h + b2.h + b3.h + GAP * 2;
    const startY = -Math.round(stackTotalHeight / 2);

    const initial = {
      b1: { x: staggerX[0], y: startY, ...b1 },
      b2: { x: staggerX[1], y: startY + b1.h + GAP, ...b2 },
      b3: { x: staggerX[2], y: startY + b1.h + GAP + b2.h + GAP, ...b3 }
    };

    const lefts = [initial.b1.x, initial.b2.x, initial.b3.x];
    const rights = [
      initial.b1.x + initial.b1.w,
      initial.b2.x + initial.b2.w,
      initial.b3.x + initial.b3.w
    ];
    const tops = [initial.b1.y, initial.b2.y, initial.b3.y];
    const bottoms = [
      initial.b1.y + initial.b1.h,
      initial.b2.y + initial.b2.h,
      initial.b3.y + initial.b3.h
    ];

    const groupLeft = Math.min(...lefts);
    const groupRight = Math.max(...rights);
    const groupTop = Math.min(...tops);
    const groupBottom = Math.max(...bottoms);

    const shiftX = cx - (groupLeft + (groupRight - groupLeft) / 2) - 100;
    const shiftY = cy - (groupTop + (groupBottom - groupTop) / 2) - 160;

    setWelcomeBoxes({
      b1: { ...initial.b1, x: initial.b1.x + shiftX, y: initial.b1.y + shiftY },
      b2: { ...initial.b2, x: initial.b2.x + shiftX, y: initial.b2.y + shiftY },
      b3: { ...initial.b3, x: initial.b3.x + shiftX, y: initial.b3.y + shiftY }
    });
  }, [hasTables, size, welcomeBoxes]);

  useEffect(() => {
    if (!draggingBox) return;

    const onMove = (e) => {
      const dx = e.clientX - boxDragStart.x;
      const dy = e.clientY - boxDragStart.y;

      setWelcomeBoxes(prev => {
        if (!prev) return prev;

        return {
          ...prev,
          [draggingBox]: {
            ...prev[draggingBox],
            x: boxDragOffset.x + dx,
            y: boxDragOffset.y + dy
          }
        };
      });
    };

    const onUp = () => {
      setDraggingBox(null);
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    window.addEventListener('blur', onUp);

    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      window.removeEventListener('blur', onUp);
    };
  }, [draggingBox, boxDragStart, boxDragOffset]);

  const connectorPathBetween = (a, b) => {
    if (!a || !b) return '';
    const start = { x: (a.x || 0) + pan.x + (a.w || 160), y: (a.y || 0) + pan.y + ((a.h || 40) / 2) };
    const end = { x: (b.x || 0) + pan.x, y: (b.y || 0) + pan.y + ((b.h || 40) / 2) };
    const dx = Math.max(40, Math.abs(end.x - start.x) / 2);
    const c1 = { x: start.x + dx, y: start.y };
    const c2 = { x: end.x - dx, y: end.y };
    return `M ${start.x} ${start.y} C ${c1.x} ${c1.y} ${c2.x} ${c2.y} ${end.x} ${end.y}`;
  };

  const onWelcomeBoxDown = (e, id) => {
    e.stopPropagation();
    e.preventDefault();

    setDraggingBox(id);
    setBoxDragStart({ x: e.clientX, y: e.clientY });
    setBoxDragOffset({
      x: welcomeBoxes[id].x,
      y: welcomeBoxes[id].y
    });
  };


  /* ---------------- COLUMN ACTION HANDLERS ---------------- */
  const handleColumnAction = async (actionId) => {
    if (!columnMenu) {
      console.warn('No column menu available');
      return;
    }

    if (!sendInstructionFromDiagram) {
      console.warn('sendInstructionFromDiagram not available');
      setColumnMenu(null);
      return;
    }

    const { tableName, column } = columnMenu;
    const columnName = column.name;
    const columnType = column.type;

    let prompt = '';
    let autoSend = true;

    switch (actionId) {
      case 'rename':
        setEditingColumn({ tableName, columnName, value: columnName });
        setColumnMenu(null);
        return; // Exit early, don't send prompt yet

      case 'nullable':
        // Toggle nullable/non-nullable
        if (column.nullable) {
          prompt = `Make the column "${columnName}" in the table "${tableName}" non-nullable (NOT NULL).`;
        } else {
          prompt = `Make the column "${columnName}" in the table "${tableName}" nullable (allow NULL values).`;
        }
        break;

      case 'unique':
        // Toggle unique constraint
        if (column.unique) {
          prompt = `Remove the UNIQUE constraint from the column "${columnName}" in the table "${tableName}".`;
        } else {
          prompt = `Add a UNIQUE constraint to the column "${columnName}" in the table "${tableName}".`;
        }
        break;

      case 'index':
        prompt = `Create an index on the column "${columnName}" in the table "${tableName}".`;
        break;

      case 'delete':
        prompt = `Delete the column "${columnName}" from the table "${tableName}".`;
        break;

      default:
        console.warn('Unknown action:', actionId);
        setColumnMenu(null);
        return;
    }

    // Close menu first to prevent double-clicks
    setColumnMenu(null);

    // Send instruction to ChatBox
    try {
      await sendInstructionFromDiagram({
        text: prompt,
        autoSend: autoSend
      });
    } catch (error) {
      console.error('Error sending instruction:', error);
    }
  };


  /* ---------------- ICONS ---------------- */
  const getIcons = (c) => {
    const i = [];
    if (c.pk) i.push(<svg key="pk" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4" /></svg>);
    if (c.identity) i.push(<svg key="identity" width="14" height="14" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 9h16M4 15h16M10 3v18M14 3v18" /></svg>);
    if (c.unique) i.push(<svg key="unique" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></svg>);
    if (!c.pk && !c.identity) i.push(c.nullable ?
      <svg key="nullable" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="6" y="6" width="12" height="12" rx="1" transform="rotate(45 12 12)" /></svg> :
      <svg key="nonnullable" width="14" height="14" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="6" y="6" width="12" height="12" rx="1" transform="rotate(45 12 12)" /></svg>
    );
    return <>{i}</>;
  };

  /* ---------------- ANIMATION SEQUENCE ---------------- */
  const [showLines, setShowLines] = useState(false);
  useEffect(() => {
    if (hasTables) {
      if (!showLines) {
        const timer = setTimeout(() => setShowLines(true), 325);
        return () => clearTimeout(timer);
      }
    } else {
      setShowLines(false);
    }
  }, [hasTables, schema]);

  return (
    <div
      key={currentHistoryId || 'new-diagram'}
      ref={containerRef}
      className={`diagram-section ${hasTables ? 'has-tables' : ''}`}
      style={{
        '--pan-x': `${pan.x}px`,
        '--pan-y': `${pan.y}px`,
        '--grid-step': `${(hasTables ? 40 : 30) * zoom}px`,
        '--dot-diameter': `${(hasTables ? 2 : 1.5) * zoom}px`,
      }}
      onPointerDown={onContainerDown}
      onWheel={onWheel}
    >
      {/* WORLD (TABLES + CONNECTORS SHARE SAME TRANSFORM) */}
      <div
        ref={worldRef}
        className="diagram-world"
        style={{
          transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
          transformOrigin: '0 0',
        }}
      >
        {/* CONNECTORS */}
        {hasTables && schema.relationships && (
          <svg
            className={`diagram-svg ${showLines ? 'show-lines' : ''}`}
            width={size.width}
            height={size.height}
          >
            {schema.relationships.map((r, i) => (
              <path key={i} d={pathFor(r)} className="relationship-line" />
            ))}
          </svg>
        )}

        {/* TABLES */}
        <div className="tables-container">
          {hasTables && schema.tables.map((t) => {
            const p = tablePositions[t.name];
            if (!p) return null;
            return (
              <div
                key={`${currentHistoryId || 'active'}-${t.name}`}
                className="table-card"
                style={{
                  left: p.x,
                  top: p.y,
                  width: p.width
                }}
                onPointerDown={(e) => onTableDown(e, t.name)}
              >
                <div className="table-header">
                  <span className="table-icon">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect>
                      <line x1="3" y1="9" x2="21" y2="9"></line>
                      <line x1="9" y1="21" x2="9" y2="9"></line>
                    </svg>
                  </span>
                  <span className="table-name">{t.name}</span>
                </div>
                <div className="table-body">
                  {t.columns?.map((c, i) => (
                    <div
                      className={
                        'table-row' +
                        (columnMenu &&
                          columnMenu.tableName === t.name &&
                          columnMenu.column.name === c.name &&
                          isFinalized
                          ? ' column-active'
                          : '')}
                      key={i}
                      title={isFinalized ? "Click to open action menu" : "Finalize the database to access action menu"}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        e.preventDefault();
                        if (editingColumn) setEditingColumn(null);
                        const rowRect = e.currentTarget.getBoundingClientRect();
                        const containerRect = containerRef.current.getBoundingClientRect();
                        const GAP = 8;

                        // First, position menu temporarily to measure it (hidden)
                        const tempMenu = {
                          tableName: t.name,
                          column: c,
                          x: 0,
                          y: 0,
                          positioned: false
                        };
                        setColumnMenu(tempMenu);

                        // Use setTimeout to let the menu render and measure it
                        setTimeout(() => {
                          if (!columnMenuRef.current) return;

                          const menuRect = columnMenuRef.current.getBoundingClientRect();
                          const MENU_WIDTH = menuRect.width;
                          const MENU_HEIGHT = menuRect.height;

                          // Horizontal positioning
                          const spaceRight = containerRect.right - rowRect.right;
                          const spaceLeft = rowRect.left - containerRect.left;

                          let menuX;
                          if (spaceRight >= MENU_WIDTH + GAP) {
                            menuX = rowRect.right - containerRect.left + GAP;
                          } else if (spaceLeft >= MENU_WIDTH + GAP) {
                            menuX = rowRect.left - containerRect.left - MENU_WIDTH - GAP;
                          } else {
                            menuX = rowRect.right - containerRect.left + GAP;
                          }

                          // Vertical positioning
                          const spaceBelow = containerRect.bottom - rowRect.top;
                          const spaceAbove = rowRect.top - containerRect.top;

                          let menuY;
                          if (spaceBelow >= MENU_HEIGHT) {
                            menuY = rowRect.top - containerRect.top;
                          } else if (spaceAbove >= MENU_HEIGHT) {
                            menuY = rowRect.top - containerRect.top - MENU_HEIGHT + rowRect.height;
                          } else if (spaceBelow >= spaceAbove) {
                            menuY = rowRect.top - containerRect.top;
                          } else {
                            menuY = rowRect.top - containerRect.top - MENU_HEIGHT + rowRect.height;
                          }

                          setColumnMenu({
                            tableName: t.name,
                            column: c,
                            x: menuX,
                            y: menuY,
                            positioned: true
                          });
                        }, 0);
                      }}
                    >
                      <span className="column-constraints">{getIcons(c)}</span>
                      {editingColumn &&
                        editingColumn.tableName === t.name &&
                        editingColumn.columnName === c.name ? (
                        <input
                          autoFocus
                          className="column-rename-input"
                          value={editingColumn.value}
                          onClick={(e) => e.stopPropagation()}
                          onPointerDown={(e) => e.stopPropagation()}
                          onChange={(e) => {
                            const val = e.target.value;
                            // SQL Identifier validation: start with letter/underscore, then alphanumeric/underscore
                            // Also enforce max length of 64
                            if (val.length <= 64 && (val === '' || /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(val))) {
                              setEditingColumn({ ...editingColumn, value: val });
                            }
                          }}
                          onKeyDown={async (e) => {
                            if (e.key === 'Enter') {
                              const newVal = editingColumn.value.trim();
                              if (newVal && newVal !== c.name) {
                                try {
                                  await sendInstructionFromDiagram({
                                    text: `Rename the column "${c.name}" in the table "${t.name}" to "${newVal}"`,
                                    autoSend: true
                                  });
                                } catch (err) {
                                  console.error('Rename failed:', err);
                                }
                              }
                              setEditingColumn(null);
                            } else if (e.key === 'Escape') {
                              setEditingColumn(null);
                            }
                          }}
                          onBlur={() => setEditingColumn(null)}
                          onFocus={(e) => e.target.select()}
                        />
                      ) : (
                        <span className="column-name">{c.name}</span>
                      )}
                      <span className="column-type" title={c.type}>
                        {c.type.length > 15 ? c.type.substring(0, 15) + '...' : c.type}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* DEFAULT EMPTY STATE */}
      {!hasTables && welcomeBoxes && (
        <div className="welcome-overlay" aria-hidden>
          <svg className="welcome-overlay-svg" width="100%" height="100%" pointerEvents="none">
            <path d={connectorPathBetween(welcomeBoxes.b1, welcomeBoxes.b2)}
              stroke="#cfcfcf" strokeWidth="2" fill="none" strokeLinecap="round" strokeDasharray="2 2" />
            <path d={connectorPathBetween(welcomeBoxes.b2, welcomeBoxes.b3)}
              stroke="#cfcfcf" strokeWidth="2" fill="none" strokeLinecap="round" strokeDasharray="2 2" />
          </svg>

          {['b1', 'b2', 'b3'].map(id => {
            const b = welcomeBoxes[id];
            if (!b) return null;
            return (
              <div
                key={id}
                className="welcome-box"
                style={{
                  left: (b.x + pan.x),
                  top: (b.y + pan.y),
                  width: b.w,
                  height: b.h,
                }}
                onMouseDown={(e) => onWelcomeBoxDown(e, id)}
              >
                <div className="welcome-box-inner">
                  <span className="welcome-text">{b.text}</span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* RENDER COLUMN OPTIONS */}
      {columnMenu && isFinalized && (
        <div
          ref={columnMenuRef}
          className="column-menu"
          style={{
            left: columnMenu.x,
            top: columnMenu.y,
            opacity: columnMenu.positioned ? 1 : 0,
            pointerEvents: columnMenu.positioned ? 'auto' : 'none'
          }}
          onMouseDown={(e) => {
            e.stopPropagation();
          }}
          onClick={(e) => {
            e.stopPropagation();
          }}
        >
          {columnActions.map(a => {
            let label = a.label;
            let icon = a.icon;

            if (a.id === 'nullable' && columnMenu) {
              label = columnMenu.column.nullable
                ? 'Make Non-Nullable'
                : 'Make Nullable';
              icon = columnMenu.column.nullable
                ? <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="6" y="6" width="12" height="12" rx="1" transform="rotate(45 12 12)" /></svg>
                : <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="6" y="6" width="12" height="12" rx="1" transform="rotate(45 12 12)" /></svg>;
            } else if (a.id === 'unique' && columnMenu) {
              label = columnMenu.column.unique
                ? 'Remove Unique'
                : 'Make Unique';
              icon = columnMenu.column.unique
                ? <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></svg>
                : <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></svg>;
            }

            return (
              <div
                key={a.id}
                className={`column-menu-item ${a.id === 'delete' ? 'delete-option' : ''}`}
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  console.log('Menu item clicked:', a.id);
                  handleColumnAction(a.id);
                }}
                onMouseDown={(e) => {
                  e.stopPropagation();
                }}
              >
                <span className="menu-icon">{icon}</span>
                <span>{label}</span>
              </div>
            );
          })}
        </div>
      )}

      {/* Finalize Button for unfinalized databases */}
      {!isFinalized && databaseCode && (
        <div className="diagram-finalize-section">
          <button
            className="diagram-finalize-btn"
            disabled={isFinalizing}
            onPointerDown={async () => {
              try {
                setIsFinalizing(true);
                await finalizeDatabaseSchema();
              } catch (error) {
                console.error('Error finalizing:', error);
                setIsFinalizing(false);
              }
            }}
            title="Lock schema and enable query generation"
          >
            {isFinalizing ? (
              <svg className="spinner-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 12a9 9 0 1 1-6.219-8.56" />
              </svg>
            ) : (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                <path d="M7 11V7a5 5 0 0 1 10 0v4" />
              </svg>
            )}
            {isFinalizing ? 'Finalizing...' : 'Finalize Database'}
          </button>
          <div className="finalize-hint">Lock schema to save & enable queries</div>
        </div>
      )}

      <div className="diagram-footer">
        <div className="legend-item"><span><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4" /></svg></span>Primary Key</div>
        <div className="legend-item"><span><svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 9h16M4 15h16M10 3v18M14 3v18" /></svg></span>Identity</div>
        <div className="legend-item"><span><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></svg></span>Unique</div>
        <div className="legend-item"><span><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="6" y="6" width="12" height="12" rx="1" transform="rotate(45 12 12)" /></svg></span>Nullable</div>
        <div className="legend-item"><span><svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="6" y="6" width="12" height="12" rx="1" transform="rotate(45 12 12)" /></svg></span>Non-Nullable</div>
      </div>
    </div>
  );
}