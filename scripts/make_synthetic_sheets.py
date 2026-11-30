"""Render synthetic handwritten-style answer sheets for fictional students (testing + demo).

Input:  demo/synthetic-sheets/answers.json (answers written by the developer, with intended marks)
Output: demo/synthetic-sheets/
          full/<id>/page_N.jpg                 2x resolution, for the app UI / video
          Student_Images_1024/<id>/page_N.jpg  model input: <=1024 px, page 1 header strip masked
          Student_Images_1024/manifest.json
          Teacher_manual_marks_Anonymized.csv  ground-truth marks (same format as the evaluation dataset)
          truth.json                           exact text per student, for transcription accuracy

Usage: pip install pymupdf && python scripts/make_synthetic_sheets.py
"""
import json
import os
import random
import sys

import pymupdf

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "demo", "synthetic-sheets")
FONTS = os.environ.get("FONT_DIR", r"C:\Windows\Fonts")
W, H = 724, 1024          # page size in points == model-input pixels at 72 dpi
LINE = 31                 # ruled line spacing
TOP = 128                 # first writing line (below the header box)
LEFT = 66                 # margin line
RIGHT = W - 34
HEADER_MASK = 0.10        # same strip the evaluation pipeline masks on page 1

spec = json.load(open(os.path.join(OUT, "answers.json"), encoding="utf-8"))


class Sheet:
    def __init__(self, student, rng):
        self.s = student
        self.rng = rng
        self.doc = pymupdf.open()
        self.fontfile = os.path.join(FONTS, student["font"])
        self.font = pymupdf.Font(fontfile=self.fontfile)
        self.size = 15.5
        self.ink = rng.choice([(0.07, 0.14, 0.55), (0.05, 0.10, 0.45), (0.10, 0.18, 0.62)])
        self.page = None
        self.y = 0
        self.pages_text = []
        self.new_page()

    def new_page(self):
        self.page = self.doc.new_page(width=W, height=H)
        self.page.insert_font(fontname="hand", fontfile=self.fontfile)
        p = self.page
        p.draw_rect(p.rect, color=None, fill=(0.995, 0.993, 0.985))
        for y in range(TOP, H - 40, LINE):
            p.draw_line((24, y), (W - 18, y), color=(0.74, 0.82, 0.93), width=0.6)
        p.draw_line((LEFT - 10, 18), (LEFT - 10, H - 18), color=(0.85, 0.35, 0.35), width=0.8)
        n = len(self.doc)
        self.write_at(W / 2 - 24, H - 22, f"Page {n}", size=12)
        if n == 1:
            p.draw_rect(pymupdf.Rect(24, 16, W - 18, TOP - 26), color=(0.4, 0.4, 0.4), width=0.7)
            self.write_at(36, 48, f"Name: {self.s['name']}", size=16)
            self.write_at(36, 82, f"Roll No: {self.s['roll']}      Data Science: Unit Test 1", size=16)
        self.y = TOP - 7
        self.pages_text.append([])

    def write_at(self, x, y, text, size=None):
        size = size or self.size
        for word in text.split(" "):
            if not word:
                x += self.font.text_length(" ", size)
                continue
            s = size * self.rng.uniform(0.96, 1.04)
            dy = self.rng.uniform(-1.3, 1.3)
            self.page.insert_text((x, y + dy), word, fontsize=s, fontname="hand", color=self.ink)
            x += self.font.text_length(word + " ", s) * self.rng.uniform(0.98, 1.06)
        return x

    def line(self, text, indent=0.0):
        if self.y + LINE > H - 48:
            self.new_page()
        self.y += LINE
        self.write_at(LEFT + indent + self.rng.uniform(-2, 3), self.y, text)
        self.pages_text[-1].append(text)

    def para(self, label, text):
        """Write 'label text' wrapped to the page, continuation lines indented."""
        words = text.split()
        first = True
        cur = label
        indent = self.font.text_length(label + " ", self.size)
        for w in words:
            trial = (cur + " " + w).strip()
            limit = RIGHT - LEFT - (0 if first else indent)
            if self.font.text_length(trial, self.size * 1.04) > limit:
                self.line(cur, 0 if first else indent)
                first = False
                cur = w
            else:
                cur = trial
        self.line(cur, 0 if first else indent)


