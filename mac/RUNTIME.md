# Oscar IA pour Mac · Moteur et installation

## Vérification privée avec l’archive locale .tar.xz

Sur le Mac Apple Silicon, ouvrir Terminal dans le dossier `sources`. Le script attend `~/Documents/Skydive/node-v24.24.0-darwin-arm64.tar.xz` ou un chemin fourni en dernier argument. Il ne télécharge rien. La somme SHA-256 de l’archive .tar.xz est distincte de celle du .tar.gz utilisé plus bas. Les deux valeurs sont publiées par [Node.js](https://nodejs.org/en/blog/release/v24.24.0).

### 1. Contrôler les signatures sans lancer Node

Avec les sources de l’aperçu V2 bêta 10, le diagnostic est le mode par défaut. Toujours indiquer explicitement `--diagnostic` pour éviter toute confusion avec les anciens lanceurs, qui pouvaient lancer la compilation sans argument. Exécuter uniquement cette ligne dans Terminal depuis le dossier `sources`.

```bash
./Tester-Oscar.command --diagnostic
```

Le lanceur transmet uniquement HOME, TMPDIR et un PATH système à Bash. Le script crée un dossier privé aléatoire sous `/tmp` avec `mktemp` et un masque de création 077. Il y copie l’archive, vérifie son SHA-256 avec `shasum`, puis extrait seulement `bin/node` et `LICENSE` avec `tar`. Il affiche le système et l’architecture avec `sw_vers` et `uname`. Il demande à `codesign --verify --strict --verbose=2` de vérifier le moteur. En cas de succès, il vérifie aussi l’identité attendue du signataire avec `-R` (ancre Apple générique, identifiant node et équipe HX7739G8FX). Il vérifie séparément `/usr/bin/true`, même en cas d’échec de la signature de Node. Il affiche les commandes de signature et leurs codes de sortie.

Le diagnostic s’arrête avant tout lancement de Node ou d’Oscar. Aucun accès aux projets, clés d’IA, comptes ou réglages système. Le script ne contient aucune requête réseau. Les services de confiance de macOS peuvent effectuer leurs propres vérifications. Le script tente de supprimer le répertoire temporaire à sa sortie, y compris en cas d’échec. Ne transmettre que le résultat des contrôles, sans chemin personnel ni clé.

| Résultat | Suite |
|---|---|
| Empreinte incorrecte | Vérifier le fichier et sa provenance. L’extraction est bloquée. |
| Node refusé, témoin Apple accepté | Garder le moteur bloqué. Comparer les erreurs et la même archive sur un autre Mac Apple Silicon de confiance si disponible. |
| Témoin Apple refusé | Rejouer le diagnostic depuis la session locale normale. Si l’échec persiste, conserver la version de macOS, les commandes et les deux messages pour le support Apple. |
| Moteur accepté mais identité refusée | Arrêter et vérifier la provenance et le signataire attendus. Ne pas assouplir la règle. |
| Diagnostic réussi | Passer séparément au test de version ci-dessous. |

Un contrôle dans un environnement isolé peut différer de celui de la session normale. Toujours vérifier la même archive, le témoin Apple et le moteur séparément. Évaluer le paquet .app complet pour la distribution. Une vérification de signature réussie ne garantit pas la notarisation. [Documentation Apple](https://developer.apple.com/library/archive/technotes/tn2206/_index.html).

### 2. Tester uniquement la version de Node

Cette étape facultative exécute du code. Attendre la réussite du diagnostic et l’accord de l’utilisateur. Utiliser uniquement le lanceur de l’aperçu V2 bêta 10.

```bash
./Tester-Oscar.command --test-node
```

Le test répète l’intégralité des contrôles de l’étape 1, y compris l’identité et le témoin. Il refuse de continuer si Node est disponible dans le PATH réduit à `/usr/bin:/bin`. Il lance uniquement l’exécutable extrait par chemin absolu avec l’argument `--version`, dans un environnement vide hormis ce PATH et deux dossiers temporaires vierges pour HOME et TMPDIR. Il exige `v24.24.0`, sans moteur de secours. Aucun script JavaScript, compilation, lancement d’Oscar ou accès à un compte. Une version correcte ne valide pas encore le moteur embarqué.

### 3. Compiler et tester le moteur privé du paquet décompressé

Si les contrôles sont concluants et les outils de développement Apple déjà disponibles, lancer depuis le même dossier.

```bash
./Tester-Oscar.command --build
```

Seul `--build` autorise cette procédure. Les modes inconnus ou combinés sont refusés. La procédure répète tous les contrôles de l’étape 1 avant toute exécution de Node. Elle produit un aperçu distinct, `be.oscaria.desktop.preview.v2b10`, build 10, avec son moteur et sa licence. Elle vérifie cet identifiant et ce numéro de build sur la copie décompressée. Elle compare le moteur extrait du ZIP avec celui de l’archive de référence. Elle impose un dossier personnel temporaire et un PATH limité à `/usr/bin:/bin` pour les tests. Le processus doit employer l’exécutable embarqué et le pont doit répondre à `init` avec une liste de projets vide, puis se fermer correctement. Le second test utilise des services IA et un DOM simulés. L’ouverture de la fenêtre native, les connexions réelles et l’acceptation du paquet par Gatekeeper restent des contrôles séparés.

Seule une exécution complète produit un dossier Oscar-IA-Prive avec suffixe aléatoire à côté du répertoire des sources, un ZIP d’aperçu et son empreinte. Cette procédure ne publie rien. Un échec du contrôle de signature ou du démarrage ne produit aucun ZIP. Les tests qui utilisent le Node de développement sont uniquement des témoins.

## Paquets destinés au public

Sur Apple Silicon à partir de macOS 13.5, les deux formats prévus, DMG et ZIP, contiennent la même application. Le moteur privé et sa licence sont obligatoires. Aucun téléchargement de Node.js au premier lancement de ces paquets. Une installation existante de Node.js reste intacte. Sur Windows et Linux, les versions Electron EXE et AppImage fournissent déjà leur moteur. Les anciens formats portables et le développement depuis les sources ont leurs propres prérequis.

Le workflow de compilation vérifie l’archive officielle [Node.js 24.24.0](https://nodejs.org/en/blog/release/v24.24.0) pour Apple Silicon avant extraction. Pour reproduire la compilation sur Mac avec les outils de développement Apple et une archive déjà obtenue de [nodejs.org](https://nodejs.org/dist/v24.24.0/node-v24.24.0-darwin-arm64.tar.gz), exécuter à la racine des sources dans un terminal Bash.

```bash
set -euo pipefail
out="$(mktemp -d)"
name=node-v24.24.0-darwin-arm64
file="$HOME/Downloads/$name.tar.gz"
sha=a729e07b7a04780eaf657544ab0a6d6c25a64a06f835cbc4caf50d9fe4126e14
printf '%s  %s\n' "$sha" "$file" | shasum -a 256 -c -
tar -xzf "$file" -C "$out" "$name/bin/node" "$name/LICENSE"
export OSCAR_NODE="$out/$name/bin/node" OSCAR_NODE_LICENSE="$out/$name/LICENSE"
unset OSCAR_PREVIEW OSCAR_LIGHT_PREVIEW
bash mac/build.sh "$out/Oscar-IA.app"
bash mac/installer.sh "$out/Oscar-IA.app" "$out/packages"
ditto -x -k "$out/packages/Oscar-IA-macOS.zip" "$out/extrait"
app="$out/extrait/Oscar IA/Oscar-IA.app"
codesign --verify --deep --strict --verbose=2 "$app"
codesign -dv --verbose=4 "$app"
env -i HOME="$out" PATH=/usr/bin:/bin "$app/Contents/Resources/runtime/node" qa/preview.mjs "$app"
```

Le script de construction vérifie version, architecture, dépendances, licence présente et signature du moteur fourni. Le contrôle SHA-256 de l’archive en amont reste indispensable pour en établir la provenance. Le workflow compare aussi les exécutables des deux formats après extraction et montage, vérifie le moteur sans Node système dans le PATH et ajoute les deux empreintes à SHA256SUMS.txt. Aucun workflow distant ne doit être lancé pour ces essais privés.

## Aperçu privé léger

Pour le diagnostic sans récupération de Node, utiliser `OSCAR_PREVIEW=1 OSCAR_LIGHT_PREVIEW=1 OSCAR_LOCAL_ONLY=1` à la compilation. Le paquet porte alors l’indicateur `OscarLocalOnly` et exclut le script d’installation du moteur. Si Node.js 22+ manque dans les deux emplacements ci-dessous, le lancement s’arrête avec une explication. Cette option concerne le moteur au démarrage. Les connexions explicitement demandées dans l’interface restent possibles.

L’aperçu V2 bêta 10 utilise ses propres préférences, son index et son catalogue local sous `~/.oscar-ia-preview-v2b10`. Les projets sont proposés par défaut dans `~/Oscar IA Aperçu V2 bêta 10`. Ne pas choisir un dossier de projet utilisé dans une autre version pour un essai isolé.

Seule la combinaison `OSCAR_PREVIEW=1 OSCAR_LIGHT_PREVIEW=1` produit cet aperçu. Il utilise un exécutable Node.js 22+ détecté dans `/opt/homebrew/bin` ou `/usr/local/bin`. Avec `OSCAR_LOCAL_ONLY=1`, son absence arrête le lancement sans téléchargement. Sinon, le lanceur tente automatiquement une installation privée depuis nodejs.org par HTTPS. L’archive est contrôlée par empreinte SHA-256 avant extraction. L’exécutable et la licence sont comparés à cette archive lors de la réutilisation. Si la vérification échoue, Oscar interrompt le lancement. Le dossier privé se situe sous `~/Library/Application Support/be.oscaria.desktop.preview.v2b10/node-v24.24.0-darwin-arm64`. Aucun droit administrateur ni modification du Node.js du système. Aucun autre client IA n’est récupéré.

`bash qa/runtime-mac.sh` teste le refus d’un moteur absent, la première installation, le cache hors connexion, les altérations et la structure ZIP avec un substitut temporaire qui répond uniquement à la demande de version. Ce test n’établit pas le fonctionnement du moteur de production. Le substitut est détruit après le test. La procédure de l’aperçu léger figure dans [RELEASE-DRAFT.md](../RELEASE-DRAFT.md).

## Page d’installation et contrôles Apple

Le site conserve le DMG. Pour l’option ZIP, il attend un fichier publié nommé `Oscar-IA-macOS-arm64.zip` sur la dernière version publique, de taille positive et dont l’URL correspond exactement au dépôt et au tag. Un ZIP de sources ne convient pas. Le guide affiche la commande SHA-256 adaptée. En cas d’indisponibilité de l’API, seul le lien standard de téléchargement Mac reste proposé.

Les tests hors ligne du site s’exécutent avec `node --test test/install-links.test.mjs`. Pour le contrôle WebKit dans une session graphique macOS autorisée, à la racine des sources, avec réponses GitHub simulées et sans téléchargement de paquet.

```bash
qa_dir="$(mktemp -d)"
swiftc -parse-as-library -swift-version 5 -target arm64-apple-macosx13.5 qa/InstallCheck.swift -o "$qa_dir/InstallCheck"
"$qa_dir/InstallCheck" 1180
"$qa_dir/InstallCheck" 390
```

La signature ad hoc vérifie l’intégrité locale. GitHub héberge les téléchargements. Pour établir la confiance de macOS, prévoir une signature Developer ID Application et une notarisation Apple, puis vérifier le résultat sur une machine propre avec les protections activées. En cas de refus, interrompre l’installation. Voir [Apple et Gatekeeper](https://support.apple.com/fr-be/102445).

## English summary

For a light diagnostic preview that requires existing Node.js 22+, build with `OSCAR_PREVIEW=1 OSCAR_LIGHT_PREVIEW=1 OSCAR_LOCAL_ONLY=1`. No runtime installer is included. This option only affects runtime setup at startup.

From the build 10 sources, `./Tester-Oscar.command --diagnostic` checks the local archive, signature, signing identity and Apple control without running Node. This is also the default for build 10. Use the explicit flag for older launchers. Only `--test-node` runs the isolated version check. Only `--build` compiles the private preview and exercises the extracted bridge. Each mode repeats the signature checks and stops on failure.

The full Apple Silicon DMG and ZIP require the same verified embedded runtime and license. Use the build procedure above with the official Node.js archive. Only the private light preview checks two common locations for Node.js 22+ and can set up a private copy automatically. Setup tests use offline fixtures. The installation guide only offers an app ZIP confirmed on the latest public GitHub release. The current local signature is ad hoc. Apple Developer ID signing, notarization and clean-machine verification are separate release steps.
