# Guide du jour J — application Caravane Solident

Pour la personne qui installe et coordonne l’application le jour de la caravane. Aucune connaissance technique n’est nécessaire.

**Le principe** : un ordinateur portable fait tourner l’application, un routeur Wi-Fi crée un réseau **sans Internet**, et les téléphones des bénévoles (Android ou iPhone) ouvrent l’application dans leur navigateur. Rien ne part sur Internet. Les données des patients restent sur l’ordinateur et sont effacées à la clôture.

---

## 1. Matériel

- L’ordinateur portable + son chargeur
- Le routeur Wi-Fi + son alimentation (ou une batterie externe compatible)
- Une multiprise avec rallonge
- Une clé USB avec une copie du dossier `caravane-portable`, en secours
- Des batteries externes pour les téléphones des bénévoles
- **Le kit papier imprimé** (Plan B, voir § 7)

## 2. La semaine avant (une seule fois)

1. **Copier le dossier** `caravane-portable` sur l’ordinateur, par exemple dans `C:\Caravane`. **Pas dans OneDrive ni sur le Bureau synchronisé** : le dossier `data` contiendra les patients pendant la journée.
2. **Premier lancement, chez vous** : double-cliquez sur `start-caravane.bat`.
   - Si Windows affiche « Windows a protégé votre ordinateur » (SmartScreen) : cliquez sur *Informations complémentaires*, puis sur *Exécuter quand même*.
   - Windows demande ensuite une autorisation pour le pare-feu : cliquez sur **Oui**. On ne vous la redemandera plus.
   - Si un antivirus (Avast, Kaspersky…) bloque `node.exe`, ajoutez une exception pour le dossier `caravane-portable`.
