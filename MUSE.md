# Muse dans Oscar IA

Dans **Connexions IA → Muse → API**, Oscar peut envoyer du texte à Meta avec une clé de session. Les tests ont utilisé exclusivement un service fictif. Une utilisation réelle peut être facturée. Le parcours [Muse Code](CLIENTS-CLI.md) est indépendant.

**Le studio hors ligne simule sept usages de Meta Model API sans frais.** Aucun envoi à Meta, aucun compte, aucune capture, aucun micro et aucun fichier généré. Les réponses sont prédéfinies. L’essai permet de vérifier ce qu’Oscar proposerait de transmettre et le calcul du prix. Il ne valide ni la qualité des modèles ni les droits d’un compte.

Le parcours distinct [Muse Code](CLIENTS-CLI.md) couvre le terminal et les prérequis par utilisateur. Aucun droit du client de programmation n’est repris pour les API.

## Essayer le chat puis une vidéo

1. Sur Mac, avec Node.js 22 ou plus récent déjà disponible, ouvre `Oscar-Simulation.command` dans cette copie. L’équivalent en terminal est `node bridge.mjs --web --simulation`. Utilise **Muse · Meta → Simuler**. Dans l’interface complète, le raccourci s’appelle **Muse · Simulation**.
2. Dans **Discussion**, écris « Propose trois cadrages pour une publicité de vélo en studio. » Sélectionne Spark 1.3, 512 jetons de sortie et aucune source. Clique sur **Vérifier le contenu et le coût**. Lis le message, le modèle et l’estimation. Valide séparément le contenu et le coût, puis clique sur **Simuler**.
3. Écris « Adapte le deuxième cadrage au format vertical. » Vérifie d’abord l’aperçu sans cocher l’ancien échange. Clique sur **Modifier**, coche l’échange précédent, puis compare les deux aperçus. Seul le texte choisi rejoint la nouvelle demande. La pièce jointe fictive éventuelle du premier tour reste exclue.
4. Dans **Vidéo**, décris « Travelling lent sur un vélo rouge devant un fond en papier bleu. » Choisis **9:16**, **10 s**, puis **Prolonger · 6 s**. Le calcul affiche **1,28 USD** pour 16 secondes facturables. Sans source, il afficherait **0,80 USD**. Après les deux validations, clique deux fois sur **Vérifier l’état**, puis sur **Simuler le téléchargement**. Oscar contrôle un en-tête MP4 fictif. Il n’écrit aucun film.

Chaque aperçu vaut **cinq minutes et un seul essai**. Une modification exige un nouvel aperçu. Oscar ne relance jamais une génération automatiquement. **Fermer** efface la discussion simulée et la tâche vidéo de cette session. Utilise uniquement du contenu fictif. Le filtre de texte ne détecte pas tous les secrets.

## Discussion, raisonnement et analyse de médias

