LE CERCLE PRIVE - CORRECTIONS OPTION A

Fichiers a remplacer dans le depot GitHub Pages :
- app.js
- style.css

IMPORTANT : ne remplace pas supabase.js. Conserve le fichier deja present dans ton depot, car il contient ta cle publique anon et l'URL de ton projet Supabase.

Corrections incluses :
- Plateau de 20 cases : 18 Gage et 2 Chance uniquement.
- Chaque case Gage affiche une seule categorie.
- Deux cases sont reservees a la categorie preferee de chaque joueur ; les 14 autres sont reparties aleatoirement entre ces deux preferences.
- Si aucun gage compatible et non utilise n'existe dans la categorie de la case pour le joueur actif et la phase courante, une categorie disponible de remplacement est affectee a la case.
- Le texte du gage commence par le prenom de l'autre joueur.
- GIF agrandi dans une fenetre de 90 % de la largeur et de la hauteur de l'ecran.
- Toutes les cases du plateau sont circulaires.
- Pions redessines en silhouettes Art deco et conserves dans le DOM pendant les deplacements pour permettre l'animation pas a pas.

Verification effectuee : syntaxe JavaScript controlee avec node --check.
