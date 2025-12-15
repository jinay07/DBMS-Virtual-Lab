// // components/DiagramSection.jsx
// import React, { useState, useRef, useEffect } from 'react';
// import { useDatabaseContext } from '../context/DatabaseContext';
// import '../styles/DiagramSection.css';

// export default function DiagramSection() {
//   // Include sendInstructionFromDiagram from context (Step 3B)
//   const { schema, sendInstructionFromDiagram } = useDatabaseContext();
//   const { tables = [], relationships = [] } = schema || {};

//   const containerRef = useRef(null);
//   const tableRefs = useRef({});
//   const lineRefs = useRef({});
//   const rafMapRef = useRef({});
//   const timeoutMapRef = useRef({});
//   const animTimersRef = useRef([]);
//   const flowMapRef = useRef({});

//   const [tableSizes, setTableSizes] = useState({});
//   const [containerSize, setContainerSize] = useState({
//     width: 1200, height: 800, paddingTop: 20, footerHeight: 60
//   });

//   const [pan, setPan] = useState({ x: 0, y: 0 });
//   const [origin, setOrigin] = useState({ x: 0, y: 0 });
//   const [panning, setPanning] = useState(false);

//   const [dragTbl, setDragTbl] = useState(null);
//   const grabOffsetRef = useRef({ x: 0, y: 0 });

//   const [tablePos, setTablePos] = useState({});
//   const [animatedTables, setAnimatedTables] = useState(new Set());

//   const DASH_LEN = 8;
//   const DASH_GAP = 6;
//   const FLOW_SPEED_PX_PER_MS = 0.02;
//   const CONTEXT_MENU_WIDTH = 220;
//   const CONTEXT_MENU_MARGIN = 6;

//   const getScaleFactor = (tableCount) => {
//     if (tableCount <= 4) return 1;
//     if (tableCount <= 7) return 0.86;
//     if (tableCount <= 10) return 0.72;
//     if (tableCount <= 18) return 0.58;
//     return 0.46;
//   };

//   // -----------------------------
//   // Original UI state that remains (hover icon etc.)
//   // -----------------------------
//   const [hoveredColumn, setHoveredColumn] = useState({
//     visible: false,
//     x: 0,
//     y: 0,
//     table: null,
//     column: null
//   });

//   const [welcomeBoxes, setWelcomeBoxes] = useState(null);
//   const [draggingBox, setDraggingBox] = useState(null);
//   const [boxDragStart, setBoxDragStart] = useState({ x: 0, y: 0 });
//   const [boxDragOffset, setBoxDragOffset] = useState({ x: 0, y: 0 });

//   // -----------------------------
//   // Step 3A — Column action menu + dialogs (new states & refs)
//   // -----------------------------
//   const [colMenu, setColMenu] = useState({ visible: false, x: 0, y: 0, table: '', column: '', colIndex: -1 });
//   const [renameDlg, setRenameDlg] = useState({ visible: false, table: '', column: '', newName: '', x: 0, y: 0 });
//   const [confirmDlg, setConfirmDlg] = useState({ visible: false, message: '', onConfirm: null, x: 0, y: 0 });

//   const colMenuRef = useRef(null);
//   const renameDlgRef = useRef(null);
//   const confirmDlgRef = useRef(null);

//   // -----------------------------
//   // ResizeObserver for table sizes (unchanged)
//   // -----------------------------
//   useEffect(() => {
//     if (typeof ResizeObserver === 'undefined') return;
//     const ro = new ResizeObserver(entries => {
//       setTableSizes(prev => {
//         const next = { ...prev };
//         entries.forEach(e => {
//           const name = e.target.dataset?.tbl || e.target.getAttribute('data-tbl'); // Ensure data-tbl attribute is present
//           if (!name) return;
//           next[name] = {
//             width: Math.round(e.contentRect.width),
//             height: Math.round(e.contentRect.height)
//           };
//         });
//         return next;
//       });
//     });

//     Object.values(tableRefs.current).forEach(el => { if (el) ro.observe(el); });
//     return () => ro.disconnect();
//   }, [tables]);

//   useEffect(() => {
//     const updateSize = () => {
//       if (!containerRef.current) return;
//       const rect = containerRef.current.getBoundingClientRect();
//       const style = window.getComputedStyle(containerRef.current);
//       const paddingTop = parseFloat(style.paddingTop) || 20;
//       const footerEl = containerRef.current.querySelector('.diagram-footer');
//       const footerHeight = footerEl ? footerEl.offsetHeight : (parseFloat(style.paddingBottom) || 60);

//       setContainerSize({
//         width: rect.width,
//         height: rect.height,
//         paddingTop,
//         footerHeight
//       });
//     };
//     updateSize();
//     window.addEventListener('resize', updateSize);
//     return () => window.removeEventListener('resize', updateSize);
//   }, []);

//   useEffect(() => {
//     if (welcomeBoxes) return;
//     const w = containerSize.width;
//     const h = containerSize.height;
//     const cx = Math.round(w / 2);
//     const cy = Math.round(h / 2);

//     const b1 = { w: 180, h: 56, text: 'Build' };
//     const b2 = { w: 200, h: 56, text: 'Your' };
//     const b3 = { w: 320, h: 60, text: 'Database' };

//     const GAP = 50;
//     const staggerX = [-150, -10, 150];
//     const stackTotalHeight = b1.h + b2.h + b3.h + GAP * 2;
//     const startY = -Math.round(stackTotalHeight / 2);

//     const initial = {
//       b1: { x: staggerX[0], y: startY, w: b1.w, h: b1.h, text: b1.text },
//       b2: { x: staggerX[1], y: startY + b1.h + GAP, w: b2.w, h: b2.h, text: b2.text },
//       b3: { x: staggerX[2], y: startY + b1.h + GAP + b2.h + GAP, w: b3.w, h: b3.h, text: b3.text },
//     };

//     const lefts = [initial.b1.x, initial.b2.x, initial.b3.x];
//     const rights = [initial.b1.x + initial.b1.w, initial.b2.x + initial.b2.w, initial.b3.x + initial.b3.w];
//     const tops = [initial.b1.y, initial.b2.y, initial.b3.y];
//     const bottoms = [initial.b1.y + initial.b1.h, initial.b2.y + initial.b2.h, initial.b3.y + initial.b3.h];

//     const groupLeft = Math.min(...lefts);
//     const groupRight = Math.max(...rights);
//     const groupTop = Math.min(...tops);
//     const groupBottom = Math.max(...bottoms);

//     const groupWidth = groupRight - groupLeft;
//     const groupHeight = groupBottom - groupTop;

//     const targetCenterX = cx;
//     const targetCenterY = cy;

//     const groupCenterX = groupLeft + groupWidth / 2;
//     const groupCenterY = groupTop + groupHeight / 2;

//     const ADJUST_Y = -60;
//     const shiftX = targetCenterX - groupCenterX;
//     const shiftY = targetCenterY - groupCenterY + ADJUST_Y;

//     const finalBoxes = {
//       b1: { x: Math.round(initial.b1.x + shiftX), y: Math.round(initial.b1.y + shiftY), w: initial.b1.w, h: initial.b1.h, text: initial.b1.text },
//       b2: { x: Math.round(initial.b2.x + shiftX), y: Math.round(initial.b2.y + shiftY), w: initial.b2.w, h: initial.b2.h, text: initial.b2.text },
//       b3: { x: Math.round(initial.b3.x + shiftX), y: Math.round(initial.b3.y + shiftY), w: initial.b3.w, h: initial.b3.h, text: initial.b3.text }
//     };

//     setWelcomeBoxes(finalBoxes);
//   }, [containerSize.width, containerSize.height, welcomeBoxes]);

//   const measured = (name, fallbackWidth = 280, fallbackHeight = 120) => {
//     const s = tableSizes[name];
//     return {
//       width: (s && s.width) ? s.width : fallbackWidth,
//       height: (s && s.height) ? s.height : fallbackHeight
//     };
//   };

