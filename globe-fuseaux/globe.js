import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7/+esm";
import * as topojson from "https://cdn.jsdelivr.net/npm/topojson-client@3/+esm";
console.log(d3.version);

const bulle = d3.select("#bulle");

let fuseauSurvole = null;

// paramètres pour la taille du canva
const taille = Math.min(window.innerWidth, window.innerHeight) * 0.9;
const height = taille;
const width = taille;

//selection du canva, là où on veut disposer le globe
const canvas = d3.select("canvas#globe")
    // on donne les attributs prédéfinits au canva
    .attr("height", height)
    .attr("width", width);
// le contexte nou s donne acces à la fonction de dessin dans le canva
const context = canvas.node().getContext("2d");

// la projection
const scale = height / 2.5; // echelle de notre proj, valeur arbitraire
const centrePoint = [width / 2, height / 2]; // point central : pour fixer le centre de la projection au centre du canva
// toutes les projections : https://deepwiki.com/d3/d3/5.5-geographic-projections-(d3-geo)
// ou encore : https://gist.github.com/mbostock/29cddc0006f8b98eff12e60dd08f59a7
const projection = d3.geoOrthographic().center([0, 0]).precision(0.1); // le centre ici c'est les coordonnees
projection.scale(scale).translate(centrePoint); // centre visuel

let path = d3.geoPath().projection(projection).context(context); // pour décrire les formes du chemin, les formes des masses de terres

// fonction render : description des éléments de la sphere
const render = (sphere, land, frontieres, fuseaux, path) => { // NOTE : une fonction reçoit ses valeurs par position, pas par nom
   
    context.clearRect(0, 0, width, height); // s'assurer que le canva est bien vide à chaque rotation
    
    // centre et rayon du globe (utilisés par le halo et l'ombre)
    const [cx, cy] = projection.translate(); // centre du globe à l'écran
    const r = projection.scale(); //rayon du globe en px

    //halo
    const halo = context.createRadialGradient(
        cx, cy, r * 0.95,
        cx, cy, r * 1.075
    );
    halo.addColorStop(0, "rgba(232, 240, 255, 0.2)");   // lueur forte près du bord
    halo.addColorStop(1, "rgba(232, 240, 255, 0)");     // disparaît vers l'extérieur
    context.beginPath();
    context.arc(cx, cy, r * 1.2, 0, 2 * Math.PI);
    context.fillStyle = halo;
    context.fill();
 
    // sphere
    context.beginPath(); // commencer un nouveau dessin
    path(sphere); // trace le contour des terres
    context.closePath();
    context.fillStyle = "#819cc9";
         //context.strokeStyle = "#e8f0ff8A"; //halo. Le 8A = transparence. Ancien halo
    context.fill();

    // masses terrestres, terre et frontières
    context.beginPath();
    path(land);
    context.closePath();
    context.fillStyle = "#5867ad";
    context.fill();

    // frontières
    context.beginPath();
    path(frontieres);
    context.strokeStyle = "#23327d";
    context.lineWidth = 0.5;
    context.stroke();

    // fuseaux horaires
    context.beginPath();
    path(fuseaux);
    context.strokeStyle = "#ffce33";
    context.lineWidth = 1;
    context.stroke();

    //degrade radial globe
    const ombre = context.createRadialGradient(
        cx, cy, 0, // cercle de départ : un point au centre du globe
        cx, cy, r  // cercle d'arrivée : le bord du globe
    );
    ombre.addColorStop(0, "rgba(23, 35, 51, 0)"); // transparent près de la lumière
    ombre.addColorStop(0.7, "rgba(23, 35, 51, 0.05)");
    ombre.addColorStop(1, "rgba(23, 35, 51, 0.30)");  // sombre sur le bord
    context.beginPath();
    path(sphere);
    context.fillStyle = ombre;
    context.fill();

    if (fuseauSurvole) {
        context.beginPath();
        path(fuseauSurvole);
        context.fillStyle = "rgba(255, 209, 102, 0.35)";
        context.fill();
        context.strokeStyle = "#ffd166";
        context.lineWidth = 2;
        context.stroke();
    }
};


