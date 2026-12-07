"use strict";
const DPI = 300, MAX_W = Math.floor(16 / 2.54 * DPI), MAX_H = Math.floor(26 / 2.54 * DPI);
const ENLARGE_H = Math.floor(25 / 2.54 * DPI);   // '최대 크기로 확대' 시 세로 한도 25cm
const A4_W = Math.round(210 / 25.4 * DPI), A4_H = Math.round(297 / 25.4 * DPI);
const DEFAULT_SRC_DPI = 72;
const $ = (id) => document.getElementById(id);

const files = [];          // {file, name, img(ImageBitmap/Image), dpi:[x,y], rot, key}
let selected = new Set(), current = -1, converting = false;

// ---------- 원본 dpi 읽기 (PNG pHYs / JPEG JFIF) ----------
async function readDpi(file) {
  try {
    const b = new DataView(await file.slice(0, 65536).arrayBuffer());
    if (b.getUint32(0) === 0x89504e47) {
      let p = 8;
      while (p + 12 <= b.byteLength) {
        const len = b.getUint32(p), type = b.getUint32(p + 4);
        if (type === 0x70485973 && b.getUint8(p + 16) === 1)
          return [b.getUint32(p + 8) * 0.0254, b.getUint32(p + 12) * 0.0254];
        if (type === 0x49444154) break;
        p += 12 + len;
      }
    } else if (b.getUint16(0) === 0xffd8) {
      let p = 2;
      while (p + 4 < b.byteLength) {
        const m = b.getUint16(p), len = b.getUint16(p + 2);
        if (m === 0xffe0 && b.getUint32(p + 4) === 0x4a464946) {
          const u = b.getUint8(p + 11), x = b.getUint16(p + 12), y = b.getUint16(p + 14);
          if (u === 1 && x && y) return [x, y];
          if (u === 2 && x && y) return [x * 2.54, y * 2.54];
          break;
        }
        if ((m & 0xff00) !== 0xff00) break;
        p += 2 + len;
      }
    }
  } catch (e) { /* 무시 */ }
  return [DEFAULT_SRC_DPI, DEFAULT_SRC_DPI];
}

// ---------- 변환 ----------
const maxH = () => ($("enlarge").checked ? ENLARGE_H : MAX_H);

function targetSize(f) {
  const rot90 = f.rot % 180 !== 0;
  const iw = rot90 ? f.img.height : f.img.width, ih = rot90 ? f.img.width : f.img.height;
  const [dx, dy] = rot90 ? [f.dpi[1], f.dpi[0]] : f.dpi;
  const pw = iw * DPI / dx, ph = ih * DPI / dy;
  if (f.size) {            // 사용자가 드래그로 지정한 가로(300dpi 기준 px)
    const w = Math.max(20, Math.min(f.size, MAX_W, maxH() * iw / ih));
    return { iw, ih, w: Math.round(w), h: Math.max(1, Math.round(w * ih / iw)) };
  }
  const enlarge = $("enlarge").checked;
  let s = Math.min(MAX_W / pw, maxH() / ph);
  if (!enlarge) s = Math.min(s, 1);
  return { iw, ih, w: Math.max(1, Math.round(pw * s)), h: Math.max(1, Math.round(ph * s)) };
}

function renderBits(f) {
  const { iw, ih, w, h } = targetSize(f);
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const g = c.getContext("2d", { willReadFrequently: true });
  g.fillStyle = "#fff"; g.fillRect(0, 0, w, h);          // 투명 → 흰 배경
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high";
  g.save();
  g.translate(w / 2, h / 2); g.rotate(f.rot * Math.PI / 180);
  const dw = f.rot % 180 ? h : w, dh = f.rot % 180 ? w : h;
  g.drawImage(f.img, -dw / 2, -dh / 2, dw, dh);
  g.restore();
  const px = g.getImageData(0, 0, w, h).data, gray = new Uint8Array(w * h);
  for (let i = 0; i < gray.length; i++)
    gray[i] = Math.round(0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2]);
  return { bits: G4.ditherFS(gray, w, h), w, h };
}

