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

// zone couverte par nos données (sud-ouest, nord-est) : à adapter à ce que tu as découpé
const limites = L.latLngBounds([36, -20], [54, 25]);

var map = L.map('map', {
    zoomSnap: 0.25,                 // zooms intermédiaires
    maxZoom: 9,
    maxBounds: limites,             // on ne peut pas sortir de la zone
    maxBoundsViscosity: 1.0
});

// le zoom minimum se calcule selon la taille de la fenêtre : jamais de bord vide
map.setMinZoom(map.getBoundsZoom(limites, true));
window.addEventListener('resize', () => {
    map.setMinZoom(map.getBoundsZoom(limites, true));
});

// démarrage sur la France métropolitaine
map.fitBounds([[41, -5.5], [51.5, 10]]);

// Une couleur par tranche de profondeur
const couleursBandes = {
  '-5000': '#1b4b91', '-4000': '#2a5ba3', '-3000': '#3b76bb', '-2000': '#5189c7',
  '-1000': '#6b9fd3', '-500': '#89b5de', '-200': '#a9c9e9', '-100': '#c3d9f0',
  '-50': '#d8e7f6', '-20': '#e8f1fa', '-10': '#f1f7fc', '0': '#f6fafd'
};

Promise.all([
  fetch('courbes_ok_lisses.geojson').then(r => r.json()),
  fetch('terres_regroupees.geojson').then(r => r.json()),
  fetch('france.geojson').then(r => r.json())
]).then(([bandes, terres, france]) => {

  // 1) Aplats de profondeur (tout en dessous)
  L.geoJSON(bandes, {
    style: f => {
      const c = couleursBandes[f.properties.prof_max] || '#f6fafd';
      return { fillColor: c, fillOpacity: 1, color: c, weight: 0.6 };
    }
  }).addTo(map);

  // 2) Terres : fond blanc
  L.geoJSON(terres, {
    style: { fillColor: '#ffffff', fillOpacity: 1, stroke: false, className: 'terres-fond' }
  }).addTo(map);

  // 3) Trait de côte, par-dessus
  L.geoJSON(terres, {
    style: { fill: false, color: '#333238', weight: 0.8 }
  }).addTo(map);

  // 4) France : fond avec bande grise interne
  L.geoJSON(france, {
    style: {
      fillColor: '#ffffff',
      fillOpacity: 1,
      stroke: false,
      className: 'terres-fond'    // la même classe que les terres : elle applique le filtre
    }
  }).addTo(map);

  // 5) France : contour noir, par-dessus
  L.geoJSON(france, {
    style: { fill: false, color: '#1a1a1a', weight: 1 }
  }).addTo(map);
});

  

const niveaux = [0, -10, -20, -50, -100, -200, -500, -1000, -2000, -3000, -4000, -5000];


L.control.scale({
    imperial: false // enleve les miles
}).addTo(map);

const legende = L.control({ position: 'bottomleft' });
legende.onAdd = function () {
  const div = L.DomUtil.create('div', 'legende');
  div.innerHTML = '<div class="legende-titre">Profondeur (m)</div>';
  for (let i = 0; i < niveaux.length - 1; i++) {
    div.innerHTML +=
      '<div class="legende-ligne"><span class="legende-couleur" style="background:' +
      couleursBandes[niveaux[i + 1]] + '"></span>' +
      niveaux[i] + ' à ' + niveaux[i + 1] + '</div>';
  }
  return div;
};
legende.addTo(map);


const noms = [
  { texte: 'Manche',               pos: [50.1, -2.2], type: 'mer' },
  { texte: 'Océan Atlantique',     pos: [46.0, -8.0], type: 'mer' },
  { texte: 'Golfe de Gascogne',    pos: [45.0, -4.2], type: 'mer' },
  { texte: 'Mer du Nord',          pos: [53.2,  3.0], type: 'mer' },
  { texte: 'Mer Celtique',         pos: [49.3, -8.0], type: 'mer' },
  { texte: 'Golfe du Lion',        pos: [42.8,  4.5], type: 'mer' },
];

noms.forEach(n => {
  L.marker(n.pos, {
    icon: L.divIcon({
      className: 'nom-carte nom-' + n.type,
      html: '<span>' + n.texte + '</span>',
      iconSize: [0, 0]
    }),
    interactive: false
  }).addTo(map);
});


const iconeMaregraphe = new L.Icon({
    iconUrl: 'logo_mare_3.png',
    iconSize: [20, 21],
    iconAnchor: [14, 14],      // le centre de l'image : la moitié de iconSize
    tooltipAnchor: [0, -14]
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
            const toutesHeures = mesures.map(m => m.timestamp.slice(11, 16));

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
                + '<b>Dernière hauteur :</b> ' + derniere.toFixed(2) + ' m à ' + heureDerniere + ' UTC (' + tendance + ') <br>'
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
            L.marker([s.latitude, s.longitude], { icon: iconeMaregraphe })
                .bindTooltip(nomLisible(s.name), { direction: 'top' })   // le nom s'affiche au survol
                .on('click', () => afficherGraphique(s.shom_id, nomLisible(s.name)))
                .addTo(map);
        });
    });

/* ====== LÉGENDE : à réactiver quand les aplats (bandes.geojson) existeront ======
   Il faut alors définir couleursBandes AVANT ce bloc, et le coller en dehors du .then(...)

// légende des profondeurs (du moins profond au plus profond)
const niveaux = [0, -10, -20, -50, -100, -200, -500, -1000, -2000, -3000, -4000, -5000];
const nombre = (n) => Math.abs(n).toLocaleString('fr-FR');    // 1000 devient "1 000"

const legende = L.control({ position: 'bottomleft' });

legende.onAdd = function () {
    const div = L.DomUtil.create('div', 'legende');
    let html = '<div class="legende-titre">Profondeur (m)</div>';

    niveaux.forEach((niveau, i) => {
        const suivant = niveaux[i + 1];
        const texte = (suivant === undefined)
            ? '> ' + nombre(niveau)                       
            : nombre(niveau) + ' – ' + nombre(suivant);   
        html += '<div class="legende-ligne">'
              + '<span class="legende-couleur" style="background:' + couleursBandes[String(niveau)] + '"></span>'
              + texte
              + '</div>';
    });

    div.innerHTML = html;
    return div;
};

legende.addTo(map);
*/