// Chargement des données géo :pays depuis le package npm world-atlas et fuseaux depuis un fichier local
// Promise.all() permet d'attendre le chargement des deux fichiers avant d'exécuter la suite du code
Promise.all([
    d3.json("https://cdn.jsdelivr.net/npm/world-atlas@1/world/110m.json"),
    d3.json("./tz_simp_5_fr.json")
]).then(([world, fuseaux]) => {
    console.log(fuseaux)
    const sphere = { type: "Sphere" }
    const land = topojson.feature(world, world.objects.land);
    const frontieres = topojson.mesh(world, world.objects.countries, (a, b) => a !== b);

    // éloigner légèrement des pôles les points situés pile dessus (sinon geoContains se trompe)
    const eloignerDesPoles = (contour) => {
        contour.forEach(point => {
            if (point[1] > 89.9) point[1] = 89.9;
            if (point[1] < -89.9) point[1] = -89.9;
        });
    };

    // remettre à l'endroit les morceaux de fuseaux dont les sommets tournent dans le mauvais sens
    const remettreALEndroit = (contours) => {
        contours.forEach(eloignerDesPoles);
        if (d3.geoArea({ type: "Polygon", coordinates: contours }) > 2 * Math.PI) {
            contours.forEach(contour => contour.reverse());
        }
    };


    fuseaux.features.forEach(f => {
        const g = f.geometry;
        if (!g) return;   // fuseau sans géométrie (effacé par la simplification) : on passe
        if (g.type === "Polygon") {
            remettreALEndroit(g.coordinates);
        } else if (g.type === "MultiPolygon") {
            g.coordinates.forEach(morceau => remettreALEndroit(morceau));
        }
    });
    
    // on dessine tout ça
    render(sphere, land, frontieres, fuseaux, path);



    // la rotation
    const sensitivity = 10; //la vitesse

    // détection de l'interaction "glisser" avec l'utilisateur
    let isDragging = false;

    //le drag
    const drag = d3.drag()
        .on("start", () => { isDragging = true; }) // clic de l'utilisateur
        .on("drag", (event) => {
            const rotate = projection.rotate();
            const k = sensitivity / projection.scale(); // nombre de degrés dont le globe tourne. C'est la vitesse divisé par le rayon du globe en pixels (~200/300)
            // la division permet de garder la meme vitesse, quel que soit la taille du globe
            projection.rotate([
                rotate[0] + event.dx * k, //converti ds pixels de souris en degrés de rotation.
                rotate[1] - event.dy * k
            ]);
        })
        .on("end", () => { isDragging = false }) // laché du  clic que l'utilisateur

    canvas.call(drag); // attache du grad au canvas

    //la rotation auto
    d3.timer(function () { // le timer sert à l'animation
        if (!isDragging) { //si pas d'interaction 
            const rotate = projection.rotate();
            const k = sensitivity / projection.scale();
            projection.rotate([
                rotate[0] - 1 * k,
                rotate[1]
            ])
            path = d3.geoPath().projection(projection).context(context);
        }
        render(sphere, land, frontieres, fuseaux, path);
    }, 100);

    //se lit : quand la souris bouge, prends sa position, convertis-la en coordonnées géographiques, cherche le fuseau qui contient ce point, et écris son nom
    canvas.on("mousemove", (event) => {
        const [x, y] = d3.pointer(event);  // position de la souris dans le canvas
        const lonlat = projection.invert([x, y]); // pixels ->  [longitude, latitude]
        const fuseau = fuseaux.features.find(f => d3.geoContains(f, lonlat));
        fuseauSurvole = fuseau || null;
        if (fuseau) {
            d3.select("#bulle-titre").text(fuseau.properties.utc_format);
            d3.select("#bulle-lieux").text(fuseau.properties.places || "");
            bulle.style("display", "block"); //met un block si ya un fuseau sous le souris
        } else {
            bulle.style("display", "none"); //sinon met pas de block
        }
    });

    canvas.on("mouseleave", () => {
        fuseauSurvole = null;
        bulle.style("display", "none"); 
    });

});
