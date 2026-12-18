"use strict";
// Images de personnages présentes dans ce dossier (les autres sont dessinés en code).
// Après avoir déposé une image, ajouter son nom ici, par exemple "sacha-repos.png".
Arcade.spriteFiles = [
  "sacha-course-1.png", "sacha-course-2.png", "sacha-saut.png", "sacha-aie.png",
  "sacha-garde.png", "sacha-frappe.png", "sacha-ko.png", "sacha-repos.png",
  "elyre-repos.png", "elyre-annonce.png", "elyre-coup.png", "elyre-garde.png",
  "elyre-etourdie.png", "elyre-ko.png", "monstre-spore.png", "monstre-plumeau.png",
  "monstre-planeur.png", "monstre-scarabee.png", "kart-sacha.png", "kart-bf62b2.png",
  "kart-41bfa4.png", "kart-f7bd4e.png", "kart-678cdd.png", "kart-ee766f.png",
  "kart-a8cc5a.png", "kart-9870d2.png", "ombre.png", "ombre-fachee.png",
  "decor-duel.jpg"
];
// [hauteur par rapport à la taille de référence du personnage, position des pieds de 0 à 1 dans la largeur]
// pour que toutes les poses d'un même personnage aient la même taille à l'écran.
Arcade.spriteInfo = {
  "sacha-course-1.png": [1.0, 0.5],
  "sacha-course-2.png": [0.996, 0.5],
  "sacha-saut.png": [0.964, 0.5],
  "sacha-aie.png": [0.986, 0.5],
  "sacha-garde.png": [0.907, 0.5],
  "sacha-frappe.png": [1.025, 0.42],
  "sacha-ko.png": [0.932, 0.5],
  "sacha-repos.png": [1.06, 0.5],
  "elyre-repos.png": [1.0, 0.455],
  "elyre-annonce.png": [1.118, 0.459],
  "elyre-coup.png": [0.882, 0.584],
  "elyre-garde.png": [1.006, 0.528],
  "elyre-etourdie.png": [0.959, 0.5],
  "elyre-ko.png": [0.738, 0.502],
  "monstre-spore.png": [1, 0.5],
  "monstre-plumeau.png": [1, 0.5],
  "monstre-planeur.png": [1, 0.5],
  "monstre-scarabee.png": [1, 0.5],
  "kart-sacha.png": [1.09, 0.5],
  "kart-bf62b2.png": [1.03, 0.5],
  "kart-41bfa4.png": [1.03, 0.5],
  "kart-f7bd4e.png": [1.03, 0.5],
  "kart-678cdd.png": [1.03, 0.5],
  "kart-ee766f.png": [1.03, 0.5],
  "kart-a8cc5a.png": [1.03, 0.5],
  "kart-9870d2.png": [1.03, 0.5]
};
Arcade.spriteFiles.forEach(file => Arcade.spriteImage(file));