//   const pointsToPathD = (pts) => {
//     if (!pts || !pts.length) return '';
//     return `M ${pts[0].x} ${pts[0].y} ` + pts.slice(1).map(p => `L ${p.x} ${p.y}`).join(' ');
//   };

//   const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

//   const getTableWorldBounds = (tblName) => {
//     const pos = tablePos[tblName] || { x: 0, y: 0, scale: 1 };
//     const s = measured(tblName);
//     const scale = pos.scale || 1;
//     const left = (pos.x || 0) + pan.x;
//     const top = (pos.y || 0) + pan.y;
//     const right = left + s.width * scale;
//     const bottom = top + s.height * scale;
//     return { left, right, top, bottom };
//   };

//   const buildForbiddenIntervals = (topY, bottomY, excludedNames = new Set()) => {
//     const margin = 8;
//     const forb = [];
//     for (const t of tables) {
//       if (excludedNames.has(t.name)) continue;
//       const b = getTableWorldBounds(t.name);
//       if (!(b.bottom - 4 <= topY || b.top + 4 >= bottomY)) {
//         forb.push([b.left - margin, b.right + margin]);
//       }
//     }
//     if (!forb.length) return [];
//     forb.sort((a, b) => a[0] - b[0]);
//     const merged = [];
//     let cur = forb[0].slice();
//     for (let i = 1; i < forb.length; i++) {
//       const it = forb[i];
//       if (it[0] <= cur[1] + 2) cur[1] = Math.max(cur[1], it[1]);
//       else { merged.push(cur); cur = it.slice(); }
//     }
//     merged.push(cur);
//     return merged;
//   };

//   const insideAny = (x, intervals) => intervals.some(([L, R]) => x >= L && x <= R);

//   const findClearMidXForPair = (srcName, tgtName, startX, endX, startY, endY) => {
//     const midpoint = Math.round((startX + endX) / 2);
//     const topY = Math.min(startY, endY);
//     const bottomY = Math.max(startY, endY);
//     const excluded = new Set([srcName, tgtName]);

//     let forbidden = buildForbiddenIntervals(topY, bottomY, excluded);

//     let candidate = midpoint;
//     const srcBounds = getTableWorldBounds(srcName);
//     const tgtBounds = getTableWorldBounds(tgtName);
//     const BUF = 8;

//     let iter = 0;
//     const MAX_ITER = 32;
//     while (iter++ < MAX_ITER) {
//       if (!insideAny(candidate, forbidden)) {
//         const insideSrc = candidate > (srcBounds.left + BUF) && candidate < (srcBounds.right - BUF);
//         const insideTgt = candidate > (tgtBounds.left + BUF) && candidate < (tgtBounds.right - BUF);
//         if (!insideSrc && !insideTgt) return Math.round(candidate);
//         if (insideSrc) {
//           const rightTry = srcBounds.right + BUF + 6;
//           const leftTry = srcBounds.left - BUF - 6;
//           if (!insideAny(rightTry, forbidden)) return Math.round(rightTry);
//           if (!insideAny(leftTry, forbidden)) return Math.round(leftTry);
//           break;
//         }
//         if (insideTgt) {
//           const rightTry = tgtBounds.right + BUF + 6;
//           const leftTry = tgtBounds.left - BUF - 6;
//           if (!insideAny(rightTry, forbidden)) return Math.round(rightTry);
//           if (!insideAny(leftTry, forbidden)) return Math.round(leftTry);
//           break;
//         }
//       }

//       const hit = forbidden.find(([L, R]) => candidate >= L && candidate <= R);
//       if (!hit) break;

//       const [L, R] = hit;
//       const leftCandidate = L - 12;
//       const rightCandidate = R + 12;
//       const distLeft = Math.abs(midpoint - leftCandidate);
//       const distRight = Math.abs(midpoint - rightCandidate);
//       candidate = (distLeft <= distRight) ? leftCandidate : rightCandidate;

//       candidate = clamp(candidate, -2000, Math.max(containerSize.width + 2000, midpoint + 2000));
//     }

//     const rightEdge = Math.max(containerSize.width, 2000);
//     const leftEdge = 0;
//     const safeGaps = [];
//     if (!forbidden.length) safeGaps.push([leftEdge, rightEdge]);
//     else {
//       if (forbidden[0][0] > leftEdge) safeGaps.push([leftEdge, forbidden[0][0]]);
//       for (let i = 0; i < forbidden.length - 1; i++) {
//         const gapL = forbidden[i][1];
//         const gapR = forbidden[i+1][0];
//         if (gapR - gapL > 2) safeGaps.push([gapL, gapR]);
//       }
//       const last = forbidden[forbidden.length - 1];
//       if (last[1] < rightEdge) safeGaps.push([last[1], rightEdge]);
//     }

//     let best = null;
//     let bestDist = Infinity;
//     const MARGIN = 10;
//     for (const [L, R] of safeGaps) {
//       let cand = clamp(midpoint, L + MARGIN, R - MARGIN);
//       if (cand > (srcBounds.left + BUF) && cand < (srcBounds.right - BUF)) {
//         if ((srcBounds.left - (L + MARGIN)) > ((R - MARGIN) - srcBounds.right)) {
//           cand = Math.max(L + MARGIN, srcBounds.left - BUF - 6);
//         } else {
//           cand = Math.min(R - MARGIN, srcBounds.right + BUF + 6);
//         }
//       }
//       if (cand > (tgtBounds.left + BUF) && cand < (tgtBounds.right - BUF)) {
//         if ((tgtBounds.left - (L + MARGIN)) > ((R - MARGIN) - tgtBounds.right)) {
//           cand = Math.max(L + MARGIN, tgtBounds.left - BUF - 6);
//         } else {
//           cand = Math.min(R - MARGIN, tgtBounds.right + BUF + 6);
//         }
//       }
//       if (cand < L + 2 || cand > R - 2) continue;
//       const d = Math.abs(cand - midpoint);
//       if (d < bestDist) { bestDist = d; best = Math.round(cand); }
//     }

//     if (best !== null) return best;

//     const candidates = [
//       Math.round(srcBounds.right + 12),
//       Math.round(srcBounds.left - 12),
//       Math.round(tgtBounds.right + 12),
//       Math.round(tgtBounds.left - 12),
//       midpoint
//     ];

//     for (const c of candidates) {
//       const insideForbidden = forbidden.some(([L, R]) => c >= L + 2 && c <= R - 2);
//       const insideSrc = c > (srcBounds.left + 6) && c < (srcBounds.right - 6);
//       const insideTgt = c > (tgtBounds.left + 6) && c < (tgtBounds.right - 6);
//       if (!insideForbidden && !insideSrc && !insideTgt) return Math.round(clamp(c, leftEdge, rightEdge));
//     }

//     return Math.round(midpoint);
//   };

//   // UPDATED: computeRoutedPoints (unchanged logic preserved)
//   const computeRoutedPoints = (fPoint, tPoint, fTblName = null, tTblName = null, relOrder = 0, relCount = 1) => {
//     const offsetStep = 10;
//     const centeredOffset = (relOrder - (relCount - 1) / 2) * offsetStep;

//     let midX, midY;

//     const isSelfReference = fTblName && tTblName && fTblName === tTblName;

//     if (isSelfReference) {
//       const tblBounds = getTableWorldBounds(fTblName);
//       const OFFSET = Math.max(40, (tblBounds.right - tblBounds.left) * 0.6);
//       const start = { x: fPoint.x, y: fPoint.y };
//       const end = { x: tPoint.x, y: tPoint.y };
//       const loopRightX = tblBounds.right + OFFSET + centeredOffset;

//       return [
//         { x: start.x, y: start.y },
//         { x: loopRightX, y: start.y },
//         { x: loopRightX, y: end.y },
//         { x: tblBounds.left - OFFSET, y: end.y },
//         { x: tblBounds.left, y: end.y }
//       ];
//     } else if (fTblName && tTblName) {
//       const srcB = getTableWorldBounds(fTblName);
//       const tgtB = getTableWorldBounds(tTblName);
//       const LEFT_TO_RIGHT = srcB.right <= tgtB.left;
//       const RIGHT_TO_LEFT = tgtB.right <= srcB.left;
//       const SOURCE_ABOVE_TARGET = srcB.bottom <= tgtB.top;
//       const SOURCE_BELOW_TARGET = srcB.top >= tgtB.bottom;

