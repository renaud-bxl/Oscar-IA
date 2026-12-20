# Catalogue local

Le catalogue contient 15 fichiers GGUF quantifiés en Q4_K_M. La liste et les estimations de mémoire fonctionnent hors ligne. Seules les actions d’ouverture d’une fiche ou de téléchargement nécessitent une connexion à Hugging Face.

1. Consulte la taille du fichier, la mémoire estimée et la licence sur la fiche du modèle. La mémoire réellement utilisable dépend des autres applications. [Le guide du moteur](MOTEUR.md) explique le calcul.
2. Télécharge un modèle à la fois. Oscar vérifie que le disque dispose de la place nécessaire avec 256 Mio de marge.
3. Une fois le fichier vérifié, active-le dans Oscar Local, puis choisis Oscar Local dans l’équipe du projet. Les téléchargements n’installent aucun exécutable. Pour lancer le modèle, installe une version compatible de llama.cpp.
4. Si le réseau se coupe, relance le téléchargement du même modèle. Oscar reprend le fichier incomplet quand le serveur accepte la reprise. Si le serveur renvoie le fichier entier, Oscar repart de zéro. Une annulation volontaire efface le transfert en cours.

## Fichiers sélectionnés

Les liens donnent accès aux fichiers d’origine, aux fiches des dépôts et aux licences indiquées par leurs éditeurs. Les tailles en Gio sont arrondies au centième à partir du nombre exact d’octets. Les catégories proposent un usage principal. Le modèle peut convenir à d’autres tâches.

| Modèle | Dépôt | Usage | Gio | Licence indiquée |
| --- | --- | --- | ---: | --- |
| [Qwen3 0.6B](https://huggingface.co/unsloth/Qwen3-0.6B-GGUF/blob/main/Qwen3-0.6B-Q4_K_M.gguf) | unsloth | Conversation | 0,37 | Apache-2.0 |
| [Qwen2.5 0.5B Instruct](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/blob/main/qwen2.5-0.5b-instruct-q4_k_m.gguf) | Qwen | Conversation | 0,46 | Apache-2.0 |
| [Qwen2.5 Coder 1.5B Instruct](https://huggingface.co/Qwen/Qwen2.5-Coder-1.5B-Instruct-GGUF/blob/main/qwen2.5-coder-1.5b-instruct-q4_k_m.gguf) | Qwen | Code | 1,04 | Apache-2.0 |
| [DeepSeek R1 Distill Qwen 1.5B](https://huggingface.co/unsloth/DeepSeek-R1-Distill-Qwen-1.5B-GGUF/blob/main/DeepSeek-R1-Distill-Qwen-1.5B-Q4_K_M.gguf) | unsloth | Raisonnement | 1,04 | Apache-2.0 |
| [Llama 3.2 3B Instruct](https://huggingface.co/bartowski/Llama-3.2-3B-Instruct-GGUF/blob/main/Llama-3.2-3B-Instruct-Q4_K_M.gguf) | bartowski | Conversation | 1,88 | Llama 3.2 Community License |
| [Qwen3 4B](https://huggingface.co/Qwen/Qwen3-4B-GGUF/blob/main/Qwen3-4B-Q4_K_M.gguf) | Qwen | Conversation | 2,33 | Apache-2.0 |
| [Qwen2.5 Coder 7B Instruct](https://huggingface.co/Qwen/Qwen2.5-Coder-7B-Instruct-GGUF/blob/main/qwen2.5-coder-7b-instruct-q4_k_m.gguf) | Qwen | Code | 4,36 | Apache-2.0 |
| [DeepSeek R1 Distill Qwen 7B](https://huggingface.co/unsloth/DeepSeek-R1-Distill-Qwen-7B-GGUF/blob/main/DeepSeek-R1-Distill-Qwen-7B-Q4_K_M.gguf) | unsloth | Raisonnement | 4,36 | Apache-2.0 |
| [Qwen3 8B](https://huggingface.co/Qwen/Qwen3-8B-GGUF/blob/main/Qwen3-8B-Q4_K_M.gguf) | Qwen | Conversation | 4,68 | Apache-2.0 |
| [Mistral NeMo Instruct 2407](https://huggingface.co/bartowski/Mistral-Nemo-Instruct-2407-GGUF/blob/main/Mistral-Nemo-Instruct-2407-Q4_K_M.gguf) | bartowski | Conversation | 6,96 | Apache-2.0 |
| [DeepSeek R1 Distill Qwen 14B](https://huggingface.co/unsloth/DeepSeek-R1-Distill-Qwen-14B-GGUF/blob/main/DeepSeek-R1-Distill-Qwen-14B-Q4_K_M.gguf) | unsloth | Raisonnement | 8,37 | Apache-2.0 |
| [Qwen3 14B](https://huggingface.co/Qwen/Qwen3-14B-GGUF/blob/main/Qwen3-14B-Q4_K_M.gguf) | Qwen | Conversation | 8,38 | Apache-2.0 |
| [Mistral Small 3.1 Instruct 2503](https://huggingface.co/unsloth/Mistral-Small-3.1-24B-Instruct-2503-GGUF/blob/main/Mistral-Small-3.1-24B-Instruct-2503-Q4_K_M.gguf) | unsloth | Conversation | 13,35 | Apache-2.0 |
| [Qwen3 Coder 30B A3B Instruct](https://huggingface.co/unsloth/Qwen3-Coder-30B-A3B-Instruct-GGUF/blob/main/Qwen3-Coder-30B-A3B-Instruct-Q4_K_M.gguf) | unsloth | Code | 17,28 | Apache-2.0 |
| [Qwen3 32B](https://huggingface.co/unsloth/Qwen3-32B-GGUF/blob/main/Qwen3-32B-Q4_K_M.gguf) | unsloth | Raisonnement | 18,40 | Apache-2.0 |

Pour les modèles adaptés ou distillés, consulte aussi la fiche du modèle d’origine avant tout usage ou redistribution. Oscar utilise ces poids en mode texte. Les performances et la prise en charge des architectures dépendent de la version de llama.cpp.

## Vérification et stockage

- Le dossier par défaut est `~/.oscar-ia/models` sur macOS et Linux, ou `%USERPROFILE%\.oscar-ia\models` sous Windows. L’inventaire détecte aussi les modèles de même nom et de même taille arrondie dans les autres dossiers connus. Cette détection ne vérifie pas à nouveau l’intégralité des fichiers importés.
- Oscar vérifie le pointeur public Git LFS du chemin exact, puis compare sa taille et son empreinte SHA-256 aux valeurs inscrites dans le catalogue. Si le dépôt remplace les poids, le transfert est refusé jusqu’à mise à jour du catalogue.
- Les adresses acceptées sont limitées à Hugging Face et à ses [hôtes de téléchargement](https://huggingface.co/docs/hub/models-downloading). Chaque redirection HTTPS est vérifiée. Le téléchargement est public, sans clé API et sans envoi du projet.
- Le fichier est écrit progressivement. Oscar vérifie le nombre d’octets, l’empreinte SHA-256 et la signature de format GGUF avant de créer le nom définitif. Un fichier existant est conservé. Cette opération requiert la prise en charge des liens physiques dans le dossier des modèles, disponible notamment sur APFS, NTFS et ext4.
- En cas d’interruption réseau, la reprise utilise un fichier caché `.oscar-…part`. Un arrêt brutal de l’application peut laisser un fichier temporaire `.oscar-…tmp`. Ces fichiers sont ignorés par le moteur.

Les tests hors ligne de `test/store.test.mjs` emploient des réponses simulées et un fichier de 512 octets. Ils ne téléchargent aucun modèle.
