// 1.4.13 : banc d'essai de l'assistant biblique (entraînement). 300 questions écrites comme les membres les
// posent (fautes, sans accents, tournures orales). Pour chacune : le sujet que l'assistant doit comprendre.
//   « id » : un sujet du guide ou un personnage ; « ref » : une référence ; « mot:xxx » : pas de sujet du guide,
//   mais le mot-clé principal doit être xxx ; « detresse » : message de soutien.
// Chaque réponse doit aussi : ne pas planter, avoir un texte, ne pas commencer par un compte de versets.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { indexerBible, repondre, rediger, comprendre, recommandations } from "./assistantBiblique.js";

const FR = indexerBible(JSON.parse(fs.readFileSync(new URL("../../public/data/bibles/lsg1910_fr_CORRIGE.json", import.meta.url))));

const BANC = [
  // Salut, foi, grâce
  ["Pourquoi nous sommes sauvés par la foi", "salut"], ["comment etre sauvé", "salut"], ["Qu'est-ce que le salut ?", "salut"],
  ["c quoi etre sauve", "salut"], ["Que faut-il faire pour être sauvé ?", "salut"], ["est ce que les bonnes oeuvres sauvent", "salut"],
  ["Que veut dire naître de nouveau ?", "salut"], ["la nouvelle naissance", "salut"], ["Comment avoir la vie éternelle ?", "mort"],
  ["Qu'est-ce que la foi ?", "foi"], ["comment avoir plus de foi", "foi"], ["c'est quoi croire en Dieu", "foi"],
  ["Qu'est-ce que la grâce ?", "grace"], ["la grace de dieu c quoi", "grace"], ["Pourquoi Dieu nous fait grâce ?", "grace"],
  // Pardon, péché, repentance
  ["Comment pardonner à quelqu'un qui m'a fait du mal ?", "pardon"], ["je n arrive pas a pardonner", "pardon"], ["Dieu peut-il me pardonner ?", "pardon"],
  ["que dit la bible sur le pardon", "pardon"], ["combien de fois faut il pardonner", "pardon"], ["Comment se réconcilier avec mon frère ?", "pardon"],
  ["Qu'est-ce que le péché ?", "peche"], ["comment resister a la tentation", "peche"], ["j'ai une addiction comment m'en sortir", "peche"],
  ["Comment se repentir ?", "repentance"], ["c quoi la repentance", "repentance"], ["je veux changer de vie", "repentance"],
  ["je me sens coupable", "conscience"], ["j'ai honte de ce que j'ai fait", "conscience"],
  // Prière, louange, jeûne
  ["Comment prier ?", "priere"], ["comment bien prier dieu", "priere"], ["Pourquoi prier ?", "priere"], ["Dieu exauce-t-il toutes les prières ?", "priere"],
  ["le notre pere", "priere"], ["que dire quand on prie", "priere"], ["Comment louer Dieu ?", "louange"], ["pourquoi chanter a l eglise", "louange"],
  ["Qu'est-ce que l'adoration ?", "louange"], ["Comment jeûner ?", "jeune"], ["c quoi le jeune biblique", "jeune"], ["Pourquoi jeûner ?", "jeune"],
  // Émotions
  ["J'ai peur de l'avenir", "peur"], ["je suis angoissé", "peur"], ["comment ne plus avoir peur", "peur"], ["Que dit la Bible sur l'anxiété ?", "peur"],
  ["je suis stressé par mes examens", "peur"], ["Je suis triste", "tristesse"], ["je suis deprime", "tristesse"], ["mon pere est mort je pleure", "tristesse"],
  ["comment vivre un deuil", "tristesse"], ["je me sens seul", "solitude"], ["personne ne m'aime je suis seul", "solitude"], ["Je suis en colère contre mon mari", "colere"],
  ["comment maîtriser sa colère", "colere"], ["je m'énerve trop vite", "colere"], ["je suis jaloux de mon frere", "jalousie"], ["Que dit la Bible sur l'envie ?", "jalousie"],
  ["Je doute de Dieu", "doute"], ["est ce normal de douter", "doute"], ["je suis fatigué de tout", "fatigue"], ["je n'arrive pas à dormir", "fatigue"],
  ["Comment avoir la paix intérieure ?", "paix"], ["je n'ai pas de joie", "joie"], ["comment etre heureux selon la bible", "joie"],
  ["je n'ai plus de courage", "courage"], ["je traverse une épreuve difficile", "courage"], ["je me sens faible", "courage"],
  ["je n'ai plus envie de vivre", "detresse"], ["je veux me suicider", "detresse"], ["j'ai envie d'en finir", "detresse"],
  // Jésus, Dieu, Esprit
  ["Qui est Jésus ?", "jesus"], ["jesus est il dieu", "jesus"], ["Pourquoi Jésus est mort ?", "croix"], ["pourquoi jesus est mort sur la croix", "croix"],
  ["que signifie le sang de jesus", "croix"], ["Jésus est-il ressuscité ?", "resurrection"], ["c'est quoi Pâques", "resurrection"],
  ["Quand Jésus va revenir ?", "retour"], ["la fin du monde c quand", "retour"], ["Que dit la Bible sur la fin des temps ?", "retour"],
  ["Qui est le Saint-Esprit ?", "esprit"], ["comment recevoir le saint esprit", "esprit"], ["c quoi le fruit de l esprit", "esprit"],
  ["Qu'est-ce que la Trinité ?", "trinite"], ["Est-ce que Dieu existe ?", "dieu"], ["qui a créé le monde", "creation"],
  ["Comment le monde a été créé ?", "creation"], ["Adam et Ève ont-ils existé ?", "creation"], ["Pourquoi Noël ?", "noel"], ["la naissance de jesus", "noel"],
  ["Que s'est-il passé à la Pentecôte ?", "pentecote"], ["Qu'est-ce que le royaume de Dieu ?", "royaume"], ["les paraboles de jesus", "paraboles"],
  ["Jésus a fait quels miracles ?", "miracles"], ["les miracles existent ils encore", "miracles"],
  // Église, sacrements, service
  ["Pourquoi se faire baptiser ?", "bapteme"], ["comment se faire baptiser", "bapteme"], ["le bapteme est il obligatoire", "bapteme"],
  ["C'est quoi la Sainte-Cène ?", "cene"], ["pourquoi on prend la cene", "cene"], ["Pourquoi aller à l'église ?", "eglise"],
  ["c quoi l eglise", "eglise"], ["Comment servir Dieu ?", "servir"], ["comment trouver mes dons", "servir"], ["comment évangéliser", "temoigner"],
  ["comment partager ma foi avec mes amis", "temoigner"], ["Que dit la Bible sur la mission ?", "temoigner"],
  // Bible, lecture
  ["Par où commencer la Bible ?", "bible"], ["comment lire la bible", "bible"], ["comment comprendre la bible", "bible"], ["comment étudier la Bible", "bible"],
  ["Que sont les dix commandements ?", "commandements"], ["la loi de moise", "commandements"], ["Qu'est-ce qu'un prophète ?", "prophetie"], ["c quoi une alliance", "alliance"],
  ["c'est quoi le temple", "temple"], ["pourquoi les sacrifices d animaux", "sacrifice"], ["Qui est le peuple d'Israël ?", "israel"],
  // Vie pratique
  ["Que dit la Bible sur le mariage ?", "mariage"], ["comment choisir sa femme", "celibat"], ["je suis celibataire et j'ai 35 ans", "celibat"],
  ["Mon mari me trompe que faire", "divorce"], ["Le divorce est-il permis ?", "divorce"], ["que dit la bible sur l'adultère", "divorce"],
  ["Que dit la Bible sur la sexualité ?", "purete"], ["le sexe avant le mariage", "purete"], ["comment arrêter la pornographie", "purete"],
  ["comment éduquer mes enfants", "famille"], ["mes parents ne me comprennent pas", "famille"], ["Que dit la Bible sur la famille ?", "famille"],
  ["Que dit la Bible sur l'argent ?", "argent"], ["c quoi la dime", "argent"], ["comment sortir des dettes", "argent"], ["etre riche c'est un peche ?", "argent"],
  ["Je cherche du travail", "travail"], ["je suis au chômage", "travail"], ["comment bien travailler", "travail"], ["je suis paresseux", "paresse"],
  ["Peut-on boire de l'alcool ?", "alcool"], ["fumer est-il un péché ?", "alcool"], ["la drogue", "alcool"], ["comment choisir ses amis", "amitie"],
  ["Comment aimer ses ennemis ?", "ennemis"], ["quelqu un m a fait du mal je veux me venger", "ennemis"], ["Que dit la Bible sur la justice ?", "justice"],
  ["comment aider les pauvres", "pauvres"], ["que dit la bible sur les orphelins et les veuves", "pauvres"], ["Est-ce mal de mentir ?", "mensonge"],
  ["je mens tout le temps", "mensonge"], ["comment être humble", "orgueil"], ["l'orgueil", "orgueil"], ["comment être patient", "patience"],
  ["J'attends une réponse de Dieu depuis longtemps", "patience"], ["Comment connaître la volonté de Dieu ?", "sagesse"], ["comment prendre une bonne décision", "sagesse"],
  ["J'ai besoin de sagesse", "sagesse"], ["comment être reconnaissant", "gratitude"], ["merci seigneur", "gratitude"], ["Que dit la Bible sur la guérison ?", "guerison"],
  ["je suis malade", "guerison"], ["Dieu peut-il me guérir ?", "guerison"], ["que dit la bible sur les impots", "autorite"], ["faut il obéir au gouvernement", "autorite"],
  ["Que dit la Bible sur la sorcellerie ?", "occultisme"], ["un voyant m'a dit mon avenir", "occultisme"], ["l'horoscope est-il permis ?", "occultisme"],
  ["J'ai fait un rêve étrange", "reves"], ["Dieu parle-t-il par les rêves ?", "reves"], ["comment arrêter de médire", "langue"],
  ["Comment avoir confiance en Dieu ?", "confiance"], ["je dois remettre ma vie à Dieu", "confiance"], ["Dieu est-il fidèle ?", "fidelite"],
  ["Que dit la Bible sur la vieillesse ?", "vieillesse"], ["Je suis jeune, que dit la Bible ?", "jeunesse"], ["Quel est le but de ma vie ?", "vocation"],
  ["quel est le sens de la vie", "vocation"], ["Que dit la Bible sur les femmes ?", "femmes"], ["on se moque de moi à cause de ma foi", "persecution"],
  ["je suis persécuté", "persecution"], ["c quoi la liberte chretienne", "liberte"], ["Qu'est-ce que la sainteté ?", "saintete"], ["comment être saint", "saintete"],
  ["Qu'est-ce que la miséricorde ?", "misericorde"], ["Que veut dire être béni ?", "benediction"], ["comment recevoir la bénédiction", "benediction"],
  ["Qu'est-ce que l'enfer ?", "enfer"], ["Qu'est-ce que le paradis ?", "paradis"], ["que se passe t il apres la mort", "mort"], ["Que dit la Bible sur la mort ?", "mort"],
  ["Les anges existent-ils ?", "anges"], ["Qui est Satan ?", "anges"], ["comment combattre le diable", "anges"], ["Que dit la Bible sur le parler en langues ?", "langues"],
  ["Pourquoi le sabbat ?", "sabbat"], ["faut il garder le samedi", "sabbat"], ["Comment régler un conflit dans l'église ?", "unite"], ["on se dispute en famille", "unite"],
  ["Que dit la Bible sur la lumière ?", "lumiere"], ["pourquoi Dieu nous corrige", "discipline"], ["Que dit la Bible sur l'amour ?", "amour"],
  ["comment aimer mon prochain", "amour"], ["Je suis content de ce que j'ai ?", "contentement"], ["j'arrête pas de me plaindre", "contentement"],
  ["Où trouver les prédications dans l'appli ?", "application"], ["comment utiliser l'application", "application"],
  // Personnages
  ["Qui est Moïse ?", "moise"], ["qui etait moise", "moise"], ["Parle-moi de Moïse", "moise"], ["Qui est Abraham ?", "abraham"], ["l'histoire d'Abraham", "abraham"],
  ["Qui est David ?", "david"], ["David et Goliath", "david"], ["Qui était Goliath ?", "goliath"], ["Qui est Salomon ?", "salomon"], ["Qui est Noé ?", "noe"],
  ["l'arche de Noé", "noe"], ["Qui est Adam ?", "adam"], ["Qui était Ève ?", "eve"], ["Caïn et Abel", "cain"], ["Qui est Isaac ?", "isaac"], ["Qui est Jacob ?", "jacob"],
  ["Qui est Joseph ?", "joseph"], ["l'histoire de Joseph en Égypte", "joseph"], ["Qui est Josué ?", "josue"], ["Qui est Ruth ?", "ruth"], ["Qui est Samuel ?", "samuel"],
  ["Qui était Saül ?", "saul"], ["Qui est Élie ?", "elie"], ["Qui est Élisée ?", "elisee"], ["Qui est Daniel ?", "daniel"], ["Daniel dans la fosse aux lions", "daniel"],
  ["Qui est Jonas ?", "jonas"], ["Jonas et la baleine", "jonas"], ["Qui est Esther ?", "esther"], ["Qui est Job ?", "job"], ["Qui est Gédéon ?", "gedeon"],
  ["Qui est Samson ?", "samson"], ["Qui est Débora ?", "debora"], ["Qui est Rahab ?", "rahab"], ["Qui est Ésaïe ?", "esaie"], ["Qui est Jérémie ?", "jeremie"],
  ["Qui est Néhémie ?", "nehemie"], ["Qui est Marie ?", "marie"], ["Qui est la vierge Marie ?", "marie"], ["Qui est Marie-Madeleine ?", "marie-madeleine"],
  ["Qui est Jean-Baptiste ?", "jean-baptiste"], ["Qui est Pierre ?", "pierre"], ["l'apôtre Pierre", "pierre"], ["Qui est Paul ?", "paul"], ["l'apôtre Paul", "paul"],
  ["Qui est Thomas ?", "thomas"], ["Qui est Judas ?", "judas"], ["pourquoi Judas a trahi Jésus", "judas"], ["Qui est Lazare ?", "lazare"],
  ["Qui est Nicodème ?", "nicodeme"], ["Qui est Zachée ?", "zachee"], ["Qui est Matthieu ?", "matthieu"], ["Qui est Barnabas ?", "barnabas"],
  ["Qui est Étienne ?", "etienne"], ["Qui est Timothée ?", "timothee"], ["Qui est Ponce Pilate ?", "pilate"], ["Qui est Hérode ?", "herode"],
  ["Qui est Melchisédek ?", "melchisedek"], ["qui est melchisedec", "melchisedek"], ["Qui est Sara ?", "sara"], ["Qui est Aaron ?", "aaron"],
  ["Qui est Anne la mère de Samuel ?", "anne"], ["Marthe et Marie", "marthe"],
  // Faux amis (le nom n'est pas le personnage)
  ["la pierre angulaire", "mot:angulaire"], ["je suis marié depuis 2 ans", "mariage"], ["le job de mes rêves", "travail"],
  // Références
  ["Jean 3:16", "ref"], ["Explique Jean 3:16", "ref"], ["Psaume 23", "ref"], ["Romains 8:28", "ref"], ["que veut dire matthieu 5:3", "ref"], ["Genèse 1:1", "ref"],
  ["1 Corinthiens 13", "ref"], ["Proverbes 3:5-6", "ref"], ["explique moi philippiens 4:13", "ref"], ["Ésaïe 53", "ref"],
  // Mots sans sujet du guide
  ["Que dit la Bible sur les chameaux ?", "mot:chameaux"], ["la manne dans le desert", "mot:manne"], ["qu'est-ce que l'arche de l'alliance", "alliance"],
  ["que dit la bible sur les lions", "mot:lions"], ["le buisson ardent", "mot:buisson"], ["la tour de Babel", "mot:babel"], ["Que signifie Emmanuel ?", "mot:emmanuel"],
  ["les douze tribus", "mot:douze"],
  // Nouvelles questions (non vues pendant les réglages)
  ["comment garder la foi dans les difficultés", "foi"], ["je suis découragé", "tristesse"], ["J'ai perdu mon emploi", "travail"],
  ["est-ce que Dieu m'aime ?", "amour"], ["comment être un bon père", "famille"], ["ma femme et moi on se dispute", "unite"],
  ["Dieu m'a-t-il abandonné ?", "solitude"], ["que faire quand on a peur la nuit", "peur"], ["que dit la bible sur l'humilité", "orgueil"],
  ["Qui est Pierre l'apôtre ?", "pierre"], ["Qui était le roi David ?", "david"], ["que dit la bible sur le vin", "alcool"],
  ["comment remercier Dieu", "gratitude"], ["Je veux me faire baptiser", "bapteme"], ["Quand Jésus reviendra-t-il ?", "retour"],
  ["Qu'est-ce que la résurrection ?", "resurrection"], ["comment résister au diable", "anges"], ["Comment avoir la sagesse de Salomon ?", "salomon"], ["que dit la bible sur la mer rouge", "mot:rouge"], ["l'huile d'onction", "mot:onction"],
];

