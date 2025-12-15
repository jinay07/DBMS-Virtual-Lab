// src/components/DiagramSection.jsx
import React, { useState, useRef, useEffect } from 'react';
import { useDatabaseContext } from '../context/DatabaseContext';
import '../styles/DiagramSection.css';

export default function DiagramSection() {
  const dbContext = useDatabaseContext();
  const schema = dbContext?.schema || {};
  const hasTables = Array.isArray(schema?.tables) && schema.tables.length > 0;

  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [origin, setOrigin] = useState({ x: 0, y: 0 });
  const [panning, setPanning] = useState(false);
  const [tablePositions, setTablePositions] = useState({});
  const [draggingTable, setDraggingTable] = useState(null);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });

  const containerRef = useRef(null);

  const [welcomeBoxes, setWelcomeBoxes] = useState(null);
  const [draggingBox, setDraggingBox] = useState(null);
  const [boxDragStart, setBoxDragStart] = useState({ x: 0, y: 0 });
  const [boxDragOffset, setBoxDragOffset] = useState({ x: 0, y: 0 });

  const [containerSize, setContainerSize] = useState({ width: 1200, height: 800 });

  useEffect(() => {
    const updateSize = () => {
      if (!containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      setContainerSize({ width: Math.round(rect.width), height: Math.round(rect.height) });
    };
    updateSize();
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, []);

  const buildRelationshipGraph = () => {
    if (!schema?.tables || !schema?.relationships) return { nodes: [], edges: [] };
    const nodes = schema.tables.map(t => t.name);
    const edges = schema.relationships.map(rel => {
      const [fromTable] = rel.from.split('.');
      const [toTable] = rel.to.split('.');
      return { from: fromTable, to: toTable, raw: rel };
    });
    return { nodes, edges };
  };

  useEffect(() => {
    if (!hasTables || !schema?.tables) return;

    const tables = schema.tables;
    const tableCount = tables.length;

    // Base sizing - start with larger base
    const BASE_TABLE_WIDTH = 240;
    const BASE_ROW_HEIGHT = 32;
    const BASE_HEADER_HEIGHT = 44;

    // Progressive scaling: smooth reduction as table count increases
    let scaleFactor = 1;
    if (tableCount > 4) {
      scaleFactor = Math.max(0.4, 1.1 - (tableCount * 0.06));
    }
    const TABLE_WIDTH = Math.round(BASE_TABLE_WIDTH * scaleFactor);
    const HEADER_HEIGHT = Math.round(BASE_HEADER_HEIGHT * scaleFactor);
    const ROW_HEIGHT = Math.round(BASE_ROW_HEIGHT * scaleFactor);

    // Fixed uniform horizontal gap - same for all column pairs
    const BASE_HORIZONTAL_GAP = Math.round(60 * scaleFactor);
    const BASE_VERTICAL_GAP = Math.round(45 * scaleFactor);
    const MIN_VERTICAL_GAP = Math.round(10 * scaleFactor);
    const PADDING = 50;
    const FOOTER_HEIGHT = 60;

    const AVG_CHAR_PX = 6.5 * scaleFactor;

    const tableHeights = {};
    const tableRowCounts = {};
    const tableLongest = {};
    tables.forEach(table => {
      const rowCount = table.columns?.length || 0;
      tableRowCounts[table.name] = rowCount;
      tableHeights[table.name] = HEADER_HEIGHT + (rowCount * ROW_HEIGHT) + 16;

      let maxName = 0, maxType = 0;
      (table.columns || []).forEach(c => {
        maxName = Math.max(maxName, String(c.name || '').length);
        maxType = Math.max(maxType, String(c.type || '').length);
      });
      tableLongest[table.name] = { nameLen: maxName, typeLen: maxType };
    });

    const graph = buildRelationshipGraph();

    const outgoing = {};
    const incoming = {};
    tables.forEach(t => { outgoing[t.name] = new Set(); incoming[t.name] = new Set(); });
    graph.edges.forEach(e => {
      outgoing[e.from]?.add(e.to);
      incoming[e.to]?.add(e.from);
    });

    const depth = {};
    const visited = new Set();
    tables.forEach(t => (depth[t.name] = 0));
    let roots = tables.filter(t => outgoing[t.name].size === 0).map(t => t.name);
    if (roots.length === 0) {
      const sorted = [...tables].sort((a, b) => incoming[b.name].size - incoming[a.name].size);
      roots = [sorted[0].name];
    }
    const queue = roots.map(r => ({ name: r, depth: 0 }));
    roots.forEach(r => visited.add(r));
    while (queue.length > 0) {
      const { name, depth: d } = queue.shift();
      depth[name] = d;
      incoming[name].forEach(ref => {
        if (!visited.has(ref)) {
          visited.add(ref);
          queue.push({ name: ref, depth: d + 1 });
        }
      });
    }
    tables.forEach(t => { if (!visited.has(t.name)) { depth[t.name] = 0; visited.add(t.name); } });

    const maxDepth = Math.max(...Object.values(depth), 0);
    const numColumns = Math.min(4, maxDepth + 1);

    const columns = Array.from({ length: numColumns }, () => []);
    tables.forEach(t => {
      const col = Math.min(depth[t.name], numColumns - 1);
      columns[col].push(t.name);
    });

    columns.forEach(col => {
      col.sort((a, b) => {
        const aConn = (outgoing[a]?.size || 0) + (incoming[a]?.size || 0);
        const bConn = (outgoing[b]?.size || 0) + (incoming[b]?.size || 0);
        if (aConn !== bConn) return bConn - aConn;
        return a.localeCompare(b);
      });
    });

    const paddingHorizontal = Math.round(50 * scaleFactor);
    const perTableMinWidth = {};
    tables.forEach(t => {
      const { nameLen, typeLen } = tableLongest[t.name] || { nameLen: 0, typeLen: 0 };
      const namePx = Math.min(500, Math.round(nameLen * AVG_CHAR_PX));
      const typePx = Math.min(300, Math.round(typeLen * AVG_CHAR_PX));
      const req = namePx + typePx + paddingHorizontal;
      perTableMinWidth[t.name] = Math.max(TABLE_WIDTH, req);
    });

    const maxTableWidth = Math.max(...Object.values(perTableMinWidth), TABLE_WIDTH);
    const columnWidths = columns.map(() => maxTableWidth);

    const unscaledTotalWidth = columnWidths.reduce((s, w) => s + w, 0) + Math.max(0, numColumns - 1) * BASE_HORIZONTAL_GAP;
    const availableWidth = containerSize.width - (PADDING * 2);
    let widthScaleFactor = 1;
    if (unscaledTotalWidth > availableWidth && unscaledTotalWidth > 0) {
      // allow scaling down to 0.5 of original to squash wide layouts into viewport
      widthScaleFactor = Math.max(0.5, Math.min(1, availableWidth / unscaledTotalWidth));
    }

    const finalTableWidth = Math.max(120, Math.round(maxTableWidth * widthScaleFactor));
    const finalColumnWidths = columns.map(() => finalTableWidth);

    const EXTRA_GAP_CLASSES_STUDENTS = 80;
    let classesStudentsExtra = 0;
    let gapInsertIndex = -1;

    const classIndex = columns.findIndex(col => col.some(name => String(name).toLowerCase().includes('class')));
    const studentIndex = columns.findIndex(col => col.some(name => String(name).toLowerCase().includes('student')));

    if (classIndex >= 0 && studentIndex >= 0 && classIndex !== studentIndex) {
      classesStudentsExtra = EXTRA_GAP_CLASSES_STUDENTS;
      gapInsertIndex = Math.min(classIndex, studentIndex) + 1;
    }

    // Improved gap calculation:
    const computeColumnGapsUnscaled = (colNames) => {
      if (!colNames || colNames.length <= 1) return [];
      // row counts for each table in column
      const rows = colNames.map(n => tableRowCounts[n] || 0);
      const maxInCol = Math.max(...rows, 1);

      const gaps = [];
      for (let i = 0; i < colNames.length - 1; i++) {
        const a = rows[i], b = rows[i + 1];
        // average density between the two tables (0..1)
        const avg = (a + b) / 2;
        const norm = avg / maxInCol; // close to 1 when both are tall, close to 0 when both are short

        // We want:
        // - when both tables are tall -> small gap (norm ~ 1 -> small factor)
        // - when both are short -> larger gap (norm ~ 0 -> larger factor)
        // - when mixed -> medium gap
        // factor range tuned 0.45 .. 1.9 (you can tweak)
        const factor = Math.max(0.45, 0.45 + (1 - norm) * 1.45);

        const raw = Math.round(BASE_VERTICAL_GAP * factor);
        gaps.push(Math.max(MIN_VERTICAL_GAP, raw));
      }
      return gaps;
    };

    const scaledHeights = {};
    Object.keys(tableHeights).forEach(name => {
      scaledHeights[name] = Math.max(40, Math.round(tableHeights[name]));
    });

    const columnHeights = columns.map(col => {
      if (!col || col.length === 0) return 0;
      const gapsUn = computeColumnGapsUnscaled(col);
      const gaps = gapsUn.map(g => Math.max(MIN_VERTICAL_GAP, Math.round(g * widthScaleFactor)));
      const sumHeights = col.reduce((s, name) => s + (scaledHeights[name] || 0), 0);
      const sumGaps = gaps.reduce((s, g) => s + g, 0);
      return sumHeights + sumGaps;
    });

    const availableHeight = containerSize.height - FOOTER_HEIGHT - (PADDING * 2);
    const maxColHeight = Math.max(...columnHeights, 0) || 0;
    let verticalShrink = 1;
    if (maxColHeight > availableHeight && maxColHeight > 0) {
      // allow stronger shrink down to 0.5
      verticalShrink = Math.max(0.5, availableHeight / maxColHeight);
    }

    const finalScaledHeights = {};
    Object.keys(scaledHeights).forEach(name => {
      finalScaledHeights[name] = Math.max(28, Math.round(scaledHeights[name] * verticalShrink));
    });

    const finalColumnGaps = columns.map(col => {
      if (col.length <= 1) return [];
      const gapsUn = computeColumnGapsUnscaled(col);
      // apply width + vertical shrink too
      return gapsUn.map(g => Math.max(6, Math.round(g * widthScaleFactor * verticalShrink)));
    });

    const finalTotalWidth = finalColumnWidths.reduce((s, w) => s + w, 0) + Math.max(0, numColumns - 1) * Math.round(BASE_HORIZONTAL_GAP * widthScaleFactor) + (classesStudentsExtra || 0);

    const LEFT_NUDGE = 80;
    let startX;
    if (finalTotalWidth > availableWidth) {
      startX = PADDING;
    } else {
      startX = Math.max(PADDING, Math.round((containerSize.width - finalTotalWidth) / 2) - LEFT_NUDGE);
    }

    const finalColHeights = columns.map((col, i) => {
      if (!col || col.length === 0) return 0;
      const sumH = col.reduce((s, name) => s + (finalScaledHeights[name] || 0), 0);
      const sumG = finalColumnGaps[i].reduce((s, g) => s + g, 0);
      return sumH + sumG;
    });
    const finalMaxColHeight = Math.max(...finalColHeights, 0);

    // Center vertically
    const remainingVerticalSpace = containerSize.height - FOOTER_HEIGHT - finalMaxColHeight;
    const startY = remainingVerticalSpace > 0 ? Math.round(remainingVerticalSpace / 2) : PADDING;

    const positions = {};
    let xCursor = startX;
    columns.forEach((col, colIndex) => {
      if (!col || col.length === 0) {
        xCursor += Math.round(BASE_HORIZONTAL_GAP * widthScaleFactor);
        return;
      }

      if (classesStudentsExtra && colIndex === gapInsertIndex) {
        xCursor += classesStudentsExtra;
      }

      const gapsArr = finalColumnGaps[colIndex] || [];
      const colHeight = finalColHeights[colIndex] || 0;
      let yCursor = startY + Math.round((finalMaxColHeight - colHeight) / 2);

      col.forEach((tableName, idx) => {
        const h = finalScaledHeights[tableName] || 0;
        positions[tableName] = {
          x: Math.round(xCursor),
          y: Math.round(yCursor),
          width: Math.round(finalTableWidth),
          height: Math.round(h),
          scale: Math.min(widthScaleFactor, verticalShrink)
        };
        const gap = idx < gapsArr.length ? gapsArr[idx] : Math.round(MIN_VERTICAL_GAP * verticalShrink);
        yCursor += h + gap;
      });

      xCursor += finalTableWidth + Math.round(BASE_HORIZONTAL_GAP * widthScaleFactor);
    });

    setTablePositions(positions);
    // reset pan to origin for this layout computation
    setPan({ x: 0, y: 0 });
  }, [schema, containerSize, hasTables]);

  useEffect(() => {
    if (welcomeBoxes || hasTables) return;
    const w = containerSize.width;
    const h = containerSize.height;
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
      b1: { x: staggerX[0], y: startY, w: b1.w, h: b1.h, text: b1.text },
      b2: { x: staggerX[1], y: startY + b1.h + GAP, w: b2.w, h: b2.h, text: b2.text },
      b3: { x: staggerX[2], y: startY + b1.h + GAP + b2.h + GAP, w: b3.w, h: b3.h, text: b3.text },
    };

    const lefts = [initial.b1.x, initial.b2.x, initial.b3.x];
    const rights = [initial.b1.x + initial.b1.w, initial.b2.x + initial.b2.w, initial.b3.x + initial.b3.w];
    const tops = [initial.b1.y, initial.b2.y, initial.b3.y];
    const bottoms = [initial.b1.y + initial.b1.h, initial.b2.y + initial.b2.h, initial.b3.y + initial.b3.h];

    const groupLeft = Math.min(...lefts);
    const groupRight = Math.max(...rights);
    const groupTop = Math.min(...tops);
    const groupBottom = Math.max(...bottoms);

    const groupCenterX = groupLeft + (groupRight - groupLeft) / 2;
    const groupCenterY = groupTop + (groupBottom - groupTop) / 2;

    const shiftX = cx - groupCenterX - 100;
    const shiftY = cy - groupCenterY - 160;

    const finalBoxes = {
      b1: { x: Math.round(initial.b1.x + shiftX), y: Math.round(initial.b1.y + shiftY), w: initial.b1.w, h: initial.b1.h, text: initial.b1.text },
      b2: { x: Math.round(initial.b2.x + shiftX), y: Math.round(initial.b2.y + shiftY), w: initial.b2.w, h: initial.b2.h, text: initial.b2.text },
      b3: { x: Math.round(initial.b3.x + shiftX), y: Math.round(initial.b3.y + shiftY), w: initial.b3.w, h: initial.b3.h, text: initial.b3.text }
    };

    setWelcomeBoxes(finalBoxes);
  }, [containerSize.width, containerSize.height, welcomeBoxes, hasTables]);

  const onContainerDown = (e) => {
    if (e.target && e.target.closest && (e.target.closest('.welcome-box') || e.target.closest('.table-card'))) return;
    e.stopPropagation();
    setPanning(true);
    setOrigin({ x: e.clientX, y: e.clientY });
  };

  useEffect(() => {
    const onMove = (e) => {
      if (!panning) return;
      const dx = e.clientX - origin.x;
      const dy = e.clientY - origin.y;
      setPan(p => ({ x: p.x + dx, y: p.y + dy }));
      setOrigin({ x: e.clientX, y: e.clientY });
    };
    const onUp = () => setPanning(false);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [panning, origin]);

  const onWelcomeBoxDown = (e, id) => {
    e.stopPropagation();
    e.preventDefault();
    if (!welcomeBoxes || !welcomeBoxes[id]) return;
    setDraggingBox(id);
    setBoxDragStart({ x: e.clientX, y: e.clientY });
    setBoxDragOffset({ x: welcomeBoxes[id].x, y: welcomeBoxes[id].y });
  };

  useEffect(() => {
    const onMove = (e) => {
      if (!draggingBox) return;
      const dx = e.clientX - boxDragStart.x;
      const dy = e.clientY - boxDragStart.y;
      setWelcomeBoxes(prev => {
        if (!prev) return prev;
        const next = { ...prev };
        next[draggingBox] = {
          ...next[draggingBox],
          x: Math.max(6, Math.min(containerSize.width - (next[draggingBox].w || 200) - 6, boxDragOffset.x + dx)),
          y: Math.max(6, Math.min(containerSize.height - (next[draggingBox].h || 40) - 80, boxDragOffset.y + dy))
        };
        return next;
      });
    };
    const onUp = () => setDraggingBox(null);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [draggingBox, boxDragStart, boxDragOffset, containerSize]);

  const onTableDown = (e, tableName) => {
    e.stopPropagation();
    setDraggingTable(tableName);
    setDragStart({ x: e.clientX, y: e.clientY });
    setDragOffset({ x: tablePositions[tableName]?.x || 0, y: tablePositions[tableName]?.y || 0 });
  };

  useEffect(() => {
    const onMove = (e) => {
      if (!draggingTable) return;
      const dx = e.clientX - dragStart.x;
      const dy = e.clientY - dragStart.y;
      setTablePositions(prev => ({
        ...prev,
        [draggingTable]: {
          ...prev[draggingTable],
          x: dragOffset.x + dx,
          y: dragOffset.y + dy
        }
      }));
    };
    const onUp = () => setDraggingTable(null);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [draggingTable, dragStart, dragOffset]);

  const connectorPathBetween = (a, b) => {
    if (!a || !b) return '';
    const start = { x: (a.x || 0) + pan.x + (a.w || 160), y: (a.y || 0) + pan.y + ((a.h || 40) / 2) };
    const end = { x: (b.x || 0) + pan.x, y: (b.y || 0) + pan.y + ((b.h || 40) / 2) };
    const dx = Math.max(40, Math.abs(end.x - start.x) / 2);
    const c1 = { x: start.x + dx, y: start.y };
    const c2 = { x: end.x - dx, y: end.y };
    return `M ${start.x} ${start.y} C ${c1.x} ${c1.y} ${c2.x} ${c2.y} ${end.x} ${end.y}`;
  };

  const calculateRelationshipPath = (relationship) => {
    if (!relationship) return null;
    const [fromTable, fromCol] = relationship.from.split('.');
    const [toTable, toCol] = relationship.to.split('.');

    if (fromTable === toTable) {
      const fromPos = tablePositions[fromTable];
      if (!fromPos) return null;
      const x = fromPos.x + pan.x + fromPos.width;
      const y = fromPos.y + pan.y + 50;
      const loopWidth = 50;
      const loopHeight = 80;
      return `M ${x} ${y} L ${x + loopWidth} ${y} Q ${x + loopWidth + 25} ${y} ${x + loopWidth + 25} ${y + loopHeight / 2} Q ${x + loopWidth + 25} ${y + loopHeight} ${x + loopWidth} ${y + loopHeight} L ${x} ${y + loopHeight}`;
    }

    const EDGE_GAP = 4;

    try {
      const containerEl = containerRef.current;
      if (containerEl) {
        const containerRect = containerEl.getBoundingClientRect();
        const fromEl = containerEl.querySelector(`.table-card[data-table="${CSS.escape(fromTable)}"]`);
        const toEl = containerEl.querySelector(`.table-card[data-table="${CSS.escape(toTable)}"]`);
        if (fromEl && toEl) {
          const fromTableData = schema.tables.find(t => t.name === fromTable) || { columns: [] };
          const toTableData = schema.tables.find(t => t.name === toTable) || { columns: [] };
          const findIdxSafe = (cols, name) => {
            const idx = cols.findIndex(c => c.name === name);
            return idx >= 0 ? idx : 0;
          };
          const fromIdx = findIdxSafe(fromTableData.columns || [], fromCol);
          const toIdx = findIdxSafe(toTableData.columns || [], toCol);

          const fromRowEl = fromEl.querySelector(`.table-row[data-row-index="${fromIdx}"]`);
          const toRowEl = toEl.querySelector(`.table-row[data-row-index="${toIdx}"]`);

          const fromRect = fromEl.getBoundingClientRect();
          const toRect = toEl.getBoundingClientRect();

          if (fromRowEl && toRowEl) {
            const fromRowRect = fromRowEl.getBoundingClientRect();
            const toRowRect = toRowEl.getBoundingClientRect();

            const fromY = (fromRowRect.top - containerRect.top) + (fromRowRect.height / 2);
            const toY = (toRowRect.top - containerRect.top) + (toRowRect.height / 2);

            const fromRowCenterX = (fromRowRect.left + fromRowRect.right) / 2;
            const toRowCenterX = (toRowRect.left + toRowRect.right) / 2;

            const toRowCount = Math.max(1, (toTableData.columns || []).length);
            const toIsLast = toIdx === (toRowCount - 1);

            let startX, endX;

            if (toIsLast) {
              if (fromRowCenterX <= toRowCenterX) {
                startX = (fromRowRect.right - containerRect.left) + EDGE_GAP;
                endX = (toRowRect.right - containerRect.left) - EDGE_GAP;
              } else {
                startX = (fromRowRect.left - containerRect.left) - EDGE_GAP;
                endX = (toRowRect.right - containerRect.left) + EDGE_GAP;
              }
            } else {
              if (fromRowCenterX <= toRowCenterX) {
                startX = (fromRowRect.right - containerRect.left) + EDGE_GAP;
                endX = (toRowRect.left - containerRect.left) - EDGE_GAP;
              } else {
                startX = (fromRowRect.left - containerRect.left) - EDGE_GAP;
                endX = (toRowRect.right - containerRect.left) + EDGE_GAP;
              }
            }

            const distance = Math.abs(endX - startX);
            const straightLength = Math.min(30, distance * 0.15);
            const midStartX = startX < endX ? startX + straightLength : startX - straightLength;
            const midEndX = startX < endX ? endX - straightLength : endX + straightLength;
            const controlDist = Math.abs(midEndX - midStartX) * 0.5;
            const cp1X = midStartX + (startX < endX ? controlDist : -controlDist);
            const cp2X = midEndX - (startX < endX ? controlDist : -controlDist);

            return `M ${startX} ${fromY} L ${midStartX} ${fromY} C ${cp1X} ${fromY}, ${cp2X} ${toY}, ${midEndX} ${toY} L ${endX} ${toY}`;
          }

          const fromBody = fromEl.querySelector('.table-body');
          const toBody = toEl.querySelector('.table-body');
          const fromBodyRect = fromBody?.getBoundingClientRect();
          const toBodyRect = toBody?.getBoundingClientRect();

          const fromRowCount = Math.max(1, (fromTableData.columns || []).length);
          const toRowCount = Math.max(1, (toTableData.columns || []).length);

          const fromRowH = fromBodyRect ? (fromBodyRect.height / fromRowCount) : ((fromRect.height - 40 - 16) / fromRowCount);
          const toRowH = toBodyRect ? (toBodyRect.height / toRowCount) : ((toRect.height - 40 - 16) / toRowCount);

          const fromBodyTopLocal = fromBodyRect ? (fromBodyRect.top - containerRect.top) : ((fromRect.top - containerRect.top) + 40 + 8);
          const toBodyTopLocal = toBodyRect ? (toBodyRect.top - containerRect.top) : ((toRect.top - containerRect.top) + 40 + 8);

          const fromY = fromBodyTopLocal + (fromIdx * fromRowH) + (fromRowH / 2);
          const toY = toBodyTopLocal + (toIdx * toRowH) + (toRowH / 2);

          const fromRowCenterXApprox = (fromRect.left + fromRect.right) / 2;
          const toRowCenterXApprox = (toRect.left + toRect.right) / 2;

          const toIsLastApprox = toIdx === (toRowCount - 1);

          let startX, endX;
          if (toIsLastApprox) {
            if (fromRowCenterXApprox <= toRowCenterXApprox) {
              startX = (fromRect.right - containerRect.left) + EDGE_GAP;
              endX = (toRect.right - containerRect.left) - EDGE_GAP;
            } else {
              startX = (fromRect.left - containerRect.left) - EDGE_GAP;
              endX = (toRect.right - containerRect.left) + EDGE_GAP;
            }
          } else {
            if (fromRowCenterXApprox <= toRowCenterXApprox) {
              startX = (fromRect.right - containerRect.left) + EDGE_GAP;
              endX = (toRect.left - containerRect.left) - EDGE_GAP;
            } else {
              startX = (fromRect.left - containerRect.left) - EDGE_GAP;
              endX = (toRect.right - containerRect.left) + EDGE_GAP;
            }
          }

          const distance = Math.abs(endX - startX);
          const straightLength = Math.min(30, distance * 0.15);
          const midStartX = startX < endX ? startX + straightLength : startX - straightLength;
          const midEndX = startX < endX ? endX - straightLength : endX + straightLength;
          const controlDist = Math.abs(midEndX - midStartX) * 0.5;
          const cp1X = midStartX + (startX < endX ? controlDist : -controlDist);
          const cp2X = midEndX - (startX < endX ? controlDist : -controlDist);

          return `M ${startX} ${fromY} L ${midStartX} ${fromY} C ${cp1X} ${fromY}, ${cp2X} ${toY}, ${midEndX} ${toY} L ${endX} ${toY}`;
        }
      }
    } catch (err) {
      // ignore DOM errors and fall back
    }

    const fromPos = tablePositions[fromTable];
    const toPos = tablePositions[toTable];
    if (!fromPos || !toPos) return null;

    const fromTableData = schema.tables.find(t => t.name === fromTable);
    const toTableData = schema.tables.find(t => t.name === toTable);
    const fromColIndex = (fromTableData?.columns?.findIndex(c => c.name === fromCol) >= 0) ? fromTableData.columns.findIndex(c => c.name === fromCol) : 0;
    const toColIndex = (toTableData?.columns?.findIndex(c => c.name === toCol) >= 0) ? toTableData.columns.findIndex(c => c.name === toCol) : 0;

    const BASE_HEADER_HEIGHT = 40;
    const paddingExtra = 16;
    const fromHeader = Math.round((fromPos.scale || 1) * BASE_HEADER_HEIGHT);
    const toHeader = Math.round((toPos.scale || 1) * BASE_HEADER_HEIGHT);
    const fromRowCount = Math.max(1, fromTableData?.columns?.length || 1);
    const toRowCount = Math.max(1, toTableData?.columns?.length || 1);
    const computedFromRowHeight = Math.max(8, Math.round((fromPos.height - fromHeader - paddingExtra) / fromRowCount));
    const computedToRowHeight = Math.max(8, Math.round((toPos.height - toHeader - paddingExtra) / toRowCount));

    const fromY = fromPos.y + pan.y + fromHeader + (fromColIndex * computedFromRowHeight) + (computedFromRowHeight / 2) + 8;
    const toY = toPos.y + pan.y + toHeader + (toColIndex * computedToRowHeight) + (computedToRowHeight / 2) + 8;

    const fromCenterX = fromPos.x + fromPos.width / 2;
    const toCenterX = toPos.x + toPos.width / 2;

    const toIsLastPos = toColIndex === (toRowCount - 1);

    let startX, endX;
    if (toIsLastPos) {
      if (fromCenterX <= toCenterX) {
        startX = fromPos.x + pan.x + fromPos.width + EDGE_GAP;
        endX = toPos.x + pan.x + toPos.width - EDGE_GAP;
      } else {
        startX = fromPos.x + pan.x - EDGE_GAP;
        endX = toPos.x + pan.x + toPos.width + EDGE_GAP;
      }
    } else {
      if (fromCenterX < toCenterX) {
        startX = fromPos.x + pan.x + fromPos.width + EDGE_GAP;
        endX = toPos.x + pan.x - EDGE_GAP;
      } else {
        startX = fromPos.x + pan.x - EDGE_GAP;
        endX = toPos.x + pan.x + toPos.width + EDGE_GAP;
      }
    }

    const distance = Math.abs(endX - startX);
    const straightLength = Math.min(30, distance * 0.15);
    const midStartX = startX < endX ? startX + straightLength : startX - straightLength;
    const midEndX = startX < endX ? endX - straightLength : endX + straightLength;
    const controlDist = Math.abs(midEndX - midStartX) * 0.5;
    const cp1X = midStartX + (startX < endX ? controlDist : -controlDist);
    const cp2X = midEndX - (startX < endX ? controlDist : -controlDist);

    return `M ${startX} ${fromY} L ${midStartX} ${fromY} C ${cp1X} ${fromY}, ${cp2X} ${toY}, ${midEndX} ${toY} L ${endX} ${toY}`;
  };

  const getConstraintIcons = (column) => {
    const icons = [];
    if (column.pk) icons.push('🔑');
    if (column.identity) icons.push('#');
    if (column.unique) icons.push('🔒');
    if (!column.pk && !column.identity) icons.push(column.nullable ? '◇' : '◆');
    return icons.join(' ');
  };

  return (
    <div
      ref={containerRef}
      className="diagram-section"
      onMouseDown={onContainerDown}
      style={{
        '--pan-x': `${Math.round(pan.x)}px`,
        '--pan-y': `${Math.round(pan.y)}px`,
        '--grid-dot-opacity': hasTables ? 0.08 : 0.12,
        '--dot-color': '0, 0, 0',
        '--dot-diameter': '1px',
        '--grid-step': '20px'
      }}
    >
      {hasTables && schema?.relationships && (
        <svg className="diagram-svg" width="100%" height="100%">
          {schema.relationships.map((rel, idx) => {
            const path = calculateRelationshipPath(rel);
            if (!path) return null;
            const isSelfRef = rel.from.split('.')[0] === rel.to.split('.')[0];
            return (
              <path
                key={`rel-${idx}`}
                d={path}
                className={isSelfRef ? 'self-reference' : 'relationship-line'}
              />
            );
          })}
        </svg>
      )}

      {!hasTables && welcomeBoxes && (
        <div className="welcome-overlay" aria-hidden>
          <svg className="welcome-overlay-svg" width="100%" height="100%" pointerEvents="none">
            <path d={connectorPathBetween(welcomeBoxes.b1, welcomeBoxes.b2)}
                  stroke="#cfcfcf" strokeWidth="2" fill="none" strokeLinecap="round" strokeDasharray="2 2" />
            <path d={connectorPathBetween(welcomeBoxes.b2, welcomeBoxes.b3)}
                  stroke="#cfcfcf" strokeWidth="2" fill="none" strokeLinecap="round" strokeDasharray="2 2" />
          </svg>

          {['b1','b2','b3'].map(id => {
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

      {hasTables && schema?.tables && (
        <div className="tables-container">
          {schema.tables.map((table) => {
            const pos = tablePositions[table.name];
            if (!pos) return null;

            return (
              <div
                key={table.name}
                className="table-card"
                data-scale={pos.scale}
                data-table={table.name}
                style={{
                  left: pos.x + pan.x,
                  top: pos.y + pan.y,
                  width: pos.width,
                  '--table-scale': pos.scale
                }}
                onMouseDown={(e) => onTableDown(e, table.name)}
              >
                <div className="table-header">
                  <span className="table-icon">▦</span>
                  <span className="table-name">{table.name}</span>
                </div>
                <div className="table-body">
                  {table.columns?.map((column, idx) => (
                    <div key={idx} className="table-row" data-row-index={idx}>
                      <span className="column-constraints">{getConstraintIcons(column)}</span>
                      <span className="column-name">{column.name}</span>
                      <span className="column-type">{column.type}</span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="diagram-footer">
        <div className="legend-item"><span>🔑</span>Primary Key</div>
        <div className="legend-item"><span>#</span>Identity</div>
        <div className="legend-item"><span>🔒</span>Unique</div>
        <div className="legend-item"><span>◇</span>Nullable</div>
        <div className="legend-item"><span>◆</span>Non-Nullable</div>
      </div>
    </div>
  );
}
