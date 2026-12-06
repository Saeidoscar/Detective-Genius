#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Generate Patent Technical Drawings for Iranian Intellectual Property Office
Conforming strictly to 'راهنماي_تهيه_فايل_نقشه.pdf':
- Pure Black & White / Grayscale line drawings
- No solid color fills, no real photos
- Numbered reference elements (100, 101, 102...)
- Vector/High-resolution clean line art
"""

import os
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import matplotlib.patches as patches

os.makedirs('patent_drawings', exist_ok=True)

# Set global styles: Black lines, white backgrounds, clean typography
plt.rcParams['font.sans-serif'] = 'DejaVu Sans'
plt.rcParams['axes.edgecolor'] = 'black'
plt.rcParams['axes.linewidth'] = 1.2

# --- FIGURE 1: SYSTEM ARCHITECTURE BLOCK DIAGRAM ---
def draw_figure_1():
    fig, ax = plt.subplots(figsize=(10, 8), dpi=300)
    ax.set_xlim(0, 100)
    ax.set_ylim(0, 100)
    ax.axis('off')

    # Title / Label
    ax.text(50, 96, "FIG. 1 (شکل ۱)", fontsize=14, fontweight='bold', ha='center', va='center')
    ax.text(50, 92, "System Architecture Block Diagram (نمودار بلوکی معماری سامانه)", fontsize=10, ha='center', va='center')

    # Main System Boundary (100)
    rect_sys = patches.Rectangle((4, 4), 92, 84, fill=False, edgecolor='black', linewidth=1.8, linestyle='--')
    ax.add_patch(rect_sys)
    ax.text(8, 85, "100: Distributed Deduction System (سامانه توزیع شده)", fontsize=9, fontweight='bold')

    # Client Terminals (101)
    rect_c1 = patches.Rectangle((8, 52), 26, 26, fill=False, edgecolor='black', linewidth=1.4)
    ax.add_patch(rect_c1)
    ax.text(21, 74, "101a: Client Terminal 1\n(پایانه کاربر ۱)", fontsize=8, ha='center', va='center')
    ax.text(21, 64, "102: Local UI Engine\n(رابط کاربری و تخته معما)", fontsize=7, ha='center', va='center')
    ax.text(21, 56, "103: Local Storage / State\n(پایگاه داده محلی)", fontsize=7, ha='center', va='center')

    rect_c2 = patches.Rectangle((8, 12), 26, 26, fill=False, edgecolor='black', linewidth=1.4)
    ax.add_patch(rect_c2)
    ax.text(21, 34, "101n: Client Terminal N\n(پایانه کاربر N)", fontsize=8, ha='center', va='center')
    ax.text(21, 24, "102: Local UI Engine\n(رابط کاربری و تخته معما)", fontsize=7, ha='center', va='center')
    ax.text(21, 16, "103: Local Storage / State\n(پایگاه داده محلی)", fontsize=7, ha='center', va='center')

    ax.text(21, 44, ". . .", fontsize=14, fontweight='bold', ha='center', va='center')

    # Local Network Layer (104)
    rect_net = patches.Rectangle((42, 22), 16, 50, fill=False, edgecolor='black', linewidth=1.4, linestyle=':')
    ax.add_patch(rect_net)
    ax.text(50, 48, "104:\nLocal Offline\nNetwork Bus\n(mDNS / TCP Socket)\n(شبکه محلی آفلاین)", fontsize=8, ha='center', va='center')

    # Host Server Engine (105)
    rect_host = patches.Rectangle((66, 6), 28, 76, fill=False, edgecolor='black', linewidth=1.6)
    ax.add_patch(rect_host)
    ax.text(80, 78, "105: Host Authority Node\n(گره سرور میزبان)", fontsize=9, fontweight='bold', ha='center', va='center')

    # Sub-modules inside Host
    rect_sub1 = patches.Rectangle((68, 64), 24, 9, fill=False, edgecolor='black', linewidth=1.0)
    ax.add_patch(rect_sub1)
    ax.text(80, 68.5, "106: Invariant & Package\nSolver (موتور افراز و توزیع)", fontsize=6.8, ha='center', va='center')

    rect_sub2 = patches.Rectangle((68, 51), 24, 9, fill=False, edgecolor='black', linewidth=1.0)
    ax.add_patch(rect_sub2)
    ax.text(80, 55.5, "107: Asymmetric Joker &\nImmunity Engine (موتور جوکر)", fontsize=6.8, ha='center', va='center')

    rect_sub3 = patches.Rectangle((68, 38), 24, 9, fill=False, edgecolor='black', linewidth=1.0)
    ax.add_patch(rect_sub3)
    ax.text(80, 42.5, "108: Mystery Evaluation\nEngine (موتور ارزیابی حدس)", fontsize=6.8, ha='center', va='center')

    rect_sub4 = patches.Rectangle((68, 25), 24, 9, fill=False, edgecolor='black', linewidth=1.0)
    ax.add_patch(rect_sub4)
    ax.text(80, 29.5, "109: Will & Strikeout\nEngine (موتور وصیت و حذف)", fontsize=6.8, ha='center', va='center')

    rect_sub5 = patches.Rectangle((68, 12), 24, 9, fill=False, edgecolor='black', linewidth=1.0)
    ax.add_patch(rect_sub5)
    ax.text(80, 16.5, "110: 3-Round Qualification &\nSecret Joker Engine (موتور ۳ دور)", fontsize=6.5, ha='center', va='center')

    # Communication Arrows
    ax.annotate('', xy=(42, 65), xytext=(34, 65), arrowprops=dict(arrowstyle="<->", color="black", lw=1.2))
    ax.annotate('', xy=(42, 25), xytext=(34, 25), arrowprops=dict(arrowstyle="<->", color="black", lw=1.2))
    ax.annotate('', xy=(66, 48), xytext=(58, 48), arrowprops=dict(arrowstyle="<->", color="black", lw=1.2))

    plt.tight_layout()
    plt.savefig('patent_drawings/fig1_system_architecture.png', dpi=300)
    plt.close()

# --- FIGURE 2: METHOD WORKFLOW FLOWCHART ---
def draw_figure_2():
    fig, ax = plt.subplots(figsize=(9, 10), dpi=300)
    ax.set_xlim(0, 100)
    ax.set_ylim(0, 100)
    ax.axis('off')

    ax.text(50, 97, "FIG. 2 (شکل ۲)", fontsize=14, fontweight='bold', ha='center', va='center')
    ax.text(50, 94, "Overall Method Operational Flowchart (فلوچارت کلی روش اجرای اختراع)", fontsize=10, ha='center', va='center')

    steps = [
        ("201: Start & Discovery of Host Node via mDNS (آغاز و کشف گره میزبان)", 86),
        ("202: Join Lobby & Player Registration (تشکیل لابی و ثبت کارآگاهان)", 76),
        ("203: Secret Joker Role & Permanent Immunity Setup (تخصیص جوکر و مصونیت)", 66),
        ("204: Question Creation & Handwritten Inquiries (طرح سوالات دست‌نویس)", 56),
        ("205: Package Assembly & Derangement Distribution (افراز و توزیع بسته‌ها)", 46),
        ("206: Three Rounds Cumulative Engine & Comms Wire (موتور ۳ دور و بازجویی)", 36),
        ("207: Elimination, Public Package Reveal & Will Protocol (حذف، افشای بسته و وصیت)", 26),
        ("208: Victory Evaluation: Detective 4 Solved / Joker Target Reached (پایان پرونده)", 16),
        ("209: Strictly Conditional Archive to Gallery (بایگانی مشروط در گالری)", 6)
    ]

    for text, y in steps:
        rect = patches.FancyBboxPatch((12, y - 3.5), 76, 7, boxstyle="round,pad=0.5", fill=False, edgecolor='black', linewidth=1.2)
        ax.add_patch(rect)
        ax.text(50, y, text, fontsize=7.8, ha='center', va='center', fontweight='bold')

    for i in range(len(steps) - 1):
        y_from = steps[i][1] - 4
        y_to = steps[i+1][1] + 4
        ax.annotate('', xy=(50, y_to), xytext=(50, y_from),
                    arrowprops=dict(arrowstyle="->", color="black", lw=1.2))

    plt.tight_layout()
    plt.savefig('patent_drawings/fig2_method_flowchart.png', dpi=300)
    plt.close()

# --- FIGURE 3: INFORMATION PARTITION MODEL ---
def draw_figure_3():
    fig, ax = plt.subplots(figsize=(10, 8), dpi=300)
    ax.set_xlim(0, 100)
    ax.set_ylim(0, 100)
    ax.axis('off')

    ax.text(50, 96, "FIG. 3 (شکل ۳)", fontsize=14, fontweight='bold', ha='center', va='center')
    ax.text(50, 92, "Single-Package Partition & 13 Invariants Model (مدل افراز و توزیع اطلاعات)", fontsize=10, ha='center', va='center')

    # Author Circle (301)
    circle_author = patches.Circle((20, 65), 11, fill=False, edgecolor='black', linewidth=1.4)
    ax.add_patch(circle_author)
    ax.text(20, 68, "301: Author\n(کارآگاه A)", fontsize=8, ha='center', va='center', fontweight='bold')
    ax.text(20, 59, "Writes 3 Qs", fontsize=7, ha='center', va='center')

    # Answerer Circle (302)
    circle_ans = patches.Circle((80, 65), 11, fill=False, edgecolor='black', linewidth=1.4)
    ax.add_patch(circle_ans)
    ax.text(80, 68, "302: Answerer\n(کارآگاه B)", fontsize=8, ha='center', va='center', fontweight='bold')
    ax.text(80, 59, "Answers 3 Qs", fontsize=7, ha='center', va='center')

    # Derangement arrow
    ax.annotate('Derangement (A != B)\n(عدم انتساب به خود)', xy=(68, 65), xytext=(32, 65),
                arrowprops=dict(arrowstyle="->", color="black", lw=1.2, linestyle='--'),
                fontsize=7.5, ha='center', va='bottom')

    # Sealed Package Box (303)
    rect_pkg = patches.Rectangle((34, 30), 32, 16, fill=False, edgecolor='black', linewidth=1.6)
    ax.add_patch(rect_pkg)
    ax.text(50, 41, "303: Sealed Evidence Package\n(بسته مدارک مهروموم‌شده)", fontsize=8, ha='center', va='center', fontweight='bold')
    ax.text(50, 34, "Contains (A's Qs + B's As)", fontsize=7.5, ha='center', va='center')

    # Arrows to Package
    ax.annotate('', xy=(42, 47), xytext=(26, 56), arrowprops=dict(arrowstyle="->", color="black", lw=1.2))
    ax.annotate('', xy=(58, 47), xytext=(74, 56), arrowprops=dict(arrowstyle="->", color="black", lw=1.2))

    # Receiver Circle (304)
    circle_rec = patches.Circle((50, 10), 9, fill=False, edgecolor='black', linewidth=1.4)
    ax.add_patch(circle_rec)
    ax.text(50, 11, "304: Holder (کارآگاه C)", fontsize=8, ha='center', va='center', fontweight='bold')
    ax.text(50, 5.5, "(C != A and C != B)", fontsize=7, ha='center', va='center')

    # Arrow to Receiver
    ax.annotate('Package Assignment\n(انتساب تک‌بسته‌ای C != A, B)', xy=(50, 20), xytext=(50, 30),
                arrowprops=dict(arrowstyle="->", color="black", lw=1.2), fontsize=7.5, ha='center', va='bottom')

    # 13 Invariants Box
    rect_inv = patches.Rectangle((4, 76), 92, 12, fill=False, edgecolor='black', linewidth=1.0, linestyle=':')
    ax.add_patch(rect_inv)
    ax.text(50, 83, "13 Structural Invariants: Exactly 1 package held per detective | Derangement of authors & answerers", fontsize=7.2, ha='center', va='center')
    ax.text(50, 78, "Deterministic single-choice answer for all 4 mysteries: Q1(my answerer), Q2(my author), Q3(pkg author), Q4(pkg answerer)", fontsize=6.8, ha='center', va='center')

    plt.tight_layout()
    plt.savefig('patent_drawings/fig3_information_partition.png', dpi=300)
    plt.close()

# --- FIGURE 4: ASYMMETRIC JOKER STATE MACHINE ---
def draw_figure_4():
    fig, ax = plt.subplots(figsize=(9, 8), dpi=300)
    ax.set_xlim(0, 100)
    ax.set_ylim(0, 100)
    ax.axis('off')

    ax.text(50, 96, "FIG. 4 (شکل ۴)", fontsize=14, fontweight='bold', ha='center', va='center')
    ax.text(50, 92, "Asymmetric Joker State Machine & Permanent Immunity (ماشین وضعیت جوکر و مصونیت دائمی)", fontsize=9.5, ha='center', va='center')

    # Math formula box (401)
    rect_f = patches.Rectangle((14, 73), 72, 14, fill=False, edgecolor='black', linewidth=1.4)
    ax.add_patch(rect_f)
    ax.text(50, 82, "401: Dynamic Elimination Target Formula: T = ceil(2 * N / 3)", fontsize=8.5, fontweight='bold', ha='center', va='center')
    ax.text(50, 77, "Permanent Immunity: Immune to 3-Mistake Strikeout & Round Timeouts | Holds Complete Solution Dossier", fontsize=7, ha='center', va='center')

    # State Active (402)
    circle_active = patches.Circle((50, 50), 12, fill=False, edgecolor='black', linewidth=1.5)
    ax.add_patch(circle_active)
    ax.text(50, 52, "402: ACTIVE", fontsize=9, fontweight='bold', ha='center', va='center')
    ax.text(50, 46, "(فعال و دارای مصونیت)", fontsize=7, ha='center', va='center')

    # State WON (403)
    circle_won = patches.Circle((22, 18), 12, fill=False, edgecolor='black', linewidth=1.8)
    ax.add_patch(circle_won)
    circle_won_in = patches.Circle((22, 18), 10.5, fill=False, edgecolor='black', linewidth=1.0)
    ax.add_patch(circle_won_in)
    ax.text(22, 20, "403: JOKER WON", fontsize=8, fontweight='bold', ha='center', va='center')
    ax.text(22, 14, "(پیروزی جوکر)", fontsize=7, ha='center', va='center')

    # State LOST (404)
    circle_lost = patches.Circle((78, 18), 12, fill=False, edgecolor='black', linewidth=1.8)
    ax.add_patch(circle_lost)
    circle_lost_in = patches.Circle((78, 18), 10.5, fill=False, edgecolor='black', linewidth=1.0)
    ax.add_patch(circle_lost_in)
    ax.text(78, 20, "404: JOKER LOST", fontsize=8, fontweight='bold', ha='center', va='center')
    ax.text(78, 14, "(شکست جوکر)", fontsize=7, ha='center', va='center')

    # Transitions
    ax.annotate('Eliminations >= T OR\nFalse Accusations >= ceil((N+1)/2)\n(تکمیل سقف حذفیات یا مجازات جمعی)', xy=(28, 28), xytext=(40, 44),
                arrowprops=dict(arrowstyle="->", color="black", lw=1.2), fontsize=6.8, ha='center')

    ax.annotate('Any Detective Solves 4 Mysteries\n(کشف کامل ۴ معما توسط کارآگاه)', xy=(72, 28), xytext=(60, 44),
                arrowprops=dict(arrowstyle="->", color="black", lw=1.2), fontsize=6.8, ha='center')

    plt.tight_layout()
    plt.savefig('patent_drawings/fig4_joker_state_machine.png', dpi=300)
    plt.close()

# --- FIGURE 5: STRIKEOUT, PUBLIC PACKAGE REVEAL & WILL PROTOCOL ---
def draw_figure_5():
    fig, ax = plt.subplots(figsize=(9, 9), dpi=300)
    ax.set_xlim(0, 100)
    ax.set_ylim(0, 100)
    ax.axis('off')

    ax.text(50, 96, "FIG. 5 (شکل ۵)", fontsize=14, fontweight='bold', ha='center', va='center')
    ax.text(50, 92, "Elimination, Public Package Reveal & Will Protocol (حذف، افشای بسته و وصیت‌نامه)", fontsize=9.5, ha='center', va='center')

    # 501: Detective makes Guess
    p1 = patches.Rectangle((25, 78), 50, 9, fill=False, edgecolor='black', linewidth=1.2)
    ax.add_patch(p1)
    ax.text(50, 82.5, "501: Detective Submits Guess on Mystery Board\n(ارسال فرضیه کارآگاهی توسط بازیکن)", fontsize=7.5, ha='center', va='center')

    # 502: Mystery Validator Decision
    diamond = patches.Polygon([[50, 72], [70, 62], [50, 52], [30, 62]], fill=False, edgecolor='black', linewidth=1.2)
    ax.add_patch(diamond)
    ax.text(50, 62, "502: Correct?\n(صحیح است؟)", fontsize=8, fontweight='bold', ha='center', va='center')

    # If correct
    ax.annotate('YES (بله)', xy=(70, 62), xytext=(85, 62), arrowprops=dict(arrowstyle="->", color="black", lw=1.2), fontsize=7.5)
    p_win = patches.Rectangle((75, 42), 22, 14, fill=False, edgecolor='black', linewidth=1.2)
    ax.add_patch(p_win)
    ax.text(86, 49, "503: Mark Solved\n(ثبت سرنخ حل‌شده)\nIf 4 Solved -> Victory", fontsize=6.8, ha='center', va='center')
    ax.annotate('', xy=(86, 56), xytext=(86, 62), arrowprops=dict(arrowstyle="->", color="black", lw=1.2))

    # If incorrect
    ax.annotate('NO (خیر)', xy=(50, 52), xytext=(50, 44), arrowprops=dict(arrowstyle="->", color="black", lw=1.2), fontsize=7.5, ha='center')
    p_strike = patches.Rectangle((28, 36), 44, 8, fill=False, edgecolor='black', linewidth=1.2)
    ax.add_patch(p_strike)
    ax.text(50, 40, "504: Increment Mistakes (M = M + 1)\n(افزایش شمارنده اشتباهات)", fontsize=7.2, ha='center', va='center')

    # Check M >= Allowance
    ax.annotate('', xy=(50, 28), xytext=(50, 36), arrowprops=dict(arrowstyle="->", color="black", lw=1.2))
    p_elim = patches.Rectangle((12, 17), 76, 11, fill=False, edgecolor='black', linewidth=1.4)
    ax.add_patch(p_elim)
    ax.text(50, 24, "505: If M >= Total Allowance (3 or 4 with Golden Envelope) -> Eliminated", fontsize=7.2, fontweight='bold', ha='center', va='center')
    ax.text(50, 19.5, "AUTOMATIC PUBLIC PACKAGE REVEAL + WillStatus -> PENDING (افشای عمومی بسته مدارک)", fontsize=6.8, ha='center', va='center')

    # Will submission
    ax.annotate('', xy=(50, 10), xytext=(50, 17), arrowprops=dict(arrowstyle="->", color="black", lw=1.2))
    p_will = patches.Rectangle((14, 2), 72, 8, fill=False, edgecolor='black', linewidth=1.2)
    ax.add_patch(p_will)
    ax.text(50, 6, "506: Submit Sealed Testament (Accusation / Revelation / Question) -> Broadcast to Wire", fontsize=7, ha='center', va='center')

    plt.tight_layout()
    plt.savefig('patent_drawings/fig5_strikeout_and_will.png', dpi=300)
    plt.close()

# --- FIGURE 6: THREE-ROUND QUALIFICATION & SECRET JOKER ACCUSATION ENGINE ---
def draw_figure_6():
    fig, ax = plt.subplots(figsize=(9, 8.5), dpi=300)
    ax.set_xlim(0, 100)
    ax.set_ylim(0, 100)
    ax.axis('off')

    ax.text(50, 96, "FIG. 6 (شکل ۶)", fontsize=14, fontweight='bold', ha='center', va='center')
    ax.text(50, 92, "Three-Round Cumulative Qualification & Secret Joker Accusation Engine", fontsize=9.5, ha='center', va='center')
    ax.text(50, 88.5, "(موتور ۳ دور حذفی تجمیعی، شناسایی مخفی جوکر و افشای عمومی مدارک)", fontsize=8.5, ha='center', va='center')

    boxes = [
        ("601: Dynamic Round Countdown Clock: T_round = N * 5 Minutes (شمارش معکوس دور = ۵ دقیقه به ازای هر بازیکن)", 80, 80),
        ("602: Cumulative Qualification: Round 1 (2/4), Round 2 (3/4), Round 3 (4/4) (حد نصاب‌های تجمیعی صعود)", 64, 80),
        ("603: Round Timeout Elimination of Non-Qualifiers + Immediate Public Package Reveal (حذف و افشای بسته)", 48, 80),
        ("604: Secret Joker Accusation: Golden Envelope (+1 Allowance) OR Collective Penalty at ceil((N+1)/2)", 32, 80),
        ("605: Advance to Next Round OR Deterministic Winner Resolution (صعود به دور بعد یا پیروزی قطعی پرونده)", 16, 80)
    ]

    for text, y, w in boxes:
        rect = patches.Rectangle((50 - w/2, y - 4), w, 8, fill=False, edgecolor='black', linewidth=1.2)
        ax.add_patch(rect)
        ax.text(50, y, text, fontsize=7.2, ha='center', va='center', fontweight='bold')

    for i in range(len(boxes) - 1):
        ax.annotate('', xy=(50, boxes[i+1][1] + 4), xytext=(50, boxes[i][1] - 4),
                    arrowprops=dict(arrowstyle="->", color="black", lw=1.2))

    plt.tight_layout()
    plt.savefig('patent_drawings/fig6_timeout_priority.png', dpi=300)
    plt.close()

if __name__ == '__main__':
    draw_figure_1()
    draw_figure_2()
    draw_figure_3()
    draw_figure_4()
    draw_figure_5()
    draw_figure_6()
    print("All 6 figures generated successfully in patent_drawings/")
