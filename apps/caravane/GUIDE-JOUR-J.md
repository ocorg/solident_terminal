# Guide du jour J — Caravane Solident

Pour la personne qui installe et coordonne l’application pendant la caravane. Aucune connaissance technique n’est nécessaire.

L’application appartient à l’Association Solident. Elle s’appelle toujours « Caravane Solident ». Seuls le lieu et les dates changent d’une caravane à l’autre.

**Le principe** :
- un ordinateur portable fait tourner l’application ;
- un routeur Wi-Fi crée un réseau **sans Internet** ;
- les téléphones des bénévoles (Android ou iPhone) ouvrent l’application dans leur navigateur.

Rien ne part sur Internet. Les données des patients restent sur l’ordinateur et sont effacées à la fin.

---

## 1. Matériel

**L’ordinateur portable**, avec son chargeur :
- **Windows 10 ou 11, 64 bits, processeur Intel ou AMD**. L’application ne fonctionne pas sur un Mac ni sur un PC à processeur ARM (Snapdragon, « Copilot+ PC » récents).
- Pour vérifier : *Paramètres → Système → Informations système*. Le type doit indiquer « 64 bits, processeur x64 ».

**Le routeur Wi-Fi** et son alimentation (ou une batterie externe compatible) :
- il doit accepter au moins 30 appareils ;
- un **câble réseau** entre l’ordinateur et le routeur est plus stable que le Wi-Fi.

**À prévoir aussi** :
- une multiprise avec rallonge ;
- une clé USB avec une copie du dossier `Caravane-Solident`, en secours, qui sert aussi à emporter le fichier des totaux ;
- des batteries externes pour les téléphones des bénévoles ;
- **le kit papier imprimé** (Plan B, voir § 7).

## 2. La semaine avant (une seule fois)

1. **Copier le dossier** `Caravane-Solident` sur l’ordinateur, par exemple dans `C:\Caravane-Solident`.
   - **Pas dans OneDrive ni sur un Bureau synchronisé** : le dossier `data` contiendra les patients.
2. **Premier lancement, chez vous** : double-cliquez sur `Demarrer-Caravane-Solident.bat`.
   - Si Windows affiche « Windows a protégé votre ordinateur » (SmartScreen) : cliquez sur *Informations complémentaires*, puis sur *Exécuter quand même*.
   - Windows demande ensuite une autorisation pour le pare-feu : cliquez sur **Oui**. On ne vous la redemandera plus.
   - Si un antivirus (Avast, Kaspersky…) bloque `node.exe`, ajoutez une exception pour le dossier `Caravane-Solident`.
3. **Essai complet avec la démonstration** :
   - sur l’écran d’accueil, cliquez sur *Lancer la démonstration* : vous obtenez 300 patients fictifs à toutes les étapes ;
   - le code du jour est **1234**, le code coordinateur **123456** ;
   - avec 2 ou 3 téléphones (au moins un Android et un iPhone), testez chaque poste ;
   - ensuite, effacez tout : en bas de *Coordination*, *Effacer les données*.
4. **Réglages du routeur**. Ouvrez sa page de réglages, souvent http://192.168.1.1 ou http://192.168.0.1, avec le mot de passe écrit sous le routeur.
   - **« Isolation des clients » / « AP isolation » / « isolement Wi-Fi » : DÉSACTIVÉE.** Si elle est activée, les téléphones ne peuvent jamais joindre l’ordinateur. C’est la panne la plus fréquente.
   - N’utilisez pas le réseau « Invité » du routeur : il isole les appareils.
   - **Réservation DHCP** (ou « IP statique ») pour l’ordinateur. Sans elle, l’adresse peut changer en cours de journée, et les QR codes avec elle.
   - De préférence le réseau **2,4 GHz**, qui porte plus loin que le 5 GHz à travers les murs.
5. **Réglages Windows** :
   - mettez **Windows Update en pause** jusqu’au lendemain de la caravane ;
   - dans *Paramètres → Système → Alimentation*, choisissez **Lorsque je ferme le capot : Ne rien faire**, sur secteur et sur batterie. L’application empêche la mise en veille, mais pas la fermeture du capot ;
   - **date, heure et fuseau horaire** : *Paramètres → Heure et langue*, fuseau « (UTC+01:00) Casablanca ». Sans Internet, l’horloge ne se corrige pas toute seule, et les temps d’attente comme l’effacement automatique en dépendent.