//       const SAFETY = 14;

//       if (LEFT_TO_RIGHT || RIGHT_TO_LEFT) {
//         const exitX = LEFT_TO_RIGHT ? srcB.right : srcB.left;
//         const entryX = LEFT_TO_RIGHT ? tgtB.left : tgtB.right;

//         const rawMid = findClearMidXForPair(fTblName, tTblName, fPoint.x, tPoint.x, fPoint.y, tPoint.y);
//         midX = rawMid + centeredOffset;

//         if (midX > srcB.left && midX < srcB.right) {
//           midX = LEFT_TO_RIGHT ? srcB.right + SAFETY + centeredOffset : srcB.left - SAFETY + centeredOffset;
//         }
//         if (midX > tgtB.left && midX < tgtB.right) {
//           midX = LEFT_TO_RIGHT ? tgtB.left - SAFETY + centeredOffset : tgtB.right + SAFETY + centeredOffset;
//         }

//         return [
//           { x: exitX, y: fPoint.y },
//           { x: midX, y: fPoint.y },
//           { x: midX, y: tPoint.y },
//           { x: entryX, y: tPoint.y }
//         ];
//       }

//       if (SOURCE_ABOVE_TARGET || SOURCE_BELOW_TARGET) {
//         const exitY = SOURCE_ABOVE_TARGET ? srcB.bottom : srcB.top;
//         const entryY = SOURCE_ABOVE_TARGET ? tgtB.top : tgtB.bottom;

//         const leftFree = tgtB.left;
//         const rightFree = Math.max(0, containerSize.width - tgtB.right);
//         const approachX = leftFree > rightFree ? tgtB.left - SAFETY : tgtB.right + SAFETY;

//         midY = Math.round((exitY + entryY) / 2) + centeredOffset;

//         return [
//           { x: fPoint.x, y: exitY },
//           { x: fPoint.x, y: midY },
//           { x: approachX, y: midY },
//           { x: approachX, y: entryY }
//         ];
//       }

//       midX = findClearMidXForPair(fTblName, tTblName, fPoint.x, tPoint.x, fPoint.y, tPoint.y) + centeredOffset;
//       return [
//         { x: fPoint.x, y: fPoint.y },
//         { x: midX, y: fPoint.y },
//         { x: midX, y: tPoint.y },
//         { x: tPoint.x, y: tPoint.y }
//       ];
//     } else {
//       midX = Math.round((fPoint.x + tPoint.x) / 2) + centeredOffset;
//       return [
//         { x: fPoint.x, y: fPoint.y },
//         { x: midX, y: fPoint.y },
//         { x: midX, y: tPoint.y },
//         { x: tPoint.x, y: tPoint.y }
//       ];
//     }
//   };

//   const cancelAllRelAnimations = () => {
//     Object.values(rafMapRef.current).forEach(id => { try { cancelAnimationFrame(id); } catch(e){} });
//     rafMapRef.current = {};
//     Object.values(timeoutMapRef.current).forEach(id => { try { clearTimeout(id); } catch(e){} });
//     timeoutMapRef.current = {};
//     animTimersRef.current.forEach(t => { try { clearTimeout(t); } catch(e){} });
//     animTimersRef.current = [];
//     Object.values(flowMapRef.current).forEach(id => { try { cancelAnimationFrame(id); } catch(e){} });
//     flowMapRef.current = {};
//   };

//   const startLineFlow = (key, pathEl, speedPxPerMs = FLOW_SPEED_PX_PER_MS) => {
//     if (!pathEl) return;
//     if (flowMapRef.current[key]) {
//       try { cancelAnimationFrame(flowMapRef.current[key]); } catch (e) {}
//       flowMapRef.current[key] = null;
//     }
//     let last = performance.now();
//     const step = (now) => {
//       const elapsed = now - last;
//       last = now;
//       try {
//         const current = parseFloat(pathEl.style.strokeDashoffset || '0') || 0;
//         const next = current - (elapsed * speedPxPerMs);
//         pathEl.style.strokeDashoffset = String(next);
//       } catch (e) {}
//       flowMapRef.current[key] = requestAnimationFrame(step);
//     };
//     flowMapRef.current[key] = requestAnimationFrame(step);
//   };

//   const stopLineFlow = (key) => {
//     const id = flowMapRef.current[key];
//     if (id) {
//       try { cancelAnimationFrame(id); } catch (e) {}
//       flowMapRef.current[key] = null;
//     }
//   };

//   const getColPosRight = (tblName, colName) => {
//     const tbl = tables.find(t => t.name === tblName);
//     if (!tbl) return { x: 0, y: 0 };
//     const idx = Math.max(0, tbl.columns.findIndex(c => c.name === colName));
//     const base = tablePos[tblName] || { x: 0, y: 0, scale: 1 };
//     const scale = base.scale || 1;
//     const ms = measured(tblName);
//     const width = ms.width * scale;
//     const height = ms.height * scale;
//     const headerH = Math.min(56, Math.max(32, Math.round(ms.height * 0.12))) * scale;
//     const colH = (height - headerH) / Math.max(1, tbl.columns.length);
//     return { x: base.x + pan.x + width, y: base.y + pan.y + headerH + idx * colH + colH / 2 };
//   };

//   const getColPosLeft = (tblName, colName) => {
//     const tbl = tables.find(t => t.name === tblName);
//     if (!tbl) return { x: 0, y: 0 };
//     const idx = Math.max(0, tbl.columns.findIndex(c => c.name === colName));
//     const base = tablePos[tblName] || { x: 0, y: 0, scale: 1 };
//     const scale = base.scale || 1;
//     const ms = measured(tblName);
//     const height = ms.height * scale;
//     const headerH = Math.min(56, Math.max(32, Math.round(ms.height * 0.12))) * scale;
//     const colH = (height - headerH) / Math.max(1, tbl.columns.length);
//     return { x: base.x + pan.x, y: base.y + pan.y + headerH + idx * colH + colH / 2 };
//   };

//   const updateAllPathsLive = () => {
//     const pairTotal = {};
//     relationships.forEach((r) => {
//       const from = r.from.split('.')[0];
//       const to = r.to.split('.')[0];
//       const k = `${from}->${to}`;
//       pairTotal[k] = (pairTotal[k] || 0) + 1;
//     });
//     const pairIndex = {};

//     relationships.forEach((r, i) => {
//       const key = `${r.from}-${r.to}-${i}`;
//       const [fTbl, fCol] = r.from.split('.');
//       const [tTbl, tCol] = r.to.split('.');
//       const pathEl = lineRefs.current[key];
//       if (!pathEl) return;
//       try {
//         const fPoint = getColPosRight(fTbl, fCol);
//         const tPoint = getColPosLeft(tTbl, tCol);

//         const pairKey = `${fTbl}->${tTbl}`;
//         const order = pairIndex[pairKey] = (pairIndex[pairKey] || 0);
//         const total = pairTotal[pairKey] || 1;
//         pairIndex[pairKey]++;

//         const finalPts = computeRoutedPoints(fPoint, tPoint, fTbl, tTbl, order, total);
//         pathEl.setAttribute('d', pointsToPathD(finalPts));
//         pathEl.classList.add('final-dashed');
//         if (!flowMapRef.current[key]) pathEl.style.strokeDashoffset = '0';
//       } catch (e) {}
//     });
//   };

//   useEffect(() => {
//     if (!tables.length) return;

//     const localSizes = {};
//     Object.entries(tableRefs.current).forEach(([nm, el]) => {
//       if (el && el.getBoundingClientRect) {
//         const r = el.getBoundingClientRect();
//         localSizes[nm] = { width: Math.round(r.width), height: Math.round(r.height) };
//       }
//     });
//     const measuredLocal = (name, fallbackWidth = 280, fallbackHeight = 120) => {
//       const sL = localSizes[name];
//       if (sL) return sL;
//       const s = tableSizes[name];
//       return {
//         width: (s && s.width) ? s.width : fallbackWidth,
//         height: (s && s.height) ? s.height : fallbackHeight
//       };
//     };

