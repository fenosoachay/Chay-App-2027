package io.chay.app;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Rect;
import android.os.Build;
import android.os.Bundle;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.app.Person;
import androidx.core.app.RemoteInput;
import androidx.core.content.LocusIdCompat;
import androidx.core.content.pm.ShortcutInfoCompat;
import androidx.core.content.pm.ShortcutManagerCompat;
import androidx.core.graphics.drawable.IconCompat;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Collections;

/**
 * Notification d'un message privé construite par l'app (et non par Android) :
 *  - Android 11+ : bulle (Bubbles API) si l'utilisateur l'autorise (réglage « Bulles » du téléphone / de l'app /
 *    de la conversation) ;
 *  - sinon, et toujours en plus : notification de style conversation (photo, nom, réponse rapide).
 * Le système choisit tout seul : si les bulles ne sont pas disponibles, la même notification s'affiche en
 * conversation classique (repli automatique).
 */
final class ConversationNotifier {

    // 1.4.19 : nouveau canal avec le son Chay (le son d'un canal existant ne peut pas changer).
    static final String CANAL = "chay-messages-2";
    static final String TAG = "chay-conversation";
    static final String ACTION_REPONDRE = "io.chay.app.REPONDRE";
    static final String CLE_REPONSE = "chay_reponse";
    static final String EXTRA_CONVERSATION = "chay_conversation";
    static final String EXTRA_ROUTE = "chay_route";
    /** 1.3.34 : texte envoyé tel quel, sans saisie (bouton « J'aime 👍 » de la notification). */
    static final String EXTRA_TEXTE = "chay_texte";
    static final String AIME = "\uD83D\uDC4D";

    private ConversationNotifier() {}

    /** Identifiant de conversation sûr (identifiant PocketBase). */
    static boolean idValide(String id) {
        return id != null && id.matches("[A-Za-z0-9_-]{1,64}");
    }

    static int notificationId(String conversation) {
        return conversation.hashCode();
    }

