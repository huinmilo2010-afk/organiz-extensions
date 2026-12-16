# Diagrams pour Organiz

Diagrams fournit des statistiques réelles sur l’activité d’un espace de travail et sur ses projets. Il ne reproduit pas l’éditeur de nodes natif d’Organiz. Le module n’a aucune dépendance et n’inclut aucune donnée d’exemple.

## État de l’intégration

Organiz intègre actuellement une version contrôlée de Diagrams dans son application : installation par le catalogue, activation individuelle, préférences persistées, tableau de bord d’espace de travail et statistiques de projet. Organiz n’importe jamais le JavaScript du dépôt dans le contexte principal. Le point d’entrée ci-dessous décrit le module d’extension pour un futur hôte sandboxé ; il n’est pas téléchargé ni exécuté par l’application actuelle.

Le manifeste reste en statut `proposed` jusqu’à ce que sa nouvelle version et le catalogue soient publiés au dépôt officiel et que le test d’installation depuis ce dépôt soit passé. L’exécution de modules tiers téléchargés reste désactivée.

## Contrat Organiz ↔ Diagrams : `org.organiz.analytics.v1`

### Obtenir les données autorisées

Le client Organiz appelle son endpoint authentifié :

```http
GET /api/extensions/diagrams?workspaceId=<id>&range=7d|30d|90d|all
GET /api/extensions/diagrams?workspaceId=<id>&projectId=<id>&range=...
```

Réponse réussie :

```json
{
  "analytics": {
    "range": "30d",
    "series": [{
      "date": "2026-12-01",
      "connections": 2,
      "activeMembers": 1,
      "createdProjects": 0,
      "completedProjects": 0,
      "actions": 3,
      "projectStatusChanges": 0,
      "taskCompletions": 1
    }],
    "statusCounts": { "planned": 0, "active": 1, "on_hold": 0, "done": 0, "unknown": 0 },
    "taskCounts": { "backlog": 0, "todo": 1, "in_progress": 0, "review": 0, "done": 2 },
    "priorityCounts": { "urgent": 0, "high": 1, "medium": 1, "low": 1 },
    "workload": [{ "name": "Membre", "count": 2 }],
    "categories": [],
    "projectDurations": { "averageDays": null, "completedCount": 0 },
    "dueCounts": { "onTime": 0, "late": 0, "upcoming": 0, "completedWithoutHistory": 0 },
    "membersActiveTotal": 1,
    "loginEventsAvailable": true,
    "activityAvailable": true,
    "historyNote": "...",
    "project": null,
    "projectHistory": [],
    "updatedAt": "2026-12-16T12:00:00.000Z"
  },
  "preferences": {}
}
```

Le fragment ci-dessus documente la forme JSON, pas des données intégrées à l’extension. Le serveur requiert une session, vérifie l’appartenance à `workspaceId`, l’installation et l’activation de Diagrams et, pour les statistiques projet, l’appartenance du projet au même espace. Les requêtes sont lues par le serveur Organiz avec sa couche de stockage ; l’extension ne reçoit aucun accès SQL, clé Supabase, adresse e-mail ni identifiant de connexion. Les noms de membres suivent le réglage de confidentialité (pseudonymes).

Codes d’erreur : `401` session requise, `403` membre/extension non autorisé(e), `404` projet absent de l’espace demandé, `400` filtres invalides, `503` source de données indisponible. Un hôte doit garder l’erreur isolée au panneau Diagrams.

### Préférences

```http
GET   /api/extensions/installations
PATCH /api/extensions/installations
Content-Type: application/json

{ "id": "org.organiz.diagrams", "enabled": true }
{ "id": "org.organiz.diagrams", "settings": { "period": "30d", "homeWidgets": [], "projectWidgets": [], "chartTypes": {} } }
```

Les préférences sont par utilisateur, persistées dans `user_extension_installations.settings`. Les widgets, la période, le format de graphique et leur ordre sont enregistrés par Organiz. Les réglages de préférence ne peuvent pas augmenter les permissions de données.

### Points d’intégration

- **Accueil :** l’hôte place `DiagramsWorkspacePanel` dans la vue d’ensemble de l’espace si l’extension est activée.
- **Projet :** l’hôte expose un onglet Statistiques, et demande les données avec `projectId`. Les descendants du projet sont inclus et restent dans le même espace.
- **Paramètres :** `DiagramsSettingsPanel` modifie les préférences via l’API des installations.
- **Cycle de vie :** activée = panneaux visibles ; désactivée = panneaux et endpoint refusés, préférences conservées ; désinstallée = entrée d’installation/préférences supprimées, aucun projet/fichier natif supprimé.
- **Résilience :** les erreurs HTTP sont rendues dans le panneau, sans propager d’exception au layout global.

### Point d’entrée sandboxé

```js
import { mountDiagrams } from "./src/diagrams.js";

const view = mountDiagrams(container, {
  workspace: { id: "authorized-workspace-id", name: "Nom visible" },
  analytics: authorizedAnalyticsSnapshot,
  settings: savedPreferences,
  locale: "fr",
  onSettingsChange(nextSettings) {
    // L’hôte valide et persiste les réglages ; l’extension ne les envoie pas seule.
  },
});

view.update({ analytics: nextSnapshot });
view.destroy();
```

L’hôte crée le snapshot par l’API ci-dessus et contrôle les callbacks. Il ne fournit pas de bearer token à l’extension. `mountDiagrams` ne fait pas de requête réseau : un échec ou un snapshot manquant n’affecte que son conteneur.

## Données et limites actuelles

- Les connexions sont enregistrées au moment des nouvelles authentifications, sans adresse IP. L’historique avant activation n’existe pas et n’est pas reconstitué.
- Les transitions de tâches/projets sont historisées à partir de cette version. Les anciens états terminés restent sans date de fin observée.
- Le journal d’activité natif a une rétention de sept jours ; les séries antérieures reposent sur les événements d’historique dédiés lorsqu’ils existent.
- Les tâches et pages sont liées aux projets natifs. Les fichiers restent dans l’espace de stockage partagé de l’espace Organiz ; l’application n’a pas encore d’association fichier-projet native.
- Les sous-projets réutilisent l’entité Projet, ajoutent parent/statut/catégorie/échéance et limitent les niveaux à quatre. Les boucles sont refusées côté serveur.
- Il n’existe pas encore d’événements push dédiés à Diagrams. L’interface actualise les données lorsqu’elle est ouverte ou actualisée.

## Développement autonome

Ouvrir `index.html` via un serveur HTTP local. La page affiche un état vide tant qu’aucun hôte ne lui fournit un instantané autorisé ; aucun graphique fictif n’est injecté.

```powershell
py -m http.server 8000
```

Puis ouvrir `http://localhost:8000/extensions/diagrams/`.

## Fichiers

```text
organiz-extensions/
├── catalog.json
└── extensions/
    └── diagrams/
        ├── manifest.json
        ├── index.html
        ├── README.md
        └── src/
            ├── diagrams.js
            └── diagrams.css
```
