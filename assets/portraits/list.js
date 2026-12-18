"use strict";
// Portraits présents dans ce dossier (les autres sont dessinés en code).
// Après avoir déposé une image, ajouter son nom ici, par exemple "01-sacha.png".
Arcade.portraitFiles = [
  "01-sacha.png", "02-sacha-aie.png", "03-sacha-peur.png", "04-sacha-victoire.png",
  "05-elyre.png", "06-elyre-attaque.png", "07-elyre-ko.png",
  "08-mica-bulle.png", "09-mica-libre.png",
  "10-nomi.png", "11-pollen.png", "12-mecano.png", "13-marchande.png", "14-postier.png"
];
// Chargées dès le départ : aucun portrait de secours ne clignote à la première apparition.
Arcade.portraitFiles.forEach(file => Arcade.portraitImage(file));
