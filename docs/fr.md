# Récepteur ADS-B

Fait entrer dans Gladys les avions que capte votre propre récepteur ADS-B :
combien d'avions il suit, jusqu'où il porte, les avions qui volent près de
chez vous, un déclencheur de scène quand l'un d'eux entre dans votre rayon
d'alerte ou qu'un avion surveillé apparaît, et un widget de tableau de bord.

L'intégration lit le fichier `aircraft.json` qu'écrivent tous les décodeurs
courants : dump1090-fa (FlightAware PiAware), readsb et tar1090 (adsb.im,
ultrafeeder, images de partage ADSB.lol et ADS-B Exchange),
dump1090-mutability. Tout reste sur votre réseau : ni compte, ni service
cloud.

Testée avec un vrai readsb alimenté par des trames de test synthétiques, pas
encore avec une vraie antenne : retours bienvenus sur le forum.

## Ce que vous obtenez

- Un appareil **Récepteur ADS-B** : avions suivis, avions avec position,
  messages par seconde, et distance de l'avion le plus lointain capté en ce
  moment.
- Un appareil **Avions à proximité** : le nombre d'avions dans votre rayon
  d'alerte, et la distance, l'altitude et l'indicatif de l'avion le plus
  proche.
- Deux déclencheurs de scène : un avion entre dans le rayon d'alerte ; un
  avion de votre liste surveillée est capté.
- Une action de scène qui résume les avions alentour en une phrase, à envoyer
  par message ou à lire à voix haute.
- Un widget de tableau de bord qui liste les avions proches, du plus proche
  au plus lointain.

## Prérequis

- Gladys Assistant 5.1 ou plus récent.
- Un récepteur ADS-B qui fonctionne (une clé RTL-SDR et une antenne, par
  exemple) avec l'un des décodeurs ci-dessus, et sa carte web joignable depuis
  la machine de Gladys. Ouvrez d'abord la carte dans un navigateur : si vous y
  voyez les avions, l'intégration peut les lire.

## Configuration

### Réglages

| Réglage              | Défaut      | Rôle                                                                                                                                     |
| -------------------- | ----------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Adresse du récepteur | —           | L'adresse de votre page de carte (`http://192.168.1.20:8080`, `http://piaware.local/skyaware`) ou l'adresse complète de `aircraft.json`. |
| Rayon d'alerte       | 10 km       | Les avions comptés comme proches, et le rayon du déclencheur.                                                                            |
| Altitude maximale    | Sans limite | Les avions plus hauts sont ignorés par l'appareil des avions proches, le déclencheur et le widget.                                       |
| Lecture toutes les   | 10 s        | Fréquence de lecture du récepteur. Seules les valeurs qui changent sont envoyées à Gladys.                                               |
| Avions surveillés    | vide        | Indicatifs, immatriculations ou adresses OACI, séparés par des virgules. `SAMU*` vaut pour tous les indicatifs qui commencent par SAMU.  |
| Langue des textes    | Français    | Noms des fonctionnalités (à leur création) et textes envoyés aux scènes.                                                                 |

Enregistrez, vérifiez le statut en haut de la page, puis créez les deux
appareils dans l'onglet **Découverte**. Le bouton **Tester le récepteur** lit
le récepteur aussitôt et dit ce qu'il a trouvé.

### L'adresse du récepteur

Sous l'adresse donnée, l'intégration essaie les chemins qu'utilisent les
décodeurs : `data/aircraft.json` (readsb, tar1090, dump1090-fa sur le port
8080), `tar1090/data/aircraft.json`, `skyaware/data/aircraft.json`,
`dump1090-fa/data/aircraft.json` et `dump1090/data/aircraft.json`. Si aucun ne
répond, donnez l'adresse complète du fichier.

L'intégration tourne dans son propre conteneur : `localhost` désigne le
conteneur lui-même, pas la machine de Gladys. Utilisez l'adresse réseau du
récepteur, même s'il tourne sur la même machine que Gladys. Une carte protégée
par mot de passe fonctionne avec `http://utilisateur:motdepasse@adresse` : le
mot de passe part dans un en-tête et n'est jamais écrit dans les logs ; il reste visible dans la configuration de l'intégration.

Les distances sont mesurées depuis la position écrite par le décodeur dans son
`receiver.json` (renseignée quand vous avez configuré son emplacement), sinon
depuis votre maison dans Gladys (l'intégration demande pour cela l'accès à la
localisation). Sans l'une ni l'autre, seuls les compteurs du récepteur sont
publiés.

## Appareils

**Récepteur ADS-B**

| Fonctionnalité         | Rôle                                                            |
| ---------------------- | --------------------------------------------------------------- |
| Avions suivis          | Avions captés dans la dernière minute.                          |
| Avions avec position   | Ceux d'entre eux qui ont envoyé une position dans la minute.    |
| Messages par seconde   | Messages décodés par seconde (à partir de la deuxième lecture). |
| Avion le plus lointain | Distance de l'avion le plus lointain avec position, en km.      |

