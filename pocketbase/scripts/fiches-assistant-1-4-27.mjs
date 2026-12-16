// 1.4.27 — Entraînement de l'assistant biblique : fiches pour les questions des membres restées sans fiche (export
// du 16/12/2026 : 47 questions, 5 avis 👎). Importées en « Brouillon » par importer-fiches-assistant.mjs : un
// responsable les relit dans Admin › Verset › Assistant biblique › Fiches, les corrige si besoin, puis les passe en
// « Publié » (une fiche en brouillon n'est jamais utilisée). Les versets sont affichés par l'app depuis la Bible
// (Louis Segond 1910) : les réponses ne recopient pas de longs passages.
// Vérifié par src/lib/fichesAssistant.test.js : chaque référence existe, chaque question des membres trouve sa fiche.

export const FICHES = [
  {
    question: "Que peux-tu faire ?",
    variantes: "Bonjour\ntu peux me donner quelle info ?\nque sais-tu faire\naide\nà quoi tu sers\nComment ça marche ?",
    reponse: "Shalom ! Je suis l'assistant biblique de l'Église Chay. Posez-moi une question sur la Bible : un thème (la foi, le pardon, la paix), un personnage (Moïse, Paul, Melchisédek), un mot à expliquer ou une référence (Jean 3:16). Je réponds avec les versets de la Bible, le dictionnaire biblique et les réponses de l'Église. Pour une question personnelle ou un besoin de prière, écrivez aussi aux responsables dans Messages.",
    versets: "",
  },
  {
    question: "Que dit la Bible sur l'amour ?",
    variantes: "amour\nQue dit la Bible sur « amour » ?\nQu'est-ce que l'amour selon la Bible ?\nl'amour de Dieu",
    reponse: "La Bible dit que « Dieu est amour » : l'amour vient de lui. Il l'a montré en donnant son Fils, Jésus, alors que nous étions encore pécheurs. Jésus résume toute la loi en deux commandements : aimer Dieu de tout son cœur, et aimer son prochain comme soi-même. 1 Corinthiens 13 décrit cet amour : patient, bon, sans jalousie ni orgueil, qui pardonne et espère tout. Aimer, dans la Bible, ce n'est pas seulement un sentiment : ce sont des actes concrets envers Dieu et envers les autres.",
    versets: "1 Jean 4:8-10; Jean 3:16; Romains 5:8; Matthieu 22:37-39; 1 Corinthiens 13:4-7",
  },
  {
    question: "Que dit la Bible sur l'humilité ?",
    variantes: "humilité\nQue dit la Bible sur « humilité » ?\nêtre humble\nQu'il est bon d'être humilié",
    reponse: "L'humilité, c'est se voir avec justesse devant Dieu : tout ce que nous avons vient de lui. Jésus en est le modèle : lui qui était Dieu s'est abaissé jusqu'à la mort sur la croix. La Bible dit que Dieu résiste aux orgueilleux mais fait grâce aux humbles, et elle nous invite à considérer les autres comme supérieurs à nous-mêmes. Le psalmiste dit même qu'il lui a été bon d'être humilié, car l'épreuve lui a appris les commandements de Dieu.",
    versets: "Philippiens 2:3-8; Jacques 4:6; 1 Pierre 5:5-6; Michée 6:8; Psaumes 119:71",
  },
  {
    question: "Qu'est-ce que la foi ?",
    variantes: "foi\nQue dit la Bible sur « foi » ?\nQue dit la Bible sur la foi ?\ncroire en Dieu",
    reponse: "La foi, c'est faire confiance à Dieu et à sa parole, même sans voir. Hébreux 11 la définit comme « une ferme assurance des choses qu'on espère » et montre des hommes et des femmes qui ont cru Dieu et obéi. Sans la foi, il est impossible de lui être agréable. La foi naît en écoutant la parole de Christ, elle reçoit le salut que Dieu donne par grâce, et elle se voit dans nos actes.",
    versets: "Hébreux 11:1; Hébreux 11:6; Romains 10:17; Éphésiens 2:8-9; Jacques 2:17",
  },
  {
    question: "Qu'est-ce que la grâce ?",
    variantes: "grâce\nDéfinition de grâce\nla grâce de Dieu\nQue dit la Bible sur la grâce ?",
    reponse: "La grâce, c'est la faveur de Dieu que nous ne méritons pas. Tous ont péché, mais Dieu nous justifie gratuitement par sa grâce, grâce à la rédemption qui est en Jésus-Christ. C'est par grâce que nous sommes sauvés, par le moyen de la foi : c'est un don, pas une récompense de nos œuvres. La grâce nous apprend aussi à vivre autrement, et elle nous suffit dans nos faiblesses.",
    versets: "Éphésiens 2:8-9; Romains 3:23-24; Tite 2:11-12; 2 Corinthiens 12:9",
  },
  {
    question: "Quelle différence entre la grâce et la foi ?",
    variantes: "Compare grâce et foi\ngrâce et foi\ndifférence entre grâce et foi",
    reponse: "La grâce vient de Dieu, la foi est notre réponse. La grâce, c'est le don gratuit du salut que Dieu offre en Jésus ; la foi, c'est la main ouverte qui reçoit ce don en faisant confiance à Dieu. Éphésiens 2:8 réunit les deux : « c'est par la grâce que vous êtes sauvés, par le moyen de la foi ». Justifiés par la foi, nous avons la paix avec Dieu et l'accès à cette grâce.",
    versets: "Éphésiens 2:8-9; Romains 5:1-2; Romains 4:16",
  },
  {
    question: "Pourquoi sommes-nous sauvés par la foi ?",
    variantes: "Pourquoi nous sommes sauvés par la foi\nsauvé par la foi\nComment être sauvé ?",
    reponse: "Parce que personne ne peut se rendre juste devant Dieu par ses propres efforts : tous ont péché. Le salut est un don de Dieu, et un don ne s'achète pas, il se reçoit. Jésus a payé à notre place par sa mort et sa résurrection ; la foi consiste à se confier en lui. « Si tu confesses de ta bouche le Seigneur Jésus, et si tu crois dans ton cœur que Dieu l'a ressuscité des morts, tu seras sauvé. » Les bonnes œuvres viennent ensuite, comme le fruit d'une vie sauvée.",
    versets: "Éphésiens 2:8-10; Romains 3:23-24; Romains 10:9-10; Jean 3:16",
  },
  {
    question: "Que dit la Bible sur la confiance ?",
    variantes: "confiance\nQue dit la Bible sur « confiance » ?\nfaire confiance à Dieu",
    reponse: "La Bible nous invite à nous confier en l'Éternel de tout notre cœur, sans nous appuyer sur notre propre sagesse. Celui qui se confie en Dieu est comparé à un arbre planté près des eaux : il ne craint pas la sécheresse. Remettre son sort à l'Éternel, c'est lui faire confiance pour la suite : il agira.",
    versets: "Proverbes 3:5-6; Psaumes 37:5; Jérémie 17:7-8; Ésaïe 26:3",
  },
  {
    question: "Que dit la Bible sur le pardon ?",
    variantes: "pardon\npardonner\nComment pardonner ?",
    reponse: "Dieu pardonne à celui qui reconnaît ses péchés : il est fidèle et juste pour nous les pardonner. Pardonnés, nous sommes appelés à pardonner à notre tour, comme Dieu nous a pardonné en Christ. Jésus dit de pardonner « jusqu'à septante fois sept fois », c'est-à-dire sans compter. Pardonner ne veut pas dire approuver le mal, mais renoncer à la vengeance et remettre la personne à Dieu.",
    versets: "1 Jean 1:9; Éphésiens 4:32; Colossiens 3:13; Matthieu 18:21-22; Matthieu 6:14-15",
  },
  {
    question: "Que dit la Bible sur la paix ?",
    variantes: "paix\nQue dit la Bible sur « paix » ?\navoir la paix",
    reponse: "La Bible parle d'abord de la paix avec Dieu, que nous recevons en étant justifiés par la foi en Jésus. Jésus donne aussi une paix intérieure, différente de celle du monde. Quand l'inquiétude vient, la Bible invite à tout présenter à Dieu dans la prière avec des actions de grâces : alors sa paix garde le cœur et les pensées. Et elle nous appelle à rechercher la paix avec tous.",
    versets: "Romains 5:1; Jean 14:27; Philippiens 4:6-7; Ésaïe 26:3; Romains 12:18",
  },
  {
    question: "Que dit la Bible sur la reconnaissance ?",
    variantes: "reconnaissance\ngratitude\ndire merci à Dieu",
    reponse: "La Bible nous invite à rendre grâces en toutes choses, car c'est la volonté de Dieu en Jésus-Christ. La reconnaissance, c'est se souvenir de ce que Dieu a fait : « Mon âme, bénis l'Éternel, et n'oublie aucun de ses bienfaits ! » Sur dix lépreux guéris par Jésus, un seul revint le remercier : la reconnaissance est un choix du cœur.",
    versets: "1 Thessaloniciens 5:18; Psaumes 103:2; Colossiens 3:15-17; Luc 17:15-18",
  },
  {
    question: "Qui est Melchisédek ?",
    variantes: "Melchisédek\nMelchisédec\nroi de Salem",
    reponse: "Melchisédek était roi de Salem et prêtre du Dieu Très-Haut. Il vint au-devant d'Abraham avec du pain et du vin et le bénit ; Abraham lui donna la dîme de tout. Le Psaume 110 annonce un prêtre « à la manière de Melchisédek », et l'épître aux Hébreux l'applique à Jésus : comme Melchisédek, il est à la fois roi et prêtre, et son sacerdoce ne finit pas.",
    versets: "Genèse 14:18-20; Psaumes 110:4; Hébreux 7:1-3; Hébreux 7:24-25",
  },
  {
    question: "Qui est Jésus ?",
    variantes: "Jésus\nQui Jésus\nQui est Jésus-Christ ?",
    reponse: "Jésus est le Fils de Dieu, la Parole qui était au commencement avec Dieu et qui a été faite chair. Il a vécu parmi les hommes, enseigné, guéri et pardonné. Il est mort sur la croix pour nos péchés, il a été enseveli et il est ressuscité le troisième jour. Il dit : « Je suis le chemin, la vérité, et la vie. » Pierre l'a reconnu : « Tu es le Christ, le Fils du Dieu vivant. »",
    versets: "Jean 1:1; Jean 1:14; Jean 14:6; 1 Corinthiens 15:3-4; Matthieu 16:16",
  },
  {
    question: "Qui est Paul ?",
    variantes: "Paul\napôtre Paul\nSaul de Tarse",
    reponse: "Paul, d'abord appelé Saul, était un pharisien qui persécutait les chrétiens. Sur le chemin de Damas, Jésus ressuscité lui apparut et il se convertit. Il devint l'apôtre des non-Juifs : il fonda de nombreuses Églises au cours de ses voyages et écrivit une grande partie du Nouveau Testament (Romains, Corinthiens, Galates, Éphésiens…). À la fin de sa vie, il put dire : « J'ai combattu le bon combat, j'ai achevé la course, j'ai gardé la foi. »",
    versets: "Actes 9:3-6; Actes 9:15; Philippiens 3:7-8; 2 Timothée 4:7",
  },
  {
    question: "Qu'est-ce que le baptême ?",
    variantes: "C'est quoi le baptême ?\nC'est quoi le baptêm\nbaptême\nbaptêm\nPourquoi se faire baptiser ?",
    reponse: "Le baptême est un ordre de Jésus à ses disciples. Il montre publiquement que l'on a mis sa foi en Christ : comme lui, on meurt à l'ancienne vie et on se relève pour une vie nouvelle. Dans le livre des Actes, ceux qui croyaient étaient baptisés. Pour un baptême à l'Église Chay, parlez-en aux responsables dans Messages.",
    versets: "Matthieu 28:19-20; Romains 6:3-4; Actes 2:38; Actes 8:36-38",
  },
  {
    question: "Faut-il être baptisé pour être sauvé ?",
    variantes: "Est-ce qu'on a besoin d'être baptisé pour être sauvé ?\nle baptême sauve-t-il ?",
    reponse: "La Bible enseigne que le salut est reçu par la grâce, au moyen de la foi en Jésus, et non par nos œuvres. Le baptême ne sauve donc pas de lui-même : le brigand sur la croix a reçu la promesse de Jésus sans avoir été baptisé. Mais le baptême n'est pas facultatif pour le croyant : Jésus l'a ordonné, et dans le Nouveau Testament, ceux qui croient se font baptiser. On est sauvé par la foi, et on obéit à Jésus en se faisant baptiser.",
    versets: "Éphésiens 2:8-9; Luc 23:42-43; Marc 16:16; Actes 2:41",
  },
  {
    question: "Combien de types de baptême y a-t-il ?",
    variantes: "Combien de type de baptême ?\nles différents baptêmes",
    reponse: "Le Nouveau Testament parle du baptême de repentance de Jean-Baptiste, qui préparait la venue de Jésus ; du baptême d'eau au nom du Père, du Fils et du Saint-Esprit, que Jésus a ordonné ; et du baptême du Saint-Esprit, que Jésus promet à ses disciples. Paul rappelle aussi qu'il y a « un seul Seigneur, une seule foi, un seul baptême ». Pour l'enseignement de l'Église Chay sur ce sujet, interrogez les responsables.",
    versets: "Actes 19:3-5; Matthieu 28:19; Actes 1:5; Éphésiens 4:5",
  },
  {
    question: "Que fera-t-on au ciel ?",
    variantes: "C'est quoi l'activité qu'on fait dans le ciel ?\nQu'est-ce qui se passe dans le ciel ?\nle Royaume des cieux\nle paradis",
    reponse: "La Bible décrit d'abord une présence : être pour toujours avec le Seigneur, qui essuiera toute larme ; il n'y aura plus ni deuil, ni cri, ni douleur. Les rachetés adorent Dieu et l'Agneau, ils le servent, ils verront sa face et régneront avec lui aux siècles des siècles. Ce Royaume a déjà commencé avec Jésus : c'est pourquoi il nous apprend à prier « que ton règne vienne ».",
    versets: "Apocalypse 21:3-4; Apocalypse 22:3-5; Apocalypse 7:9-10; Jean 14:2-3; Matthieu 6:10",
  },
  {
    question: "Quelle est la volonté de Dieu pour ses enfants ?",
    variantes: "Quelle est la Volonté de Dieu pour ses enfants ?\nla volonté de Dieu\nComment connaître la volonté de Dieu ?",
    reponse: "La Bible dit clairement plusieurs choses que Dieu veut pour nous : que tous les hommes soient sauvés, que nous vivions dans la sainteté, et que nous soyons toujours joyeux, priions sans cesse et rendions grâces en toutes choses. Pour discerner sa volonté dans nos choix, Romains 12 invite à ne pas se conformer au monde, mais à être transformé par le renouvellement de l'intelligence.",
    versets: "1 Timothée 2:4; 1 Thessaloniciens 4:3; 1 Thessaloniciens 5:16-18; Romains 12:2; Michée 6:8",
  },
  {
    question: "Que veut dire « la pensée de l'éternité » ?",
    variantes: "Comment savoir que j'ai eu la pensée de l'éternité ?\npensée de l'éternité",
    reponse: "L'Ecclésiaste dit que Dieu « a mis dans leur cœur la pensée de l'éternité ». Chaque être humain porte en lui une soif de ce qui ne passe pas : rien de ce qui est sous le soleil ne la comble entièrement. Si vous ressentez ce besoin de sens et d'éternité, c'est un appel à chercher Dieu : en Jésus, il offre la vie éternelle à celui qui croit.",
    versets: "Ecclésiaste 3:11; Jean 17:3; Jean 3:16",
  },
  {
    question: "Peux-tu résumer la Bible ?",
    variantes: "Résumer la Bible\nrésumé de la Bible",
    reponse: "La Bible raconte une seule grande histoire. Dieu crée le monde et l'être humain à son image ; l'homme se détourne de Dieu et le péché entre dans le monde. Dieu promet un sauveur, appelle Abraham, forme le peuple d'Israël et parle par la loi et les prophètes. Dans le Nouveau Testament, cette promesse s'accomplit en Jésus, mort et ressuscité pour sauver ceux qui croient. Ses disciples forment l'Église, et la Bible se termine par l'espérance d'un monde renouvelé où Dieu habite avec les hommes.",
    versets: "Genèse 1:1; Genèse 3:15; Jean 3:16; Apocalypse 21:5",
  },
];
