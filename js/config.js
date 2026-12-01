/*
 * Réglages de la boutique Ostiro RP.
 *
 * tebexToken : la clé publique "Headless" de ta boutique Tebex.
 *   Tebex > Integrations > Headless API > Public Token (commence souvent par des lettres/chiffres).
 *   Tant qu'elle est vide, la boutique affiche un catalogue d'EXEMPLE (faux produits, faux prix).
 *
 * siteUrl : adresse du site principal (liens Règlement, CGV...).
 * currency : devise affichée en mode exemple.
 */
window.OSTIRO_SHOP = {
  tebexToken: "15gl2-d0d15817fd45eb21039425cd6ea67bca0a91d075",
  siteUrl: "https://rp.ostiro-network.fr/",
  currency: "EUR"
};
