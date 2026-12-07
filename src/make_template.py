"""Fabrique le modèle Excel fourni avec BadGenerator."""
from pathlib import Path
from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.worksheet.datavalidation import DataValidation

OUT = Path(__file__).resolve().parent.parent / "Modele_BadGenerator.xlsx"
MAT, MAT_LIGHT, GREY = "1D5B4C", "E4EEEA", "6B7772"
LAST_ROW = 1000

COLS = [  # en-tête, largeur, obligatoire
    ("Nom", 20, True), ("Prénom", 18, True), ("Rôle", 18, True), ("Commission", 22, False),
    ("Photo", 26, False), ("Téléphone", 18, False), ("Horaires de passage", 22, False), ("Scène", 20, False),
]
ROWS = [
    ("Martin", "Camille", "Coordinateur", "Direction", "camille_martin.jpg", "06 00 00 00 01", "", ""),
    ("Bernard", "Lucas", "Responsable", "Technique", "lucas_bernard.jpg", "06 00 00 00 02", "", ""),
    ("Petit", "Inès", "Membre", "Accueil", "", "", "", ""),
    ("Durand", "Noé", "Prestataire", "Son et lumière", "", "", "", ""),
    ("Moreau", "Jade", "Artiste", "Programmation", "", "", "21h30 - 22h45", "Grande scène"),
]
ROLES = ["Coordinateur", "Responsable", "Membre", "Prestataire", "Artiste"]

wb = Workbook()
ws = wb.active
ws.title = "Participants"
thin = Side(style="thin", color="C9D3CF")
for i, (title, width, req) in enumerate(COLS, 1):
    c = ws.cell(1, i, title + (" *" if req else ""))
    c.font = Font(name="Segoe UI", bold=True, color="FFFFFF", size=11)
    c.fill = PatternFill("solid", fgColor=MAT)
    c.alignment = Alignment(vertical="center")
    ws.column_dimensions[c.column_letter].width = width
ws.row_dimensions[1].height = 26
for r, row in enumerate(ROWS, 2):
    for i, v in enumerate(row, 1):
        ws.cell(r, i, v or None)
for r in range(2, 202):
    for i in range(1, len(COLS) + 1):
        c = ws.cell(r, i)
        c.font = Font(name="Segoe UI", size=10)
        c.border = Border(bottom=thin)
        c.alignment = Alignment(vertical="center")
for r in range(2, LAST_ROW + 1):          # texte : conserve le 0 initial et les horaires tels que saisis
    for col in "FG":
        ws[f"{col}{r}"].number_format = "@"
ws.freeze_panes = "A2"
ws.auto_filter.ref = f"A1:H{LAST_ROW}"
dv = DataValidation(type="list", formula1='"' + ",".join(ROLES) + '"', allow_blank=True, showErrorMessage=False)
dv.promptTitle, dv.prompt, dv.showInputMessage = "Rôle", "Choisissez dans la liste ou tapez un autre rôle.", True
ws.add_data_validation(dv)
dv.add(f"C2:C{LAST_ROW}")

info = wb.create_sheet("Mode d'emploi")
info.sheet_view.showGridLines = False
info.column_dimensions["A"].width = 24
info.column_dimensions["B"].width = 96
info["A1"] = "Remplir le modèle BadGenerator"
info["A1"].font = Font(name="Segoe UI", bold=True, size=15, color=MAT)
info["A2"] = "Une ligne par personne dans la feuille « Participants ». Remplacez les 5 lignes d'exemple par les vôtres."
info["A2"].font = Font(name="Segoe UI", size=10, color=GREY)
LINES = [
    ("Nom *", "Nom de famille."),
    ("Prénom *", "Prénom. Pour un artiste, vous pouvez mettre le nom de scène ici et laisser le nom vide."),
    ("Rôle *", "Coordinateur, Responsable, Membre, Prestataire, Artiste, ou tout autre rôle. Un design est demandé par rôle différent."),
    ("Commission", "Pôle ou équipe. Facultatif."),
    ("Photo", "Au choix : 1) insérez l'image dans la cellule (Insertion > Image) ; 2) écrivez le nom du fichier (ex. camille_martin.jpg) "
              "et importez le dossier de photos dans l'application ; 3) laissez vide : un fichier nommé « Prénom Nom » est reconnu tout seul."),
    ("Téléphone", "Facultatif. Utilisé si la personne est choisie comme contact au dos des badges."),
    ("Horaires de passage", "Facultatif, pour les artistes. Ex. : 21h30 - 22h45."),
    ("Scène", "Facultatif, pour les artistes."),
]
for r, (a, b) in enumerate(LINES, 4):
    info.cell(r, 1, a).font = Font(name="Segoe UI", bold=True, size=10)
    info.cell(r, 2, b).font = Font(name="Segoe UI", size=10)
    for i in (1, 2):
        info.cell(r, i).alignment = Alignment(vertical="top", wrap_text=True)
        info.cell(r, i).border = Border(bottom=thin)
    info.cell(r, 1).fill = PatternFill("solid", fgColor=MAT_LIGHT)
    info.row_dimensions[r].height = 34 if len(b) > 110 else 20
wb.save(OUT)
print("OK", OUT.name)
