#!/usr/bin/env python3
"""PCT 도면 변환 프로그램

이미지를 드래그(또는 선택)로 첨부하면
  - 해상도 300dpi
  - 크기 가로 16cm x 세로 26cm 이내 (비율 유지, 확대 없음)
  - 1비트 비트맵, Floyd-Steinberg 확산 디더
  - TIFF (CCITT Group 4)
로 변환한 뒤 저장 위치를 묻고 저장한다.
"""
import os
import sys
import time
import tkinter as tk
from tkinter import filedialog, messagebox, ttk

from PIL import Image, ImageOps, ImageTk
from tkinterdnd2 import DND_FILES, TkinterDnD

DPI = 300
MAX_W_CM, MAX_H_CM = 16.0, 26.0
MAX_W_PX = int(MAX_W_CM / 2.54 * DPI)   # 1889
MAX_H_PX = int(MAX_H_CM / 2.54 * DPI)   # 3070
ENLARGE_H_PX = int(25.0 / 2.54 * DPI)   # '최대 크기로 확대' 시 세로 한도 25cm
A4_W_PX = round(210 / 25.4 * DPI)   # 2480
A4_H_PX = round(297 / 25.4 * DPI)   # 3508
DEFAULT_SRC_DPI = 72   # 원본에 dpi 정보가 없을 때 가정값
EXTS = {".png", ".jpg", ".jpeg", ".bmp", ".gif", ".tif", ".tiff", ".webp"}

Image.MAX_IMAGE_PIXELS = None

# 마우스 커서 이름은 OS마다 다르다 (openhand/closedhand 는 macOS 전용)
if sys.platform == "darwin":
    CUR_OPEN, CUR_CLOSED, CUR_RESIZE = "openhand", "closedhand", "bottom_right_corner"
elif sys.platform.startswith("win"):
    CUR_OPEN, CUR_CLOSED, CUR_RESIZE = "hand2", "fleur", "size_nw_se"
else:
    CUR_OPEN, CUR_CLOSED, CUR_RESIZE = "hand2", "fleur", "bottom_right_corner"


def load_gray(path):
    """원본을 열어 흰 배경의 그레이스케일(L)로 반환."""
    with Image.open(path) as im:
        im = ImageOps.exif_transpose(im)
        if im.mode in ("RGBA", "LA") or (im.mode == "P" and "transparency" in im.info):
            rgba = im.convert("RGBA")
            bg = Image.new("RGBA", rgba.size, (255, 255, 255, 255))
            bg.alpha_composite(rgba)
            im = bg
        dpi = im.info.get("dpi") or im.info.get("jfif_density") or (DEFAULT_SRC_DPI, DEFAULT_SRC_DPI)
        dx, dy = (float(dpi[0]), float(dpi[1])) if len(dpi) > 1 else (float(dpi[0]),) * 2
        if dx < 1 or dy < 1:
            dx = dy = DEFAULT_SRC_DPI
        gray = im.convert("L")
        gray.info["src_dpi"] = (dx, dy)
        return gray


def clamp_size(gw, gh, w):
    """가로 w(px)를 비율 유지 + 16x26cm 이내로 제한한 (w, h)."""
    w = max(20, min(w, MAX_W_PX, MAX_H_PX * gw / gh))
    return max(1, round(w)), max(1, round(w * gh / gw))


def render(gray, enlarge=False, size=None):
    """변환 순서: 1) 이미지 크기 확정 → 2) 300dpi 화소로 변환 → 3) 1비트 Floyd-Steinberg.
    (4) TIFF Group 4 저장은 save_tiff)"""
    gw, gh = gray.size
    if size:                      # 사용자가 직접 지정한 크기(300dpi 기준 px)
        w, h = clamp_size(gw, gh, size[0])
    else:
        # 1) 원본 dpi로 실제(물리) 크기를 구해 16x26cm 이내로 확정
        dx, dy = gray.info.get("src_dpi", (DEFAULT_SRC_DPI,) * 2)
        pw, ph = gw * DPI / dx, gh * DPI / dy        # 300dpi 로 환산한 화소 수
        scale = min(MAX_W_PX / pw, (ENLARGE_H_PX if enlarge else MAX_H_PX) / ph)
        if not enlarge:
            scale = min(scale, 1.0)  # 기본은 축소만
        w, h = max(1, round(pw * scale)), max(1, round(ph * scale))
    # 2) 300dpi 화소 수로 리샘플
    if (w, h) != (gw, gh):
        gray = gray.resize((w, h), Image.LANCZOS)
    # 3) 1비트, Floyd-Steinberg 확산 디더
    return gray.convert("1", dither=Image.FLOYDSTEINBERG)


