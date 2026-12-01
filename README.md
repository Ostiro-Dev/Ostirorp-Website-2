# Boutique Ostiro RP

Site statique de la boutique : https://boutique.ostiro-network.fr

- Paiement et livraison en jeu : Tebex (API Headless).
- Réglage : `js/config.js` → `tebexToken` (Tebex > Integrations > Headless API > Public Token).
  Tant que la clé est vide, la boutique affiche un catalogue d'exemple (faux produits, faux prix) et le paiement est désactivé.
- Hébergement : GitHub Pages (branche `main`, dossier racine), domaine dans `CNAME`.