3. **Essai complet avec la démonstration** : sur l’écran d’accueil, cliquez sur *Lancer la démonstration*. Vous obtenez 300 patients fictifs à toutes les étapes. Le code du jour est **1234** et le code coordinateur **123456**. Avec 2 ou 3 téléphones (au moins un Android et un iPhone), testez chaque poste. Ensuite, effacez tout : en bas de *Coordination*, *Effacer la journée*.
4. **Adresse fixe pour l’ordinateur** : dans les réglages du routeur (souvent http://192.168.1.1), cherchez « réservation DHCP » ou « IP statique » et réservez une adresse pour l’ordinateur. Sans ça, l’adresse peut changer en cours de journée et les QR codes avec elle.
5. **Réglages Windows** :
   - Mettez **Windows Update en pause** jusqu’au lendemain de la caravane.
   - Dans *Paramètres → Système → Alimentation*, choisissez **Lorsque je ferme le capot : Ne rien faire**, sur secteur et sur batterie. L’application empêche la mise en veille, mais pas la fermeture du capot.

## 3. La veille

1. Branchez le routeur et connectez l’ordinateur à son Wi-Fi (ou au câble), puis lancez `start-caravane.bat`.
2. Sur l’écran d’accueil, **créez la caravane** :
   - nom, **date du jour de la caravane**, lieu ;
   - **code du jour** (4 à 8 chiffres, donné à toute l’équipe) ;
   - **code coordinateur** (6 à 8 chiffres, pour vous seulement) ;
   - nom et mot de passe du Wi-Fi, pour le QR code.

   Attention : tout s’efface automatiquement **48 h après le jour indiqué**. Mettez donc la vraie date.
3. **Préparation** (avec le code coordinateur) : vérifiez les spécialités, leurs salles et leur ordre. Cochez « toujours en dernier » pour l’optique, par exemple. Vérifiez aussi les mesures de la Zone A.
4. **Liste d’éligibilité** (paniers) : plusieurs bénévoles la tapent en même temps sur leur téléphone, avec le poste *Saisie liste d’éligibilité*. Le numéro de page et de ligne avance tout seul. Si la liste existe déjà dans Excel, utilisez *Importer un fichier CSV*.
5. **Imprimez le kit papier**, depuis l’accueil, lien *Kit papier* : mode d’emploi, registre, fiches patient, feuilles de salle, liste d’éligibilité. Le bouton annonce le nombre de pages.
6. Rechargez l’ordinateur, le routeur, les batteries et les téléphones.
7. Vous pouvez fermer la fenêtre noire : les données restent dans le dossier `data` jusqu’au lendemain.

## 4. Le matin : installation (15 minutes)

1. Placez **le routeur au centre** des salles, en hauteur, loin des armoires métalliques. Branchez-le.
2. Branchez **l’ordinateur sur secteur**, connectez-le au Wi-Fi du routeur, puis double-cliquez sur `start-caravane.bat`.
3. **Ne fermez jamais la fenêtre noire** : c’est le serveur. L’écran peut s’éteindre, l’application continue.
4. L’écran d’accueil affiche l’adresse en grand et deux QR codes :
   - **QR « Wi-Fi »** : le téléphone rejoint le réseau de la caravane ;
   - **QR « Application »** : il ouvre l’application.
5. Chaque bénévole scanne les deux QR, tape le **code du jour** et choisit son **poste**. Pour les salles, il choisit aussi sa spécialité.
6. **Android** : si le téléphone affiche « Ce réseau n’a pas accès à Internet », choisissez **Rester connecté**. Sinon il repasse sur les données mobiles et l’application ne répond plus.
7. Pour vérifier un téléphone douteux, ouvrez la page **Test de connexion** (adresse + `/test`) : elle fait 20 allers-retours et donne le résultat.
8. L’écran d’accueil de l’ordinateur affiche **le nombre de téléphones connectés**.

## 5. Pendant la journée

| Poste | Ce qu’il fait |
|---|---|
| Inscription | Nom, âge, sexe, CIN → numéro. Si la personne est déjà inscrite, l’application propose « C’est elle ». |
| Zone A · Généralistes | Appeler le suivant, mesures, plainte, spécialistes à voir (ou « Aucun spécialiste »). |
| Spécialité (salle) | Appeler le suivant, voir les notes de la Zone A, remplir, « Terminé ». « Absent » remet le patient en fin de file. |
| Orientation | Taper un numéro ou un nom : où envoyer ce patient maintenant. |
| Sortie | Numéro → parcours terminé ? → la personne est sur la liste ? → « Bon remis ». Onglet « Panier seul » pour les personnes venues seulement pour le panier. |
| Coordination | Files, temps d’attente, goulots, patients bloqués, recherche d’un patient. |

**Votre rôle de coordinateur** : gardez *Coordination* ouvert sur un téléphone ou sur l’ordinateur.

- **« Goulot »** : une salle a au moins 5 personnes en attente, ou quelqu’un attend depuis 40 minutes. Ajoutez un téléphone ou un soignant à cette salle.
- **« Attendent depuis longtemps »** : plus de 45 minutes au même endroit. Allez voir.
- **Absents** : patients appelés qui n’ont pas répondu.

Un téléphone qui perd le Wi-Fi affiche un bandeau rouge. Ce qui est en cours de saisie **n’est pas perdu** : on se rapproche du routeur et on appuie de nouveau sur le bouton.

## 6. Clôture (fin de journée)

1. En bas de *Coordination*, section **Clôture de la journée** : **Télécharger le fichier (Excel)**. Il contient les chiffres de la journée : patients par âge et sexe, vus par spécialité, actes, lunettes, paniers, temps d’attente. **Aucun nom, aucune CIN.** C’est le fichier à garder pour le rapport.
2. **Page à imprimer** : le même résumé, sur une feuille pour le bureau.
3. **Effacer la journée** : tapez `EFFACER`. Cela supprime aussi les réglages et les codes. Toutes les données des patients disparaissent de l’ordinateur, et les téléphones effacent leurs brouillons.
4. Fermez la fenêtre noire, puis éteignez le routeur.
5. Si vous oubliez l’effacement : tout s’efface automatiquement 48 h après le jour de la caravane, au prochain démarrage de l’application si l’ordinateur était éteint. **Mieux vaut le faire soi-même le soir.**

## 7. Que faire si…

| Problème | Que faire |
|---|---|
| **Un téléphone** n’a plus de connexion (bandeau rouge) | Se rapprocher du routeur. Vérifier qu’il est sur le Wi-Fi de la caravane, puis « Rester connecté » sur Android. La saisie est gardée : appuyer de nouveau sur le bouton. |
| **Tous les téléphones** ne répondent plus | 1) Le routeur est-il allumé ? 2) L’ordinateur s’est-il mis en veille ou le capot est-il fermé ? 3) La fenêtre noire est-elle encore ouverte ? Relancez `start-caravane.bat` : **les données sont conservées**. En attendant, passez au papier. |
| L’ordinateur ouvre l’application, **les téléphones non** | Pare-feu. Relancez `start-caravane.bat` et cliquez sur Oui à la demande Windows. Si un antivirus a son propre pare-feu, autorisez `node.exe`. |
| **L’adresse a changé** (les QR ne marchent plus) | L’écran d’accueil de l’ordinateur montre toujours la bonne adresse et les bons QR : les faire rescanner. Pour éviter ça : réservation DHCP (§ 2). |
| « Trop d’essais » sur le code | Après 8 mauvais codes en 1 minute, attendre 60 secondes. |
| Code du jour à changer (il a circulé) | *Préparation → Codes*, avec le code coordinateur. Tous les téléphones de l’équipe doivent ensuite se reconnecter avec le nouveau code. |
| Erreur de saisie à l’inscription | Poste *Inscription*, liste des dernières inscriptions → **Corriger**, tant que le patient attend encore la Zone A. Les doublons sont signalés au moment d’inscrire (« C’est elle »). |
| Le patient a perdu son numéro | Poste *Orientation* (par nom) ou *Coordination* (par nom ou CIN). |
| **Panier remis par erreur** | *Coordination* → rechercher le patient → **Annuler ce bon**. |
| Le patient part avant la fin | *Sortie* : l’application demande la raison. Le panier peut quand même être remis. |
| **Coupure de courant / ordinateur planté** | Passer au **kit papier** : noter le dernier numéro donné par l’application et reprendre le registre papier au numéro suivant. Au redémarrage, tout ce qui était enregistré est là. Une coupure brutale peut faire perdre les toutes dernières secondes : vérifier le dernier patient inscrit. |
| Une salle n’est pas prévue | *Préparation* → ajouter la spécialité. Elle apparaît aussitôt dans la Zone A. |

