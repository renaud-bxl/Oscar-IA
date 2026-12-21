# Connecter Second Brain dans Oscar IA

**Bêta de bureau.** Le connecteur HTTP est implémenté d’après le contrat transmis par Base44 et testé avec un service fictif. Oscar IA est gratuit. [Second Brain](https://second-brain.yconlab.net) est un service payant facultatif. La compatibilité de bout en bout avec le service en production reste à confirmer.

## V2 bêta 10 · Limites connues

La vérification réelle dans l’Aperçu 5 a ouvert une session avec les deux droits. Une recherche a affiché des souvenirs sans correspondance apparente. Oscar transmet le terme et affiche jusqu’à dix résultats du service sans filtrage littéral supplémentaire. La logique de classement du serveur reste à confirmer.

La vérification de sélection prépare un aperçu local. Une erreur à ce stade ne prouve aucun refus du serveur. En particulier, une note privée par défaut ne figure pas dans « Notes partagées ». Oscar signale maintenant ce cas sans demander une déconnexion. La cause exacte du blocage observé reste inconnue. Aucun ajout réel n’a été confirmé. Garde le niveau de confidentialité prévu et ne relance pas une opération incertaine.

## Premier essai par le propriétaire du compte

1. [Installe la bêta](https://renaud-bxl.github.io/Oscar-IA/install.html) correspondant à ton système et respecte les contrôles de sécurité. Utilise un projet fictif dans un dossier vide pour commencer.
2. Dans **Intelligence**, ouvre **Second Brain** juste sous **Catalogue IA**. Tu y trouveras une présentation du service, une illustration fictive, le lien public et un champ de clé masqué. Pour un parcours sans réseau, sélectionne **Essayer hors ligne** avant de saisir quoi que ce soit. La simulation utilise un exemple local et ne valide pas la route.
3. Pour la vérification volontaire, utilise uniquement ta clé personnelle Oscar fournie par Second Brain. Ne mets jamais une clé administrateur Base44, un jeton OAuth ou une clé Muse dans ce champ. Coche **Rechercher et consulter des souvenirs**, **Ajouter des éléments sélectionnés** ou les deux. Aucun choix n’est coché au départ. Autorise la vérification, puis clique sur **Vérifier et connecter**. Seule la clé est envoyée avec la demande de vérification. Aucune note, recherche ou création ne part à cette étape.
4. Vérifie les deux droits renvoyés. Une clé acceptée peut avoir les deux droits fermés. Dans ce cas, l’interface ne propose aucun transfert. Oscar active uniquement les droits à la fois choisis et accordés. Modifier la sélection ou la clé annule l’accord. Pour changer les droits demandés après connexion, déconnecte-toi puis reconnecte-toi.
5. Le serveur détermine le cerveau à partir de la clé. Oscar ne fournit aucun identifiant de compte, de cerveau ou d’assistant dans le corps des requêtes. Le contrat de vérification ne donne pas le nom ou l’identifiant du propriétaire. **Vérifie toi-même le compte qui a émis la clé avant tout partage.** La réponse de connexion doit contenir exactement les quatre champs annoncés, sans doublons, et identifier Oscar. L’attribution effectivement inscrite dans le journal reste à confirmer dans Second Brain.

La clé reste uniquement en mémoire dans le moteur, au plus 30 minutes. Le champ masqué est vidé après soumission. Déconnecter ou quitter supprime la session locale. Une révocation permanente doit se faire dans Second Brain. Aucun enregistrement de clé dans le projet, les préférences, les journaux ou le trousseau. Il n’existe aucune synchronisation automatique.

## Comprendre le résultat de connect

- **HTTP 200** affiche les booléens can_read et can_write fournis par la route avec l’heure du dernier contrôle. Si aucun droit demandé n’est accordé, la clé est effacée et aucune session ne reste active. **Vérifier de nouveau** ouvre un champ vide. Rien ne repart sans nouvel accord.
- **HTTP 401** indique que la clé n’a pas été acceptée. Aucun droit ne peut en être déduit.
- **HTTP 403** indique que cette opération est refusée. Oscar ne généralise pas ce refus aux autres actions.
- **Réponse non conforme** ou indisponibilité laisse les droits indéterminés. Vérifie le contrat côté service. L’absence de propriétaire dans la réponse de connexion est prévue.
- En cas d’écart entre les options du site et deux valeurs false, vérifier côté service la correspondance entre clé Oscar, autorisations enregistrées et déploiement. Ne jamais transmettre de clé, de journal réseau ou de contenu de souvenir.

## Vérifier uniquement les droits, sans ouvrir de session

Ce contrôle ponctuel est indépendant de la connexion normale. Utilise-le seulement si tu disposes d’une clé Oscar dédiée à la lecture. Ne copie la clé dans aucun message, fichier, script ou terminal.

1. Ouvre **Intelligence → Second Brain → Tester une clé en lecture seule**. Le nouveau champ est vide. Aucune clé saisie précédemment n’est reprise.
2. Saisis la clé dans ce champ masqué. Coche l’autorisation puis clique sur **Vérifier sans connecter** pour envoyer une unique requête HTTPS à la route Oscar. Son corps ne contient que `{"action":"connect"}`.
3. Le test exige `ok=true`, l’assistant Oscar ou Oscar IA et les deux droits booléens. Seuls `can_read=true` et `can_write=false` donnent un résultat positif. Une réponse ambiguë ou des droits plus larges échouent à ce contrôle. Il n’y a ni appel à search ou remember, ni ouverture de session, ni relance automatique.
4. Si le service ne permet pas de limiter une clé à la lecture, demander cette possibilité à Second Brain. Aucune clé à double droit ne doit être utilisée pour valider la restriction côté serveur. Le contrôle observe une déclaration et ne prouve ni le fonctionnement d’une recherche ni l’interdiction effective d’écrire.

## Accès disponibles dans la connexion normale

| Accès demandés | Aucun droit accordé | Lecture accordée | Ajout accordé | Les deux accordés |
|---|---|---|---|---|
| Lecture | Aucun | Lecture | Aucun | Lecture |
| Ajout | Aucun | Aucun | Ajout | Ajout |
| Lecture et ajout | Aucun | Lecture | Ajout | Lecture et ajout |

Avec les deux accès, ouvre un projet de test et passe d’une action à l’autre via **Retour**. La clé reste dans la même session. Chaque recherche et chaque ajout exigent leur propre validation. La vérification des droits est renouvelée avant chaque opération. Toute modification des droits, même une extension, interrompt la session. Le raccourci de consultation privée depuis une mission reste réservé à la lecture.

## Choisir les données

Ouvre ou crée un projet hors démonstration. Dans **Connecter Second Brain**, avec le droit d’ajout, sélectionne **Choisir les éléments du projet**. Les trois familles sont les connaissances d’Oscar, les décisions des IA et les créations textuelles. Choisis les catégories pour voir l’aperçu local, puis coche chaque élément à envoyer. Confirme séparément les notes privées. L’accord porte sur ce lot, pour une seule utilisation et cinq minutes au maximum.

| Catégorie | Champs disponibles dans les structures du projet Oscar |
|---|---|
| Projet | Nom et brief |
| Équipe | Nom ou identifiant des participants, mode et modèle |
| Notes partagées | Titre, texte et liens inclus dans le texte, sans visite des liens |
| Notes privées | Titre et texte avec accord distinct |
| Missions terminées | Date, brief, état validé ou bloqué et synthèse |
| Décisions des IA | Tâches, auteur, contrôleur, état, corrections et validations identifiables dans les événements de la tâche |
| Créations textuelles | Nom simple et contenu déjà intégrés dans une mission validée |

Oscar prend uniquement les champs du tableau. Les photos, films, autres fichiers du disque, conversations externes, clés, réglages, chemins locaux et journaux bruts restent hors de la sélection. Les créations sont les livrables textuels intégrés aux missions validées. Les décisions sont les états des tâches et les retours du contrôleur identifiables dans les événements. Le filtre bloque un texte suspect ou invalide sans le tronquer. Il peut se tromper. Relis le contenu, en particulier les notes et les liens.

**Limites locales** — 30 entrées par aperçu, 100 caractères par titre et 4 000 par contenu. Une sélection trop longue ou sensible doit être réduite. Le thème envoyé est `projects`. Les notes privées portent la marque `sensitive`. Cette marque ne garantit pas à elle seule une restriction d’accès sur le service. Le service annonce 2 tokens par recherche et 1 par nouvel ajout. La facturation réelle reste à vérifier.

Le droit est revérifié avant chaque ajout. Une réponse ambiguë interrompt le lot. Un nouvel essai peut créer un doublon ou consommer du quota. Aucun renvoi automatique. Le récapitulatif distingue les éléments confirmés, les doublons signalés, les éléments restants et une éventuelle écriture à vérifier. Les entrées confirmées dans cette session sont écartées des aperçus suivants. Fermer pendant l’envoi interrompt les demandes suivantes. Un ajout déjà reçu ne peut pas être annulé depuis Oscar.

En lecture, saisis un mot-clé, relis-le et confirme la recherche. Oscar demande au plus dix résultats. Aucun souvenir de ce parcours ne rejoint une IA ou un plan, même depuis l’écran de mission. Le format annoncé comprend memories, count, next_cursor et has_more. Oscar utilise uniquement les titres et contenus textuels reconnus de la première page et ne transmet aucun curseur aux IA. Une réponse non reconnue arrête la session.

## Contrat technique reçu et limites

Seule la version de bureau expose la connexion personnelle. La destination est fixée dans `second-brain-personal.mjs` à `https://second-brain.yconlab.net/api/public-routes/oscar`. Les requêtes utilisent POST JSON et l’en-tête X-Oscar-Key. Préfixe os_ puis 48 chiffres hexadécimaux. Aucun suivi de redirection, envoi de cookie ou repli vers une route Muse ou MCP.

| Action | Données envoyées en plus de la clé et de l’action | Réponse contrôlée |
|---|---|---|
| connect | Aucune | ok, assistant Oscar, can_read et can_write booléens |
| search | query confirmée de 1 à 120 caractères et limit de 10 | memories, count, next_cursor, has_more. Chaque entrée doit fournir content et peut fournir title. Les variantes results et items exigent ok et assistant. |
| remember | title, content, theme et sensitive | id, title, duplicate et stored_at. Un reçu ambigu ne vaut pas confirmation. |

Pour search et remember, les champs ok et assistant sont vérifiés dès qu’ils sont présents. Les réponses de production restent à confirmer. Le service annoncé admet 140 caractères pour le titre, 8 000 pour le contenu et jusqu’à 50 résultats. Cette version reste dans les limites plus basses décrites ci-dessus. Elle ne demande ni pagination, ni tags, ni suppression. L’accès MCP et OAuth reste désactivé.

**À vérifier volontairement dans un second temps** — refus d’un droit manquant, réponse de recherche, ajout d’un seul texte fictif, attribution dans le journal Oscar, isolation de deux comptes de test, détection des doublons et effet d’une révocation. N’effectuer chaque étape qu’avec l’accord de la personne concernée.

## État de MCP et OAuth

**L’écran « Avancé · MCP / OAuth » affiche un état local.** Dans cet aperçu, le bouton d’autorisation n’existe pas et le moteur refuse la découverte et l’autorisation. La clé Oscar ne quitte jamais le connecteur HTTPS pour être présentée comme un jeton OAuth. Aucune découverte de serveur ni vérification de droits réelle n’a eu lieu pendant les essais.

| Composant | État vérifié dans les sources |
|---|---|
| `bridge.mjs`, `second-brain-personal.mjs` | L’application de bureau raccorde le connecteur personnel. POST JSON, destination fixe et clé Oscar dans l’en-tête dédié. Vérification du droit avant chaque recherche et avant chaque ajout. |
| `second-brain-oauth.mjs` | Le code prévoit un client public préenregistré, le navigateur système, un retour HTTP sur boucle locale, un contrôle de l’état, PKCE S256 et un jeton en mémoire. Aucun client réel configuré. |
| `second-brain-mcp.mjs` | Client Streamable HTTP limité à la version 2025-11-25. POST JSON-RPC avec réponse JSON ou SSE. Aucun flux SSE historique autonome. Inventaire paginé et schémas contrôlés avant un appel d’outil. Essais sur réponses synthétiques. |
| `second-brain-policy.mjs` | Les deux profils approuvés valent `null`. Les portées `oscar:read` et `oscar:create` et les outils attendus sont des exigences du client. Leur existence sur le serveur n’est pas établie. |
| `simulation.mjs`, `second-brain-link.mjs` | Le prototype d’inventaire par inscription dynamique est distinct. Désactivé, aucun navigateur ni transport réel fourni. Le prototype s’arrête à la liste des outils. Ne pas l’activer avec des portées implicites ou excessives. |

Pour une future ouverture du MCP, vérifier l’émetteur, l’audience, les scopes demandés et accordés, l’isolation des comptes, la liste complète des outils et les schémas. Le serveur doit imposer les limites sur les opérations et les destinataires. Refuser les droits par défaut inconnus, les outils supplémentaires, les droits de modification ou de suppression et les autorisations trop larges. Vérifier séparément l’idempotence de la création.

Les indicateurs HTTP `can_read` et `can_write` sont déclaratifs. Le choix de mode restreint Oscar, sans modifier la clé sur le serveur. Le contrat ne permet pas de confirmer l’identité du propriétaire. La vérification réelle du fournisseur, des droits et de l’attribution des données reste à faire par le titulaire. Ne fournir ni clé, ni capture de clé, ni journal d’authentification.