## 3. La veille

1. Branchez le routeur, connectez l’ordinateur à son Wi-Fi (ou au câble), puis double-cliquez sur `Demarrer-Caravane-Solident.bat`.
2. Sur l’écran d’accueil, **créez la Caravane Solident** :
   - **lieu**, par exemple « Douar Oulad Ouchih, Ksar El Kébir ». Le nom de l’opération reste toujours « Caravane Solident » ;
   - **premier jour** de la caravane ;
   - **code du jour** : 4 à 8 chiffres, donné à toute l’équipe ;
   - **code coordinateur** : 6 à 8 chiffres, pour la coordination seulement. **Écrivez-le sur papier et gardez-le sur vous** (voir § 7) ;
   - nom et mot de passe du Wi-Fi, pour le QR code.
3. **Préparation** (avec le code coordinateur) :
   - vérifiez les spécialités, leurs salles et leur ordre ;
   - « toujours en dernier » est coché pour l’optique ;
   - vérifiez les mesures de la Zone A.
4. **Liste d’éligibilité** (paniers) :
   - plusieurs bénévoles la tapent en même temps sur leur téléphone, avec le poste *Saisie liste d’éligibilité* ;
   - le numéro de page et de ligne avance tout seul ;
   - si la liste existe déjà dans Excel, utilisez *Importer un fichier CSV* ;
   - les noms peuvent être tapés **en lettres latines ou en arabe**. « فاطمة الإدريسي » et « Fatima El Idrissi » sont reconnues comme la même personne.
5. **Imprimez le kit papier**, depuis l’accueil, lien *Kit papier* : mode d’emploi, registre, fiches patient, feuilles de salle, liste d’éligibilité. Le bouton annonce le nombre de pages.
6. Rechargez l’ordinateur, le routeur, les batteries et les téléphones.
7. Vous pouvez fermer la fenêtre noire : les données restent dans le dossier `data`.

## 4. Le matin : installation (15 minutes)

1. Placez **le routeur au centre** des salles, en hauteur, loin des armoires métalliques. Branchez-le.
2. Branchez **l’ordinateur sur secteur**, reliez-le au routeur (câble ou Wi-Fi), puis double-cliquez sur `Demarrer-Caravane-Solident.bat`.
3. **Ne fermez jamais la fenêtre noire** : c’est le serveur. L’écran peut s’éteindre, l’application continue.
4. L’écran d’accueil affiche l’adresse en grand et deux QR codes :
   - **QR « Wi-Fi »** : le téléphone rejoint le réseau de la caravane ;
   - **QR « Application »** : il ouvre l’application.
5. Chaque bénévole scanne les deux QR, tape le **code du jour** et choisit son **poste**. Pour les salles, il choisit aussi sa spécialité.
6. **Android** : si le téléphone affiche « Ce réseau n’a pas accès à Internet », choisissez **Rester connecté**. Sinon il repasse sur les données mobiles et l’application ne répond plus.
7. Pour vérifier un téléphone douteux, ouvrez la page **Test de connexion** (adresse + `/test`) : elle fait 20 allers-retours et donne le résultat.
8. L’écran d’accueil de l’ordinateur affiche **le nombre de téléphones connectés**, tous postes compris : comparez-le au nombre de bénévoles.

## 5. Pendant la caravane

| Poste | Ce qu’il fait |
|---|---|
| Inscription | Nom (latin ou arabe), âge, sexe, CIN → numéro. Si la personne est déjà inscrite, l’application propose « C’est elle ». |
| Zone A · Généralistes | Appeler le suivant, mesures, plainte, spécialistes à voir (ou « Aucun spécialiste »). **« Absent »** remet le patient en fin de file. « Remettre en attente » le remet à sa place (mauvaise personne appelée). |
| Spécialité (salle) | Appeler le suivant, voir les notes de la Zone A, remplir, « Terminé ». « Absent » remet le patient en fin de file. |
| Orientation | Taper un numéro ou un nom : où envoyer ce patient maintenant. |
| Sortie | Numéro → parcours terminé ? → la personne est sur la liste ? → « Bon remis ». Onglet « Panier seul » pour les personnes venues seulement pour le panier. |
| Coordination | Files, temps d’attente, goulots, patients bloqués, absents, recherche d’un patient, fin de la caravane. |

