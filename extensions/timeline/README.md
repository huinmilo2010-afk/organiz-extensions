# Timeline — Organiz

Timeline ajoute une vue chronologique aux calendriers Organiz avec des barres de projets, des tâches, des marqueurs de date, des filtres persistants et une mini-navigation temporelle.

## État

Le module est préparé pour l’API hôte `org.organiz.timeline.v1`. Son manifeste reste `proposed` : il ne doit pas être publié comme compatible ou installable avant le test du dépôt public et la validation du contrat hôte. Organiz n’évalue pas ce JavaScript depuis GitHub. Les composants de production sont fournis et rendus par l’application hôte.

## Contrat d’intégration proposé

`mountTimeline(container, host)` reçoit uniquement les données déjà autorisées par Organiz :

- `host.apiVersion`: `org.organiz.timeline.v1`.
- `host.data`: projets, tâches, événements et membres autorisés du ou des espaces.
- `host.settings`: préférences de l’utilisateur.
- `host.actions.openProject(id)`, `openTask(id)`, `updateProjectDates(id, dates)` et `saveSettings(settings)`: actions contrôlées par l’hôte et vérifiées côté serveur.

Le module n’accède ni à la base de données ni au réseau. Il n’importe aucune dépendance tierce. La fonction de montage renvoie un démontage qui nettoie son conteneur.

## Fichiers

- `manifest.json`: métadonnées et permissions minimales proposées.
- `src/timeline.js`: adaptateur DOM sans dépendance pour l’hôte.
- `src/timeline.css`: styles locaux.
- `index.html`: page d’information, non utilisée pour exécuter l’extension dans Organiz.

Les champs `startDate` et `isImportant` sont additifs dans Organiz. Les anciens projets gardent `createdAt` et `dueDate`; l’interface utilise la création comme début de repli quand aucune date de début n’a été définie.