//     const childrenMap = {};
//     const parentsMap = {};
//     tables.forEach(t => { childrenMap[t.name] = []; parentsMap[t.name] = []; });
//     relationships.forEach(rel => {
//       const from = rel.from.split('.')[0], to = rel.to.split('.')[0];
//       if (childrenMap[from] && !childrenMap[from].includes(to)) childrenMap[from].push(to);
//       if (parentsMap[to] && !parentsMap[to].includes(from)) parentsMap[to].push(from);
//     });

//     const parentCount = {};
//     tables.forEach(t => (parentCount[t.name] = 0));
//     relationships.forEach(rel => {
//       const to = rel.to.split('.')[0];
//       parentCount[to] = (parentCount[to] || 0) + 1;
//     });

//     const roots = tables.filter(t => (parentCount[t.name] || 0) === 0).map(t => t.name);
//     const layerMap = {};
//     const q = roots.length ? roots.map(n => ({ name: n, depth: 0 })) : [{ name: tables[0].name, depth: 0 }];
//     const visited = new Set();
//     while (q.length) {
//       const { name, depth } = q.shift();
//       if (visited.has(name)) continue;
//       visited.add(name);
//       layerMap[name] = depth;
//       (childrenMap[name] || []).forEach(c => q.push({ name: c, depth: depth + 1 }));
//     }
//     let fallbackDepth = Math.max(0, ...Object.values(layerMap)) + 1;
//     tables.forEach(t => { if (layerMap[t.name] === undefined) layerMap[t.name] = fallbackDepth++; });

//     const grouped = {};
//     Object.entries(layerMap).forEach(([name, depth]) => {
//       if (!grouped[depth]) grouped[depth] = [];
//       grouped[depth].push(name);
//     });

//     const baseScale = getScaleFactor(tables.length);
//     const paddingTop = containerSize.paddingTop || 20;
//     const footerHeight = containerSize.footerHeight || 60;
//     const availableHeight = Math.max(200, containerSize.height - paddingTop - footerHeight);

//     const COLUMN_SPACING_UNSCALED = containerSize.width <= 768 ? 180 : 280;
//     const stackGapUnscaled = 60;
//     const MIN_GAP_UNSCALED = 40;
//     const MAX_GAP_UNSCALED = 120;

//     const layers = Object.keys(grouped).map(Number).sort((a,b)=>a-b);

//     let attemptScale = baseScale;
//     let finalPositions = {};
//     const MAX_ATTEMPTS = 3;

//     for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
//       const scale = attemptScale;
//       const COLUMN_SPACING = COLUMN_SPACING_UNSCALED * scale;
//       const stackGap = stackGapUnscaled * scale;
//       const MIN_GAP = MIN_GAP_UNSCALED * scale;
//       const MAX_GAP = MAX_GAP_UNSCALED * scale;

//       const layerLayouts = layers.map((layerIndex) => {
//         const names = grouped[layerIndex].slice();

//         if (layerIndex > 0) {
//           const prev = grouped[layerIndex - 1] || [];
//           const prevIdx = new Map(prev.map((n, i) => [n, i]));

//           const parentGroups = new Map();
//           const orphans = [];

//           names.forEach((name) => {
//             const parents = parentsMap[name] || [];
//             const primary = parents.find(p => prevIdx.has(p));
//             if (primary) {
//               if (!parentGroups.has(primary)) parentGroups.set(primary, []);
//               parentGroups.get(primary).push(name);
//         } else {
//               orphans.push(name);
//             }
//           });

//         const stacks = [];
//           const stackKeys = [];
//           const stackParents = [];
//           prev.forEach(pName => {
//             if (parentGroups.has(pName)) {
//               const kids = parentGroups.get(pName);
//               stacks.push(kids);
//               stackKeys.push(pName);
//               stackParents.push(pName);
//             }
//           });
//           for (const [p, kids] of parentGroups.entries()) {
//             if (!prevIdx.has(p)) {
//               stacks.push(kids);
//               stackKeys.push(p);
//               stackParents.push(p);
//             }
//           }
//           orphans.forEach(o => { stacks.push([o]); stackKeys.push(o); stackParents.push(null); });

//           const stackWidths = stacks.map(st => {
//             if (!st || st.length === 0) return 0;
//             return Math.max(...st.map(n => measuredLocal(n).width * scale));
//           });

//           const STACK_INTERNAL_SPACING = 24 * scale;
//           const layerWidth = stackWidths.reduce((a,b)=>a+b, 0) + Math.max(0, stacks.length - 1) * STACK_INTERNAL_SPACING;

//           return { layerIndex, stacks, layerWidth, stackWidths, stackInternalSpacing: STACK_INTERNAL_SPACING, stackParents };
//         } else {
//           const stacks = [names.sort()];
//           const stackWidths = [Math.max(...names.map(n => measuredLocal(n).width * scale)) || 0];
//           const layerWidth = stackWidths[0] || 0;
//           return { layerIndex, stacks, layerWidth, stackWidths, stackInternalSpacing: 0, stackParents: [null] };
//         }
//       });

//       const schemaWidth = layerLayouts.reduce((a,c)=>a+c.layerWidth, 0) + Math.max(0, layers.length - 1) * COLUMN_SPACING;
//       const horizontalMargin = 40;
//       const availableWidth = Math.max(300, containerSize.width - horizontalMargin);

//       let horizontalShrink = 1;
//       if (schemaWidth > availableWidth) horizontalShrink = (availableWidth / schemaWidth) * 0.98;
//       const MIN_GLOBAL_SCALE = 0.56;
//       horizontalShrink = Math.max(horizontalShrink, MIN_GLOBAL_SCALE);

//       const finalAttemptScale = scale * horizontalShrink;

//       const startX = Math.max(20, (containerSize.width - (schemaWidth * horizontalShrink)) / 2);
//       let xCursor = startX;

//       const positions = {};
//        layerLayouts.forEach(({ layerIndex, stacks, layerWidth, stackWidths, stackInternalSpacing, stackParents }) => {
//         const layerStartX = xCursor;

//         const finalStackWidths = stacks.map((st, idx) => {
//           if (!st || st.length === 0) return 0;
//           return Math.max(...st.map(n => measuredLocal(n).width * finalAttemptScale));
//         });
//         const finalStackSpacing = stackInternalSpacing * horizontalShrink;
//         const totalStacksWidth = finalStackWidths.reduce((a,b)=>a+b, 0) + Math.max(0, finalStackWidths.length - 1) * finalStackSpacing;
//         let stackXCursor = layerStartX + Math.max(0, ( (layerWidth * horizontalShrink) - totalStacksWidth ) / 2);

//         stacks.forEach((stack, stackIdx) => {
//           const singleW = finalStackWidths[stackIdx] || Math.max(...stack.map(n => measuredLocal(n).width * finalAttemptScale));
//           const stackX = stackXCursor;

//           const heights = stack.map(n => measuredLocal(n).height * finalAttemptScale);
//           const sumH = heights.reduce((a,b)=>a+b,0);
//           const rawGap = (availableHeight - sumH) / Math.max(1, stack.length + 1);
//           const chosenGap = Math.max(MIN_GAP, Math.min(MAX_GAP, rawGap));
//           const stackTotalH = sumH + (stack.length - 1) * chosenGap;

//            let desiredCenterY = null;
//            const parentName = (stackParents && stackParents[stackIdx]) || null;
//            if (parentName && positions[parentName]) {
//              const p = positions[parentName];
//              const pH = measuredLocal(parentName).height * (p.scale || finalAttemptScale);
//              desiredCenterY = p.y + pH / 2;
//            } else if (layerIndex > 0) {
//              const centers = [];
//              stack.forEach(childName => {
//                (parentsMap[childName] || []).forEach(pn => {
//                  const p = positions[pn];
//                  if (p) {
//                    const pH = measuredLocal(pn).height * (p.scale || finalAttemptScale);
//                    centers.push(p.y + pH / 2);
//                  }
//                });
//              });
//              if (centers.length) desiredCenterY = centers.reduce((a,b)=>a+b,0) / centers.length;
//            }
//            let currentY;
//            if (desiredCenterY == null) {
//              currentY = paddingTop + Math.max(0, (availableHeight - stackTotalH) / 2);
//            } else {
//              const clampedTop = paddingTop;
//              const maxTop = containerSize.height - footerHeight - stackTotalH - 8;
//              currentY = Math.max(clampedTop, Math.min(maxTop, desiredCenterY - stackTotalH / 2));
//            }

