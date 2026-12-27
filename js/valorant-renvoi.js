// /valorant était une page à part ; c'est maintenant une partie du site (/#valorant). Les anciens liens restent bons (le bot, les
// favoris, le retour de la connexion Discord) : ils mènent à la partie, avec ce qui suit l'adresse.
//   /valorant → /#valorant     /valorant?liaison=ok#va-moi → /?liaison=ok#va-moi
location.replace("/" + location.search + (location.hash.length > 1 ? location.hash : /[?&]liaison=/.test(location.search) ? "#va-moi" : "#valorant"));
