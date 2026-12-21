    const zone = document.getElementById('graph');
    const message = document.getElementById('message');
    const infos = document.getElementById('infos');
    const conteneurPrincipal = document.getElementById('conteneur-principal');
    const boutonfermer = document.getElementById('fermer');
    const divCarte = document.getElementById('map');   // la boîte HTML de la carte

    // Police et couleur par défaut de tous les graphiques
    Chart.defaults.font.family = '"Mukta Malar", sans-serif';
    Chart.defaults.color = '#555';

    let graphique = null;

    var map = L.map('map').setView([46.5397, 2.4303], 5);

    L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Ocean/World_Ocean_Base/MapServer/tile/{z}/{y}/{x}', {
        maxZoom: 13,
        attribution: 'Tiles &copy; Esri &mdash; Sources: GEBCO, NOAA, CHS, OSU, UNH, CSUMB, National Geographic, DeLorme, NAVTEQ, and Esri'
    }).addTo(map);

    L.control.scale({
        imperial: false // enleve les miles
    }).addTo(map);

    const iconeMaregraphe = new L.Icon({
        iconUrl: 'logo_mare.png',
        iconSize: [18, 19],    
        iconAnchor: [19, 20],    
        tooltipAnchor: [0, -20]  
    });


    // Transforme un nom du SHOM (LE_CROUESTY) en nom lisible (Le Crouesty)
    function nomLisible(nom) {

        // tirets bas remplacés par des espaces, tout en minuscules
        let texte = nom.replaceAll('_', ' ').toLowerCase();

        // une majuscule au début de chaque mot séparé par un espace
        texte = texte.split(' ').map(mot => mot.charAt(0).toUpperCase() + mot.slice(1)).join(' ');

        //  une majuscule après chaque trait d'union (Saint-Malo)
        texte = texte.split('-').map(mot => mot.charAt(0).toUpperCase() + mot.slice(1)).join('-');

        return texte;
    }

    // Fonction qui affiche le graphique d'une station, à partir de son id
    function afficherGraphique(id, ville) {

        // Ouvrir le panneau, et prévenir la carte qu'elle a changé de taille
        conteneurPrincipal.classList.add('ouvert');

        // Effacer la station précédente et prévenir que les données arrivent
        if (graphique) {
            graphique.destroy();
            graphique = null;
        }
        infos.innerHTML = '';
        message.textContent = 'Chargement des données de ' + ville + '…';


        // Calculer la période : les 24 dernières heures
        const maintenant = new Date();                                       // l'instant présent
        const hier = new Date(maintenant.getTime() - 24 * 60 * 60 * 1000);  // 24 heures avant

        // Construire l'adresse du SHOM avec l'identifiant et la période
        const adresse = 'https://services.data.shom.fr/maregraphie/observation/json/'
            + id
            + '?sources=1&dtStart=' + hier.toISOString()
            + '&dtEnd=' + maintenant.toISOString();

        console.log(adresse);   // pour vérifier

        fetch(adresse)
            .then(response => response.json())
            .then(reponse => {
                const mesures = reponse.data;

                // S'il n'y a aucune mesure : effacer l'ancien graphique, prévenir et s'arrêter
                if (mesures.length === 0) {
                    if (graphique) {
                        graphique.destroy();
                        graphique = null;
                    }
                    infos.innerHTML = '';
                    message.textContent = 'Pas de données récentes pour ' + ville + '.';
                    return;
                }
                message.textContent = '';

                // listes complètes (une mesure par minute) : pour les calculs
                const toutesHauteurs = mesures.map(m => m.value);
                const toutesHeures = mesures.map(m => m.timestamp.slice(11,16));

                // la dernière hauteur et son heure
                const n = toutesHauteurs.length; // nbr de mesures
                const derniere = toutesHauteurs[n - 1]; // la dernière hauteur
                const heureDerniere = toutesHeures[n - 1];

                // la tendance (comparaison avec il y a 10 minutes)
                const avant = toutesHauteurs[n - 11];
                let tendance;
                if (derniere > avant) {
                    tendance = 'montante ↗';
                } else {
                    tendance = 'descendante ↘';
                }

                //le maximum, le minimum et leurs heures
                const maxi = Math.max(...toutesHauteurs);
                const mini = Math.min(...toutesHauteurs);
                const heureMaxi = toutesHeures[toutesHauteurs.indexOf(maxi)];
                const heureMini = toutesHeures[toutesHauteurs.indexOf(mini)];

                //le marnage
                const marnage = maxi - mini;

                // affichage dans le panneau
                infos.innerHTML =
                '<h2>' + ville + '</h2>'
                + '<b>Dernière hauteur :</b> '+ derniere.toFixed(2) + ' m à '+ heureDerniere + ' UTC (' + tendance + ') <br>'
                + '<b>Maximum (des 24 dernières heures) : </b>' + maxi.toFixed(2) + ' m à ' + heureMaxi + ' UTC<br>'
                + '<b>Minimum (des 24 dernières heures) : </b>' + mini.toFixed(2) + ' m à ' + heureMini + ' UTC<br>'
                + '<b>Marnage : </b>' + marnage.toFixed(2) + ' m';

                // Listes allégées (une mesure sur dix) : pour le graphique
                const mesuresAllegees = mesures.filter((m, i) => i % 10 === 0);
                const hauteurs = mesuresAllegees.map(m => m.value);
                const heures = mesuresAllegees.map(m => m.timestamp.slice(11, 16));


                if (graphique) {
                    graphique.destroy();
                }

                graphique = new Chart(zone, {
                    type: 'line',
                    data: {
                        labels: heures,                              // l'axe horizontal : les heures
                        datasets: [{
                            data: hauteurs,                          // la courbe : les hauteurs d'eau
                            borderColor: '#1F3A5F',                  // couleur de la ligne (bleu marine)
                            borderWidth: 2,                          // épaisseur de la ligne
                            pointRadius: 0,                          // pas de points ronds sur la courbe
                            pointHoverRadius: 4,                     // un point n'apparaît qu'au survol
                            tension: 0.35,                           // lisse la courbe (0 = anguleuse)
                            fill: true,                              // remplir sous la courbe
                            backgroundColor: 'rgba(107, 168, 219, 0.25)'   // bleu clair à 25 % d'opacité
                        }]
                    },
                    options: {
                        maintainAspectRatio: false,
                        interaction: { mode: 'index', intersect: false },   // l'infobulle suit la souris, sans viser un point
                        scales: {
                            y: {
                                title: { display: true, text: 'Hauteur d\'eau (m)' },
                                grid: { color: 'rgba(0, 0, 0, 0.06)' }   // quadrillage très discret
                            },
                            x: {
                                grid: { display: false },                // pas de quadrillage vertical
                                ticks: { maxTicksLimit: 10 },
                                title: { display: true, text: 'Heure (UTC)' }
                            }
                        },
                        plugins: {
                            legend: { display: false },                  // une seule courbe : pas besoin de légende
                            tooltip: {
                                callbacks: {
                                    label: (contexte) => contexte.parsed.y.toFixed(2) + ' m'   // 3.4217 devient "3.42 m"
                                }
                            }
                        }
                    }
                })
            })
            // Si le SHOM ne répond pas (ou répond autre chose que prévu) : on prévient l'utilisateur
            .catch(() => {
                message.textContent = 'Impossible de récupérer les données du SHOM pour le moment.';
            })
    }

    // Fermer le panneau au clic sur la croix
    boutonfermer.addEventListener('click', () => {
        conteneurPrincipal.classList.remove('ouvert');
    })

    // À la fin de l'animation de largeur de la carte, prévenir Leaflet
    divCarte.addEventListener('transitionend', e => {
        if (e.propertyName === 'width') {
            map.invalidateSize();
        }
    })

    fetch('https://services.data.shom.fr/maregraphie/service/tidegauges')
        .then(response => response.json())        // lire le fichier
        .then(stations => {
        // a. garder seulement les stations en service
        const stationsOK = stations.filter(s => s.state === 'OK');
        console.log(stationsOK.length);   // pour vérifier

        stationsOK.forEach(s => {
            L.marker([s.latitude, s.longitude], {icon: iconeMaregraphe})
            .bindTooltip(nomLisible(s.name), { direction: 'top' })   // le nom s'affiche au survol
            .on('click', () => afficherGraphique(s.shom_id, nomLisible(s.name)))
            .addTo(map);
        });
    });

    