//           stack.forEach((name) => {
//             const h = measuredLocal(name).height * finalAttemptScale;
//             const maxY = containerSize.height - footerHeight - h - 8;
//             const placedY = Math.min(Math.max(currentY, paddingTop), Math.max(paddingTop, maxY));
//             positions[name] = { x: stackX, y: placedY, scale: finalAttemptScale };
//             currentY += h + chosenGap;
//           });

//           stackXCursor += singleW + finalStackSpacing;
//         });

//         xCursor += (layerWidth * horizontalShrink) + (COLUMN_SPACING * horizontalShrink);
//       });

//       const makeBoxes = (posObj) => Object.keys(posObj).map(name => {
//         const p = posObj[name];
//         const w = measuredLocal(name).width * p.scale;
//         const h = measuredLocal(name).height * p.scale;
//         return { name, left: p.x, right: p.x + w, top: p.y, bottom: p.y + h, w, h };
//       });

//       const anyOverlap = (boxes) => {
//         for (let i=0;i<boxes.length;i++){
//           for (let j=i+1;j<boxes.length;j++){
//             const A = boxes[i], B = boxes[j];
//             if (A.left < B.right && A.right > B.left && A.top < B.bottom && A.bottom > B.top) return true;
//           }
//         }
//         return false;
//       };

//       const resolveByComponents = (posObj) => {
//         const boxes = makeBoxes(posObj);
//         const adj = {}; boxes.forEach(b => adj[b.name] = new Set());
//         for (let i=0;i<boxes.length;i++){
//           for (let j=i+1;j<boxes.length;j++){
//             const A = boxes[i], B = boxes[j];
//             if (A.left < B.right && A.right > B.left && A.top < B.bottom && A.bottom > B.top) {
//               adj[A.name].add(B.name); adj[B.name].add(A.name);
//             }
//           }
//         }
//         const seen = new Set();
//         const components = [];
//         boxes.forEach(b => {
//           if (seen.has(b.name)) return;
//           const stack = [b.name], comp = [];
//           while (stack.length) {
//             const cur = stack.pop();
//             if (seen.has(cur)) continue;
//             seen.add(cur); comp.push(cur);
//             adj[cur].forEach(nb => { if (!seen.has(nb)) stack.push(nb); });
//           }
//           components.push(comp);
//         });

//         const compBoxes = components.map(comp => {
//           const cb = { left: Infinity, right: -Infinity, names: comp };
//           comp.forEach(name => {
//             const b = boxes.find(x => x.name === name);
//             if (!b) return;
//             cb.left = Math.min(cb.left, b.left);
//             cb.right = Math.max(cb.right, b.right);
//           });
//           cb.width = cb.right - cb.left;
//           return cb;
//         });

//         compBoxes.sort((a,b) => a.left - b.left);
//         const paddingBetweenComponents = 20 * finalAttemptScale;
//         const shifts = {};
//         for (let i=0;i<compBoxes.length;i++){
//           if (i === 0) shifts[i] = 0;
//           else {
//             const prev = compBoxes[i-1];
//             const cur = compBoxes[i];
//             const neededLeft = Math.max(cur.left, prev.right + paddingBetweenComponents);
//             shifts[i] = neededLeft - cur.left;
//             cur.left += shifts[i]; cur.right += shifts[i];
//           }
//         }
//         const newPos = { ...posObj };
//         compBoxes.forEach((cb, idx) => {
//           const shift = shifts[idx] || 0;
//           cb.names.forEach(name => {
//             newPos[name] = { ...(newPos[name] || {}), x: (newPos[name].x || 0) + shift };
//           });
//         });
//         return newPos;
//       };

//       let resolved = { ...positions };
//       let iter = 0;
//       while (iter < 6) {
//         const boxes = makeBoxes(resolved);
//         if (!anyOverlap(boxes)) break;
//         resolved = resolveByComponents(resolved);
//         iter++;
//       }

//       const finalBoxes = makeBoxes(resolved);
//       const stillOverlap = anyOverlap(finalBoxes);
//       if (!stillOverlap) { finalPositions = resolved; break; }
//       else { attemptScale = Math.max(0.36, attemptScale * 0.86); if (attempt === MAX_ATTEMPTS - 1) finalPositions = resolved; }
//     }

//     setTablePos(finalPositions);

//     cancelAllRelAnimations();

//     const allNames = tables.map(t => t.name);
//     setAnimatedTables(new Set(allNames));

//     const relAnimData = {};
//     relationships.forEach((r, i) => {
//       const key = `${r.from}-${r.to}-${i}`;
//       const [fTbl, fCol] = r.from.split('.');
//       const [tTbl, tCol] = r.to.split('.');

//       const fBase = finalPositions[fTbl] || { x: 0, y: 0, scale: 1 };
//       const tBase = finalPositions[tTbl] || { x: 0, y: 0, scale: 1 };

//       const fScale = fBase.scale || 1;
//       const tScale = tBase.scale || 1;

//       const fMs = measuredLocal(fTbl);
//       const tMs = measuredLocal(tTbl);

//       const headerHf = Math.min(56, Math.max(32, Math.round(fMs.height * 0.12))) * fScale;
//       const headerHt = Math.min(56, Math.max(32, Math.round(tMs.height * 0.12))) * tScale;

//       const fIdx = Math.max(0, (tables.find(tt => tt.name === fTbl)?.columns.findIndex(c => c.name === fCol)));
//       const tIdx = Math.max(0, (tables.find(tt => tt.name === tTbl)?.columns.findIndex(c => c.name === tCol)));

//       const fHeight = fMs.height * fScale;
//       const tHeight = tMs.height * tScale;

//       const fColH = (fHeight - headerHf) / Math.max(1, (tables.find(tt => tt.name === fTbl)?.columns.length || 1));
//       const tColH = (tHeight - headerHt) / Math.max(1, (tables.find(tt => tt.name === tTbl)?.columns.length || 1));

//       const fPoint = {
//         x: (fBase.x || 0) + pan.x + fMs.width * fScale,
//         y: (fBase.y || 0) + pan.y + headerHf + fIdx * fColH + fColH / 2
//       };
//       const tPoint = {
//         x: (tBase.x || 0) + pan.x,
//         y: (tBase.y || 0) + pan.y + headerHt + tIdx * tColH + tColH / 2
//       };

//       const finalPts = computeRoutedPoints(fPoint, tPoint, fTbl, tTbl);
//       const initialPts = finalPts.map(() => ({ x: fPoint.x, y: fPoint.y }));

//       relAnimData[key] = { initialPts, finalPts, finalD: '', totalLen: 1, dashLen: DASH_LEN, dashGap: DASH_GAP, idx: i };
//     });

//     requestAnimationFrame(() => {
//       Object.keys(relAnimData).forEach(key => {
//         const d = relAnimData[key];
//         const pathEl = lineRefs.current[key];
//         if (!pathEl) return;
//         pathEl.setAttribute('d', pointsToPathD(d.initialPts));
//         d.finalD = pointsToPathD(d.finalPts);
//         pathEl.setAttribute('d', d.finalD);
//         let totalLen = 1;
//         try { totalLen = Math.max(1, pathEl.getTotalLength()); } catch (e) { totalLen = 1; }
//         d.totalLen = totalLen;

//         d.dashLen = DASH_LEN;
//         d.dashGap = DASH_GAP;

