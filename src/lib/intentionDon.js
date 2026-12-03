// 1.4.9 : listes du formulaire « Mon intention de don » (mêmes clés que pocketbase/pb_hooks/lib/intentionDon.js).

export const CONTACTS = {
  whatsapp: "WhatsApp",
  appel: "Appel téléphonique",
  email: "E-mail",
  app: "Message dans l'application",
};

export const DONS = {
  argent: "Argent",
  materiel: "Matériel (équipement, instruments…)",
  nourriture: "Nourriture",
  vetements: "Vêtements",
  temps: "Mon temps (bénévolat, service)",
};

export const DEVISES = {
  MGA: "MGA (Ariary)",
  EUR: "EUR (Euro)",
  USD: "USD (Dollar)",
};

/** Message d'erreur à afficher, ou "" si le formulaire peut partir. */
export function verifierIntention(f) {
  if (!f.prenom?.trim() || !f.nom?.trim()) return "Indiquez votre prénom et votre nom.";
  const c = (f.coordonnee || "").trim();
  if (f.contact === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c)) return "Indiquez une adresse e-mail valide.";
  if ((f.contact === "appel" || f.contact === "whatsapp") && !/^\+?[0-9 ().-]{6,25}$/.test(c)) return "Indiquez un numéro de téléphone valide.";
  if (f.montant && !/^[0-9 .,]{1,20}$/.test(f.montant.trim())) return "Le montant ne doit contenir que des chiffres.";
  return "";
}
