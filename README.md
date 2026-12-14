# 11Stadium

Application autonome de billetterie et contrôle d’accès, construite sur le socle Appwrite de 11Desk.

## Fonctionnalités de la première version

- Connexion avec les comptes et droits existants ;
- sélection d’un club ayant la billetterie activée ;
- tableau de bord des événements et entrées ;
- configuration des stades et tribunes ;
- ouverture d’une billetterie liée à un match ;
- émission de billets, envoi par e-mail et suivi des règlements ;
- scanner QR code en plein écran, compatible mobile ;
- statistiques des billets et des entrées.

## Données et isolation

11Stadium ne duplique aucune donnée : chaque requête Appwrite est isolée par `clubId`.
Les mêmes stades, événements, billets et scans restent donc visibles depuis 11Desk et 11Stadium.

## Lancement local

```bash
npm start
```

La première publication nécessitera un site Appwrite distinct, son propre domaine et l’ajout de ce domaine à la liste des plateformes autorisées du projet Appwrite.

## Étape suivante

L’onboarding autonome d’un club (création d’un club 11Stadium sans activer les autres modules 11Desk) sera ajouté dans la fonction Appwrite avant l’ouverture commerciale.
