# Oscar IA pour Windows et Linux

Ce dossier contient la version de bureau Electron, ses tests et ses scripts de fabrication. Elle reprend la même interface et le même moteur de projet que la version Mac. L’application empaquetée emporte le moteur Node d’Electron et n’a pas besoin d’une installation système de Node. Les exécutables d’IA, les poids et les clés de services restent à configurer séparément.

## Préparer puis lancer

Conserve le dossier `desktop` à sa place dans les sources d’Oscar. Sur une machine connectée, installe Node.js 22.12 ou plus récent avec npm. Ouvre un terminal dans le dossier `desktop` et exécute les commandes suivantes.

```sh
npm install
npm test
npm start
```

La première installation télécharge Electron et electron-builder. Conserve le fichier `package-lock.json` produit sur la machine de compilation. Pour répéter cette installation avec le même verrouillage, utilise `npm ci`.

## Fabriquer l’application

Exécute la commande correspondant au système et à l’architecture de la machine cible. Les scripts écrivent dans `desktop/dist` et désactivent la publication.

| Système | Commande | Résultat |
| --- | --- | --- |
| Windows | `npm run build:win` | Installateur NSIS au format EXE |
| Linux | `npm run build:linux` | Application portable AppImage |
| Windows ou Linux | `npm run pack` | Répertoire exécutable pour les essais |

Les scripts reconstruisent le répertoire temporaire `.bundle` à partir des modules `.mjs` à la racine d’Oscar et des ressources autorisées de `public`. Ils ignorent les projets, les fichiers de configuration secrets et les répertoires de développement. Si tu ajoutes une ressource à l’interface, déclare son nom et son type MIME dans `policy.cjs`.

Les exécutables doivent encore être compilés, vérifiés sur les plateformes cibles et, pour une diffusion publique, signés avec une identité de publication appropriée. Les tests Node n’ouvrent pas de fenêtre Electron. Pour les exécuter sans installer les dépendances graphiques, lance `node --test desktop.test.cjs`.

## Vérifier le résultat

1. Lance deux fois l’application. La deuxième ouverture ramène la fenêtre existante au premier plan.
2. Crée un projet de démonstration dans un dossier choisi avec le sélecteur natif. Vérifie la liste de notes, le graphe et l’export dans `Livrables`.
3. Ferme l’application, relance-la et ouvre ce projet. Vérifie la conservation de la mission.
4. Si llama.cpp est installé, sélectionne un fichier GGUF de confiance et teste le modèle dans Oscar Local.
5. Pour vérifier le fonctionnement hors ligne, utilise la simulation ou un modèle entièrement local.

## Isolation et limites

L’interface charge uniquement les ressources déclarées sous le protocole interne `oscar-ui`. La fenêtre interdit la navigation, les téléchargements, les nouvelles fenêtres et les autorisations du navigateur, y compris le microphone. La page n’a pas accès à Node. Elle communique via `window.oscarDesktop(action, payload)`. Le processus principal vérifie la fenêtre, la page, l’action et la taille de chaque demande.

Les sélecteurs de dossier et de modèle sont natifs. Les autres demandes passent par les flux standard du processus `bridge.mjs`, sans serveur HTTP pour l’interface. Les services d’IA choisis peuvent utiliser Internet. Le moteur de modèles local peut ouvrir un port sur la boucle locale. Le pilote reste limité à l’exercice intégré sur Windows et Linux. Les commandes de contrôle d’autres fenêtres propres au Mac sont bloquées.

Cette architecture démarre le moteur de projet avec `ELECTRON_RUN_AS_NODE`. Si tu modifies les options de construction d’Electron, le fusible `RunAsNode` doit rester actif pour ce lanceur. Sous Linux, conserve le bac à sable Chromium actif.