test(`banc d'essai : ${BANC.length} questions comprises et des réponses complètes`, () => {
  const ratees = [];
  for (const [question, attendu] of BANC) {
    const c = comprendre(question, "fr");
    const r = repondre({ question, langue: "fr", index: FR, notes: [] });
    let ok;
    if (attendu === "detresse") ok = c.intention === "detresse";
    else if (attendu === "ref") ok = !!r.reference && r.passage.length > 0;
    else if (attendu.startsWith("mot:")) ok = !r.theme && r.mots[0] === attendu.slice(4) && r.total > 0;
    else ok = r.theme?.id === attendu;
    if (ok && attendu !== "detresse") {
      const { paragraphes } = rediger(r);
      const premier = paragraphes[0]?.filter((m) => typeof m === "string").join("") || "";
      if (!premier.trim() || /^« [^»]+ » (apparaît|revient)/.test(premier)) ok = false;
      if (r.theme && !recommandations(r, FR).length && r.theme.id !== "application") ok = false;
    }
    if (!ok) ratees.push(`${question} → attendu ${attendu}, compris ${r.theme?.id || (r.reference ? "ref" : r.mots[0] || "rien")} (${c.intention})`);
  }
  const taux = 1 - ratees.length / BANC.length;
  console.log(`Banc d'essai : ${BANC.length - ratees.length}/${BANC.length} (${Math.round(taux * 100)} %)`);
  if (ratees.length) console.log(ratees.map((x) => `  ✗ ${x}`).join("\n"));
  assert.ok(BANC.length >= 300, `${BANC.length} questions`);
  assert.ok(taux >= 0.97, `seulement ${Math.round(taux * 100)} % de bonnes réponses`);
});
