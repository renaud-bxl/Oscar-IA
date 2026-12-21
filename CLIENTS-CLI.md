# CLI → Connecter

**Aperçu macOS du 21 décembre 2026.** Les contrôles locaux sont actifs. Aucun compte n’a servi aux tests. Un lancement réussi du Terminal ne valide aucune session auprès du fournisseur.

## Parcours dans l’application de bureau

1. Ouvre **CLI** dans la barre latérale ou depuis la carte du fournisseur. Oscar vérifie les applications et les commandes séparément. La présence d’une application seule ne donne aucun droit.
2. Sur Mac, **Connecter** s’active uniquement pour une commande autonome admissible. Quand un binaire est détecté, le contrôle d’un outil système sert de témoin. En cas d’échec, les lancements restent bloqués. Oscar exige une signature valide, un éditeur reconnu et l’accord de la politique macOS. L’autorisation locale expire après deux minutes. Le bouton **Vérifier à nouveau** relance le contrôle.
3. Après le clic, Oscar revérifie le fichier. Si tous les contrôles aboutissent, le client s’ouvre dans Terminal avec un dossier temporaire vide. Aucune consigne, clé ou donnée de projet ne lui est passée. Le client peut accéder à sa propre configuration de compte. Vérifie le compte et les demandes du fournisseur avant toute autorisation.
4. Oscar ne lit aucun code d’autorisation ni la sortie du terminal. Il ne peut pas confirmer la fin de la connexion. Les missions automatiques via ces CLI sont désactivées. Pour le texte dans une mission, choisis **API** sur la carte de Muse ou de Genspark Router. Les clés des deux API restent dans la session. Un test ou une mission peut consommer des crédits.

| Client | Interface documentée | Comportement de l’aperçu |
|---|---|---|
| [Muse Code](https://dev.meta.ai/docs/muse-code) | [Connexion Meta](https://dev.meta.ai/docs/muse-code/auth) par navigateur ou clé. La configuration du client peut donner priorité à une clé déjà enregistrée. | Si admissible, ouverture interactive de `muse --approval-mode untrusted --approval-judge off`. Utilise le navigateur ou `/login` dans le client. Le mode non interactif avec clé n’est pas déclenché. |
| [Genspark GenCode](https://www.genspark.ai/helpcenter/gencode) | `gencode login` lance l’autorisation par appareil. `gencode run --format json` peut engager des crédits. | Seule la demande de connexion est prévue. L’exécutable intégré, les scripts, les lanceurs npm sous `node_modules` et les signatures invalides sont bloqués. Aucun repli automatique. |
| [Manus Desktop](https://manus.im/fr/blog/manus-my-computer-desktop) | Les commandes exécutées par Manus sur l’ordinateur ne démontrent pas l’existence d’une CLI appelable par Oscar. | Bouton CLI désactivé. L’option **API** ouvre une tâche autonome avec aperçu, confirmation du contenu et du coût, puis consultation à la demande. |

## Limites à vérifier

Les identifiants d’éditeur proviennent des applications de bureau observées sur ce Mac. Une distribution CLI officielle peut avoir un autre signataire et rester bloquée. Les contrôles de lancement ne sont disponibles que sous macOS. Ne désactive pas les protections et ne modifie pas la signature. Aucun logiciel n’est téléchargé depuis cet écran.

Les [API texte de Meta](https://dev.meta.ai/docs/quickstart) et du [routeur Genspark](https://www.genspark.ai/fr/helpcenter/genspark-router) sont indépendantes des comptes CLI. Renseigne l’identifiant exact d’un modèle autorisé pour le routeur. Le mode Pilote exclut ces deux nouvelles API.

L’[API Manus](https://open.manus.im/docs/v2/task.create) utilise une clé distincte. La vérification consulte le profil sans lancer de tâche. La création demande une tâche privée, avec les connecteurs par défaut désactivés. D’autres outils et compétences du compte peuvent rester disponibles. Oscar ne fournit aucun fichier, accès à l’ordinateur ni historique du projet. Une déconnexion locale n’annule aucune tâche distante.

Pour une démonstration entièrement fictive, utilise le lanceur **Oscar-Simulation.command** depuis les sources. Aucune clé requise. Le champ de connexion personnelle [Second Brain](SECOND-BRAIN.md) est réservé à la version de bureau.

## Muse Code et approbations

Le parcours interactif lance uniquement le client contrôlé dans Terminal avec `--approval-mode untrusted --approval-judge off`. Le premier réglage demande un examen pour les étapes shell sans règle applicable. Le second désactive le juge automatique sur les demandes soumises à examen. Les règles existantes, les lectures et certaines écritures restent possibles. Refuser les demandes d’outil inattendues pendant la connexion. Le dossier temporaire ne contient aucune donnée du projet. Oscar ne récupère pas l’identité du compte. En cas de refus du client ou d’option incompatible, aucun second lancement moins restrictif n’est prévu.

Le [guide MSP du SDK 1.5](https://meta-models.github.io/muse-code-sdk/1.5/guides/msp-wire/) décrit un autre parcours avec `muse serve` et JSON-RPC 2.0 sur entrée et sortie standard, une trame par ligne. La version 1.5 désigne le SDK. Le protocole est encore en évolution. L’aperçu n’exécute pas cet hôte. Il rejoue une initialisation locale, vérifie l’empreinte de l’exemple puis simule `initialized`. L’empreinte d’un vrai client reste à vérifier.

Le [cycle d’approbation MSP](https://meta-models.github.io/muse-code-sdk/1.5/guides/msp-concepts/approvals/) sépare la notification `approval/requested`, la requête `approval/request`, le reçu de présentation, la décision `approval/decide` et la résolution `approval/resolved`. Le reçu de présentation n’accorde aucune permission. Une décision doit désigner la session, l’approbation, l’étape actuelle, une commande idempotente et un choix fourni par le serveur. Accepter une commande ne suffit pas pour conclure qu’elle est résolue. Ne pas transformer une fermeture, un délai ou un sujet inconnu en autorisation.

Dans `muse-session.mjs`, le scénario de refus utilise des champs réduits et fictifs. Il n’émet aucun reçu, aucune commande réseau et aucune autorisation. Il ne valide ni le schéma complet ni les sessions d’un hôte réel. Tests ciblés avec `node --test test/muse-session.test.mjs test/cli-login.test.mjs`.

Sources officielles complémentaires · [permissions de Muse Code](https://dev.meta.ai/docs/muse-code/permissions), [décision MSP](https://meta-models.github.io/muse-code-sdk/1.5/generated/msp/methods/approval-decide/), [GenCode](https://www.genspark.ai/helpcenter/gencode).