**Avions à proximité** (sous l'altitude maximale)

| Fonctionnalité                     | Rôle                                                              |
| ---------------------------------- | ----------------------------------------------------------------- |
| Avions dans le rayon               | Avions dans le rayon d'alerte.                                    |
| Distance de l'avion le plus proche | Distance horizontale de l'avion le plus proche, en km.            |
| Altitude de l'avion le plus proche | Altitude barométrique (sinon GPS), en pieds ; 0 au sol.           |
| Avion le plus proche               | Son indicatif, sinon son immatriculation, sinon son adresse OACI. |

Quand aucun avion n'a de position, « Avion le plus proche » indique « Aucun »
et la distance et l'altitude gardent leur dernière valeur ; de même pour l'altitude quand l'avion le plus proche n'en envoie pas. Les valeurs de
l'avion le plus proche changent à chaque lecture : elles ne sont pas gardées
dans l'historique.

## Widget du tableau de bord

**Avions à proximité** : le nombre d'avions dans le rayon d'alerte, puis
jusqu'à 8 avions, du plus proche au plus lointain, avec distance, altitude,
vitesse et type. Un code transpondeur d'urgence (7500, 7600, 7700) s'affiche
en rouge. Touchez un avion pour ses détails et un lien vers la carte ADS-B
Exchange. Réglages : lister les avions du rayon ou les plus proches à toute
distance, et afficher ou masquer la ligne du récepteur.

## Déclencheurs de scène

**ADS-B : avion dans le rayon** : un avion entre dans le rayon d'alerte, sous
l'altitude maximale. Une fois par passage : le même avion ne redéclenche
qu'après deux minutes hors du rayon. Filtre : le genre d'aéronef (avion,
hélicoptère, autre, inconnu).

**ADS-B : avion surveillé capté** : le récepteur capte un avion de la liste
surveillée, à toute distance, même sans position. À nouveau après 10 minutes
sans lui. Filtre : l'entrée de la liste, comme dans la configuration, en
majuscules.

Variables des deux : avion, indicatif, immatriculation, type, adresse OACI,
genre, distance (km), altitude (ft), vitesse sol (km/h), résumé ; et « dans la
liste surveillée » ou l'entrée de la liste. L'immatriculation et le type ne
sont connus que si le décodeur a une base d'avions (tar1090, readsb).

Les avions déjà là au démarrage de l'intégration ou à l'enregistrement de la
configuration ne déclenchent rien.

## Action de scène

**ADS-B : lire les avions alentour** donne `text` (« 3 avions à moins de
10 km. Le plus proche : AFR61AB, à 3,6 km et 3 500 ft. »), `count`, `nearest`
et `nearest_distance_km`. Elle échoue, avec la raison, quand le récepteur ne
répond pas ou que sa position est inconnue.

## Exemples de scènes

- Un hélicoptère entre dans le rayon sous 1 000 ft → envoyer
  « {{triggerEvent.data.summary}} » sur Telegram.
- Un indicatif surveillé `SAMU*` est capté → allumer une lampe.
- Chaque matin → lire les avions alentour et envoyer le texte.
- « Messages par seconde » à 0 pendant 10 minutes → votre récepteur mérite un
  coup d'œil.

## Données, vie privée et charge

L'intégration ne parle qu'à votre récepteur, sur votre réseau. Elle lit un
petit fichier JSON à chaque lecture ; le décodeur l'écrit de toute façon
chaque seconde. Elle ne garde rien sur disque, et n'écrit jamais de
coordonnées ni de mot de passe dans ses logs. Le lien ADS-B Exchange du
widget ne s'ouvre que si vous le touchez.

À chaque lecture, seules les valeurs qui ont changé partent vers Gladys :
environ 5 à 10 états par lecture, loin des 300 par minute que Gladys accepte.

## Dépannage

- **« Le récepteur ne répond pas »** : ouvrez l'adresse dans un navigateur sur
  un autre appareil ; vérifiez que ce n'est pas `localhost` ; vérifiez le port.
- **« Aucun aircraft.json à cette adresse »** : donnez l'adresse complète du
  fichier, par exemple `http://192.168.1.20/tar1090/data/aircraft.json`.
- **« Les données du récepteur ne changent plus »** : le serveur web répond
  mais le décodeur s'est arrêté (clé USB débranchée, service arrêté).
- **« Position inconnue »** : indiquez l'emplacement du décodeur, ou la
  position de votre maison dans Gladys (Paramètres, Maisons).
- Lancez l'intégration avec `LOG_LEVEL=debug` pour voir chaque lecture.

## Limites

- Seulement les positions ADS-B et MLAT que capte votre récepteur : un avion
  sans transpondeur, ou caché par le relief, n'est pas vu.
- La distance est mesurée au sol, pas jusqu'à l'avion dans le ciel.
- Ni pour la navigation, ni pour la sécurité : une alerte peut arriver en
  retard, ou pas du tout.
- Non affiliée à FlightAware, à ADS-B Exchange ni aux auteurs de readsb,
  dump1090 et tar1090.
