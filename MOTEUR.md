# OSCAR Local

OSCAR inventorie les poids disponibles sur la machine, estime la mémoire nécessaire et pilote les exécutables de [llama.cpp](https://github.com/ggml-org/llama.cpp/releases). Le moteur peut fonctionner hors ligne sans démarrer Ollama ni LM Studio.

## Première utilisation

1. Installe une version récente de llama.cpp pour ton système. Sous macOS avec Homebrew, la commande est `brew install llama.cpp`. Sous Windows ou Linux, choisis une distribution adaptée au matériel dans les versions officielles. Ajoute le répertoire des exécutables au `PATH` puis relance OSCAR.
2. Ouvre la section locale d’OSCAR. Les modèles déjà présents sont détectés automatiquement. Pour ajouter un modèle, choisis un fichier GGUF complet issu d’une source fiable. Tu peux aussi le déposer dans `~/.oscar-ia/models` ou, sous Windows, dans `%USERPROFILE%\.oscar-ia\models`.
3. Active le modèle. Dans l’équipe du projet, sélectionne **OSCAR Local** puis le modèle actif. Un seul modèle est actif dans OSCAR Local à la fois. Pour organiser un contrôle croisé, choisis également un autre fournisseur, par exemple un autre modèle servi par Ollama ou LM Studio.
4. Pour désactiver le moteur, arrête-le dans l’application. Les fichiers de modèles restent en place.

Une équipe entièrement locale doit utiliser des modèles exécutés sur cette machine. Une équipe mixte envoie le brief, les notes partagées et les échanges nécessaires aux services distants sélectionnés.

## Fichiers reconnus

- OSCAR consulte ses propres modèles, les répertoires de LM Studio, les caches de llama.cpp et de Hugging Face, puis les manifestes d’Ollama. Il tient compte des chemins personnalisés `LLAMA_CACHE`, `HF_HOME`, `HF_HUB_CACHE` et `OLLAMA_MODELS`.
- Quand un modèle Ollama contient une couche GGUF complète, OSCAR utilise le fichier existant en lecture seule. La détection ignore les couches de tenseurs séparées. Elle ne reprend ni les réglages ni les projecteurs de vision d’Ollama. Ce mode traite du texte.
- OSCAR enregistre les chemins ajoutés dans `~/.oscar-ia/models/registry.json`. Le catalogue reste local. Il ne télécharge aucun poids et ne duplique pas les modèles. Un fichier supprimé ou déplacé disparaît du prochain inventaire.
- La recherche automatique est limitée à sept niveaux, 12 000 entrées par répertoire racine et 500 modèles. Choisis directement le fichier si un répertoire personnalisé échappe à la recherche.
- Le contrôle initial lit l’en-tête GGUF v2/v3 petit-boutiste. Les fichiers fractionnés au format `-00001-of-00002.gguf` sont ignorés. Seul le chargement effectif valide les tenseurs et l’architecture. Vérifie la provenance et la licence de chaque fichier.

## Lire les estimations

Toutes les tailles sont en Gio. OSCAR estime la consommation à **1,25 × taille du fichier + 1,5 Gio** pour une conversation et 8 192 jetons de contexte. Pour un fichier de 4,68 Gio, cela représente environ 7,35 Gio. L’architecture, la taille du cache de contexte, les pilotes et les autres applications peuvent modifier la consommation réelle.

| État interne | Interprétation |
| --- | --- |
| `good` | L’estimation tient dans 80 % de la mémoire disponible et respecte la marge système. |
| `tight` | La capacité physique semble suffisante, mais il peut être nécessaire de fermer des applications ou d’utiliser l’accélération graphique. |
| `bad` | L’estimation dépasse la capacité retenue. Privilégie un modèle plus petit ou davantage quantifié. |
| `unknown` | La mémoire totale n’a pas pu être déterminée. |

OSCAR réserve le plus grand de 2 Gio ou 10 % de la RAM. Sur Apple Silicon, la mémoire unifiée est comptée une seule fois. La mémoire disponible sous macOS inclut une approximation des pages récupérables. Sous Linux, OSCAR utilise `MemAvailable` si possible.

Pour une carte NVIDIA détectée par `nvidia-smi`, OSCAR ajoute 85 % de la VRAM de la plus grande carte au plafond physique estimé. La VRAM peut déjà être occupée. Cette contribution suppose une version de llama.cpp compatible avec le GPU. Les autres cartes peuvent être reconnues sans mesure fiable de leur mémoire. Le mode CPU n’utilise aucune VRAM dédiée. Ces indications ne mesurent ni la vitesse de génération ni la compatibilité effective du pilote.

## Fonctionnement et dépannage

Le mode habituel lance **llama-server** sur un port éphémère de `127.0.0.1`, avec un jeton de session, sans interface Web et en mode hors ligne. OSCAR vérifie l’état du serveur et le nom du modèle avant de le déclarer actif. Il attend environ deux minutes au maximum. L’accélération dépend de la distribution installée, par exemple Metal ou CUDA.

Si le serveur est absent ou si l’ouverture du port local est refusée, OSCAR peut utiliser **llama-completion** en mode CPU. Chaque demande recharge le modèle avec quatre fils de calcul au maximum. L’activation sélectionne le fichier et le premier envoi teste le chargement. Le prompt passe par un fichier temporaire privé supprimé après la demande. Ce mode peut être lent pour les longs briefs. Le connecteur interrompt une demande après quatre minutes.

Pour régler le lancement, définis les variables suivantes dans l’environnement qui démarre OSCAR.

| Variable | Effet |
| --- | --- |
| `OSCAR_LLAMA_SERVER` | Chemin absolu vers `llama-server` ou `llama-server.exe`. |
| `OSCAR_LLAMA_COMPLETION` | Chemin absolu vers `llama-completion` ou `llama-completion.exe`. |
| `OSCAR_CPU_ONLY=1` | Force le mode CPU avec `llama-completion`. |

Si le moteur échoue, vérifie d’abord le fichier, la mémoire disponible et la version de llama.cpp. Les applications lancées depuis une icône peuvent recevoir un `PATH` différent de celui du terminal.

[Documentation du serveur llama.cpp](https://github.com/ggml-org/llama.cpp/blob/master/tools/server/README.md) · [Spécification GGUF](https://github.com/ggml-org/ggml/blob/master/docs/gguf.md)

## Bibliothèques sur disque externe · External model folders

Dans Oscar Local, **Dossier** ajoute une bibliothèque pour la session. Choisis le dossier de fichiers GGUF ou le dossier `models` d’Ollama qui contient `blobs` et `manifests`. Sur Mac, les raccourcis des bibliothèques connues qui pointent vers un volume externe sont proposés avant analyse. Choisis la ligne correspondante et confirme le dossier dans le sélecteur macOS. Les modèles restent sur leur disque.

Use **Folder** in Oscar Local to scan GGUF files or the Ollama `models` directory containing `blobs` and `manifests`. The macOS app offers a folder picker for known model folders linked to external drives. Selection lasts for the current session. No models are moved.