**Votre rôle de coordinateur** : gardez *Coordination* ouvert sur un téléphone ou sur l’ordinateur.
- **« Goulot »** : une salle a au moins 5 personnes en attente, ou quelqu’un attend depuis 40 minutes. Ajoutez un téléphone ou un soignant à cette salle.
- **« Attendent depuis longtemps »** : plus de 45 minutes au même endroit. Allez voir.
- **Absents** : patients appelés qui n’ont pas répondu, en Zone A ou en salle.

**Changer une salle pendant la caravane** (*Préparation*) :
- **ajouter une spécialité** : elle apparaît sur les téléphones de la Zone A dans les secondes qui suivent, sans recharger ;
- **désactiver une salle** (le soignant est parti) : les patients qui l’attendaient sont envoyés tout de suite vers la suite de leur parcours, ou vers la sortie. Celui qui est en consultation termine normalement.

**Caravane de plusieurs jours** : l’application reste ouverte d’un jour à l’autre, et les numéros continuent.
- Le soir, fermez simplement la fenêtre noire.
- Le matin suivant, relancez `Demarrer-Caravane-Solident.bat`. Les bénévoles retapent le code du jour : leur connexion dure 24 h.
- Ne clôturez qu’à la fin du **dernier** jour.

Un téléphone qui perd le Wi-Fi affiche un bandeau rouge. Ce qui est en cours de saisie **n’est pas perdu** : quand le bandeau disparaît, appuyez de nouveau sur le bouton.

## 6. Fin de la caravane

En bas de *Coordination*, section **Fin de la caravane** :

1. **Clôturer la journée**, quand le dernier patient est parti.
   - Les téléphones ne peuvent plus rien enregistrer et affichent « Caravane clôturée ».
   - La coordination garde le tableau, l’export et le résumé.
   - Clôturé par erreur ? **Rouvrir la caravane**.
2. **Télécharger le fichier (Excel)**.
   - Il contient les chiffres de la caravane : patients par âge et sexe, vus par spécialité, actes, lunettes, paniers, temps d’attente, absences. **Aucun nom, aucune CIN.**
   - Il arrive dans le dossier **Téléchargements** de l’appareil : **copiez-le sur la clé USB avant d’effacer**. C’est le fichier à garder pour le rapport.
3. **Page à imprimer** : le même résumé, sur une feuille pour le bureau.
4. **Effacer les données** : tapez `EFFACER`.
   - Patients, liste, réglages et codes disparaissent de l’ordinateur.
   - Les téléphones effacent leurs brouillons.
5. Fermez la fenêtre noire, puis éteignez le routeur.

**Effacement automatique**, si personne ne le fait :
- **48 h après la clôture** ;
- ou, si la caravane n’a jamais été clôturée, **14 jours après le premier jour** ;
- si l’ordinateur était éteint à ce moment-là, l’effacement se fait au prochain démarrage de l’application.

**Mieux vaut effacer soi-même**, une fois le fichier copié.

## 7. Que faire si…