    /** Affiche la notification ; false si les données sont incomplètes (Android affiche alors la classique). */
    static boolean afficher(Context ctx, Bundle data) {
        String conversation = data.getString("target_id");
        if (!idValide(conversation)) return false;
        String expediteur = texte(data.getString("expediteur"), "Message");
        String corps = texte(data.getString("gcm.notification.body"), texte(data.getString("body"), ""));
        String route = data.getString("route");
        if (route == null || !route.startsWith("/") || route.startsWith("//")) route = "/messages?c=" + conversation;

        // 1.4.31 : message de groupe (« Jean a écrit dans Jeunes de Chay ») -> la bulle porte la photo du groupe
        // (envoyée par le serveur à la place de celle de l'expéditeur) et le nom du groupe.
        String nomBulle = nomDeBulle(expediteur);

        creerCanal(ctx);
        IconCompat icone = IconCompat.createWithAdaptiveBitmap(avatar(data.getString("avatar"), nomBulle));
        Person moi = new Person.Builder().setName("Vous").setKey("moi").build();
        Person lui = new Person.Builder().setName(expediteur).setKey("u_" + conversation).setIcon(icone).setImportant(true).build();

        // Raccourci de conversation durable : obligatoire pour les bulles et la section « Conversations ».
        String raccourci = "conv_" + conversation;
        Intent ouvrirRaccourci = intentionOuvrir(ctx, MainActivity.class, conversation, route).setAction(Intent.ACTION_VIEW);
        ShortcutInfoCompat sc = new ShortcutInfoCompat.Builder(ctx, raccourci)
            .setLongLived(true)
            .setShortLabel(nomBulle)
            .setIcon(icone)
            .setPerson(lui)
            .setLocusId(new LocusIdCompat(raccourci))
            .setIntent(ouvrirRaccourci)
            .build();
        try {
            ShortcutManagerCompat.pushDynamicShortcut(ctx, sc);
        } catch (RuntimeException ignored) {
            // limite de raccourcis atteinte : notification sans bulle
        }

        // Seulement le DERNIER message : les anciens ne restent plus dans la notification (ils étaient souvent
        // déjà lus ou répondus depuis l'app). La notification est aussi retirée quand la conversation est ouverte.
        NotificationCompat.MessagingStyle style = new NotificationCompat.MessagingStyle(moi);
        style.addMessage(corps, System.currentTimeMillis(), lui);

        int code = notificationId(conversation);
        int mutable = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S ? PendingIntent.FLAG_MUTABLE : 0;
        PendingIntent ouvrir = PendingIntent.getActivity(ctx, code,
            intentionOuvrir(ctx, MainActivity.class, conversation, route),
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        // Réponse rapide : le texte est transmis à l'app, qui envoie le message puis ouvre la conversation.
        Intent repondre = new Intent(ctx, MainActivity.class)
            .setAction(ACTION_REPONDRE)
            .putExtra(EXTRA_CONVERSATION, conversation)
            .putExtra(EXTRA_ROUTE, route)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent piRepondre = PendingIntent.getActivity(ctx, code + 1, repondre, PendingIntent.FLAG_UPDATE_CURRENT | mutable);
        RemoteInput saisie = new RemoteInput.Builder(CLE_REPONSE).setLabel("Répondre…").build();
        NotificationCompat.Action actionRepondre = new NotificationCompat.Action.Builder(
            IconCompat.createWithResource(ctx, R.drawable.ic_stat_chay), "Répondre", piRepondre)
            .addRemoteInput(saisie)
            .setSemanticAction(NotificationCompat.Action.SEMANTIC_ACTION_REPLY)
            .setShowsUserInterface(true)
            .setAllowGeneratedReplies(true)
            .build();

        // 1.3.34 : « J'aime » envoie un pouce 👍 en réponse, en un geste.
        Intent aimer = new Intent(ctx, MainActivity.class)
            .setAction(ACTION_REPONDRE)
            .putExtra(EXTRA_CONVERSATION, conversation)
            .putExtra(EXTRA_ROUTE, route)
            .putExtra(EXTRA_TEXTE, AIME)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent piAimer = PendingIntent.getActivity(ctx, code + 3, aimer, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        NotificationCompat.Action actionAimer = new NotificationCompat.Action.Builder(
            IconCompat.createWithResource(ctx, R.drawable.ic_stat_chay), "J'aime", piAimer) // 1.3.35 : sans l'emoji (le pouce reste ce qui est envoyé)
            .setSemanticAction(NotificationCompat.Action.SEMANTIC_ACTION_THUMBS_UP)
            .build();

        NotificationCompat.Builder b = new NotificationCompat.Builder(ctx, CANAL)
            .setSmallIcon(R.drawable.ic_stat_chay)
            .setContentTitle(expediteur)
            .setContentText(corps)
            .setStyle(style)
            .setShortcutId(raccourci)
            .setLocusId(new LocusIdCompat(raccourci))
            .setCategory(NotificationCompat.CATEGORY_MESSAGE)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setContentIntent(ouvrir)
            .setAutoCancel(true)
            .setOnlyAlertOnce(false)
            .addPerson(lui)
            .addAction(actionAimer)
            .addAction(actionRepondre);

        // Bulle (Android 11+) : la conversation s'ouvre dans BubbleActivity, une fenêtre flottante.
        // 1.4.15 : seulement si l'utilisateur l'a choisi dans Réglages › Notifications (désactivé par défaut).
        // 1.4.29 : ou si la bulle de cette conversation a été ouverte à la main (appui long › « Ouvrir la bulle ») :
        // un nouveau message ne doit pas la faire disparaître.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R && (bullesActives(ctx) || bulleAffichee(ctx, code))) {
            Intent bulle = intentionOuvrir(ctx, BubbleActivity.class, conversation, route);
            PendingIntent piBulle = PendingIntent.getActivity(ctx, code + 2, bulle, PendingIntent.FLAG_UPDATE_CURRENT | mutable);
            b.setBubbleMetadata(new NotificationCompat.BubbleMetadata.Builder(piBulle, icone)
                .setDesiredHeight(640)
                .setAutoExpandBubble(false)
                .setSuppressNotification(false)
                .build());
        }

        try {
            NotificationManagerCompat.from(ctx).notify(TAG, code, b.build());
            return true;
        } catch (SecurityException refus) {
            return false; // autorisation POST_NOTIFICATIONS refusée
        }
    }

    /** 1.4.29 : la notification de cette conversation porte-t-elle déjà une bulle ? */
    private static boolean bulleAffichee(Context ctx, int code) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return false;
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return false;
        try {
            for (android.service.notification.StatusBarNotification sbn : nm.getActiveNotifications()) {
                if (sbn.getId() == code && TAG.equals(sbn.getTag()) && sbn.getNotification().getBubbleMetadata() != null) return true;
            }
        } catch (RuntimeException ignored) {
            return false;
        }
        return false;
    }

