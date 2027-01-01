// /valorant : l'ancienne adresse du Spike (les liens du bot, les favoris, le retour de la connexion Discord avec ?liaison=…). Elle mène à /spike, avec ce qui suit.
location.replace("/spike" + location.search + (/^#va-moi$/.test(location.hash) || /[?&]liaison=/.test(location.search) ? "#moi-spike" : location.hash === "#valorant" ? "" : location.hash));
