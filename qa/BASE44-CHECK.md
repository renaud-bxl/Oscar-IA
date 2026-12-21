# Second Brain · Vérification Base44 / Base44 check

## Français

Hypothèse à vérifier côté Base44 sur le `connect` déjà effectué. Utiliser uniquement les traces et permissions existantes en lecture seule. Aucun nouvel appel, aucune modification. Ne consulter aucun secret ni souvenir. Ne transmettre aucun identifiant, extrait de journal ou objet brut.

Renvoyer uniquement les booléens vérifiables. Omettre toute réponse inconnue.

- La page et `connect` visent-ils le même environnement et le même compte ?
- Pour chaque filtre, existe-t-il une correspondance ? Plusieurs avant la limite à un résultat ?
- Si les deux choix historiques sont connus, s’agit-il du même enregistrement ?
- Pour chaque ligne retenue, chaque droit est-il de type booléen ? Est-il strictement égal à `true` ?
- Les deux droits renvoyés correspondent-ils aux droits ainsi calculés par `connect` ?

## English

Check the existing `connect` event on Base44 using read-only evidence. No new request or change. Do not access secrets or memories. Never disclose identifiers, logs or raw records.

Return verified booleans only. Omit unknowns. Compare environment and account, match existence and multiplicity for each filter before the one-row limit, and equality of the actual selected records if known. For each selected record, check whether each flag is boolean and strictly true. Check each returned permission against the result of the `connect` calculation.