    /**
     * 1.4.29 : appui long sur une conversation › « Ouvrir la bulle de discussion » : la bulle s'ouvre tout de suite
     * (sans notification visible). Renvoie "ok", "version" (Android 10 ou moins) ou "reglages" (bulles refusées
     * dans les réglages du téléphone : la page des réglages des bulles de Chay est ouverte).
     */
    static String ouvrirBulle(Context ctx, String conversation, String nom, String avatarUrl, String route) {
        if (!idValide(conversation)) return "invalide";
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return "version";
        nom = texte(nom, "Discussion");
        if (route == null || !route.startsWith("/") || route.startsWith("//")) route = "/messages?c=" + conversation;
        creerCanal(ctx);
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        String raccourci = "conv_" + conversation;
        if (!bullesPermises(nm, raccourci)) {
            try {
                Intent reglages = new Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_BUBBLE_SETTINGS)
                    .putExtra(android.provider.Settings.EXTRA_APP_PACKAGE, ctx.getPackageName())
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(reglages);
            } catch (RuntimeException ignored) {
                // réglage introuvable sur ce téléphone
            }
            return "reglages";
        }
        IconCompat icone = IconCompat.createWithAdaptiveBitmap(avatar(avatarUrl, nom));
        Person moi = new Person.Builder().setName("Vous").setKey("moi").build();
        Person lui = new Person.Builder().setName(nom).setKey("u_" + conversation).setIcon(icone).setImportant(true).build();
        Intent ouvrirRaccourci = intentionOuvrir(ctx, MainActivity.class, conversation, route).setAction(Intent.ACTION_VIEW);
        ShortcutInfoCompat sc = new ShortcutInfoCompat.Builder(ctx, raccourci)
            .setLongLived(true)
            .setShortLabel(nom)
            .setIcon(icone)
            .setPerson(lui)
            .setLocusId(new LocusIdCompat(raccourci))
            .setIntent(ouvrirRaccourci)
            .build();
        try {
            ShortcutManagerCompat.pushDynamicShortcut(ctx, sc);
        } catch (RuntimeException e) {
            return "erreur";
        }
        int code = notificationId(conversation);
        int mutable = PendingIntent.FLAG_MUTABLE;
        NotificationCompat.MessagingStyle style = new NotificationCompat.MessagingStyle(moi);
        style.addMessage(nom, System.currentTimeMillis(), lui);
        PendingIntent ouvrir = PendingIntent.getActivity(ctx, code,
            intentionOuvrir(ctx, MainActivity.class, conversation, route),
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        PendingIntent piBulle = PendingIntent.getActivity(ctx, code + 2,
            intentionOuvrir(ctx, BubbleActivity.class, conversation, route), PendingIntent.FLAG_UPDATE_CURRENT | mutable);
        NotificationCompat.Builder b = new NotificationCompat.Builder(ctx, CANAL)
            .setSmallIcon(R.drawable.ic_stat_chay)
            .setContentTitle(nom)
            .setStyle(style)
            .setShortcutId(raccourci)
            .setLocusId(new LocusIdCompat(raccourci))
            .setCategory(NotificationCompat.CATEGORY_MESSAGE)
            .setContentIntent(ouvrir)
            .setSilent(true)
            .setOnlyAlertOnce(true)
            .addPerson(lui)
            .setBubbleMetadata(new NotificationCompat.BubbleMetadata.Builder(piBulle, icone)
                .setDesiredHeight(640)
                .setAutoExpandBubble(true)
                .setSuppressNotification(true)
                .build());
        try {
            NotificationManagerCompat.from(ctx).notify(TAG, code, b.build());
            return "ok";
        } catch (SecurityException refus) {
            return "notifications"; // autorisation des notifications refusée
        }
    }