## 8. Données personnelles

- L’application ne se connecte **jamais à Internet**. Elle ne fait appel à aucun service extérieur.
- Les données sont dans le dossier `data` de l’ordinateur. **Ne le copiez nulle part.**
- Seuls le kit papier (liste avec noms et CIN) et la coordination demandent le code coordinateur.
- L’export et le résumé ne contiennent que des chiffres.
- Effacement manuel à la clôture, automatique 48 h après sinon.

## 9. Ce qui a été testé (décembre 2026)

Sur l’ordinateur de développement (Intel i7-8665U, Windows 11) :

- **96 contrôles automatiques** sur les parcours :
  - numéros uniques même à 10 inscriptions simultanées ;
  - deux téléphones ne prennent jamais le même patient ;
  - files, absents, Wi-Fi coupé puis revenu ;
  - liste d’éligibilité tapée à 5 téléphones ;
  - un seul bon même si deux téléphones valident au même instant ;
  - export sans nom ni CIN ;
  - effacement manuel et automatique ;
  - kit papier ;
  - aucune requête vers Internet.
- **Test de charge** : 1000 patients, 1500 personnes sur la liste, 30 téléphones connectés et 4 qui travaillent en continu pendant 2 minutes.

  | Mesure | Résultat |
  |---|---|
  | Erreurs | 0 |
  | Processeur | 28 % d’un seul cœur |
  | Mémoire | 137 Mo |
  | Mise à jour des files, p95 | 20 ms |
  | Actions des téléphones (inscrire, orienter, appeler, vérifier une sortie, chercher un nom), p95 | 300 ms maximum |
  | Pire action mesurée | 0,5 s |

  « p95 » : 95 % des réponses arrivent en moins de ce temps.

Pour refaire ces tests sur l’ordinateur du jour J, lancez `pnpm test:caravane` depuis le projet (voir `tests/`).

**Reste à faire avant la première caravane** : un essai réel avec l’ordinateur, le routeur et de vrais téléphones Android et iPhone, à la distance réelle des salles.
