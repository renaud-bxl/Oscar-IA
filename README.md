[![Oscar IA · Multi-agent desktop workspace · Atelier multi-IA](docs/social.png)](https://renaud-bxl.github.io/Oscar-IA/)

<div align="center">

[**Download · Télécharger**](https://github.com/renaud-bxl/Oscar-IA/releases/latest)　•　[**Installation**](https://renaud-bxl.github.io/Oscar-IA/install.html)　•　[**Site**](https://renaud-bxl.github.io/Oscar-IA/)　•　[**Français**](#français)

**macOS Apple Silicon　/　Windows x64　/　Linux x64**  
English · Français · Nederlands

</div>

# Oscar IA · V2 bêta 10

**New in the desktop beta** · [Second Brain](SECOND-BRAIN.md) is available under **Intelligence**, below the model catalog. Oscar IA is free. Second Brain is a paid, optional service. Select read access, write access or both. Review the reported permissions, then approve each search or addition. Local project memory remains separate. A live connection succeeded in Preview 5. Search relevance and exports remain under review. [Known issues](RELEASE-DRAFT.md#english).

**Nouveau dans la bêta de bureau** · [Second Brain](SECOND-BRAIN.md) est accessible sous **Intelligence**, juste après **Catalogue IA**. Oscar IA est gratuit. Second Brain est un service payant facultatif. Choisis la lecture, l’ajout ou les deux. Vérifie les droits annoncés et confirme chaque opération. La mémoire de chaque projet reste locale. La connexion réelle a réussi dans l’Aperçu 5. La pertinence de la recherche et les ajouts restent à vérifier. [Limites connues](RELEASE-DRAFT.md#français).

Describe your project once. Your AI team proposes who should take each task and who should review it. Compare changes against an approved version and export the finished files to a new folder.

### [A shared brain for each project](https://renaud-bxl.github.io/Oscar-IA/#brain)

Write *“Keep the whole photo visible on mobile”* once in a shared note. The AI building your gallery and the one reviewing it can both use that instruction. Every AI on the mission receives the same brief, the notes you choose to share and updates as work progresses.

Browse notes in a list or see how they connect to the project, models, tasks and files in the graph. The Markdown export for Obsidian includes private notes too.

### [Copilot](https://renaud-bxl.github.io/Oscar-IA/#pilot) · Inspired by Skydive and Freefall

*“Find photos of Brussels, then turn on the Favorites filter.”* Try it in the offline practice gallery on macOS, Windows or Linux. Approve the search, then decide whether to apply the filter.

In the **native Mac app**, Copilot can also operate a supported window using macOS Accessibility. Review the text Oscar reads before sharing it with your chosen AI. You approve or decline each click, text entry or scroll. [Experimental feature and limits (in French)](PILOTE.md).

### Try a team mission offline

Choose **Try without a key** during setup. In the photo portfolio demo, a reviewer catches a layout problem on mobile. Follow the correction, open the graph, then export the HTML and CSS. This walkthrough uses scripted responses.

| Start here | What you get |
|---|---|
| [macOS](https://renaud-bxl.github.io/Oscar-IA/install.html#macos) | Native Swift and WebKit window, folder picker and experimental accessibility controls |
| [Windows](https://renaud-bxl.github.io/Oscar-IA/install.html#windows) | Windows setup wizard (.exe) |
| [Linux](https://renaud-bxl.github.io/Oscar-IA/install.html#linux) | Self-contained AppImage |

### Bring your own models

- **Connect in one click.** Choose **Connect my AI agents** on the home screen. Oscar tests detected clients and one model per available local engine without sharing project data. It adds those that respond to your default team, up to six members. If prompted, choose **Sign in** to approve access with the provider. Tests may count against your quota.
- **No key to enter in Oscar** when a supported client is installed and signed in. Oscar can work with Codex, Claude Code, Antigravity, DeepSeek Harness and Vibe ACP. The last two integrations are experimental. A desktop app alone does not confirm access. APIs remain available for OpenAI, Claude, Gemini, Mistral and DeepSeek.
- **Oscar Local** runs GGUF models through llama.cpp. Browse 15 models by use case, compare estimated memory needs, review licenses and verify downloads. You can also use **Ollama** or **LM Studio**.
- **Guided connections** work inside a project. Test a service, opt into system-protected key storage where available and review task assignments before production.

**Beta.** The app has no verified publisher signature. Check the release notes before installing. Remote models can incur charges and receive the brief, selected notes and generated content. The request cap is not a spending limit. Review all generated files before use. A single local model can fill two roles for testing. That is not independent review.

## Français

Décris ton projet une seule fois. Tes IA se proposent pour réaliser ou relire chaque tâche. Compare les modifications avec une version validée et exporte les fichiers dans un nouveau dossier.

### [Un cerveau partagé pour chaque projet](https://renaud-bxl.github.io/Oscar-IA/#brain)

Écris une seule fois *« Sur mobile, affiche les photos en entier »* dans une note partagée. L’IA qui crée ta galerie et celle qui la relit peuvent toutes les deux s’y référer. Chaque IA de la mission reçoit le même brief, les notes que tu choisis de partager et les avancées de l’équipe.

Parcours tes notes en liste ou explore les liens entre le projet, les notes, les IA, les tâches et les fichiers dans le graphe. L’export Markdown pour Obsidian inclut aussi tes notes privées.

### [Mode Pilote](https://renaud-bxl.github.io/Oscar-IA/#pilot) · Inspiré de Skydive et Freefall

*« Cherche les photos de Bruxelles puis active le filtre Favoris. »* Essaie dans la photothèque fictive, hors ligne, sur macOS, Windows ou Linux. Valide la recherche, puis décide si tu veux activer le filtre.

Dans **l’application native pour Mac**, le Pilote peut aussi agir sur une fenêtre compatible via l’accessibilité de macOS. Vérifie le texte lu par Oscar avant de le partager avec l’IA de ton choix. Tu autorises ou refuses chaque clic, saisie ou défilement. [Fonction expérimentale et limites](PILOTE.md).

### Essayer une mission en équipe hors ligne

Choisis **Découvrir sans clé** au démarrage. Dans la démo du portfolio photo, une IA repère un problème d’affichage sur mobile. Suis la correction, explore le graphe et exporte les fichiers HTML et CSS. Cette visite guidée utilise des réponses simulées.

| Installer | Version |
|---|---|
| [macOS](https://renaud-bxl.github.io/Oscar-IA/install.html#macos) | Fenêtre native Swift et WebKit, sélection de dossiers et pilotage expérimental |
| [Windows](https://renaud-bxl.github.io/Oscar-IA/install.html#windows) | Assistant d’installation (.exe) |
| [Linux](https://renaud-bxl.github.io/Oscar-IA/install.html#linux) | AppImage autonome |

### Choisir ses IA

- **Connexion en un clic.** Sur l’accueil, clique sur **Connecter mes IA**. Oscar teste les clients détectés et un modèle par moteur local disponible, sans transmettre les données du projet. Il complète ton équipe par défaut avec les IA qui répondent, dans la limite de six membres. Si nécessaire, clique sur **Se connecter** pour valider l’accès chez le fournisseur. Les tests peuvent consommer du quota.
- **Aucune clé à saisir dans Oscar** si le client compatible est installé et connecté. Oscar prend en charge Codex, Claude Code, Antigravity, DeepSeek Harness et Vibe ACP. Les deux dernières intégrations sont expérimentales. Détecter une app ne confirme pas l’accès au compte. Le mode API reste disponible pour OpenAI, Claude, Gemini, Mistral et DeepSeek.
- **Oscar Local** utilise llama.cpp pour exécuter des modèles GGUF. Le catalogue compare 15 modèles, estime leurs besoins en mémoire, indique leurs licences et vérifie les téléchargements. **Ollama** et **LM Studio** sont également pris en charge.
- **La connexion guidée** est accessible dans chaque projet. Teste un service, choisis si le système doit mémoriser ta clé quand son coffre est disponible et vérifie les rôles avant la production.

**Bêta.** Les applications ne portent pas de signature d’éditeur vérifié. Consulte les notes de version avant l’installation. Les IA distantes peuvent facturer les appels et recevoir le brief, les notes partagées et les productions. Le plafond de requêtes ne fixe pas de budget financier. Vérifie les fichiers avant de les utiliser. Un modèle local peut jouer deux rôles pour un essai, sans contrôle indépendant.

## Development · Développement

Node.js 22+ · Local browser mode / Mode navigateur local

```sh
node bridge.mjs --web
node --test test/*.test.mjs desktop/*.test.cjs
```

| Reference · Référence | Location · Emplacement |
|---|---|
| macOS build · Compilation Mac | [Node.js, DMG & ZIP](mac/RUNTIME.md) |
| Electron builds · Compilation Windows et Linux | [desktop](desktop/README.md) |
| Connectors · Connecteurs | [CONNECTEURS.md](CONNECTEURS.md) |
| Local inference · Inférence locale | [MOTEUR.md](MOTEUR.md) |
| Catalog & integrity · Catalogue et intégrité | [CATALOGUE.md](CATALOGUE.md) |
| Pilot · Pilote | [PILOTE.md](PILOTE.md) |

Provider marks belong to their owners. No affiliation or endorsement is implied. / Les marques appartiennent à leurs titulaires. Aucune affiliation ni approbation n’est revendiquée. [LobeHub Icons · MIT](ICONS-LICENSE.txt)
