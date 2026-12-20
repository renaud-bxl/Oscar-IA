[![Oscar IA - G · Multi-agent desktop workspace · Atelier multi-IA](docs/social.png)](https://renaud-bxl.github.io/Oscar-IA-G/)

<div align="center">

[**Download · Télécharger**](https://github.com/renaud-bxl/Oscar-IA-G/releases/latest)　•　[**Installation**](https://renaud-bxl.github.io/Oscar-IA-G/install.html)　•　[**Site**](https://renaud-bxl.github.io/Oscar-IA-G/)　•　[**Français**](#français)

**macOS Apple Silicon　/　Windows x64　/　Linux x64**  
English · Français · Nederlands

</div>

# Oscar IA - G

Describe a project once. Oscar turns the brief into tasks, lets your chosen models bid for each role, and sends drafts to a second reviewer. You can see what changed, keep decisions in a linked notebook, and export the approved files into a fresh folder.

**Try it in a minute.** Choose **Try without a key** during setup. In the photo portfolio demo, a reviewer catches a layout problem on mobile. Follow the correction, open the graph, then export the HTML and CSS. This walkthrough runs offline with scripted responses.

| Start here | What you get |
|---|---|
| [macOS](https://renaud-bxl.github.io/Oscar-IA-G/install.html#macos) | Native Swift and WebKit window, folder picker and experimental accessibility controls |
| [Windows](https://renaud-bxl.github.io/Oscar-IA-G/install.html#windows) | Windows setup wizard (.exe) |
| [Linux](https://renaud-bxl.github.io/Oscar-IA-G/install.html#linux) | Self-contained AppImage |

### Bring your own models

- **OpenAI, Claude, Gemini, Meta Muse, Mistral and DeepSeek** support API access. Compatible command-line clients have separate connection options. Manual transfer works with chat apps. A desktop subscription does not guarantee automated API access.
- **Oscar Local** runs GGUF models through llama.cpp. Browse 15 models by use case, compare estimated memory needs, review licenses and verify downloads. You can also use **Ollama** or **LM Studio**.
- **Guided connections** work inside a project. Test a service, opt into system-protected key storage where available and review task assignments before production.
- **Shared memory** connects notes, agents, tasks and files. Only notes you mark as shared join the mission. Export a linked Markdown folder for Obsidian, including your private notes. Reuse an approved version to compare changes.
- **Pilot** offers a practice exercise on all platforms. On macOS you can choose a supported window, review its accessibility text, request a suggested action and approve each step individually. This is a limited experimental feature.

**Beta.** The app has no verified publisher signature. Check the release notes before installing. Remote models can incur charges and receive the brief, selected notes and generated content. The request cap is not a spending limit. Review all generated files before use. A single local model can fill two roles for testing. That is not independent review.

## Français

Décris ton projet et choisis ton équipe. Oscar répartit les tâches selon les candidatures des IA, confie chaque relecture à une autre IA et montre les corrections demandées. Les fichiers validés sont exportés dans un nouveau dossier.

**Pour essayer sans clé**, choisis **Découvrir sans clé** au démarrage. Dans la démo du portfolio photo, une IA repère un problème d’affichage sur mobile. Suis la correction, explore le graphe et exporte les fichiers HTML et CSS. Cette visite guidée fonctionne hors ligne avec des réponses simulées.

| Installer | Version |
|---|---|
| [macOS](https://renaud-bxl.github.io/Oscar-IA-G/install.html#macos) | Fenêtre native Swift et WebKit, sélection de dossiers et pilotage expérimental |
| [Windows](https://renaud-bxl.github.io/Oscar-IA-G/install.html#windows) | Assistant d’installation (.exe) |
| [Linux](https://renaud-bxl.github.io/Oscar-IA-G/install.html#linux) | AppImage autonome |

### Choisir ses IA

- **OpenAI, Claude, Gemini, Meta Muse, Mistral et DeepSeek** sont accessibles par API. Des clients en ligne de commande compatibles et un transfert manuel complètent les options. Un abonnement à une application ne garantit pas l’accès automatique à son API.
- **Oscar Local** utilise llama.cpp pour exécuter des modèles GGUF. Le catalogue compare 15 modèles, estime leurs besoins en mémoire, indique leurs licences et vérifie les téléchargements. **Ollama** et **LM Studio** sont également pris en charge.
- **La connexion guidée** est accessible dans chaque projet. Teste un service, choisis si le système doit mémoriser ta clé quand son coffre est disponible et vérifie les rôles avant la production.
- **Le cerveau partagé** relie les notes, les IA, les tâches et les fichiers. Seules les notes cochées accompagnent la mission. Exporte une copie Markdown pour Obsidian, notes privées comprises. Reprends une version approuvée et compare les fichiers avant et après.
- **Le Pilote** propose un exercice sur les trois systèmes. Sur macOS, sélectionne une fenêtre compatible, vérifie les éléments accessibles et valide chaque action proposée. Cette fonction est expérimentale.

**Bêta.** Les applications ne portent pas de signature d’éditeur vérifié. Consulte les notes de version avant l’installation. Les IA distantes peuvent facturer les appels et recevoir le brief, les notes partagées et les productions. Le plafond de requêtes ne fixe pas de budget financier. Vérifie les fichiers avant de les utiliser. Un modèle local peut jouer deux rôles pour un essai, sans contrôle indépendant.

## Development · Développement

Node.js 22+ · Local browser mode / Mode navigateur local

```sh
node bridge.mjs --web
node --test test/*.test.mjs desktop/*.test.cjs
```

| Reference · Référence | Location · Emplacement |
|---|---|
| macOS build · Compilation Mac | `bash mac/build.sh` |
| Electron builds · Compilation Windows et Linux | [desktop](desktop/README.md) |
| Connectors · Connecteurs | [CONNECTEURS.md](CONNECTEURS.md) |
| Local inference · Inférence locale | [MOTEUR.md](MOTEUR.md) |
| Catalog & integrity · Catalogue et intégrité | [CATALOGUE.md](CATALOGUE.md) |
| Pilot · Pilote | [PILOTE.md](PILOTE.md) |

Provider marks belong to their owners. No affiliation or endorsement is implied. / Les marques appartiennent à leurs titulaires. Aucune affiliation ni approbation n’est revendiquée. [LobeHub Icons · MIT](ICONS-LICENSE.txt)