    /** Bulles autorisées pour Chay (toutes) ou pour cette conversation (bulles « sélectionnées »). */
    private static boolean bullesPermises(NotificationManager nm, String raccourci) {
        if (nm == null) return false;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            int pref = nm.getBubblePreference();
            if (pref == NotificationManager.BUBBLE_PREFERENCE_ALL) return true;
            if (pref == NotificationManager.BUBBLE_PREFERENCE_NONE) return false;
            NotificationChannel conv = nm.getNotificationChannel(CANAL, raccourci);
            return conv != null && conv.canBubble();
        }
        return nm.areBubblesAllowed();
    }

    /** Retire la notification d'une conversation (après une réponse rapide, ou conversation ouverte). */
    static void effacer(Context ctx, String conversation) {
        if (idValide(conversation)) NotificationManagerCompat.from(ctx).cancel(TAG, notificationId(conversation));
    }

    /**
     * Même extras qu'une notification FCM (google.message_id + données) : le plugin PushNotifications
     * déclenche pushNotificationActionPerformed et l'app ouvre la conversation (routesNotification.js).
     */
    private static Intent intentionOuvrir(Context ctx, Class<?> activite, String conversation, String route) {
        return new Intent(ctx, activite)
            .putExtra("google.message_id", "chay-" + conversation + "-" + System.currentTimeMillis())
            .putExtra("target_type", "message")
            .putExtra("target_id", conversation)
            .putExtra("route", route)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
    }

    static final String PREFS = "chay_conversation";
    static final String CLE_BULLES = "bulles";

    static boolean bullesActives(Context ctx) {
        return ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getBoolean(CLE_BULLES, false);
    }

    static void choisirBulles(Context ctx, boolean actif) {
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putBoolean(CLE_BULLES, actif).apply();
    }

    private static void creerCanal(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null || nm.getNotificationChannel(CANAL) != null) return;
        NotificationChannel canal = new NotificationChannel(CANAL, "Messages privés", NotificationManager.IMPORTANCE_HIGH);
        canal.setDescription("Messages reçus dans l'application (bulles et conversations).");
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) canal.setAllowBubbles(true);
        canal.setSound(
            android.net.Uri.parse("android.resource://" + ctx.getPackageName() + "/" + R.raw.chay_notification),
            new android.media.AudioAttributes.Builder()
                .setUsage(android.media.AudioAttributes.USAGE_NOTIFICATION)
                .setContentType(android.media.AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build());
        nm.createNotificationChannel(canal);
        nm.deleteNotificationChannel("chay-messages"); // ancien canal, sans son Chay
    }

    static String nomDeBulle(String expediteur) {
        String marque = " a écrit dans ";
        int i = expediteur.indexOf(marque);
        if (i <= 0) return expediteur;
        String groupe = expediteur.substring(i + marque.length()).trim();
        return groupe.isEmpty() ? expediteur : groupe;
    }

    private static String texte(String v, String defaut) {
        return v == null || v.trim().isEmpty() ? defaut : v;
    }

    /** Photo de l'expéditeur (https, 3 s maximum), sinon pastille avec son initiale. */
    private static Bitmap avatar(String url, String nom) {
        Bitmap photo = null;
        if (url != null && url.startsWith("https://")) {
            HttpURLConnection c = null;
            try {
                c = (HttpURLConnection) new URL(url).openConnection();
                c.setConnectTimeout(3000);
                c.setReadTimeout(3000);
                c.setInstanceFollowRedirects(true);
                if (c.getResponseCode() == 200) {
                    try (InputStream in = c.getInputStream()) {
                        photo = BitmapFactory.decodeStream(in);
                    }
                }
            } catch (Exception ignored) {
                photo = null;
            } finally {
                if (c != null) c.disconnect();
            }
        }
        int taille = 192;
        Bitmap out = Bitmap.createBitmap(taille, taille, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(out);
        if (photo != null) {
            int cote = Math.min(photo.getWidth(), photo.getHeight());
            Rect src = new Rect((photo.getWidth() - cote) / 2, (photo.getHeight() - cote) / 2,
                (photo.getWidth() + cote) / 2, (photo.getHeight() + cote) / 2);
            canvas.drawBitmap(photo, src, new Rect(0, 0, taille, taille), new Paint(Paint.FILTER_BITMAP_FLAG));
            return out;
        }
        canvas.drawColor(Color.rgb(138, 86, 226));
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setColor(Color.WHITE);
        p.setTextSize(taille * 0.42f);
        p.setTextAlign(Paint.Align.CENTER);
        String initiale = nom.trim().isEmpty() ? "?" : nom.trim().substring(0, 1).toUpperCase();
        canvas.drawText(initiale, taille / 2f, taille / 2f - (p.descent() + p.ascent()) / 2f, p);
        return out;
    }
}
