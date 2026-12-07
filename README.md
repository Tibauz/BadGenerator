# BadGenerator

## Démarrer

Double-cliquez sur `BadGenerator.html`. L'application s'ouvre dans Edge, Chrome ou Firefox.

- Rien à installer
- Pas besoin d'internet
- Aucune donnée envoyée

## Partager

Envoyez le seul fichier `BadGenerator.html` (e-mail, clé USB, dossier partagé). Le modèle Excel est déjà dedans.

Pour transmettre aussi un travail en cours, ajoutez le fichier `.badge` créé par le bouton **Enregistrer**.

## Les 6 étapes

| # | Étape | Ce qu'on y fait |
|---|-------|-----------------|
| 1 | **Participants** | Téléchargez le modèle Excel, remplissez-le, importez-le. Photos : insérées dans l'Excel, ou dans un dossier (nom de fichier indiqué dans l'Excel, ou « Prénom Nom »). |
| 2 | **Format** | Taille du badge, ou nombre de badges par feuille. |
| 3 | **Designs** | Une image par rôle. Un design peut servir à plusieurs rôles. Le verso reprend le recto par défaut. |
| 4 | **Verso et infos** | 1 à 10 contacts, date, scène et horaires des artistes (au recto ou au verso). |
| 5 | **Mise en page** | Glissez les éléments. Polices, couleurs, forme et cadre de la photo. Double-clic sur la photo : recadrer. |
| 6 | **Impression** | Aperçu des planches et création du PDF. |

## Mise en page, en détail

- **Verso** : « Centrer le verso automatiquement » est actif par défaut sur un nouveau projet. Déplacer un élément à la main l'arrête, **Recentrer** le remet.
- **Contacts** : cliquez sur la liste, choisissez une des 8 présentations, puis réglez l'espacement, les colonnes et les cadres.
- **Logo** : **Ajouter un logo** sous Recto ou Verso, puis **Mettre sur tous les designs** si besoin.
- **Scène, horaires, logo** : glissez-les d'une face à l'autre, ou utilisez le réglage **Face du badge**.
- **Cadre image** : cliquez sur la photo, puis **Image de cadre**. L'image passe derrière la photo.

## Imprimer

- **Échelle** : « Taille réelle » ou 100 %, jamais « Ajuster à la page ».
- **Recto verso** : « Retourner sur les bords longs » (réglage par défaut).
- Sur une feuille en paysage, le verso est tête en bas dans le PDF. C'est voulu : il se redresse quand la feuille bascule.
- Si l'imprimante décale le verso, imprimez la **Feuille de test**, puis reportez l'écart mesuré à l'étape 6.

## Enregistrer

Le travail est gardé automatiquement dans le navigateur de cet ordinateur.

- Pour le conserver à coup sûr ou l'ouvrir ailleurs : **Enregistrer** (fichier `.badge`).
- Les anciens projets `.badgen` s'ouvrent toujours.
- **Enregistrer sous…** choisit un autre nom ou un autre dossier.

Le nom du fichier s'affiche en haut. Cliquez dessus pour voir l'emplacement et indiquer le dossier.

> Un navigateur ne donne pas le chemin complet (`C:\...`). Il se lit dans la fenêtre Windows de **Enregistrer sous…** (Edge, Chrome).

Si vous fermez la page avec des modifications non enregistrées, le navigateur demande confirmation.

## Modifier l'application (facultatif)

Le code est dans `src/`. Après modification, reconstruisez le fichier unique :

```powershell
python src/build.py
```
