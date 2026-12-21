# Oscar IA · V2 bêta 10

## Français

**Oscar IA — V2 bêta 10** améliore le diagnostic de connexion à Second Brain. Dans **Intelligence → Second Brain**, choisis la lecture, l’ajout ou les deux. Seuls les accès demandés et accordés sont activés. Oscar IA est gratuit. Second Brain est un service payant facultatif. La mémoire des projets reste locale.

**Limites connues de Second Brain**
La connexion avec les deux droits a réussi sur l’Aperçu 5. Une recherche réelle a renvoyé des résultats sans correspondance apparente. Oscar présente les résultats du service sans filtrage littéral supplémentaire. La préparation d’un ajout s’est interrompue avant la confirmation finale. Aucun envoi réel réussi n’est établi. La bêta distingue désormais une sélection locale vide d’un refus de droits. Une note privée est exclue des notes partagées. N’élargis pas ses permissions pour contourner ce message. Les tests automatisés emploient des données fictives.

**Installation**
Sauvegarde tes projets. Sur Mac Apple Silicon, choisis le DMG ou le ZIP contenant la même application. Décompresse le ZIP avant de déplacer l’application. Sur Windows x64, utilise l’EXE. Sur Linux x64, rends l’AppImage exécutable. Le moteur est inclus. Vérifie les empreintes avec SHA256SUMS.txt. Cette bêta ne dispose pas de signature d’éditeur vérifié sur macOS ou Windows. Elle n’est pas notariée par Apple. Respecte les refus de sécurité.

[Guide d’installation](https://renaud-bxl.github.io/Oscar-IA/install.html) · [Second Brain](https://github.com/renaud-bxl/Oscar-IA/blob/v2.0.0-beta.10/SECOND-BRAIN.md)

## English

**Oscar IA — V2 beta 10** improves Second Brain connection diagnostics. Open **Intelligence → Second Brain** and choose read access, write access or both. Oscar enables only requested and granted permissions. Oscar IA is free. Second Brain is an optional paid service. Project memory stays local.

**Known Second Brain issues**
A live connection with both permissions succeeded in Preview 5. A live search returned results with no obvious match. Oscar displays the service’s results without an extra literal filter. An export attempt stopped at local selection review before final approval. No successful live write has been verified. This beta distinguishes an empty local selection from a permission denial. Private notes are excluded from shared notes. Keep the intended privacy settings. Automated tests use synthetic data.

**Installation**
Back up projects first. The Apple Silicon DMG and ZIP contain the same app. Extract the ZIP before moving the app. Use the EXE for Windows x64 or mark the Linux x64 AppImage as executable. The runtime is bundled. Check downloads against SHA256SUMS.txt. The Windows and macOS apps lack a verified publisher signature. This beta has no Apple notarization. Respect OS security blocks.

[Installation guide](https://renaud-bxl.github.io/Oscar-IA/install.html)

## Contrôles locaux / Local checks

Exécuter depuis les sources, avec les outils déjà disponibles et un dossier temporaire. Les tests du moteur Mac utilisent des réponses en mémoire et bloquent les requêtes réseau.

```sh
set -eu
qa_dir="$(mktemp -d)"
env -i HOME="$qa_dir" PATH="$PATH" TMPDIR="${TMPDIR:-/tmp}" node --test test/*.test.mjs desktop/*.test.cjs
env -i HOME="$qa_dir" PATH="$PATH" TMPDIR="${TMPDIR:-/tmp}" node portable/verify.mjs
bash qa/runtime-mac.sh
OSCAR_PREVIEW=1 OSCAR_LIGHT_PREVIEW=1 bash mac/build.sh "$qa_dir/Oscar-IA-Apercu.app"
codesign --verify --strict "$qa_dir/Oscar-IA-Apercu.app"
node qa/preview.mjs "$qa_dir/Oscar-IA-Apercu.app"
```

## Validation et limites

Les tests du connecteur utilisent un service fictif. Ils couvrent les combinaisons de droits, les erreurs HTTP, les recherches, les reçus, les révocations et la confirmation de chaque transfert. Les diagnostics n’affichent ni clé ni réponse brute. Ces tests ne valident pas les interfaces natives. Les vérifications du moteur intégré et des installateurs sont distinctes. Le comportement réel des services distants, la facturation et l’acceptation par les systèmes cibles restent à confirmer.

The connector tests use a simulated service. They cover permission combinations, HTTP errors, search responses, receipts, revocation and individual approval. The diagnostics expose neither keys nor raw responses. These checks do not validate native user interfaces. Package and embedded runtime checks are separate. Live compatibility, billing and acceptance by the target operating systems still need confirmation.

## Publication

Le workflow cible le tag unique `v2.0.0-beta.10`. Il vérifie les quatre fichiers et calcule les sommes SHA-256. Sur main, un commit dont le message commence par `release: Oscar IA ` demande une publication après réussite des contrôles. Un lancement manuel avec publish activé est également possible. Les autres changements ne déclenchent pas de publication de version.
