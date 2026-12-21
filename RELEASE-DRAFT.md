# Oscar IA · Bêta de bureau · Desktop beta

## Français

- **Intelligence → Second Brain**, sous **Catalogue IA**, ouvre une présentation illustrée, le site et le champ de clé masqué. Oscar IA est gratuit. Second Brain est payant et facultatif. Choisis la lecture, l’ajout ou les deux, puis autorise la vérification de la clé. Oscar applique uniquement les accès choisis et accordés. Un contrôle facultatif de clé en lecture seule ne crée aucune session. La mémoire locale reste autonome. Chaque recherche ou envoi exige une action explicite. Les résultats personnels restent en consultation et ne sont pas distribués aux IA.
- **CLI → Connecter** distingue application, commande autonome et autorisation. Sur Mac, seuls les clients admissibles peuvent ouvrir la connexion officielle. Oscar ne certifie pas la session. Les missions automatiques via les nouvelles CLI restent désactivées.
- Les API texte Muse et Genspark Router sont utilisables avec des clés de session. Manus propose une tâche privée indépendante avec deux confirmations. Aucun service en production n’a été testé.
- Aperçu léger Apple Silicon pour macOS 13.5+. Il utilise Node.js 22+ s’il le détecte, sinon il tente d’en préparer une copie privée. Essai hors ligne avec un fichier fictif. La distribution complète impose un moteur intégré au DMG et au ZIP. Le site affiche le lien ZIP quand GitHub le confirme pour la dernière version publique. Signature locale ad hoc, sans notarisation. Ne contourne pas un refus de macOS.

## English

- **Intelligence → Second Brain**, below the model catalog, opens the illustrated service description, website and masked key input. Oscar IA is free. Second Brain is a paid, optional service. Optional Second Brain access keeps local project memory separate. Select read access, write access or both. Oscar enables only permissions selected by you and granted by the service. Confirm each search or selected export. An optional read-only key check does not create a session. Personal results stay in the viewer.
- **CLI → Connect** checks apps and standalone executables separately. Eligible Mac clients can open the vendor login. Oscar cannot verify an authenticated CLI session or delegate missions to these new clients.
- Muse and Genspark Router support session-only text API keys. Manus supports independent private tasks with separate content and cost approval. All service tests used synthetic responses.
- Light Apple Silicon preview for macOS 13.5+. If Node.js 22+ cannot be found, it attempts to set up a private copy. Tested with an offline fixture. The full DMG and ZIP require an embedded runtime. The website lists the ZIP when GitHub confirms it for the newest public release. Locally signed, not notarized. Respect macOS protections.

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

Les tests du connecteur utilisent un service fictif. Ils couvrent les combinaisons de droits, les erreurs HTTP, les recherches, les reçus, les révocations et la confirmation de chaque transfert. Les diagnostics n’affichent ni clé ni réponse brute. L’affichage de la bêta a été contrôlé dans une fenêtre WebKit isolée. Les vérifications du moteur intégré et des installateurs sont distinctes. Le comportement réel des services distants, la facturation et l’acceptation par les systèmes cibles restent à confirmer.

The connector tests use a simulated service. They cover permission combinations, HTTP errors, search responses, receipts, revocation and individual approval. The diagnostics expose neither keys nor raw responses. The UI was exercised in an isolated WebKit window. Package and embedded runtime checks are separate. Live compatibility, billing and acceptance by the target operating systems still need confirmation.

## Publication

Le workflow vérifie les quatre fichiers et calcule les sommes SHA-256. Sur main, un commit dont le message commence par `release: Oscar IA ` demande une publication après réussite des contrôles. Un lancement manuel avec publish activé est également possible. Les autres changements ne déclenchent pas de publication de version.