def save_tiff(im, path):
    """4) TIFF Group 4, 300dpi"""
    im.save(path, format="TIFF", compression="group4", dpi=(DPI, DPI))


def rotate_gray(gray, rot):
    """시계 방향 rot도(0/90/180/270) 회전. 원본 dpi 정보도 함께 맞춘다."""
    rot %= 360
    if not rot:
        return gray
    out = gray.rotate(-rot, expand=True)
    dx, dy = gray.info.get("src_dpi", (DEFAULT_SRC_DPI,) * 2)
    out.info["src_dpi"] = (dy, dx) if rot in (90, 270) else (dx, dy)
    return out


def convert_image(path, enlarge=False, size=None, rot=0):
    return render(rotate_gray(load_gray(path), rot), enlarge, size)


def unique_path(folder, stem):
    stem = "PCT_" + stem
    p = os.path.join(folder, stem + ".tif")
    n = 1
    while os.path.exists(p):
        p = os.path.join(folder, f"{stem}_{n}.tif")
        n += 1
    return p


class Preview(tk.Frame):
    """변환 결과 미리보기(A4 기준). 모서리 핸들 드래그로 크기 조정."""

    HANDLE = 6

    def __init__(self, master, enlarge_var, sizes, rotations, on_nav):
        super().__init__(master)
        self.enlarge, self.sizes, self.rotations, self.fit = enlarge_var, sizes, rotations, True
        self.path, self.photo, self.geom, self.dragging = None, None, None, False
        self.cache, self.grays = {}, {}

        top = tk.Frame(self)
        top.pack(fill="x", pady=(0, 4))
        tk.Label(top, text="미리보기 (A4 용지 기준)", font=("", 12, "bold")).pack(side="left")
        self.mode_btn = tk.Button(top, text="100% 보기", command=self.toggle)
        self.mode_btn.pack(side="right")
        tk.Button(top, text="기본 크기", command=self.reset_size).pack(side="right", padx=4)
        tk.Button(top, text="⟳ 90°", command=lambda: self.rotate(90)).pack(side="right")
        tk.Button(top, text="⟲ 90°", command=lambda: self.rotate(-90)).pack(side="right", padx=4)
        self.info = tk.Label(self, anchor="w", fg="#333", text="파일을 선택하면 표시됩니다")
        self.info.pack(fill="x")
        tk.Label(self, anchor="w", fg="#888",
                 text="이미지 오른쪽 아래 ■ 를 드래그하면 크기를 조정합니다 (최대 16×26cm)\n"
                      "빈 곳을 드래그하면 화면이 이동합니다 (100% 보기에서 이동 가능)",
                 justify="left").pack(fill="x")

        nav = tk.Frame(self)
        nav.pack(side="bottom", fill="x", pady=(6, 0))
        tk.Button(nav, text="◀ 이전", width=10, command=lambda: on_nav(-1)).pack(side="left")
        tk.Button(nav, text="다음 ▶", width=10, command=lambda: on_nav(1)).pack(side="right")
        self.counter = tk.Label(nav, text="", fg="#555")
        self.counter.pack(side="left", expand=True)

        frame = tk.Frame(self)
        frame.pack(fill="both", expand=True, pady=(4, 0))
        self.canvas = tk.Canvas(frame, bg="#888", highlightthickness=0, cursor=CUR_OPEN)
        self.hs = tk.Scrollbar(frame, orient="horizontal", command=self.canvas.xview)
        self.vs = tk.Scrollbar(frame, orient="vertical", command=self.canvas.yview)
        self.canvas.config(xscrollcommand=self.hs.set, yscrollcommand=self.vs.set)
        self.vs.pack(side="right", fill="y")
        self.hs.pack(side="bottom", fill="x")
        self.canvas.pack(side="left", fill="both", expand=True)
        self.canvas.bind("<Configure>", lambda e: self.show(self.path))
        self.canvas.tag_bind("handle", "<ButtonPress-1>", self.drag_start)
        self.canvas.tag_bind("handle", "<Enter>", lambda e: self.canvas.config(cursor=CUR_RESIZE))
        self.canvas.tag_bind("handle", "<Leave>", lambda e: self.canvas.config(cursor=CUR_OPEN))
        self.canvas.bind("<ButtonPress-1>", self.pan_start, add="+")
        self.canvas.bind("<B1-Motion>", self.drag_move)
        self.canvas.bind("<ButtonRelease-1>", self.drag_end, add="+")

    # --- 보기 ---
    def toggle(self):
        self.fit = not self.fit
        self.mode_btn.config(text="100% 보기" if self.fit else "화면에 맞춤")
        self.show(self.path)

    def reset(self):
        self.cache.clear()
        self.grays.clear()
        self.counter.config(text="")
        self.show(None)

    def reset_size(self):
        if self.path and self.path in self.sizes:
            del self.sizes[self.path]
            self.show(self.path)

    def rotate(self, delta):
        """미리보기 중인 이미지를 90도 단위로 회전 (변환·저장에도 반영)."""
        if not self.path:
            return
        self.rotations[self.path] = (self.rotations.get(self.path, 0) + delta) % 360
        if self.path in self.sizes:   # 수동 크기는 가로·세로를 맞바꿔 유지
            w, h = self.sizes[self.path]
            self.sizes[self.path] = (h, w)
        self.show(self.path)

    def get_gray(self, path):
        rot = self.rotations.get(path, 0)
        key = (path, rot)
        if key not in self.grays:
            if len(self.grays) >= 4:
                self.grays.pop(next(iter(self.grays)))
            self.grays[key] = rotate_gray(load_gray(path), rot)
        return self.grays[key]

    def get(self, path):
        key = (path, self.rotations.get(path, 0), self.enlarge.get(), self.sizes.get(path))
        if key not in self.cache:
            if len(self.cache) >= 6:
                self.cache.pop(next(iter(self.cache)))
            self.cache[key] = render(self.get_gray(path), key[2], key[3])
        return self.cache[key]

    def show(self, path, live=None):
        """live=(w,h): 드래그 중 빠른 미리보기(1비트 변환 생략)."""
        self.path = path
        self.canvas.delete("all")
        self.photo, self.geom = None, None
        if not path:
            self.info.config(text="파일을 선택하면 표시됩니다")
            return
        try:
            gray = self.get_gray(path)
            if live:
                w, h = live
            else:
                im = self.get(path)
                w, h = im.size
        except Exception as e:  # noqa: BLE001
            self.info.config(text=f"변환 오류: {e}")
            return
        mark = " [수동 크기]" if path in self.sizes else ""
        if self.rotations.get(path):
            mark += f" [회전 {self.rotations[path]}°]"
        self.info.config(
            text=f"{os.path.basename(path)} → {w}×{h}px "
                 f"({w / DPI * 2.54:.1f}×{h / DPI * 2.54:.1f}cm, {DPI}dpi){mark}")

        # A4 용지(210x297mm)를 300dpi 기준으로 그리고, 이미지를 용지 가운데에 배치
        if self.fit:
            cw, ch = max(self.canvas.winfo_width(), 50), max(self.canvas.winfo_height(), 50)
            sc = min((cw - 20) / A4_W_PX, (ch - 20) / A4_H_PX)
            pw, ph = int(A4_W_PX * sc), int(A4_H_PX * sc)
            ox, oy = (cw - pw) // 2, (ch - ph) // 2
            region = (0, 0, cw, ch)
        else:
            sc = 1.0
            pw, ph, ox, oy = A4_W_PX, A4_H_PX, 10, 10
            region = (0, 0, pw + 20, ph + 20)
        dw, dh = max(1, int(w * sc)), max(1, int(h * sc))
        if live:
            disp = gray.resize((dw, dh), Image.BILINEAR)
        elif sc == 1.0:
            disp = im.convert("L")
        else:
            disp = im.convert("L").resize((dw, dh), Image.LANCZOS)
        dw, dh = disp.size
        ix, iy = ox + (pw - dw) // 2, oy + (ph - dh) // 2

        c = self.canvas
        c.create_rectangle(ox + 4, oy + 4, ox + pw + 4, oy + ph + 4, fill="#666", width=0)
        c.create_rectangle(ox, oy, ox + pw, oy + ph, fill="white", outline="#444")
        self.photo = ImageTk.PhotoImage(disp)
        c.create_image(ix, iy, image=self.photo, anchor="nw")
        c.create_rectangle(ix, iy, ix + dw, iy + dh, outline="#2a7de1", dash=(4, 3))
        hs = self.HANDLE
        c.create_rectangle(ix + dw - hs, iy + dh - hs, ix + dw + hs, iy + dh + hs,
                           fill="#2a7de1", outline="white", tags="handle")
        c.config(scrollregion=region)
        self.geom = (ox + pw / 2, oy + ph / 2, sc, w, h, gray.size)

    # --- 드래그로 크기 조정 ---
    def pan_start(self, event):
        self.canvas.scan_mark(event.x, event.y)
        if not self.canvas.find_withtag("current&&handle"):
            self.canvas.config(cursor=CUR_CLOSED)

    def drag_start(self, event):
        self.dragging = bool(self.geom)

    def drag_move(self, event):
        if not self.dragging:   # 핸들이 아닌 곳을 드래그 → 화면 이동(패닝)
            self.canvas.scan_dragto(event.x, event.y, gain=1)
            return
        if not (self.geom and self.path):
            return
        cx, cy, sc, w, h, (gw, gh) = self.geom
        dx = (self.canvas.canvasx(event.x) - cx) / sc   # 이미지 중심 기준 거리(px@300dpi)
        dy = (self.canvas.canvasy(event.y) - cy) / sc
        hw, hh = w / 2, h / 2
        s = (dx * hw + dy * hh) / (hw * hw + hh * hh)   # 대각선 방향 투영 → 배율
        nw, nh = clamp_size(gw, gh, w * s)
        if (nw, nh) != (w, h):
            self.sizes[self.path] = (nw, nh)
            self.show(self.path, live=(nw, nh))

    def drag_end(self, event):
        self.canvas.config(cursor=CUR_OPEN)
        if self.dragging:
            self.dragging = False
            self.show(self.path)