//         pathEl.style.stroke = '#898989';
//         pathEl.setAttribute('stroke-width', '1.2');
//         pathEl.style.strokeLinecap = 'round';
//         pathEl.style.strokeDasharray = `${d.dashLen},${d.dashGap}`;
//         pathEl.style.strokeDashoffset = `${d.totalLen}`;
//         pathEl.setAttribute('d', pointsToPathD(d.initialPts));
//         pathEl.classList.remove('final-dashed');
//       });

//       const staggerMs = 40;
//       const baseDelay = 0;
//       const perRelDuration = 320;
//       const drawDuration = 360;
//       const snakeSpeedPxPerMs = 0.18;

//       Object.entries(relAnimData).forEach(([key, data]) => {
//         const startDelay = baseDelay + data.idx * staggerMs;

//         const tid = setTimeout(() => {
//           const pathEl = lineRefs.current[key];
//           if (!pathEl) return;

//           if (rafMapRef.current[key]) { try { cancelAnimationFrame(rafMapRef.current[key]); } catch(e){} }
//           const startTime = performance.now();
//           const ease = t => 1 - Math.pow(1 - t, 3);

//           const step = (now) => {
//             const elapsed = now - startTime;
//             const tRaw = Math.min(1, elapsed / perRelDuration);
//             const tEase = ease(tRaw);

//             const interpPts = data.finalPts.map((fp, idxPt) => {
//               const ip = data.initialPts[idxPt];
//               const x = ip.x + (fp.x - ip.x) * tEase;
//               const y = ip.y + (fp.y - ip.y) * tEase;
//               return { x, y };
//             });
//             pathEl.setAttribute('d', pointsToPathD(interpPts));

//             const drawProgress = Math.min(1, elapsed / drawDuration);
//             const drawT = ease(drawProgress);
//             const baseOffset = Math.max(0, data.totalLen * (1 - drawT));
//             const phase = (elapsed * snakeSpeedPxPerMs) % (data.dashLen + data.dashGap);
//             const offset = baseOffset + phase;
//             pathEl.style.strokeDashoffset = `${offset}`;

//             if (tRaw < 1) {
//               rafMapRef.current[key] = requestAnimationFrame(step);
//             } else {
//               pathEl.setAttribute('d', data.finalD);
//               pathEl.style.strokeDashoffset = '0';
//               pathEl.style.stroke = '#898989';
//               pathEl.setAttribute('stroke-width', '1.2');
//               pathEl.style.strokeDasharray = `${data.dashLen},${data.dashGap}`;
//               pathEl.classList.add('final-dashed');
//               rafMapRef.current[key] = null;

//               const settleDelayMs = 100;
//               timeoutMapRef.current[`${key}-flow`] = setTimeout(() => {
//                 const speed = FLOW_SPEED_PX_PER_MS;
//                 startLineFlow(key, pathEl, speed);
//                 delete timeoutMapRef.current[`${key}-flow`];
//               }, settleDelayMs);
//             }
//           };

//           rafMapRef.current[key] = requestAnimationFrame(step);
//         }, startDelay);

//         timeoutMapRef.current[key] = tid;
//       });

//     });

//     return () => {
//       cancelAllRelAnimations();
//     };
//   }, [tables, relationships, containerSize.width, containerSize.height, containerSize.paddingTop, containerSize.footerHeight, tableSizes]);

//   // -----------------------
//   // Keep paths live while moving (unchanged)
//   // -----------------------
//   useEffect(() => {
//     updateAllPathsLive();
//   }, [tablePos, pan]);

//   // -----------------------
//   // Mouse handlers (pan + drag) unchanged aside from colMenu references
//   // -----------------------
//   useEffect(() => {
//     const onMove = e => {
//       if (panning) {
//         const dx = e.clientX - origin.x, dy = e.clientY - origin.y;
//         setPan(p => ({ x: p.x + dx, y: p.y + dy }));
//         setOrigin({ x: e.clientX, y: e.clientY });
//       } else if (dragTbl) {
//         const rect = containerRef.current ? containerRef.current.getBoundingClientRect() : { left: 0, top: 0 };
//         const pointerWorldX = e.clientX - rect.left - pan.x;
//         const pointerWorldY = e.clientY - rect.top - pan.y;

//         setTablePos(pos => {
//           const p = { ...pos };
//           const intendedX = pointerWorldX - grabOffsetRef.current.x;
//           const intendedY = pointerWorldY - grabOffsetRef.current.y;
//           const paddingTop = containerSize.paddingTop || 20;
//           const footerHeight = containerSize.footerHeight || 60;
//           const scale = (p[dragTbl] && p[dragTbl].scale) || 1;
//           const measuredH = (tableSizes[dragTbl] ? tableSizes[dragTbl].height : ((tables.find(t=>t.name===dragTbl)?.columns.length||5)*28 + 40));
//           const tableH = measuredH * scale;
//           const maxY = containerSize.height - footerHeight - tableH - 8;
//           const clampedY = Math.min(Math.max(intendedY, paddingTop), Math.max(paddingTop, maxY));
//           p[dragTbl] = { ...(p[dragTbl] || {}), x: intendedX, y: clampedY };
//           return p;
//         });
//       }
//     };
//     const onUp = () => {
//       setPanning(false);
//       setDragTbl(null);
//     };
//     window.addEventListener('mousemove', onMove);
//     window.addEventListener('mouseup', onUp);
//     return () => {
//       window.removeEventListener('mousemove', onMove);
//       window.removeEventListener('mouseup', onUp);
//     };
//   }, [panning, origin, dragTbl, pan, tableSizes, containerSize, tables]);

//   // Splash overlay dragging handlers (unchanged)
//   useEffect(() => {
//     const onMove = (e) => {
//       if (!draggingBox) return;
//       const dx = e.clientX - boxDragStart.x;
//       const dy = e.clientY - boxDragStart.y;
//       setWelcomeBoxes(prev => {
//         if (!prev) return prev;
//         const next = { ...prev };
//         next[draggingBox] = {
//           ...next[draggingBox],
//           x: Math.max(6, Math.min(containerSize.width - (next[draggingBox].w || 200) - 6, boxDragOffset.x + dx)),
//           y: Math.max(6, Math.min(containerSize.height - (next[draggingBox].h || 40) - 80, boxDragOffset.y + dy))
//         };
//         return next;
//       });
//     };
//     const onUp = () => { setDraggingBox(null); };
//     window.addEventListener('mousemove', onMove);
//     window.addEventListener('mouseup', onUp);
//     return () => {
//       window.removeEventListener('mousemove', onMove);
//       window.removeEventListener('mouseup', onUp);
//     };
//   }, [draggingBox, boxDragStart, boxDragOffset, containerSize]);

//   // Updated: allow starting pan when clicking the grid (SVG/background) or empty space.
//   const onContainerDown = e => {
//     if (e.target && (e.target.closest('.db-table') || e.target.closest('.column-context-menu') || e.target.closest('.welcome-overlay') || e.target.closest('.welcome-box'))) return;
//     e.stopPropagation();
//     setPanning(true);
//     setOrigin({ x: e.clientX, y: e.clientY });
//     // Close the new col menu when clicking empty space
//     setColMenu(c => ({ ...c, visible: false }));
//     setHoveredColumn({ visible: false, x: 0, y: 0, table: null, column: null });
//   };

//   const onTableDown = (e, name) => {
//     if (e.target && e.target.closest && e.target.closest('.db-table-column')) return;
//     e.stopPropagation();
//     const rect = containerRef.current ? containerRef.current.getBoundingClientRect() : { left: 0, top: 0 };
//     const pointerWorldX = e.clientX - rect.left - pan.x;
//     const pointerWorldY = e.clientY - rect.top - pan.y;
//     const tbl = tablePos[name] || { x: 0, y: 0 };
//     grabOffsetRef.current = { x: pointerWorldX - (tbl.x || 0), y: pointerWorldY - (tbl.y || 0) };

//     setDragTbl(name);
//     // Close menu on table drag
//     setColMenu(c => ({ ...c, visible: false }));
//     setHoveredColumn({ visible: false, x: 0, y: 0, table: null, column: null });
//   };

