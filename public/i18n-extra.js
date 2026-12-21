;(() => {
  'use strict'
  const words = window.extraWords = {
    'Second Brain · sélection expirée ou modifiée. Vérifie à nouveau l’aperçu.':['Second Brain · selection expired or changed. Review the preview again.','Second Brain · selectie verlopen of gewijzigd. Controleer het voorbeeld opnieuw.'],
    'Second Brain · accès non vérifié ou trop large. Connexion bloquée.':['Second Brain · access is unverified or too broad. Connection blocked.','Second Brain · toegang is niet geverifieerd of te ruim. Verbinding geblokkeerd.'],
    'Second Brain · accès non vérifié.':['Second Brain · access is unverified.','Second Brain · toegang is niet geverifieerd.'],
    'Second Brain · données non conformes. Opération bloquée.':['Second Brain · unexpected data. Operation blocked.','Second Brain · onverwachte gegevens. Actie geblokkeerd.'],
    'Second Brain · identifiant sensible possible. Retire-le avant de continuer.':['Second Brain · possible credentials detected. Remove them before continuing.','Second Brain · mogelijk gevoelige inloggegevens gevonden. Verwijder ze voor je doorgaat.'],
    'Second Brain · limite cumulée de 4 000 caractères avec les notes partagées.':['Second Brain · 4,000 characters maximum including shared notes.','Second Brain · maximaal 4.000 tekens inclusief gedeelde notities.'],
    'Second Brain · titre ou texte invalide. Maximum 4 000 caractères par note.':['Second Brain · invalid title or text. Maximum 4,000 characters per note.','Second Brain · ongeldige titel of tekst. Maximaal 4.000 tekens per notitie.'],
    'Second Brain · envoi non confirmé. Vérifie la destination avant tout nouvel essai.':['Second Brain · delivery unconfirmed. Check the destination before trying again.','Second Brain · verzending niet bevestigd. Controleer de bestemming voordat je het opnieuw probeert.'],
    'Second Brain · session interrompue. Vérifie les droits et reconnecte-toi.':['Second Brain · session interrupted. Check permissions and reconnect.','Second Brain · sessie onderbroken. Controleer de rechten en maak opnieuw verbinding.'],
    'Second Brain · souvenir interdit à au moins un participant de cette mission.':['Second Brain · at least one mission participant cannot access this memory.','Second Brain · minstens één deelnemer aan deze opdracht heeft geen toegang tot deze herinnering.'],
    'Confirme le partage de cette note privée.':['Confirm sharing this private note.','Bevestig het delen van deze privénotitie.'],
    'Second Brain · précise un terme de recherche (120 caractères maximum).':['Second Brain · enter a search term (up to 120 characters).','Second Brain · geef een zoekterm op (maximaal 120 tekens).'],
    'Second Brain · choisis de 1 à 3 souvenirs.':['Second Brain · choose 1 to 3 memories.','Second Brain · kies 1 tot 3 herinneringen.'],
    'Second Brain · opération en cours.':['Second Brain · operation in progress.','Second Brain · bewerking bezig.'],
    'Second Brain · équipe non autorisée.':['Second Brain · team not authorized.','Second Brain · team niet toegelaten.'],

    'Projet':['Project','Project'],
    'Note':['Note','Notitie'],
    'IA':['AI','AI'],
    'Tâche':['Task','Taak'],
    'Fichier':['File','Bestand'],
    'Sans titre':['Untitled','Naamloos'],
    'Ajoute une note pour commencer à relier tes idées.':['Add a note to start linking your ideas.','Voeg een notitie toe om je ideeën met elkaar te verbinden.'],
    'Graphe du projet. Flèches pour naviguer, + et − pour zoomer, 0 pour recadrer.':['Project graph. Use the arrow keys to navigate, + and − to zoom and 0 to fit the graph.','Projectgrafiek. Gebruik de pijltjestoetsen om te navigeren, + en − om te zoomen en 0 om alles in beeld te brengen.'],
    'Zoom arrière':['Zoom out','Uitzoomen'],
    'Zoom avant':['Zoom in','Inzoomen'],
    'Tout afficher':['Show all','Alles tonen'],

    'Pilote':['Copilot','Copiloot'],
    'Mode du pilote':['Copilot mode','Copilootmodus'],
    'Mon Mac':['My Mac','Mijn Mac'],
    'Exercice':['Practice','Oefening'],
    'Objectif':['Goal','Doel'],
    'Arrêter':['Stop','Stoppen'],
    'Dicter':['Dictate','Dicteren'],
    'Par exemple, cherche les photos de Bruxelles.':['For example, find photos of Brussels.','Zoek bijvoorbeeld de foto’s van Brussel.'],
    'Cherche les photos de Bruxelles puis active le filtre Favoris.':['Find photos of Brussels, then turn on the Favorites filter.','Zoek de foto’s van Brussel en schakel de filter Favorieten in.'],
    'Essaie Bruxelles, Gand ou Ostende, avec ou sans favoris.':['Try Brussels, Ghent or Ostend, with or without the Favorites filter.','Probeer Brussel, Gent of Oostende, met of zonder de filter Favorieten.'],
    'La dictée peut utiliser le service vocal du navigateur.':['Dictation may use your browser’s speech service.','Dicteren kan de spraakdienst van je browser gebruiken.'],
    'Le navigateur peut transmettre ta voix au service de reconnaissance vocale. Commencer la dictée de l’objectif ?':['Your browser may send audio to its speech recognition service. Start dictating your goal?','Je browser kan je stem naar de spraakherkenningsdienst sturen. Wil je je doel dicteren?'],
    'Dictée indisponible. Saisis ton objectif au clavier.':['Dictation is unavailable. Type your goal instead.','Dicteren is niet beschikbaar. Typ je doel.'],
    'Application ouverte':['Open app','Geopende app'],
    'Choisis une fenêtre':['Choose a window','Kies een venster'],
    'Liste à charger':['Load the app list','Laad de lijst met apps'],
    'Actualiser':['Refresh','Vernieuwen'],
    'Lister':['List apps','Apps tonen'],
    'IA et modèle':['AI and model','AI en model'],
    'Aucun modèle disponible':['No models available','Geen modellen beschikbaar'],
    'Ajoute un modèle dans Connexions IA ou active Oscar Local.':['Add a model in AI connections or activate Oscar Local.','Voeg een model toe via AI-verbindingen of activeer Oscar Local.'],
    'Proposer une action':['Suggest an action','Actie voorstellen'],
    'Consulter une IA':['Ask an AI','AI raadplegen'],
    'Envoyer à une IA':['Send to an AI','Naar een AI sturen'],
    'Exercice guidé hors ligne. Aucune donnée envoyée, aucune application pilotée.':['Offline practice. No data is sent and no apps are controlled.','Offline oefening. Er worden geen gegevens verzonden en geen apps aangestuurd.'],
    'L’accès aux éléments de la fenêtre peut nécessiter l’autorisation Accessibilité de macOS.':['Reading window elements may require Accessibility permission in macOS.','Om de vensteronderdelen te lezen kan macOS toestemming voor toegankelijkheid vragen.'],
    'L’observation reste sur cet ordinateur.':['The preview stays on this computer.','De voorvertoning blijft op deze computer.'],
    'Vérifie l’aperçu. Seuls ton objectif et le texte affiché seront transmis au modèle local.':['Check the preview. Only your goal and the displayed text will be sent to the local model.','Controleer de voorvertoning. Alleen je doel en de getoonde tekst gaan naar het lokale model.'],
    'Vérifie l’aperçu. Seuls ton objectif et le texte affiché seront transmis au fournisseur distant. Des frais peuvent s’appliquer.':['Check the preview. Only your goal and the displayed text will be sent to the remote provider. Charges may apply.','Controleer de voorvertoning. Alleen je doel en de getoonde tekst gaan naar de externe aanbieder. Er kunnen kosten aan verbonden zijn.'],
    'Observe une fenêtre, examine la proposition et décide de chaque action.':['Inspect a window, review the suggestion and decide on each action.','Bekijk een venster, beoordeel het voorstel en beslis over elke actie.'],
    'Le contrôle des fenêtres est disponible dans l’application macOS. Entraîne-toi ici sur une photothèque fictive.':['Window control is available in the macOS app. Practise here with a sample photo library.','Vensters bedienen kan in de macOS-app. Oefen hier met een fictieve fotobibliotheek.'],
    'Réobserver':['Inspect again','Opnieuw bekijken'],
    'Observer':['Inspect','Bekijken'],
    'Aperçu de la fenêtre':['Window preview','Venstervoorvertoning'],
    'Aucune action effectuée':['No actions performed','Geen acties uitgevoerd'],
    'Pour commencer, clique sur « Observer ».':['Click “Inspect” to get started.','Klik op ‘Bekijken’ om te beginnen.'],
    'Aucune observation':['No preview yet','Nog geen voorvertoning'],
    'Réinitialiser':['Reset','Opnieuw instellen'],
    'Effacer l’aperçu':['Clear preview','Voorvertoning wissen'],
    'Photothèque simulée':['Sample photo library','Voorbeeldbibliotheek'],
    'Photothèque':['Photo library','Fotobibliotheek'],
    'Rechercher une ville':['Search for a city','Zoek een stad'],
    '★ Favoris':['★ Favorites','★ Favorieten'],
    'Bruxelles':['Brussels','Brussel'],
    'Gand':['Ghent','Gent'],
    'Ostende':['Ostend','Oostende'],
    'Palais de Justice':['Palace of Justice','Justitiepaleis'],
    'Le canal':['The canal','Het kanaal'],
    'Cinquantenaire':['Cinquantenaire Park','Jubelpark'],
    'Les quais':['The quays','De kaaien'],
    'Plage au crépuscule':['Beach at dusk','Strand in de schemering'],
    'Les dunes':['The dunes','De duinen'],
    'En attente d’observation':['Ready to inspect','Klaar om te bekijken'],
    'Choisis une fenêtre et clique sur « Observer » pour lire ses éléments accessibles.':['Choose a window and click “Inspect” to read its accessible elements.','Kies een venster en klik op ‘Bekijken’ om de toegankelijke onderdelen te lezen.'],
    'Texte exact partagé avec le modèle':['Exact text shared with the model','Exacte tekst die met het model wordt gedeeld'],
    'Vers le haut':['Up','Omhoog'],
    'Vers le bas':['Down','Omlaag'],
    'Vider le champ':['Clear field','Veld leegmaken'],
    'Fin de l’analyse':['Analysis complete','Analyse voltooid'],
    'Recommencer l’exercice':['Restart practice','Oefening opnieuw starten'],
    'Nouvel objectif':['New goal','Nieuw doel'],
    'Appliquer dans la démo':['Apply in demo','Toepassen in de demo'],
    'Autoriser cette action':['Allow this action','Deze actie toestaan'],
    'Refuser':['Reject','Weigeren'],
    'Cliquer':['Click','Klikken'],
    'Saisir':['Enter text','Tekst invoeren'],
    'Faire défiler':['Scroll','Scrollen'],
    'Objectif atteint':['Goal reached','Doel bereikt'],
    'Dans cet exercice, demande Bruxelles, Ostende, Gand ou les favoris.':['For this exercise, ask for Brussels, Ostend, Ghent or your favorites.','Vraag in deze oefening naar Brussel, Oostende, Gent of je favorieten.'],
    'Filtrer les photos sur la ville demandée.':['Filter photos by the requested city.','Filter de foto’s op de gevraagde stad.'],
    'Revenir à toutes les villes.':['Show all cities again.','Toon opnieuw alle steden.'],
    'Afficher uniquement les photos marquées d’une étoile.':['Show only starred photos.','Toon alleen foto’s met een ster.'],
    'Afficher aussi les photos sans étoile.':['Also show photos without a star.','Toon ook foto’s zonder ster.'],
    'Les filtres demandés sont actifs dans la photothèque de démonstration.':['The requested filters are active in the sample photo library.','De gevraagde filters zijn actief in de voorbeeldbibliotheek.'],
    'Aucun élément accessible. Vérifie la fenêtre et les autorisations.':['No accessible elements. Check the window and permissions.','Geen toegankelijke onderdelen. Controleer het venster en de machtigingen.'],
    'Aucun élément utilisable pour cette fenêtre.':['No usable elements in this window.','Geen bruikbare onderdelen in dit venster.'],
    'Proposition non reconnue. Observe de nouveau la fenêtre.':['Unrecognised suggestion. Inspect the window again.','Onbekend voorstel. Bekijk het venster opnieuw.'],
    'Action ou élément non autorisé.':['This action or element is not allowed.','Deze actie of dit onderdeel is niet toegestaan.'],
    'Direction de défilement inconnue.':['Unknown scroll direction.','Onbekende scrolrichting.'],
    'Saisie non autorisée. Utilise du texte simple.':['Input not allowed. Use plain text.','Invoer niet toegestaan. Gebruik platte tekst.'],
    'Sélectionne une application compatible.':['Choose a supported app.','Kies een ondersteunde app.'],
    'Indique ton objectif et observe la fenêtre.':['Enter your goal and inspect the window.','Voer je doel in en bekijk het venster.'],
    'Cet objectif est exclu du pilote. Choisis une opération de navigation ou de recherche.':['Copilot cannot perform this task. Choose a navigation or search task.','De copiloot mag deze taak niet uitvoeren. Kies een navigatie- of zoekopdracht.'],
    'Connecte d’abord un modèle.':['Connect a model first.','Verbind eerst een model.'],
    'Le contenu de la fenêtre a changé. Observe-la à nouveau avant toute action.':['The window has changed. Inspect it again before taking any action.','Het venster is gewijzigd. Bekijk het opnieuw voordat je een actie uitvoert.'],
    'Action simulée.':['Action simulated.','Actie gesimuleerd.'],
    'Action effectuée. Vérifie le nouvel aperçu.':['Action performed. Check the updated preview.','Actie uitgevoerd. Controleer de nieuwe voorvertoning.'],
    'Proposition refusée. Aucune action effectuée.':['Suggestion rejected. No action was taken.','Voorstel geweigerd. Er is geen actie uitgevoerd.'],
    'Recherche des applications…':['Looking for apps…','Apps zoeken…'],
    'Lecture des éléments accessibles…':['Reading accessible elements…','Toegankelijke onderdelen lezen…'],
    'Préparation d’une proposition…':['Preparing a suggestion…','Voorstel voorbereiden…'],
    'Action en cours…':['Performing action…','Actie uitvoeren…'],
    'Aucune application compatible. Ouvre une fenêtre puis actualise la liste.':['No supported apps found. Open a window and refresh the list.','Geen ondersteunde apps gevonden. Open een venster en vernieuw de lijst.'],

    'Observation ou action déjà en cours.':['An inspection or action is already in progress.','Er wordt al een venster bekeken of een actie uitgevoerd.'],
    'Application indisponible ou exclue. Actualise la liste.':['App unavailable or excluded. Refresh the list.','App niet beschikbaar of uitgesloten. Vernieuw de lijst.'],
    'Autorise OSCAR IA dans Réglages Système › Confidentialité et sécurité › Accessibilité, puis observe à nouveau.':['Allow OSCAR IA in System Settings › Privacy & Security › Accessibility, then inspect again.','Geef OSCAR IA toestemming via Systeeminstellingen › Privacy en beveiliging › Toegankelijkheid en bekijk het venster opnieuw.'],
    'Application indisponible.':['App unavailable.','App niet beschikbaar.'],
    'Pas de fenêtre principale accessible. Affiche la fenêtre et ferme les boîtes de dialogue.':['No accessible main window. Show the window and close any dialogs.','Geen toegankelijk hoofdvenster. Toon het venster en sluit de dialoogvensters.'],
    'Fenêtre sensible exclue du pilotage.':['Sensitive windows cannot be controlled.','Gevoelige vensters kunnen niet worden bediend.'],
    'Aucun élément accessible dans cette fenêtre.':['No accessible elements in this window.','Geen toegankelijke onderdelen in dit venster.'],
    'Action hors contexte. Observe à nouveau la fenêtre.':['The action no longer matches the window. Inspect it again.','De actie past niet meer bij het venster. Bekijk het opnieuw.'],
    'Élément modifié, indisponible ou sensible. Observe à nouveau la fenêtre.':['Element changed, unavailable or sensitive. Inspect the window again.','Onderdeel gewijzigd, niet beschikbaar of gevoelig. Bekijk het venster opnieuw.'],
    'Saisie refusée. Utilise du texte simple.':['Input rejected. Use plain text.','Invoer geweigerd. Gebruik platte tekst.'],
    'Défilement indisponible pour cet élément.':['This element does not support scrolling.','Je kunt niet scrollen in dit onderdeel.'],
    'Direction indisponible.':['Direction unavailable.','Richting niet beschikbaar.'],
    'Action non prise en charge.':['Unsupported action.','Niet-ondersteunde actie.'],
    'L’application n’a pas confirmé cette action. Vérifie la fenêtre.':['The app did not confirm the action. Check the window.','De app heeft de actie niet bevestigd. Controleer het venster.'],
    'Réponse illisible. Aucune action exécutée.':['Unreadable response. No action was taken.','Onleesbaar antwoord. Er is geen actie uitgevoerd.'],
    'Action non reconnue.':['Unknown action.','Onbekende actie.'],
    'Élément absent de la fenêtre.':['The element is missing from the window.','Het onderdeel ontbreekt in het venster.'],
    'Texte invalide.':['Invalid text.','Ongeldige tekst.'],
    'Direction inconnue.':['Unknown direction.','Onbekende richting.'],

    'Serveur local':['Local server','Lokale server'],
    'App · manuel':['App · manual','App · handmatig'],
    'application':['app','app'],
    'Clé renseignée. Accès vérifié au premier appel.':['Key provided. Access will be checked on the first request.','Sleutel ingevoerd. De toegang wordt bij de eerste aanvraag gecontroleerd.'],
    'Application détectée, sans pilotage automatique.':['App detected. Automatic control is unavailable.','App gevonden. Automatische bediening is niet beschikbaar.'],
    'Exécution locale directe, sans serveur.':['Running locally without a server.','Draait lokaal zonder server.'],
    'Modèle chargé sur cet ordinateur.':['Model loaded on this computer.','Model geladen op deze computer.'],
    'Charge un modèle GGUF dans OSCAR Local.':['Load a GGUF model in OSCAR Local.','Laad een GGUF-model in OSCAR Local.'],
    'Client non pris en charge.':['Unsupported client.','Niet-ondersteunde client.'],
    'Fournisseur inconnu.':['Unknown provider.','Onbekende aanbieder.'],
    'Demande vide.':['Empty request.','Lege aanvraag.'],
    'Modèle invalide.':['Invalid model.','Ongeldig model.']
  }
  const patterns = window.extraPatterns = [
    [/^1 action approuvée$/,'1 approved action','1 goedgekeurde actie'],
    [/^(\d+) actions approuvées$/,'$1 approved actions','$1 goedgekeurde acties'],
    [/^1 photo$/,'1 photo','1 foto'],
    [/^(\d+) photos$/,'$1 photos','$1 foto’s'],
    [/^Consulter (.+)$/,'Ask $1','$1 raadplegen'],
    [/^Envoyer à (.+)$/,'Send to $1','Naar $1 sturen'],
    [/^(.+) · Serveur local · (.+)$/,'$1 · Local server · $2','$1 · Lokale server · $2'],
    [/^(.+) · App · manuel · (.+)$/,'$1 · App · manual · $2','$1 · App · handmatig · $2'],
    [/^(.+) · ajoute ([A-Z_]+)\.$/,'$1 · add $2.','$1 · voeg $2 toe.'],
    [/^Mode non disponible pour (.+)\.$/,'Mode unavailable for $1.','Modus niet beschikbaar voor $1.'],
    [/^(.+) · connexion impossible\. Vérifie le réseau ou le serveur local\.$/,'$1 · connection failed. Check your network or local server.','$1 · verbinding mislukt. Controleer het netwerk of de lokale server.'],
    [/^(.+) · réponse trop volumineuse\.$/,'$1 · response too large.','$1 · antwoord te groot.'],
    [/^(.+) · réponse du service invalide\.$/,'$1 · invalid service response.','$1 · ongeldig antwoord van de dienst.'],
    [/^(.+) · réponse interrompue à la limite du modèle\. Découpe la tâche\.$/,'$1 · model output limit reached. Split the task into smaller parts.','$1 · uitvoerlimiet van het model bereikt. Deel de taak op in kleinere stappen.'],
    [/^(.+) · modèle local indisponible\. Actualise la liste\.$/,'$1 · local model unavailable. Refresh the list.','$1 · lokaal model niet beschikbaar. Vernieuw de lijst.'],
    [/^(.+) · requête impossible\. Vérifie ta connexion, le modèle et la version du client\.$/,'$1 · request failed. Check your connection, model and client version.','$1 · aanvraag mislukt. Controleer je verbinding, het model en de clientversie.'],
    [/^(.+) · délai de quatre minutes dépassé\.$/,'$1 · request timed out after four minutes.','$1 · geen antwoord binnen vier minuten.'],
    [/^(.+) · aucune réponse textuelle\.$/,'$1 · no text response.','$1 · geen tekstantwoord.'],
    [/^(http:\/\/127\.0\.0\.1:\d+) · 1 modèle\(s\)$/,'$1 · 1 model','$1 · 1 model'],
    [/^(http:\/\/127\.0\.0\.1:\d+) · (\d+) modèle\(s\)$/,'$1 · $2 models','$1 · $2 modellen'],
    [/^Authentification requise sur (.+)\.$/,'Authentication required for $1.','Aanmelding vereist voor $1.'],
    [/^Aucun modèle local disponible\. Charge un modèle dans (.+)\.$/,'No local models available. Load a model in $1.','Geen lokale modellen beschikbaar. Laad een model in $1.'],
    [/^Démarre le serveur (.+) sur (.+)\.$/,'Start the $1 server at $2.','Start de $1-server op $2.'],
    [/^Copie la consigne dans (.+) puis colle sa réponse dans Oscar\. Pas de clé requise\.$/,'Copy the prompt into $1, then paste its response into Oscar. No key required.','Kopieer de opdracht naar $1 en plak het antwoord in Oscar. Geen sleutel nodig.']
  ]
  for (const [fr,en,nl] of [
    ['Projet','Project','Project'],['Note','Note','Notitie'],['IA','AI','AI'],['Tâche','Task','Taak'],['Fichier','File','Bestand']
  ]) patterns.push([new RegExp('^'+fr+' · (.+)$'),en+' · $1',nl+' · $1'])

  const cities = [['champ vide','empty field','leeg veld'],['Bruxelles','Brussels','Brussel'],['Gand','Ghent','Gent'],['Ostende','Ostend','Oostende']]
  for (const [city,en,nl] of cities) {
    const row = '[1] Recherche · '+city
    const values = ['[1] Search · '+en,'[1] Zoeken · '+nl]
    words[row] = values
    for (const [state,english,dutch] of [['activé','on','aan'],['désactivé','off','uit']]) {
      const row2 = '[2] Favoris · '+state
      words[row2] = ['[2] Favorites · '+english,'[2] Favorieten · '+dutch]
      words[row+'\n'+row2] = values.map((value,i)=>value+'\n'+words[row2][i])
    }
  }

  for (const key of ['OPENAI_API_KEY','ANTHROPIC_API_KEY','GEMINI_API_KEY','MODEL_API_KEY','MISTRAL_API_KEY','DEEPSEEK_API_KEY','LM_API_TOKEN']) {
    words['Ajoute '+key+'.'] = ['Add '+key+'.','Voeg '+key+' toe.']
  }
  const detected = 'Application détectée, sans pilotage automatique.'
  for (const first of ['Clé renseignée. Accès vérifié au premier appel.', 'Ajoute MODEL_API_KEY.', 'Ajoute DEEPSEEK_API_KEY.']) {
    words[first+' '+detected] = words[first].map((s,i)=>s+' '+words[detected][i])
  }
  for (const [program,key,fr,en,nl] of [
    ['codex',null,'Connexion Codex requise. Lecture seule, commandes désactivées. « default » suit le modèle de Codex.',
      'Sign in to Codex first. Read-only mode, commands disabled. “default” uses the Codex model.',
      'Meld je eerst aan bij Codex. Alleen-lezen, opdrachten uitgeschakeld. ‘default’ gebruikt het model van Codex.'],
    ['claude','ANTHROPIC_API_KEY','Claude Code en mode texte sans outils, avec ta clé API Anthropic.',
      'Claude Code in text mode with your Anthropic API key and tools disabled.',
      'Claude Code in tekstmodus met je Anthropic-API-sleutel en uitgeschakelde tools.'],
    ['gemini-api',null,'Client Google sans outils. Configure gemini-api ou indique une clé Gemini.',
      'Google client with tools disabled. Configure gemini-api or enter a Gemini key.',
      'Google-client zonder tools. Configureer gemini-api of voer een Gemini-sleutel in.'],
    ['vibe','MISTRAL_API_KEY','Vibe Code avec ta clé API Mistral, outils désactivés.',
      'Vibe Code with your Mistral API key and tools disabled.',
      'Vibe Code met je Mistral-API-sleutel en uitgeschakelde tools.']
  ]) {
    words[fr] = [en,nl]
    words['Exécutable « '+program+' » introuvable. '+fr] = [
      'Executable “'+program+'” not found. '+en,'Uitvoerbaar bestand ‘'+program+'’ niet gevonden. '+nl
    ]
    if (key) words['Ajoute '+key+'. '+fr] = ['Add '+key+'. '+en,'Voeg '+key+' toe. '+nl]
  }
  for (const [fr,en,nl] of [
    ['Vérifie le modèle, le format et la taille de la demande.','Check the model, request format and size.','Controleer het model, het formaat en de grootte van de aanvraag.'],
    ['Authentification refusée. Vérifie ta clé.','Authentication failed. Check your key.','Aanmelding geweigerd. Controleer je sleutel.'],
    ['Accès refusé pour ce compte.','Access denied for this account.','Geen toegang voor dit account.'],
    ['Modèle ou service introuvable.','Model or service not found.','Model of dienst niet gevonden.'],
    ['Le contexte transmis est trop volumineux.','The submitted context is too large.','De verzonden context is te groot.'],
    ['Le modèle refuse les paramètres.','The model rejected the parameters.','Het model weigert de parameters.'],
    ['Quota épuisé ou limite de débit atteinte.','Quota exhausted or rate limit reached.','Quotum opgebruikt of aanvraaglimiet bereikt.'],
    ['Service indisponible ou modèle en cours de chargement.','Service unavailable or model still loading.','Dienst niet beschikbaar of model wordt nog geladen.'],
    ['La demande a échoué.','Request failed.','Aanvraag mislukt.']
  ]) {
    words[fr] = [en,nl]
    patterns.push([new RegExp('^(.+ · HTTP [0-9]{3}\\. )'+fr.replaceAll('.', '\\.')+'$'),'$1'+en,'$1'+nl])
  }
})()
