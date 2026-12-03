import React, { useState } from "react";
import { ChevronDown, Loader2, Lock } from "lucide-react";
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { CONTACTS, DONS, DEVISES, verifierIntention } from "@/lib/intentionDon";

// 1.4.9 : « Mon intention de don » : formulaire ouvert par le bouton de la page Don.
// Mise en page du design A (deux parties « Vous » / « Votre don »), couleurs du design B (nuit bleu-violet).

const champ =
  "w-full rounded-2xl border border-white/15 bg-white/[0.07] px-4 py-3 text-[15px] text-white placeholder:text-white/40 outline-none transition focus:border-[#8fa6ff] focus:shadow-[0_0_0_4px_rgba(124,155,255,0.18)]";

function Etiquette({ htmlFor, children }) {
  return (
    <label htmlFor={htmlFor} className="mb-1.5 ml-1 block text-xs font-extrabold tracking-wide text-white/75">
      {children}
    </label>
  );
}

function Liste({ id, value, onChange, options }) {
  return (
    <div className="relative">
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className={`${champ} appearance-none pr-10 [&>option]:bg-[#221a48] [&>option]:text-white`}>
        {options.map(([v, l]) => (
          <option key={v} value={v}>{l}</option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-white/60" aria-hidden="true" />
    </div>
  );
}

export default function FormulaireDon({ open, onOpenChange, user, onEnvoyer }) {
  const [f, setF] = useState(() => ({
    prenom: user?.first_name || "",
    nom: user?.last_name || "",
    contact: "whatsapp",
    coordonnee: "",
    don: "argent",
    devise: "MGA",
    montant: "",
    message: "",
  }));
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState("");
  const maj = (k) => (v) => setF((o) => ({ ...o, [k]: v }));

  const envoyer = async (e) => {
    e.preventDefault();
    const pb = verifierIntention(f);
    if (pb) return setErreur(pb);
    setErreur("");
    setEnvoi(true);
    try {
      await onEnvoyer(f);
    } catch (err) {
      setErreur(err?.message || "Une erreur est survenue. Veuillez réessayer.");
    } finally {
      setEnvoi(false);
    }
  };

  const libelleCoord = f.contact === "email" ? "Adresse e-mail" : f.contact === "whatsapp" ? "Numéro WhatsApp" : "Numéro de téléphone";

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="max-h-[94vh] border-white/10 bg-gradient-to-b from-[#141b3a] via-[#1d1440] to-[#2a1030] text-white">
        <form onSubmit={envoyer} className="mx-auto flex w-full max-w-md flex-col overflow-y-auto overscroll-contain px-4 pb-6">
          <DrawerHeader className="px-1 text-left">
            <DrawerTitle className="text-2xl font-black text-white">Mon intention de don</DrawerTitle>
            <DrawerDescription className="text-white/65">L'église vous recontactera pour organiser votre don. Merci !</DrawerDescription>
          </DrawerHeader>

          <div className="mb-4 flex gap-1.5" aria-hidden="true">
            <i className="h-[5px] flex-1 rounded-full bg-gradient-to-r from-[#4A6CFE] to-[#8A56E2]" />
            <i className="h-[5px] flex-1 rounded-full bg-gradient-to-r from-[#8A56E2] to-[#FF57B2]" />
          </div>

          <div className="space-y-3 rounded-[24px] border border-white/10 bg-white/[0.05] p-4">
            <p className="text-[11px] font-black uppercase tracking-[0.14em] text-white/55">1 · Vous</p>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <Etiquette htmlFor="don-prenom">Prénom</Etiquette>
                <input id="don-prenom" autoComplete="given-name" value={f.prenom} onChange={(e) => maj("prenom")(e.target.value)} className={champ} maxLength={60} />
              </div>
              <div>
                <Etiquette htmlFor="don-nom">Nom</Etiquette>
                <input id="don-nom" autoComplete="family-name" value={f.nom} onChange={(e) => maj("nom")(e.target.value)} className={champ} maxLength={60} />
              </div>
            </div>
            <div>
              <Etiquette htmlFor="don-contact">Comment vous contacter ?</Etiquette>
              <Liste id="don-contact" value={f.contact} onChange={maj("contact")} options={Object.entries(CONTACTS)} />
            </div>
            {f.contact !== "app" && (
              <div>
                <Etiquette htmlFor="don-coord">{libelleCoord}</Etiquette>
                <input
                  id="don-coord"
                  type={f.contact === "email" ? "email" : "tel"}
                  inputMode={f.contact === "email" ? "email" : "tel"}
                  autoComplete={f.contact === "email" ? "email" : "tel"}
                  placeholder={f.contact === "email" ? "nom@exemple.com" : "+261 34 …"}
                  value={f.coordonnee}
                  onChange={(e) => maj("coordonnee")(e.target.value)}
                  className={champ}
                  maxLength={120}
                />
              </div>
            )}

            <p className="pt-2 text-[11px] font-black uppercase tracking-[0.14em] text-white/55">2 · Votre don</p>
            <div>
              <Etiquette htmlFor="don-type">Je souhaite donner</Etiquette>
              <Liste id="don-type" value={f.don} onChange={maj("don")} options={Object.entries(DONS)} />
            </div>
            {f.don === "argent" && (
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <Etiquette htmlFor="don-devise">Devise</Etiquette>
                  <Liste id="don-devise" value={f.devise} onChange={maj("devise")} options={Object.entries(DEVISES)} />
                </div>
                <div>
                  <Etiquette htmlFor="don-montant">Montant (facultatif)</Etiquette>
                  <input id="don-montant" inputMode="decimal" placeholder={f.devise === "MGA" ? "ex. 50 000" : "ex. 20"} value={f.montant} onChange={(e) => maj("montant")(e.target.value)} className={champ} maxLength={20} />
                </div>
              </div>
            )}
            <div>
              <Etiquette htmlFor="don-message">Un mot pour l'église (facultatif)</Etiquette>
              <textarea id="don-message" rows={3} placeholder="Votre message…" value={f.message} onChange={(e) => maj("message")(e.target.value)} className={`${champ} resize-none`} maxLength={500} />
            </div>
          </div>

          {erreur && <p role="alert" className="mt-3 text-center text-sm font-semibold text-[#ff9aa8]">{erreur}</p>}

          <button
            type="submit"
            disabled={envoi}
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#4A6CFE] to-[#FF57B2] px-6 py-4 text-base font-black text-white shadow-[0_10px_24px_rgba(124,90,255,0.35)] transition hover:scale-[1.01] disabled:opacity-60"
          >
            {envoi && <Loader2 className="h-5 w-5 animate-spin" />}
            Envoyer mon intention
          </button>
          <p className="mt-2.5 flex items-center justify-center gap-1.5 text-center text-xs text-white/55">
            <Lock className="h-3.5 w-3.5" aria-hidden="true" /> Seuls les responsables de l'église voient ce formulaire.
          </p>
        </form>
      </DrawerContent>
    </Drawer>
  );
}