class App(TkinterDnD.Tk):
    def __init__(self):
        super().__init__()
        self.title("PCT 도면 변환 프로그램")
        self.geometry("1120x700")
        self.minsize(900, 560)
        self.files = []
        self.enlarge = tk.BooleanVar(value=False)
        self.sizes = {}   # 경로 -> 사용자가 드래그로 지정한 (w, h) px
        self.rotations = {}   # 경로 -> 시계 방향 회전각(0/90/180/270)

        body = tk.Frame(self)
        body.pack(fill="both", expand=True)
        left = tk.Frame(body, width=480)
        left.pack(side="left", fill="y")
        left.pack_propagate(False)
        self.preview_panel = Preview(body, self.enlarge, self.sizes, self.rotations, self.navigate)
        self.preview_panel.pack(side="left", fill="both", expand=True, padx=(0, 16), pady=(12, 0))

        tk.Label(
            left,
            text="300dpi · 16×26cm 이내 · 1비트(Floyd-Steinberg) · TIFF Group 4",
            fg="#555",
        ).pack(pady=(12, 4))

        self.drop = tk.Label(
            left,
            text="여기에 이미지 파일을 드래그하세요\n(여러 파일 한 번에 가능)\n\n또는 클릭하여 파일 선택",
            relief="flat", bd=0, bg="white", height=6,
            highlightthickness=1, highlightbackground="#444", highlightcolor="#444",
        )
        self.drop.pack(fill="x", padx=16, pady=8)
        # 클릭 → 파일 선택 창. 실제 클릭(누름+뗌)일 때만, 드롭 직후에는 무시
        self._pressed, self._last_drop = False, 0.0
        self.drop.config(cursor="hand2")
        self.drop.bind("<ButtonPress-1>", lambda e: setattr(self, "_pressed", True))
        self.drop.bind("<ButtonRelease-1>", self.on_drop_click)
        for w in (self, self.drop):
            w.drop_target_register(DND_FILES)
            w.dnd_bind("<<Drop>>", self.on_drop)

        frame = tk.Frame(left)
        frame.pack(fill="both", expand=True, padx=16)
        self.listbox = tk.Listbox(frame, selectmode="extended")
        self.listbox.bind("<<ListboxSelect>>", lambda e: self.refresh_preview())
        sb = tk.Scrollbar(frame, command=self.listbox.yview)
        self.listbox.config(yscrollcommand=sb.set)
        self.listbox.pack(side="left", fill="both", expand=True)
        sb.pack(side="right", fill="y")

        # 1줄: 목록 편집 버튼 (균등 분할, 겹침 방지)
        bar1 = tk.Frame(left)
        bar1.pack(fill="x", padx=16, pady=(8, 2))
        for i, (text, cmd) in enumerate([("전체 선택", self.select_all),
                                         ("선택 삭제", self.remove_selected),
                                         ("전체 삭제", self.clear)]):
            bar1.columnconfigure(i, weight=1, uniform="b")
            tk.Button(bar1, text=text, command=cmd).grid(row=0, column=i, sticky="ew", padx=2)

        # 순서 변경 (변환·저장은 목록 순서대로)
        bar_o = tk.Frame(left)
        bar_o.pack(fill="x", padx=16, pady=2)
        for i, (text, d) in enumerate([("▲ 위로", -1), ("▼ 아래로", 1)]):
            bar_o.columnconfigure(i, weight=1, uniform="o")
            tk.Button(bar_o, text=text, command=lambda d=d: self.move_selected(d)).grid(
                row=0, column=i, sticky="ew", padx=2)

        # 2줄: 옵션 + 변환
        bar2 = tk.Frame(left)
        bar2.pack(fill="x", padx=16, pady=(2, 8))
        tk.Checkbutton(bar2, text="최대 크기로 확대", variable=self.enlarge,
                       command=self.refresh_preview).pack(side="left")
        self.convert_btn = tk.Button(bar2, text="변환", width=12, command=self.run)
        self.convert_btn.pack(side="right", padx=2)

        self.progress = ttk.Progressbar(self, mode="determinate")
        self.progress.pack(fill="x", padx=16)
        self.status = tk.Label(self, text="대기 중", anchor="w", fg="#555")
        self.status.pack(fill="x", padx=16, pady=(4, 10))

    # --- 파일 목록 ---
    def add_files(self, paths):
        added = 0
        for p in paths:
            p = os.path.abspath(p)
            if os.path.isdir(p):
                sub = [os.path.join(p, f) for f in sorted(os.listdir(p))]
                self.add_files(sub)
                continue
            if os.path.splitext(p)[1].lower() in EXTS and p not in self.files:
                self.files.append(p)
                added += 1
        self.relist()
        self.status.config(text=f"{len(self.files)}개 파일 대기 중")
        self.refresh_preview()
        return added

    def on_drop_click(self, event):
        pressed, self._pressed = self._pressed, False
        inside = 0 <= event.x < self.drop.winfo_width() and 0 <= event.y < self.drop.winfo_height()
        if pressed and inside and time.time() - self._last_drop > 1.0:
            self.pick_files()

    def on_drop(self, event):
        self._last_drop = time.time()
        self.add_files(self.tk.splitlist(event.data))

    def pick_files(self):
        paths = filedialog.askopenfilenames(
            title="이미지 선택",
            filetypes=[("이미지", " ".join("*" + e for e in sorted(EXTS))), ("모든 파일", "*.*")],
        )
        self.add_files(paths)

    def refresh_preview(self):
        if not self.files:
            self.preview_panel.reset()
            self.preview_panel.counter.config(text="")
            return
        sel = self.listbox.curselection()
        if not sel:
            self.listbox.selection_set(0)
            sel = (0,)
        self.preview_panel.show(self.files[sel[0]])
        self.preview_panel.counter.config(text=f"{sel[0] + 1} / {len(self.files)}")

    def relist(self, select=None):
        """목록을 번호(변환·저장 순서)와 함께 다시 그린다."""
        if select is None:
            select = self.listbox.curselection()
        self.listbox.delete(0, "end")
        for i, p in enumerate(self.files, 1):
            self.listbox.insert("end", f"{i}. {os.path.basename(p)}   ({os.path.dirname(p)})")
        for i in select:
            if i < len(self.files):
                self.listbox.selection_set(i)

    def move_selected(self, d):
        sel = list(self.listbox.curselection())
        if not sel:
            self.status.config(text="순서를 바꿀 파일을 먼저 선택하세요.")
            return
        n = len(self.files)
        if (d < 0 and sel[0] == 0) or (d > 0 and sel[-1] == n - 1):
            return
        for i in (sel if d < 0 else reversed(sel)):
            self.files[i], self.files[i + d] = self.files[i + d], self.files[i]
        new = [i + d for i in sel]
        self.relist(new)
        self.listbox.see(new[0])
        self.refresh_preview()

    def select_all(self):
        self.listbox.selection_set(0, "end")
        self.refresh_preview()

    def navigate(self, d):
        if not self.files:
            return
        sel = self.listbox.curselection()
        i = ((sel[0] if sel else 0) + d) % len(self.files)
        self.listbox.selection_clear(0, "end")
        self.listbox.selection_set(i)
        self.listbox.see(i)
        self.refresh_preview()

    def remove_selected(self):
        for i in reversed(self.listbox.curselection()):
            self.listbox.delete(i)
            self.sizes.pop(self.files[i], None)
            self.rotations.pop(self.files[i], None)
            del self.files[i]
        self.relist(())
        self.status.config(text=f"{len(self.files)}개 파일 대기 중")
        self.refresh_preview()

    def clear(self):
        self.listbox.delete(0, "end")
        self.files.clear()
        self.sizes.clear()
        self.rotations.clear()
        self.preview_panel.reset()
        self.progress["value"] = 0
        self.status.config(text="대기 중")

    # --- 변환 ---
    def run(self):
        if not self.files:
            messagebox.showinfo("알림", "변환할 이미지를 먼저 첨부하세요.")
            return
        self.convert_btn.config(state="disabled")
        self.progress.config(maximum=len(self.files), value=0)
        results, errors = [], []
        for i, path in enumerate(self.files, 1):
            self.status.config(text=f"변환 중 ({i}/{len(self.files)}): {os.path.basename(path)}")
            self.update_idletasks()
            try:
                results.append((os.path.splitext(os.path.basename(path))[0], convert_image(path, self.enlarge.get(), self.sizes.get(path), self.rotations.get(path, 0))))
            except Exception as e:  # noqa: BLE001
                errors.append(f"{os.path.basename(path)}: {e}")
            self.progress["value"] = i
            self.update_idletasks()

        saved = 0
        if results:
            self.status.config(text="변환 완료. 저장 위치를 선택하세요.")
            folder = filedialog.askdirectory(
                title="변환된 파일을 저장할 폴더 선택",
                initialdir=os.path.dirname(self.files[0]),
                mustexist=False,
            )
            if folder:
                os.makedirs(folder, exist_ok=True)
                for stem, im in results:
                    try:
                        save_tiff(im, unique_path(folder, stem))
                        saved += 1
                    except Exception as e:  # noqa: BLE001
                        errors.append(f"{stem}: 저장 실패 - {e}")
                self.status.config(text=f"{saved}개 저장 완료: {folder}")
            else:
                self.status.config(text="저장이 취소되었습니다.")
        self.convert_btn.config(state="normal")

        msg = f"{saved}개 파일을 저장했습니다."
        if errors:
            msg += "\n\n오류:\n" + "\n".join(errors)
            messagebox.showwarning("완료 (일부 오류)", msg)
        elif saved:
            messagebox.showinfo("완료", msg)
        if saved:
            self.clear()
            self.status.config(text=f"{saved}개 저장 완료. 새 이미지를 첨부하세요.")


if __name__ == "__main__":
    App().mainloop()