//   const onWelcomeBoxDown = (e, id) => {
//     e.stopPropagation();
//     e.preventDefault();
//     if (!welcomeBoxes || !welcomeBoxes[id]) return;
//     setDraggingBox(id);
//     setBoxDragStart({ x: e.clientX, y: e.clientY });
//     setBoxDragOffset({ x: welcomeBoxes[id].x, y: welcomeBoxes[id].y });
//   };

//   // ---------- NEW: column hover handlers (unchanged) ----------
//   const onColumnHover = (e, tableName, colName) => {
//     const liRect = e.currentTarget.getBoundingClientRect();
//     const containerRect = containerRef.current ? containerRef.current.getBoundingClientRect() : { left: 0, top: 0 };
//     const x = liRect.right - containerRect.left + 4;
//     const y = liRect.top - containerRect.top + (liRect.height / 2);
//     setHoveredColumn({ visible: true, x, y, table: tableName, column: colName });
//   };

//   const onColumnHoverLeave = () => {
//     setHoveredColumn({ visible: false, x: 0, y: 0, table: null, column: null });
//   };

//   // -----------------------------
//   // Step 3C — Open menu at cursor position
//   // -----------------------------
//   const openColumnMenu = (e, tableName, columnName, colIndex) => {
//     e.preventDefault();
//     e.stopPropagation();
//     const rect = containerRef.current?.getBoundingClientRect();
//     const x = rect ? e.clientX - rect.left : e.clientX;
//     const y = rect ? e.clientY - rect.top : e.clientY;
//     setColMenu({ visible: true, x, y, table: tableName, column: columnName, colIndex });
//     // hide other dialogs
//     setRenameDlg(d => ({ ...d, visible: false }));
//     setConfirmDlg(d => ({ ...d, visible: false }));
//   };

//   // Build instruction text
//   const makeInstruction = (kind, table, column, newName = '') => {
//     const t = table.toLowerCase();
//     switch (kind) {
//       case 'remove':   return `Remove the '${column}' column in the ${t} table.`;
//       case 'nullable': return `Make the '${column}' column in the ${t} table nullable.`;
//       case 'unique':   return `Make the '${column}' column in the ${t} table unique.`;
//       case 'index':    return `Create an index for the '${column}' column in the ${t} table.`;
//       case 'rename':   return `Rename the '${column}' column in the ${t} table to '${newName}'.`;
//       default: return '';
//     }
//   };

//   // After user selects a menu option
//   const pickColumnAction = (action) => {
//     const { table, column, x, y } = colMenu;
//     if (!table || !column) return;

//     if (action === 'rename') {
//       setColMenu(c => ({ ...c, visible: false }));
//       setRenameDlg({ visible: true, table, column, newName: '', x, y });
//       return;
//     }

//     const instruction = makeInstruction(action, table, column);
//     setColMenu(c => ({ ...c, visible: false }));
//     setConfirmDlg({
//       visible: true,
//       message: instruction,
//       onConfirm: async () => {
//         setConfirmDlg(d => ({ ...d, visible: false }));
//         try {
//           await sendInstructionFromDiagram?.({ text: instruction, autoSend: true });
//         } catch (err) {
//           console.error('sendInstructionFromDiagram error', err);
//         }
//       },
//       x, y
//     }); 
//   };

//   // Confirm rename (asks for new name first)
//   const submitRename = () => {
//     const nm = renameDlg.newName.trim();
//     if (!nm) {
//       alert('Please enter a new column name.');
//       return;
//     }
//     const instruction = makeInstruction('rename', renameDlg.table, renameDlg.column, nm);
//     setRenameDlg(d => ({ ...d, visible: false }));
//     setConfirmDlg({
//       visible: true,
//       message: instruction,
//       onConfirm: async () => {
//         setConfirmDlg(d => ({ ...d, visible: false }));
//         try {
//           await sendInstructionFromDiagram?.(instruction);
//         } catch (err) {
//           console.error('sendInstructionFromDiagram error', err);
//         }
//       },
//       x: renameDlg.x,
//       y: renameDlg.y
//     });
//   };

//   // Close popups on outside click for new dialogs (Step 3C)
//   useEffect(() => {
//     const onDocDown = (e) => {
//       if (colMenu.visible && colMenuRef.current && !colMenuRef.current.contains(e.target)) {
//         setColMenu(c => ({ ...c, visible: false }));
//       }
//       if (renameDlg.visible && renameDlgRef.current && !renameDlgRef.current.contains(e.target)) {
//         setRenameDlg(d => ({ ...d, visible: false }));
//       }
//       if (confirmDlg.visible && confirmDlgRef.current && !confirmDlgRef.current.contains(e.target)) {
//         setConfirmDlg(d => ({ ...d, visible: false }));
//       }
//     };
//     if (colMenu.visible || renameDlg.visible || confirmDlg.visible) {
//       document.addEventListener('mousedown', onDocDown);
//       return () => document.removeEventListener('mousedown', onDocDown);
//     }
//   }, [colMenu.visible, renameDlg.visible, confirmDlg.visible]);

//   // Provide keyboard escape close for dialogs
//   useEffect(() => {
//     const onKey = (e) => {
//       if (e.key === 'Escape') {
//         setColMenu(c => ({ ...c, visible: false }));
//         setRenameDlg(d => ({ ...d, visible: false }));
//         setConfirmDlg(d => ({ ...d, visible: false }));
//       }
//     };
//     document.addEventListener('keydown', onKey);
//     return () => document.removeEventListener('keydown', onKey);
//   }, []);

//   // Convenience: whether any tables exist (used to control grid dot opacity and hide overlay)
//   const hasTables = Array.isArray(tables) && tables.length > 0;

//   const connectorPathBetween = (a, b) => {
//     const start = { x: (a.x || 0) + pan.x + (a.w || 160), y: (a.y || 0) + pan.y + ((a.h || 40) / 2) };
//     const end = { x: (b.x || 0) + pan.x, y: (b.y || 0) + pan.y + ((b.h || 40) / 2) };
//     const dx = Math.max(40, Math.abs(end.x - start.x) / 2);
//     const c1 = { x: start.x + dx, y: start.y };
//     const c2 = { x: end.x - dx, y: end.y };
//     return `M ${start.x} ${start.y} C ${c1.x} ${c1.y} ${c2.x} ${c2.y} ${end.x} ${end.y}`;
//   };

//   // Render
//   return (
//     <div
//       ref={containerRef}
//       className="diagram-section"
//       onMouseDown={onContainerDown}
//       style={{
//         ['--pan-x']: `${Math.round(pan.x)}px`,
//         ['--pan-y']: `${Math.round(pan.y)}px`,
//         ['--grid-dot-opacity']: hasTables ? 0.45 : 0.92,
//         ['--dot-color']: '118, 118, 118',
//         ['--dot-diameter']: '1.4px',
//         ['--grid-step']: '36px'
//       }}
//     >
//       <svg className="diagram-svg" width="100%" height="100%">
//         <defs>
//           <marker id="arrowhead" markerWidth={10} markerHeight={7}
//             refX={10} refY={3.5} orient="auto" markerUnits="strokeWidth">
//             <polygon points="0 0, 10 3.5, 0 7" fill="#898989" />
//           </marker>
//         </defs>

//         {relationships.map((r, i) => {
//           const key = `${r.from}-${r.to}-${i}`;
//           return (
//             <path
//               key={key}
//               ref={el => (lineRefs.current[key] = el)}
//               d="M0 0 L0 0 L0 0 L0 0"
//               fill="none"
//               stroke="#898989"
//               strokeWidth={1.2}
//               markerEnd="url(#arrowhead)"
//               style={{ pointerEvents: 'none' }}
//             />
//           );
//         })}
//       </svg>

//       {!hasTables && welcomeBoxes && (
//         <div className="welcome-overlay" aria-hidden>
//           <svg className="welcome-overlay-svg" width="100%" height="100%" pointerEvents="none">
//             <path d={connectorPathBetween(welcomeBoxes.b1, welcomeBoxes.b2)}
//                   stroke="#cfcfcf" strokeWidth="2" fill="none" strokeLinecap="round" strokeDasharray="2 2" />
//             <path d={connectorPathBetween(welcomeBoxes.b2, welcomeBoxes.b3)}
//                   stroke="#cfcfcf" strokeWidth="2" fill="none" strokeLinecap="round" strokeDasharray="2 2" />
//           </svg>