// ---------- 목록 / 미리보기 ----------
function relist() {
  const ul = $("list"); ul.innerHTML = "";
  files.forEach((f, i) => {
    const li = document.createElement("li");
    li.textContent = `${i + 1}. ${f.name}${f.rot ? `  (↻${f.rot}°)` : ""}`;
    if (selected.has(i)) li.className = "sel";
    li.onclick = (e) => {
      if (e.metaKey || e.ctrlKey) selected.has(i) ? selected.delete(i) : selected.add(i);
      else if (e.shiftKey && current >= 0) { selected = new Set(); for (let k = Math.min(i, current); k <= Math.max(i, current); k++) selected.add(k); }
      else selected = new Set([i]);
      current = i; relist(); preview();
    };
    ul.appendChild(li);
  });
}

function place(w, h) {
  const b = $("box");
  b.style.width = (w / A4_W * 100) + "%"; b.style.height = (h / A4_H * 100) + "%";
  b.style.left = ((A4_W - w) / 2 / A4_W * 100) + "%"; b.style.top = ((A4_H - h) / 2 / A4_H * 100) + "%";
}

function preview() {
  const cv = $("pv"), box = $("box"), f = files[current];
  $("counter").textContent = f ? `${current + 1} / ${files.length}` : "";
  if (!f) { box.hidden = true; $("info").textContent = "파일을 선택하면 표시됩니다"; return; }
  const { bits, w, h } = renderBits(f);
  const rgba = new ImageData(w, h);
  for (let i = 0; i < bits.length; i++) { const v = bits[i] ? 0 : 255; rgba.data.set([v, v, v, 255], i * 4); }
  cv.width = w; cv.height = h;
  cv.getContext("2d").putImageData(rgba, 0, 0);
  place(w, h);
  box.hidden = false;
  const iw = f.img.width, ih = f.img.height;
  $("info").textContent = `원본 ${iw}×${ih}px (${f.dpi.map((d) => Math.round(d)).join("×")}dpi) → 변환 ${w}×${h}px · ${(w / DPI * 2.54).toFixed(1)}×${(h / DPI * 2.54).toFixed(1)}cm`;
}

async function addFiles(list) {
  let added = 0;
  for (const file of list) {
    if (!file.type.startsWith("image/")) continue;
    const key = file.name + "|" + file.size + "|" + file.lastModified;
    if (files.some((f) => f.key === key)) continue;
    try {
      const img = await createImageBitmap(file);
      files.push({ file, name: file.name, img, dpi: await readDpi(file), rot: 0, key });
      added++;
    } catch (e) { $("status").textContent = `열 수 없는 파일: ${file.name}`; }
  }
  if (current < 0 && files.length) { current = 0; selected = new Set([0]); }
  relist(); preview();
  if (added) $("status").textContent = `${files.length}개 파일 대기 중`;
}

// ---------- 이벤트 ----------
const drop = $("drop");
drop.onclick = () => $("file").click();
$("file").onchange = (e) => { addFiles([...e.target.files]); e.target.value = ""; };
["dragenter", "dragover"].forEach((t) => document.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add("over"); }));
["dragleave", "drop"].forEach((t) => document.addEventListener(t, (e) => { e.preventDefault(); drop.classList.remove("over"); }));
document.addEventListener("drop", (e) => addFiles([...e.dataTransfer.files]));

$("selAll").onclick = () => { selected = new Set(files.keys()); relist(); };
$("delSel").onclick = () => {
  for (let i = files.length - 1; i >= 0; i--) if (selected.has(i)) files.splice(i, 1);
  selected = new Set(); current = files.length ? Math.min(current, files.length - 1) : -1;
  if (current >= 0) selected.add(current);
  relist(); preview();
};
$("delAll").onclick = () => { files.length = 0; selected = new Set(); current = -1; relist(); preview(); $("status").textContent = "대기 중"; };
function move(d) {
  const sel = [...selected].sort((a, b) => a - b);
  if (!sel.length) { $("status").textContent = "순서를 바꿀 파일을 먼저 선택하세요."; return; }
  if ((d < 0 && sel[0] === 0) || (d > 0 && sel[sel.length - 1] === files.length - 1)) return;
  for (const i of d < 0 ? sel : sel.reverse()) [files[i], files[i + d]] = [files[i + d], files[i]];
  selected = new Set(sel.map((i) => i + d)); current += d; relist(); preview();
}
$("up").onclick = () => move(-1); $("down").onclick = () => move(1);
function rotate(d) {
  const t = selected.size ? [...selected] : current >= 0 ? [current] : [];
  t.forEach((i) => { files[i].rot = (files[i].rot + d + 360) % 360; delete files[i].size; });
  relist(); preview();
}
$("rotL").onclick = () => rotate(-90); $("rotR").onclick = () => rotate(90);
$("enlarge").onchange = () => { files.forEach((f) => delete f.size); preview(); };   // 체크 변경 시 직접 지정한 크기 초기화
$("prev").onclick = () => { if (current > 0) { current--; selected = new Set([current]); relist(); preview(); } };
$("next").onclick = () => { if (current < files.length - 1) { current++; selected = new Set([current]); relist(); preview(); } };

