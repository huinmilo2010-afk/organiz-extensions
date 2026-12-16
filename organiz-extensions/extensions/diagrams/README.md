# Organiz Diagrams

Diagrams est une extension expérimentale qui représente les projets d’un espace de travail sous forme de nœuds reliés. Elle est construite sans dépendance et peut être lancée dans un navigateur moderne en ouvrant `index.html` via un serveur HTTP local.

## Fonctionnalités

- Affiche les projets, leurs noms, leur état et leur avancement.
- Trace les relations dirigées entre projets, avec un libellé facultatif.
- Permet de sélectionner un nœud pour afficher sa description, son état, sa progression, ses membres et son échéance.
- Permet de déplacer les nœuds et de déplacer la zone de travail.
- Permet de zoomer avec la molette ou les boutons et de recentrer la carte.
- Accepte une nouvelle liste de projets/relations avec `update()` ; l’extension ne sonde pas le serveur.
- Respecte `prefers-reduced-motion` pour ses transitions d’interface.

Les positions ne sont conservées qu’en mémoire. Aucune donnée n’est envoyée ou enregistrée par cette extension autonome.

## Aperçu local

Les navigateurs bloquent parfois les modules ES lorsqu’un fichier HTML est ouvert directement en `file://`. Depuis la racine du dépôt, lancez un serveur HTTP local, puis ouvrez `http://localhost:8000/extensions/diagrams/` :

```powershell
py -m http.server 8000
```

Aucun paquet supplémentaire n’est requis.

## Point d’entrée et format des données

`manifest.json` indique `./src/diagrams.js` comme point d’entrée proposé. Le module exporte `mountDiagrams(container, data)` :

```js
const diagrams = mountDiagrams(container, {
  projects: [
    {
      id: "project-id",
      name: "Créer l’interface",
      description: "Parcours et composants",
      status: "active",
      progress: 72,
      color: "#4F46E5",
      dueDate: "2026-07-12",
      members: ["Milo", "Lina"],
      taskCounts: { todo: 2, in_progress: 4, done: 9 },
    },
  ],
  relations: [
    { id: "relation-id", sourceProjectId: "project-id", targetProjectId: "another-id", label: "précède" },
  ],
});

// Appeler update quand l’hôte reçoit de nouvelles données.
diagrams.update({ projects: latestProjects, relations: latestRelations });

// Appeler lors du démontage de la vue.
diagrams.destroy();
```

Le contrat accepte les champs de projet existants d’Organiz (`id`, `name`, `description`, `color`, `taskCounts`) et quelques champs d’affichage facultatifs. Si `progress` et `status` sont absents, Diagrams les déduit de `taskCounts`. Les relations sont une proposition propre à Diagrams : Organiz ne stocke actuellement pas de relations entre projets.

## État de l’intégration Organiz

Le dépôt Organiz inspecté utilise Next.js, React et TypeScript. Les projets sont liés à un espace de travail par `teamId`. Les tables et API `project_nodes` / `project_node_links` représentent des nœuds et relations **à l’intérieur d’un projet** ; elles ne constituent pas une API de graphe entre projets. L’interface d’extensions indique encore qu’aucune extension n’est installée.

Il n’existe donc pas encore de contrat d’extension, de permissions déclarables, de registre d’extensions ni d’API de lecture/événements inter-projets. Le manifeste marque la compatibilité comme inconnue, ne demande aucune permission et ne prétend pas que l’extension est installable. `index.html` est un aperçu autonome ; il fournit des données d’exemple, pas un pont vers Organiz.

## Interfaces à définir côté Organiz avant l’installation

Ces signatures sont des propositions pour cadrer une future intégration ; elles ne sont pas implémentées ni exposées par Organiz aujourd’hui :

```ts
interface OrganizExtensionContext {
  workspace: { id: string; name: string };
  projects: {
    list(): Promise<ProjectSummary[]>;
    subscribe(listener: (snapshot: ProjectSnapshot) => void): () => void;
    open(projectId: string): void;
  };
}

interface ProjectSummary {
  id: string;
  workspaceId: string;
  name: string;
  description: string;
  status: string;
  progress: number;
  color: string;
  dueDate?: string;
  members: string[];
}

interface ProjectRelation {
  id: string;
  workspaceId: string;
  sourceProjectId: string;
  targetProjectId: string;
  label?: string;
}
```

Un futur hôte devra aussi définir l’enregistrement/synchronisation des relations et des positions, la validation des accès aux projets, les événements de changements, ainsi que le cycle de vie (montage, démontage, erreurs et versionnement d’API). Diagrams pourra alors remplacer les données de démonstration par `projects.list()` et `projects.subscribe()` et ouvrir un projet via `projects.open()`.

## Arborescence

```text
organiz-extensions/
└── extensions/
    └── diagrams/
        ├── manifest.json
        ├── index.html
        ├── README.md
        └── src/
            ├── diagrams.js
            └── diagrams.css
```
