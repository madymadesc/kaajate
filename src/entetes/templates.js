import { LOGO_CSC, LOGO_CSC_GRIS } from "./logo-csc.js";

// Modèles d'en-tête et exemples prêts à l'emploi (tout reste modifiable)
export const MODELES = [
    { id: "classique", label: "Classique", icon: "fa-align-center" },
    { id: "bandeau", label: "Bandeau", icon: "fa-window-maximize" },
    { id: "elegant", label: "Élégant", icon: "fa-gem" },
    { id: "minimal", label: "Minimal", icon: "fa-minus" },
    { id: "encadre", label: "Encadré", icon: "fa-vector-square" },
    { id: "lateral", label: "Latéral", icon: "fa-grip-lines-vertical" },
    { id: "peinture", label: "Bannière peinture", icon: "fa-paint-roller" },
    { id: "filet", label: "Filet", icon: "fa-grip-lines" },
    { id: "courbes", label: "Courbes", icon: "fa-water" },
    { id: "sobre", label: "Noir et blanc", icon: "fa-adjust" },
    { id: "vague", label: "Vague", icon: "fa-wave-square" }
];

export const COULEURS = ["", "#2c6a6e", "#1d4ed8", "#7c3aed", "#be185d", "#c2410c", "#15803d", "#b91c1c", "#334155", "#a16207", "#022055"];

const CSC = { nom: "Camara Service Center", description: "L'excellence au service de tous", telephone: "+223 72 66 66 50 / +223 75 33 60 27", email: "madymades13@gmail.com", adresse: "Daoudabougou, Bamako - Mali", footerMessage: "Merci de votre confiance", footerNote: "", showAuto: false };

export const EXEMPLES = [
    Object.assign({ titre: "Camara : filet", modele: "filet", couleur: "#022055", logo: LOGO_CSC }, CSC),
    Object.assign({ titre: "Camara : courbes", modele: "courbes", couleur: "#022055", logo: LOGO_CSC }, CSC),
    Object.assign({ titre: "Camara : noir et blanc", modele: "sobre", couleur: "#111111", logo: LOGO_CSC_GRIS }, CSC),
    Object.assign({ titre: "Camara : vague", modele: "vague", couleur: "#022055", logo: LOGO_CSC }, CSC),
    { titre: "Peintre en bâtiment", modele: "peinture", couleur: "", nom: "Dramane Doumbia", description: "Dit Ladji\nPeintre de Bâtiment & Décorateur", telephone: "(223) 76 39 75 67", adresse: "Daoudabougou, Bamako - Mali", footerMessage: "Merci de votre confiance", footerNote: "", showAuto: false },
    { titre: "Boutique générale", modele: "classique", couleur: "#0f766e", nom: "Boutique Awa Services", description: "Vente en gros et détail", telephone: "+223 70 00 00 01", adresse: "Hamdallaye ACI 2000, Bamako", footerMessage: "Merci de votre confiance", footerNote: "RCCM : MA.BKO.2024.B.1234", showAuto: true },
    { titre: "Bureau d'études", modele: "bandeau", couleur: "#1d4ed8", nom: "Sahel Conseil & Études", description: "Ingénierie, topographie et suivi de chantiers", telephone: "+223 70 00 00 02", adresse: "Quartier du Fleuve, Bamako", footerMessage: "Votre projet, notre expertise", footerNote: "NIF : 087654321 · Banque : ML00 0000 1234 5678", showAuto: false },
    { titre: "Pharmacie / santé", modele: "elegant", couleur: "#15803d", nom: "Pharmacie Nouvelle Santé", description: "Médicaments, parapharmacie et conseils", telephone: "+223 70 00 00 03", adresse: "Avenue de l'Indépendance, Bamako", footerMessage: "Prenez soin de vous", footerNote: "Ouvert 7j/7 · Garde de nuit sur demande", showAuto: false },
    { titre: "Services informatiques", modele: "minimal", couleur: "#334155", nom: "Cyber Digital Plus", description: "Impression, saisie, réseaux et maintenance", telephone: "+223 70 00 00 04", adresse: "Magnambougou, Bamako", footerMessage: "Merci pour votre visite", footerNote: "Garantie 3 mois sur les réparations", showAuto: true },
    { titre: "Restaurant / traiteur", modele: "encadre", couleur: "#be185d", nom: "Chez Fanta Traiteur", description: "Cuisine locale, buffets et livraisons", telephone: "+223 70 00 00 05", adresse: "Sogoniko, Bamako", footerMessage: "Bon appétit et à bientôt", footerNote: "Commandes 24 h à l'avance pour les événements", showAuto: false },
    { titre: "Matériaux / bâtiment", modele: "lateral", couleur: "#c2410c", nom: "Faso Matériaux & Construction", description: "Ciment, fer, carrelage et plomberie", telephone: "+223 70 00 00 06", adresse: "Route de Koulikoro, Bamako", footerMessage: "Qualité garantie", footerNote: "Les marchandises vendues ne sont ni reprises ni échangées", showAuto: true }
];
