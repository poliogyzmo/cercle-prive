# Le Cercle Privé

Application de jeu de plateau à deux joueurs, en HTML, CSS et JavaScript, prévue pour GitHub Pages et Supabase.

## Fichiers
- `index.html` : écrans de configuration et de jeu
- `style.css` : présentation graphique
- `app.js` : déroulement de la partie
- `supabase.js` : configuration de la connexion Supabase

## Connexion Supabase
Ouvre `supabase.js` et remplace `COLLE_ICI_TA_CLE_ANON_PUBLIQUE` par la clé `anon` publique de ton projet Supabase.

Le projet utilise la table `public.gages`. Le code suppose notamment les colonnes existantes `texte`, `genre`, `niveau`, `lieu`, `id`, ainsi que les colonnes booléennes des catégories. Il lit aussi la colonne `parametre` (`aucun`, `duree`, `nombre`) si elle existe.

Si la colonne `parametre` n'est pas encore présente, ajoute-la dans Supabase avec :

```sql
ALTER TABLE public.gages
ADD COLUMN parametre TEXT NOT NULL DEFAULT 'aucun'
CHECK (parametre IN ('aucun', 'duree', 'nombre'));
```

**Important :** vérifie que les règles RLS de ta table autorisent la lecture des gages pour les utilisateurs de l'application.

## Tester
Lance le dossier avec l'extension Live Server de VS Code ou un serveur local équivalent. Ouvrir directement `index.html` en `file://` peut empêcher le chargement des modules.

## Publier sur GitHub Pages
1. Crée un dépôt GitHub.
2. Envoie tous les fichiers et dossiers de ce projet à la racine du dépôt.
3. Dans `Settings` → `Pages`, choisis `Deploy from a branch`.
4. Sélectionne `main` et `/ (root)`, puis enregistre.
5. Attends la publication et ouvre l'URL fournie par GitHub Pages.

## À vérifier / adapter
Les colonnes de catégories de ta table sont supposées porter les noms des catégories listées dans le jeu. Le code détecte une catégorie si sa colonne vaut `true`, ou si `type_special` / `categorie` correspond à son identifiant. Adapte `fetchGage()` dans `app.js` si ton schéma réel utilise une autre convention.
