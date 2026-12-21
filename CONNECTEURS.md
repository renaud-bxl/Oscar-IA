# Brancher les IA dans OSCAR IA

Pour la clé Oscar dédiée, utilise **Connecter Second Brain** dans l’application de bureau. La connexion réelle a réussi dans l’Aperçu 5. Les résultats de recherche et les ajouts restent à vérifier. Pour les essais isolés, ouvre **Oscar-Simulation.command**. Les nouveaux agents sont exclus de la connexion automatique. Voir les [prérequis GenCode et Muse Code](CLIENTS-CLI.md), [les simulations Meta](MUSE.md) et [la mémoire facultative Second Brain](SECOND-BRAIN.md). Les instructions suivantes concernent uniquement le mode normal.

## Aperçu de bureau

| Accès | Comment le vérifier | Limite |
|---|---|---|
| Muse et Genspark Router | **Connexions IA → API → Tester** avec une clé de session. Pour Router, indique l’identifiant exact du modèle. | Une réponse valide le modèle testé. Aucune clé n’est reprise de l’environnement pour ces deux fournisseurs. |
| Muse Code et GenCode | **CLI → Connecter** si le client est admissible. | L’ouverture du client n’autorise aucune mission. |
| Manus | **Manus → Vérifier la clé** puis vérification séparée de la consigne et du coût. | Tâches autonomes uniquement. CLI non confirmée. |
| Second Brain | **Connecter Second Brain** puis la lecture, l’ajout ou les deux et une autorisation explicite. | Vérification sans lecture, aucun envoi automatique. |

L’aperçu macOS n’utilise pas le trousseau des connexions existantes. Les tests de ces nouveautés reposent sur des réponses fictives. Les fonctionnalités décrites ci-dessous concernent les autres connecteurs.

## Connecter mes IA

Sur l’accueil, clique sur **Connecter mes IA**. Oscar envoie un court test à chaque client compatible détecté, sans transmettre le contenu du projet. Oscar teste aussi un modèle par moteur local disponible. Il annonce les modèles susceptibles d’être chargés en mémoire avant le test. Les clients qui répondent rejoignent ton équipe par défaut, dans la limite de six IA. Tes projets existants et tes choix d’API sont conservés. Les tests peuvent consommer du quota.

Si un bouton **Se connecter** apparaît, clique dessus et valide la demande du fournisseur. Oscar reteste uniquement cette connexion. Une application de discussion installée ne donne pas forcément accès à son compte depuis Oscar. Ouvre **Connexions IA** pour voir quel client est requis. Pour Mistral, Oscar propose aussi d’installer Vibe ACP sur macOS ou Linux si `uv` est disponible.

## Clés API facultatives

Configure les clés dans OSCAR pour la session en cours ou lance le serveur avec les variables d’environnement ci-dessous. Dans les applications de bureau, la mémorisation est facultative. Oscar utilise le trousseau sur macOS ou le stockage protégé du système via Electron sur Windows et Linux quand il est disponible. La version navigateur reste limitée à la session. Pour retirer une clé enregistrée, ouvre Connexions IA puis Clé. Oscar ne sauvegarde aucune clé dans le projet. Un nom de modèle est proposé pour chaque API. Tu peux le remplacer par un identifiant autorisé sur ton compte. L’inventaire vérifie la présence de la clé ou du programme. Il ne valide ni le compte, ni le quota, ni le modèle avant le premier appel.

| IA | Variable pour l’API | Autre mode pris en charge |
| --- | --- | --- |
| [OpenAI](https://developers.openai.com/api/docs/quickstart) | `OPENAI_API_KEY` | [Codex](https://developers.openai.com/codex/noninteractive) déjà connecté, avec le compte pris en charge par Codex. Le modèle `default` laisse le choix au client. |
| [Claude](https://platform.claude.com/docs/en/api/messages/create) | `ANTHROPIC_API_KEY` | [Claude Code](https://code.claude.com/docs/en/cli-reference) avec son compte ou en mode API avec clé, sans outils. |
| [Gemini](https://aistudio.google.com/docs/get-started) | `GEMINI_API_KEY` | Antigravity avec son compte Google ou [Gemini API CLI](https://aistudio.google.com/docs/cli) avec la clé ou le trousseau configuré par `gemini-api configure`. |
| [Mistral](https://docs.mistral.ai/inference/conversations/chat-completion) | `MISTRAL_API_KEY` | Vibe ACP avec son compte (expérimental) ou [Vibe Code](https://docs.mistral.ai/vibe/code/cli/work-with-cli) récent avec la même clé et les outils désactivés. |
| [DeepSeek](https://api-docs.deepseek.com/) | `DEEPSEEK_API_KEY` | DeepSeek Harness avec son compte (expérimental). |

Les applications graphiques sont détectées à quelques emplacements courants. OSCAR ne pilote pas leurs fenêtres, ne lit pas leurs discussions et ne récupère pas leurs cookies. Un client installé localement peut envoyer les demandes à un service distant et les appels peuvent être facturés. Les [conditions d’Anthropic](https://code.claude.com/docs/en/legal-and-compliance) imposent notamment des limites sur l’usage des identifiants d’abonnement dans les intégrations tierces.

## Clients en ligne de commande

Oscar recherche `codex`, `claude`, `agy`, `dsh`, `vibe-acp`, `gemini-api` et `vibe` dans le PATH et dans le dossier utilisateur `.local/bin`. Sur macOS, il recherche également les programmes Homebrew et le client intégré à Codex.app. Sous Windows, il recherche les exécutables .exe. Les lanceurs .cmd et .bat ne sont pas exécutés.

Chaque appel démarre dans un dossier temporaire, hors du projet, et reçoit le texte sur son entrée standard. Le client Codex travaille en lecture seule avec les commandes, les extensions et les connecteurs désactivés. OSCAR n’envoie pas la clé OpenAI au processus Codex. La configuration et l’authentification propres à chaque client restent sous ton contrôle.

## Modèles sur cet ordinateur

- **OSCAR Local** exécute le fichier GGUF sélectionné via llama.cpp. Il utilise un serveur sur une adresse de bouclage avec un jeton de session ou le mode direct du moteur.
- **Ollama** doit répondre sur `127.0.0.1:11434`. OSCAR filtre les modèles indiqués comme distants par l’inventaire. Active aussi le [mode local uniquement](https://docs.ollama.com/faq) d’Ollama pour un projet confidentiel.
- **LM Studio** doit servir son API compatible OpenAI sur `127.0.0.1:1234`. Renseigne `LM_API_TOKEN` uniquement si ton serveur exige un jeton. Vérifie que le modèle fonctionne localement et sans relais distant.

## Confidentialité et limites

Chaque IA de l’équipe peut recevoir le brief, les notes partagées, les décisions et les productions des autres IA. Pour un projet hors ligne, sélectionne uniquement des moteurs locaux de confiance. La présence d’un seul fournisseur distant suffit à lui transmettre le contexte partagé.

Chaque requête a un délai maximal de quatre minutes. Les appels HTTP aux API distantes demandent jusqu’à 4 096 jetons de sortie, les moteurs HTTP locaux jusqu’à 2 048. Les clients en ligne de commande et les modèles peuvent appliquer d’autres plafonds. Une mission déclenche plusieurs échanges, y compris les contrôles et les reprises. Vérifie tes quotas avant de lancer un essai.