//           {['b1','b2','b3'].map(id => {
//             const b = welcomeBoxes[id];
//             if (!b) return null;
//             return (
//               <div
//                 key={id}
//                 className="welcome-box"
//                 style={{
//                   left: (b.x + pan.x),
//                   top: (b.y + pan.y),
//                   width: b.w,
//                   height: b.h,
//                   position: 'absolute'
//                 }}
//                 onMouseDown={(e) => onWelcomeBoxDown(e, id)}
//               >
//                 <div className="welcome-box-inner">
//                   <span className="welcome-text">{b.text}</span>
//                 </div>
//               </div>
//             );
//           })}
//         </div>
//       )}

//       {tables.map((tbl) => {
//         const pos = tablePos[tbl.name] || { x: 0, y: 0, scale: 1 };
//         const scale = pos.scale || 1;
//         const left = pos.x + pan.x;
//         const top = pos.y + pan.y;
//         const isAnimated = animatedTables.has(tbl.name);

//         return (
//           <div key={tbl.name}
//             ref={el => (tableRefs.current[tbl.name] = el)}
//             data-tbl={tbl.name}
//             className="db-table"
//             style={{
//               left,
//               top,
//               transform: `scale(${scale})`,
//               transformOrigin: 'top left'
//             }}
//             onMouseDown={e => onTableDown(e, tbl.name)}>
//             <div
//               className={`db-table-content ${isAnimated ? 'table-animated-hard' : 'table-initial'}`}
//             >
//               <div className="db-table-header">{tbl.name}</div>
//               <ul className="db-table-columns">
//                 {tbl.columns.map((col, idx) => (
//                   <li
//                     key={col.name + '-' + idx}
//                     className="db-table-column"
//                     onClick={(e) => openColumnMenu(e, tbl.name, col.name, idx)} // wired to new openColumnMenu (Step 3D)
//                     onMouseEnter={(e) => onColumnHover(e, tbl.name, col.name)}
//                     onMouseLeave={onColumnHoverLeave}
//                     title="Click for column actions"
//                   >
//                     <span className="constraint-icons">
//                       {col.pk && <span>🔑</span>}
//                       {col.identity && <span>#</span>}
//                       {col.unique && <span>🔒</span>}
//                       {!col.nullable ? <span>◆</span> : <span>◇</span>}
//                     </span>
//                     <span className="db-col-name">{col.name}</span>
//                     <span className="db-col-type">{col.type}</span>
//                   </li>
//                 ))}
//               </ul>
//             </div>
//           </div>
//         );
//       })}

//       <div className="diagram-footer">
//         <div className="legend-item"><span>🔑</span>Primary Key</div>
//         <div className="legend-item"><span>#</span>Identity</div>
//         <div className="legend-item"><span>🔒</span>Unique</div>
//         <div className="legend-item"><span>◇</span>Nullable</div>
//         <div className="legend-item"><span>◆</span>Non-Nullable</div>

//         <div style={{ marginLeft: 18, fontSize: 12, color: '#444' }}>
//           Diagram auto-fit applied; drag tables to reposition.
//         </div>
//       </div>

//       {/* Floating hand icon (appears when hovering a column) */}
//       {hoveredColumn.visible && (
//         <div
//           className="col-hover-icon"
//           style={{
//             left: Math.max(6, hoveredColumn.x),
//             top: Math.max(6, hoveredColumn.y - 14)
//           }}
//         >
//           <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden focusable="false">
//             <path fill="currentColor" d="M8 2a2 2 0 0 1 2 2v6h1V3a1 1 0 0 1 2 0v7h1V5a1 1 0 0 1 2 0v9.5l-2.5 2.5V22H8v-3.5L5.5 16A2.5 2.5 0 0 1 8 10V4a2 2 0 0 1 0-2z"/>
//           </svg>
//         </div>
//       )}

//       {/* -----------------------------
//           Column Action Menu (Step 3E)
//           ----------------------------- */}
//       {colMenu.visible && (
//         <div
//           ref={colMenuRef}
//           className="column-context-menu"
//           style={{
//             left: Math.max(6, colMenu.x),
//             top: Math.max(6, colMenu.y),
//             zIndex: 10000
//           }}
//           onClick={(e) => e.stopPropagation()}
//         >
//           <div className="context-item" onClick={() => pickColumnAction('rename')}>Rename Column</div>
//           <div className="context-item" onClick={() => pickColumnAction('nullable')}>Make Nullable</div>
//           <div className="context-item" onClick={() => pickColumnAction('unique')}>Make Unique</div>
//           <div className="context-item" onClick={() => pickColumnAction('index')}>Create Index</div>
//           <div className="context-sep" />
//           <div className="context-item danger" onClick={() => pickColumnAction('remove')}>Remove Column</div>
//         </div>
//       )}

//       {/* Rename Dialog (Step 3E) */}
//       {renameDlg.visible && (
//         <div
//           ref={renameDlgRef}
//           className="rename-dialog"
//           style={{
//             position: 'absolute',
//             left: Math.max(6, renameDlg.x),
//             top: Math.max(6, renameDlg.y),
//             zIndex: 10001,
//             background: '#fff',
//             borderRadius: 8,
//             padding: 12,
//             minWidth: 220,
//             boxShadow: '0 12px 30px rgba(12,20,30,0.12)'
//           }}
//           onClick={(e) => e.stopPropagation()}
//         >
//           <div style={{ fontWeight: 700, marginBottom: 8 }}>Rename Column</div>
//           <input
//             className="rename-input"
//             placeholder="New column name"
//             value={renameDlg.newName}
//             onChange={(e) => setRenameDlg(d => ({ ...d, newName: e.target.value }))}
//             onKeyDown={(e) => {
//               if (e.key === 'Enter') submitRename();
//               if (e.key === 'Escape') setRenameDlg(d => ({ ...d, visible: false }));
//             }}
//             autoFocus
//             style={{
//               width: '100%',
//               padding: '8px 10px',
//               borderRadius: 6,
//               border: '1px solid #e6e6e6',
//               marginBottom: 8,
//               fontSize: 15
//             }}
//           />
//           <div className="rename-dialog-buttons" style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
//             <button onClick={submitRename} style={{ padding: '6px 10px', borderRadius: 6 }}>OK</button>
//             <button onClick={() => setRenameDlg(d => ({ ...d, visible: false }))} style={{ padding: '6px 10px', borderRadius: 6 }}>Cancel</button>
//           </div>
//         </div>
//       )}

//       {/* Confirmation Dialog (Step 3E) */}
//       {confirmDlg.visible && (
//         <div
//           ref={confirmDlgRef}
//           className="confirmation-dialog"
//           style={{
//             position: 'absolute',
//             left: Math.max(6, confirmDlg.x),
//             top: Math.max(6, confirmDlg.y),
//             zIndex: 10002,
//             background: '#fff',
//             borderRadius: 8,
//             padding: 12,
//             minWidth: 260,
//             boxShadow: '0 12px 30px rgba(12,20,30,0.12)'
//           }}
//           onClick={(e) => e.stopPropagation()}
//         >
//           <div className="confirmation-message" style={{ marginBottom: 10 }}>{confirmDlg.message}</div>
//           <div className="confirmation-buttons" style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
//             <button
//               onClick={() => {
//                 if (typeof confirmDlg.onConfirm === 'function') confirmDlg.onConfirm();
//                 else setConfirmDlg(d => ({ ...d, visible: false }));
//               }}
//               style={{ padding: '6px 10px', borderRadius: 6 }}
//             >
//               Confirm
//             </button>
//             <button onClick={() => setConfirmDlg(d => ({ ...d, visible: false }))} style={{ padding: '6px 10px', borderRadius: 6 }}>Cancel</button>
//           </div>
//         </div>
//       )}
//     </div>
//   );
// }

// /* End of DiagramSection.jsx */