def build(student, seed):
    rng = random.Random(seed)
    sh = Sheet(student, rng)
    lab = lambda n: student["label"].format(n=n)
    mcq = student["mcq"]
    if student["mcqColumns"] == 2:
        for i in range(1, 11):
            a, b = f"{lab(i)} {mcq[str(i)]}", f"{lab(i + 10)} {mcq[str(i + 10)]}"
            if sh.y + LINE > H - 48:
                sh.new_page()
            sh.y += LINE
            sh.write_at(LEFT + rng.uniform(-2, 3), sh.y, a)
            sh.write_at(LEFT + 200 + rng.uniform(-2, 3), sh.y, b)
            sh.pages_text[-1].append(f"{a} {b}")
    else:
        for i in range(1, 21):
            sh.line(f"{lab(i)} {mcq[str(i)]}")
    for q, text, _ in student["answers"]:
        if text is None:
            continue
        sh.y += 6  # a little space between answers
        sh.para(lab(q), text)
    return sh


def main():
    os.makedirs(OUT, exist_ok=True)
    manifest, truth, rows = {}, {}, []
    for k, s in enumerate(spec["students"]):
        sh = build(s, seed=1000 + k)
        sid = s["id"]
        for d in ("full", "Student_Images_1024"):
            os.makedirs(os.path.join(OUT, d, sid), exist_ok=True)
        pages = []
        for i, page in enumerate(sh.doc):
            name = f"page_{i + 1}.jpg"
            page.get_pixmap(dpi=144).save(os.path.join(OUT, "full", sid, name), jpg_quality=90)
            if i == 0:  # mask the name/roll strip exactly as the app does before any model call
                page.draw_rect(pymupdf.Rect(0, 0, W, H * HEADER_MASK), color=None, fill=(0, 0, 0))
            page.get_pixmap(dpi=72).save(os.path.join(OUT, "Student_Images_1024", sid, name), jpg_quality=88)
            pages.append({"file": f"{sid}/{name}", "w": W, "h": H, "ink": 1.0})
        manifest[sid] = pages
        truth[sid] = {"pages": ["\n".join(t) for t in sh.pages_text]}
        marks = {q: m for q, _, m in s["answers"]}
        mcq_mark = sum(1 for n in range(1, 21) if s["mcq"][str(n)] == spec_key[str(n)])
        short = sum(m for m in marks.values() if m is not None)
        row = [sid, "Fictional", str(mcq_mark), str(float(short)), str(float(mcq_mark + short))]
        row += [s["mcq"][str(n)] for n in range(1, 21)]
        row += ["NC" if marks[str(n)] is None else str(marks[str(n)]) for n in range(21, 36)]
        rows.append(",".join(row))
        print(sid, s["name"], f"{len(pages)} pages, MCQ {mcq_mark}/20, short {short}/30")
    json.dump(manifest, open(os.path.join(OUT, "Student_Images_1024", "manifest.json"), "w"), indent=1)
    json.dump(truth, open(os.path.join(OUT, "truth.json"), "w"), indent=1)
    head = "Student_ID,Student_Name,MCQ mark,2 marks,total," + ",".join(str(n) for n in range(1, 36))
    open(os.path.join(OUT, "Teacher_manual_marks_Anonymized.csv"), "w").write(head + "\n" + "\n".join(rows) + "\n")


# Official MCQ key of the exam these sheets answer.
spec_key = {"1": "B", "2": "C", "3": "A", "4": "C", "5": "B", "6": "A", "7": "A", "8": "C", "9": "A", "10": "B",
            "11": "B", "12": "C", "13": "B", "14": "C", "15": "B", "16": "C", "17": "B", "18": "C", "19": "B", "20": "B"}

if __name__ == "__main__":
    sys.exit(main())
