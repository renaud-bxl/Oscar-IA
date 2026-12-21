Oscar IA  |  {version}  |  Linux x64  |  Édition locale pour navigateur

FRANÇAIS

Édition de test x64. Utilise uniquement les lanceurs fournis. Le profil de
test se trouve dans ~/.oscar-ia-portable-{version}. L’index des projets,
les préférences et le catalogue local sont distincts de la version de bureau.
Garde uniquement des données fictives dans cette édition. Ne sélectionne pas
un projet existant. Les variables de ton environnement et les services locaux
peuvent rester accessibles. Ce profil séparé ne constitue pas un bac à sable.

Second Brain fonctionne en simulation. La connexion personnelle et le
diagnostic de clé exigent l’application de bureau. Ne saisis aucune clé.

1. Extrais tout le ZIP. Installe Node.js 22 ou plus récent si nécessaire.
   Utilise les paquets de ta distribution ou la version LTS de https://nodejs.org/.
2. Ouvre un terminal dans le dossier contenant install.sh et lance
   sh install.sh
3. Ouvre Oscar IA depuis le menu des applications. Garde le terminal
   ouvert. Si ton navigateur ne s’ouvre pas, copie le lien de session affiché
   dans le terminal. Garde ce lien privé. Ctrl+C arrête Oscar.

Pour une utilisation sans installation, garde le dossier complet et lance
sh Start.sh
Cette version utilise un serveur local sur 127.0.0.1. La simulation fonctionne
hors ligne. Les IA distantes reçoivent les informations que tu leur envoies.
Le contrôle des autres fenêtres reste limité à la démonstration intégrée.
Pour le choix graphique des dossiers, Zenity est facultatif.

L’installation refuse de remplacer un dossier ou raccourci existant.
Pour désinstaller, ferme Oscar puis retire uniquement les deux éléments
indiqués ci-dessous. Garde les projets en dehors du dossier de l’application.

ENGLISH

Test edition for x64. Use the supplied launchers only. The test profile is
~/.oscar-ia-portable-{version}. The project index, preferences and
local catalog are separate from the desktop version. Use fictional data
only. Do not select an existing project. Environment variables and local
services may remain accessible. This separate profile is not a sandbox.

Second Brain runs in demo mode. Personal sign-in and the key check require
the desktop app. Do not enter credentials.

1. Extract the complete ZIP. If needed, install Node.js 22 or newer using
   your distribution packages or the LTS release from https://nodejs.org/.
2. Open a terminal in the folder containing install.sh and run
   sh install.sh
3. Open Oscar IA from the applications menu. Keep the terminal open.
   If your browser does not open, copy the session link from the terminal
   into your browser. Keep it private. Press Ctrl+C to stop.

For portable use, keep the full folder and run
sh Start.sh
This edition serves the app locally on 127.0.0.1. The demo works offline.
Remote AI services receive the information you send them. Desktop control
is limited to the built-in exercise. Zenity is optional for folder selection.

The installer refuses to replace existing folders or shortcuts. To uninstall,
close Oscar and remove only the following two items. Store projects elsewhere.

~/.local/share/oscar-ia
~/.local/share/applications/oscar-ia.desktop