Meta propose [Wonder, Spark et Ember](https://dev.meta.ai/docs/models) pour la discussion, le code et l’analyse de texte, d’images, de vidéos, d’audio ou de PDF. Ces modèles renvoient du texte. Leur fenêtre de contexte atteint 1 048 576 jetons. Les interfaces documentées comprennent Responses, Chat Completions et Messages. **Oscar simule uniquement [Responses](https://dev.meta.ai/docs/protocols/responses)** avec `store: false`, sans historique distant. Aucune conversation du produit grand public Meta AI n’est importée.

### Tarifs de référence

[Grille officielle Meta](https://dev.meta.ai/docs/pricing-rate-limits), mode Standard à l’usage, en USD par **million de jetons**. Les trois colonnes sont des prix unitaires. Les jetons d’entrée servis depuis le cache ont leur propre tarif.

| Modèle | Entrée hors cache | Entrée en cache | Sortie |
|---|---:|---:|---:|
| Wonder 1.0, en préversion | 4,00 | 0,20 | 20,00 |
| Spark 1.3, 1.2 ou 1.1 | 1,25 | 0,15 | 4,25 |
| Ember 1.1 | 0,07 | 0,002 | 0,35 |
| Ember 1.0, jusqu’à 200 000 jetons en entrée | 0,10 | 0,004 | 0,50 |
| Ember 1.0, au-delà de 200 000 | 0,30 | 0,012 | 1,50 |

Pour [Ember 1.0](https://dev.meta.ai/docs/muse-ember), les jetons en cache comptent dans le seuil. Au-delà, le tarif supérieur s’applique à toute la demande. Les limites locales de la simulation maintiennent l’estimation sous ce seuil.

Oscar garde jusqu’à 12 échanges en mémoire. Chaque message est limité à 8 000 caractères et la requête complète à 64 Kio. L’interface propose 512, 1 024, 2 048 ou 4 096 jetons de sortie. L’estimation divise par trois le nombre d’octets du texte structuré, arrondit vers le haut et ajoute, si besoin, une hypothèse pour **une seule** pièce fictive — 1 400 jetons pour une image, 2 000 pour un PDF, 300 pour du son ou 3 000 pour une vidéo. Aucun fichier n’est ouvert.

Le calcul applique le tarif hors cache et toute la sortie choisie. Par exemple, 1 000 jetons en entrée et 1 000 en sortie avec Spark correspondent à **0,0055 USD**. La quantité réellement facturée dépendrait du comptage de Meta, du cache et de la réponse. **Le montant affiché ne garantit aucun plafond de dépense.**

## Image, vidéo, voix et détourage

| Fonction documentée | Prix de référence en USD | Ce que la copie permet de vérifier |
|---|---|---|
| [Muse Image 2 et 1](https://dev.meta.ai/docs/muse-image) | 0,01 par image effectivement retournée | Création ou retouche de 1 à 10 sorties. Oscar prévoit le coût de toutes les sorties demandées. Une référence fixe en retouche, 4 000 caractères maximum. Seul le nombre d’images fictives apparaît. |
| [Muse Video 2](https://dev.meta.ai/docs/muse-video) | 0,08 par seconde générée **plus** 0,08 par seconde vidéo d’entrée | Un plan de 4 à 30 secondes entières, 720p à 24 i/s, en 9:16, 16:9, 4:3, 3:4, 1:1 ou 21:9. Création, modification ou prolongement d’un extrait fictif de 6 s. Description limitée à 4 000 caractères. |
| [Muse Voice Transcribe](https://dev.meta.ai/docs/speech-to-text) | 0,18 par heure audio traitée, durée arrondie à la seconde inférieure | Transcription prédéfinie de 12 s, soit 0,0006. Aucun enregistrement ni flux audio. |
| [Muse Realtime Voice](https://dev.meta.ai/docs/muse-realtime-voice) | 0,02 par minute connectée, décompte à la seconde, **silences compris** | Session fictive de 12 s, soit 0,004 pour la session seule. Aucune connexion WebSocket ni délégation. |
| [SAM 3.1](https://dev.meta.ai/docs/sam/segmenting), modèle distinct de Muse | 2,50 pour 1 000 images fixes ou 0,20 pour 1 000 images vidéo, minimum de 50 par demande vidéo | Saisis un seul objet, par exemple « vélo rouge », en 80 caractères maximum. Le résultat compte les objets fictifs. L’image revient à 0,0025 et le clip de 24 images à 0,01 après application du minimum. Aucun masque exporté. |

**Image.** Les routes sont `POST /v1/images/generations` et `POST /v1/images/edits`. Image 2 accepte jusqu’à dix références, de 1:4 à 4:1, avec un budget de 262 144 à 4 608 000 pixels après arrondi de chaque côté au multiple de 16 supérieur pour le calcul. Il respecte les dimensions acceptées. Image 1 utilise les proportions. Oscar demande du WebP encodé en base64 et désactive la recherche Web, la recherche d’images et le shell d’Image 1. L’édition conversationnelle d’Image 1 reste hors simulation.

**Vidéo.** L’API utilise un corps JSON pour `POST /v1/videos`, puis `GET /v1/videos/{id}` et `GET /v1/videos/{id}/content`. Meta documente jusqu’à 20 images, 5 vidéos et 5 extraits audio de référence. Les vidéos d’entrée doivent respecter les dimensions admises, être en MP4 ou MOV à 24 i/s, sans rotation déclarée, durer au moins 4 s chacune et au plus 30 s au total. La piste audio et les images de référence sont comprises dans le prix. Meta conserve le rendu terminé pendant 30 jours. **La vidéo ne bénéficie pas de la rétention zéro.** Le contrôle de contenu peut refuser la demande ou le rendu.

**Voix.** La transcription prend en charge 25 langues dont le français, le néerlandais et l’anglais. La route `POST /v1/asr/transcribe` accepte des enregistrements de 10 minutes au plus, avec un corps de 32 Mo maximum. Le flux de transcription en direct est distinct. Les repères temporels sont fournis par prise de parole. La conversation vocale via `/v1/voice/realtime` couvre 11 langues dont le français et l’anglais. Le néerlandais ne figure pas dans cette liste. Chaque session dure au plus 60 minutes. Le compteur tourne de l’ouverture authentifiée à la fermeture de la connexion. **En cas de délégation côté serveur, ajouter les jetons du modèle sollicité et 0,0025 USD par requête Web.** Un tour peut entraîner plusieurs recherches.

## Écran fictif et outils non activés

L’onglet **Écran fictif** montre une suggestion de clic sur « Aperçu ». Pour ce seul tour, l’hypothèse de 1 000 jetons d’entrée et 512 de sortie au tarif Wonder donne **0,01424 USD**. Aucun pixel réel ne quitte le poste et aucun clic n’est exécuté.

Avec l’outil [Computer use](https://dev.meta.ai/docs/computer-use) de Responses, Wonder analyse des captures et propose des actions sur des coordonnées en pixels. L’application hôte doit exécuter les gestes et produire la capture suivante. Le [Pilote d’Oscar](PILOTE.md) s’appuie sur les éléments d’accessibilité macOS (AX) et leurs identifiants. Ces deux formats sont incompatibles en l’état. Le simulateur ne relie pas les deux systèmes.

Les autres capacités suivantes restent désactivées dans Oscar.

- [Recherche Web](https://dev.meta.ai/docs/search-grounding) sur les modèles de raisonnement. Le tarif de 2,50 USD pour 1 000 recherches s’ajoute aux jetons. Oscar ne confie aucune recherche au modèle.
- [Exécution de code](https://dev.meta.ai/docs/code-execution). Meta annonce une phase pilote sans supplément d’exécution jusqu’au 15 janvier 2027 à 23 h 59 UTC. Les jetons restent payants. Le tarif ultérieur reste à vérifier.
- Appels de fonctions, délégation à d’autres agents, exécution en arrière-plan, historique hébergé, envoi de fichiers et outils externes. Le coût d’une chaîne dépendrait de chaque appel et des services utilisés.
- Wonder Full relève de Muse Code. Glimmer et Spark Open se déploient séparément. La grille de Meta Model API ne fixe pas le coût de leur hébergement.

## Avant d’activer les fonctions multimédias du studio

**Muse et Second Brain restent indépendants.** L’éventuelle autorisation permettant à Muse de consulter Second Brain ne donne aucun droit de génération sur Meta Model API. Oscar ne lit ni ne copie cette clé. La simulation Muse ne récupère aucune note, aucun souvenir, aucun projet et aucun identifiant de compte. Dans la version de bureau, les missions peuvent utiliser séparément l’API texte de Muse après configuration explicite.

1. Vérifier de nouveau les tarifs, les modèles effectivement autorisés, les règles de conservation et les quotas par équipe. Meta affiche notamment 3 000 requêtes et 4 millions de jetons par minute pour chacun des modèles de discussion. Ces valeurs ne confirment pas les droits d’un compte particulier.
2. Préparer un transport Meta indépendant, limité aux destinations et méthodes nécessaires. Conserver l’authentification hors de l’interface, des aperçus, des journaux et du projet. Pour un usage partagé, prévoir un relais authentifié côté serveur, notamment pour la voix.
3. Contrôler les médias réels avant estimation. Montrer les fichiers choisis, les destinataires, les éventuelles durées d’entrée et les coûts supplémentaires. Prévoir une limite de dépense et un arrêt explicite des sessions vocales. Maintenir les deux confirmations pour chaque demande.
4. Valider séparément les réponses réelles, les échecs, les délais, la conservation et le téléchargement sur un environnement autorisé, avec un budget explicitement accepté. Aucune étape de ce type n’a été réalisée. Il n’existe aucun bouton d’activation réelle dans cette copie.

Les tests locaux de la simulation utilisent des réponses en mémoire. Depuis la racine de la copie, avec Node.js déjà disponible, la commande est `node --test test/muse-*.test.mjs`.