| Problème | Que faire |
|---|---|
| **Un téléphone** n’a plus de connexion (bandeau rouge) | Se rapprocher du routeur. Vérifier qu’il est sur le Wi-Fi de la caravane (« Rester connecté » sur Android). La saisie est gardée : appuyer de nouveau sur le bouton quand le bandeau disparaît. |
| **Tous les téléphones** ne répondent plus | 1) Le routeur est-il allumé ? 2) L’ordinateur s’est-il mis en veille, ou le capot est-il fermé ? 3) La fenêtre noire est-elle encore ouverte ? Relancez `Demarrer-Caravane-Solident.bat` : **les données sont conservées**. En attendant, passez au papier. |
| L’ordinateur ouvre l’application, **les téléphones non** | 1) « Isolation des clients » du routeur activée (§ 2) ? 2) Pare-feu : relancez le fichier `.bat` et cliquez sur Oui à la demande Windows. 3) Un antivirus avec son propre pare-feu : autorisez `node.exe`. |
| **L’adresse a changé** (les QR ne marchent plus) | L’écran d’accueil de l’ordinateur montre toujours la bonne adresse et les bons QR : les faire rescanner. Pour éviter ça : réservation DHCP (§ 2). |
| La fenêtre noire dit « le port 8080 est pris par un autre programme » | Fermez les autres logiciels (ou redémarrez l’ordinateur), puis relancez. |
| L’ordinateur affiche « Écran réservé à l’ordinateur » | L’accueil a été ouvert à la main ou dans un autre navigateur. Relancez `Demarrer-Caravane-Solident.bat` : il ouvre la bonne page. |
| **Un téléphone s’éteint (batterie) ou on change de téléphone** pendant un patient | Sur un autre téléphone du même poste : chercher le numéro du patient → « Reprendre le patient ». Ce qui n’avait pas été enregistré sur le premier téléphone est perdu : le redemander au patient. |
| « Trop d’essais sur ce téléphone » | 5 mauvais codes en 1 minute sur ce téléphone : attendre 60 secondes. Les autres téléphones ne sont pas bloqués. |
| Code du jour à changer (il a circulé) | *Préparation → Codes*, avec le code coordinateur. Tous les téléphones de l’équipe doivent ensuite se reconnecter avec le nouveau code. Les patients en cours se reprennent avec « Reprendre le patient ». |
| **Code coordinateur oublié** | Aucun moyen de le retrouver. Seule solution : fermer la fenêtre noire, supprimer le dossier `data`, relancer et tout recréer. **Toutes les données sont perdues.** D’où l’importance de l’écrire sur papier (§ 3). |
| Erreur de saisie à l’inscription | Poste *Inscription*, liste des dernières inscriptions → **Corriger**, tant que le patient attend encore la Zone A. Les doublons sont signalés au moment d’inscrire (« C’est elle »). |
| Le patient a perdu son numéro | Poste *Orientation* (par nom, en latin ou en arabe) ou *Coordination* (par nom ou CIN). |
| **Panier remis par erreur** | *Coordination* → rechercher le patient → **Annuler ce bon**. |
| Le patient part avant la fin | *Sortie* : l’application demande la raison. Le panier peut quand même être remis. |
| **Coupure de courant / ordinateur planté** | Passer au **kit papier** : noter le dernier numéro donné par l’application et reprendre le registre papier au numéro suivant. Au redémarrage, tout ce qui était enregistré est là. Une coupure brutale peut faire perdre les toutes dernières secondes : vérifier le dernier patient inscrit. |

## 8. Données personnelles

- L’application ne se connecte **jamais à Internet** et ne fait appel à aucun service extérieur.
- Les données sont dans le dossier `data` de l’ordinateur. **Ne le copiez nulle part.**
- La liste avec noms et CIN (kit papier) ne s’ouvre que sur l’ordinateur lui-même, ou avec le code coordinateur. Un téléphone qui se ferait passer pour l’ordinateur est refusé.
- L’export et le résumé ne contiennent que des chiffres.
- Effacement manuel en fin de caravane, automatique sinon (§ 6).

## 9. Ce qui a été testé (décembre 2026)

Sur l’ordinateur de développement (Intel i7-8665U, Windows 11) :

- **127 contrôles automatiques**, notamment :
  - numéros uniques même à 10 inscriptions simultanées ;
  - deux téléphones ne prennent jamais le même patient, et « Reprendre le patient » fonctionne ;
  - files, absents (Zone A et salles), Wi-Fi coupé puis revenu ;
  - noms en arabe et en latin reconnus entre eux ;
  - liste d’éligibilité tapée à 5 téléphones ;
  - un seul bon même si deux téléphones valident au même instant ;
  - salles ajoutées ou fermées pendant la journée ;
  - clôture et réouverture, export sans nom ni CIN, effacement manuel et automatique ;
  - kit papier, téléphone se faisant passer pour l’ordinateur refusé ;
  - aucune requête vers Internet.
- **Test de charge**, refait 3 fois : 1000 patients, 1500 personnes sur la liste, 30 téléphones connectés et 4 qui travaillent en continu.

  | Mesure | Résultat |
  |---|---|
  | Erreurs | 0 |
  | Processeur | 25 à 33 % d’un seul cœur |
  | Mémoire | 140 à 170 Mo |
  | Mise à jour des files et connexion, p95 | 25 à 140 ms |
  | Actions des téléphones (inscrire, orienter, appeler, vérifier une sortie, chercher un nom), p95 | 1 s maximum (médiane 0,1 à 0,3 s) |
  | Pire action mesurée | 1,3 s |

  « p95 » : 95 % des réponses arrivent en moins de ce temps.

Pour refaire ces tests sur l’ordinateur du jour J, lancez `pnpm test:caravane` depuis le projet (voir `tests/`).

**Reste à faire avant la première caravane** : un essai réel avec l’ordinateur, le routeur et de vrais téléphones Android et iPhone, à la distance réelle des salles.