async function uniqueName(dir, stem) {
  for (let n = 0; ; n++) {
    const name = n ? `${stem}_${n}.tif` : `${stem}.tif`;
    try { await dir.getFileHandle(name); } catch (e) { if (e.name === "NotFoundError") return name; throw e; }
  }
}

$("convert").onclick = async () => {
  if (converting) return;
  if (!files.length) { $("status").textContent = "변환할 파일이 없습니다."; return; }
  // 1) 저장 위치 묻기 (클릭 직후 호출해야 브라우저가 허용). 미지원 브라우저는 다운로드 폴더로 저장.
  let dir = null;
  if (window.showDirectoryPicker) {
    try { dir = await window.showDirectoryPicker({ id: "pct-save", mode: "readwrite", startIn: "documents" }); }
    catch (e) { if (e.name === "AbortError") { $("status").textContent = "저장 위치 선택이 취소되었습니다."; return; } throw e; }
  }
  converting = true; $("convert").disabled = true;
  const bar = $("bar").firstElementChild, used = new Set();
  bar.style.width = "0";
  try {
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      $("status").textContent = `변환 중 (${i + 1}/${files.length}): ${f.name}`;
      await new Promise((r) => setTimeout(r, 20));          // 화면 갱신
      const { bits, w, h } = renderBits(f);
      const tiff = G4.makeTiff(bits, w, h, DPI);
      const stem0 = "PCT_" + f.name.replace(/\.[^.]+$/, "");
      let stem = stem0, n = 1;
      while (used.has(stem)) stem = `${stem0}_${n++}`;
      used.add(stem);
      if (dir) {
        const name = await uniqueName(dir, stem);           // 같은 이름이 있으면 덮어쓰지 않고 번호를 붙임
        const wr = await (await dir.getFileHandle(name, { create: true })).createWritable();
        await wr.write(tiff); await wr.close();
      } else {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(new Blob([tiff], { type: "image/tiff" }));
        a.download = stem + ".tif";
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 10000);
        await new Promise((r) => setTimeout(r, 250));       // 연속 다운로드 간격
      }
      bar.style.width = ((i + 1) / files.length * 100) + "%";
    }
    $("status").textContent = dir
      ? `완료: ${files.length}개 파일을 "${dir.name}" 폴더에 저장했습니다.`
      : `완료: ${files.length}개 파일 다운로드 (이 브라우저는 저장 위치 선택을 지원하지 않아 다운로드 폴더에 저장됩니다)`;
  } catch (e) {
    $("status").textContent = "저장 중 오류: " + e.message;
  }
  converting = false; $("convert").disabled = false;
};

// ---------- 모서리 핸들 드래그로 크기 조정 (이미지 중심 기준, 비율 유지) ----------
$("handle").addEventListener("pointerdown", (e) => {
  const f = files[current]; if (!f) return;
  e.preventDefault(); e.stopPropagation();
  const handle = $("handle"), page = $("page"); handle.setPointerCapture(e.pointerId);
  const r = page.getBoundingClientRect(), sc = r.width / A4_W;       // 화면px / 300dpi px
  const cx = r.left + r.width / 2;
  let w = targetSize(f).w;
  const move = (ev) => {
    const { iw, ih } = targetSize(f);
    w = Math.max(20, Math.min(2 * (ev.clientX - cx) / sc, MAX_W, maxH() * iw / ih));
    place(w, w * ih / iw);
    $("info").textContent = `크기 조정 중: ${(w / DPI * 2.54).toFixed(1)}×${(w * ih / iw / DPI * 2.54).toFixed(1)}cm`;
  };
  const up = () => {
    handle.removeEventListener("pointermove", move); handle.removeEventListener("pointerup", up);
    f.size = Math.round(w); preview();                                // 놓으면 1비트로 다시 렌더
  };
  handle.addEventListener("pointermove", move); handle.addEventListener("pointerup", up);
});
