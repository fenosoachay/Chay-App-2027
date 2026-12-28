package io.chay.app;

import android.app.ActivityManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import androidx.core.app.NotificationCompat;

/**
 * 1.4.18 : appel entrant en PLEIN ÉCRAN (comme Messenger / WhatsApp), app fermée ou téléphone verrouillé.
 * Reçu par ChayMessagingService (données canal=appel) : notification d'appel (catégorie CALL, sonnerie Chay en
 * boucle) avec intention plein écran -> MainActivity s'ouvre par-dessus l'écran verrouillé et l'app affiche
 * « Accepter / Refuser ». Boutons de la notification : Accepter (ouvre l'app et décroche), Refuser (ouvre l'app,
 * refuse, puis la remet en arrière-plan). canal=appel_fin : l'appel ne sonne plus (répondu ailleurs, manqué,
 * annulé) -> la notification disparaît. App au premier plan : rien ici, l'app affiche déjà l'appel.
 */
final class AppelNotifier {
    static final String CANAL = "chay-appels";
    static final String EXTRA_APPEL = "chay_appel";
    static final String EXTRA_ACTION = "chay_appel_action";

    private AppelNotifier() {}

    static int numero(String appelId) {
        return 0x5A000000 | (appelId == null ? 0 : appelId.hashCode() & 0x00FFFFFF);
    }

    /** Identifiant de l'appel : donnée appel_id, sinon tiré de la route (/messages?c=…&appel=ID). */
    static String appelId(Bundle data) {
        String id = data.getString("appel_id");
        if (id != null && !id.isEmpty()) return id;
        String route = data.getString("route", "");
        int i = route.indexOf("appel=");
        if (i < 0) return null;
        String v = route.substring(i + 6);
        int fin = v.indexOf('&');
        return fin >= 0 ? v.substring(0, fin) : v;
    }

    private static boolean auPremierPlan() {
        ActivityManager.RunningAppProcessInfo info = new ActivityManager.RunningAppProcessInfo();
        ActivityManager.getMyMemoryState(info);
        return info.importance <= ActivityManager.RunningAppProcessInfo.IMPORTANCE_FOREGROUND;
    }

    private static void creerCanal(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null || nm.getNotificationChannel(CANAL) != null) return;
        NotificationChannel c = new NotificationChannel(CANAL, "Appels", NotificationManager.IMPORTANCE_HIGH);
        c.setDescription("Appels vocaux et vidéo reçus");
        c.enableVibration(true);
        c.setSound(Uri.parse("android.resource://" + ctx.getPackageName() + "/" + R.raw.chay_sonnerie),
            new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
        c.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(c);
    }

    private static Intent intention(Context ctx, String appelId, String action) {
        Intent i = new Intent(ctx, MainActivity.class);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        i.putExtra(EXTRA_APPEL, appelId);
        i.putExtra(EXTRA_ACTION, action);
        return i;
    }

    private static PendingIntent ouvrir(Context ctx, String appelId, String action, int code) {
        Intent i = intention(ctx, appelId, action);
        int drapeaux = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        return PendingIntent.getActivity(ctx, numero(appelId) + code, i, drapeaux);
    }

    /** true : l'appel est pris en charge (affiché ici, ou par l'app ouverte). */
    static boolean afficher(Context ctx, Bundle data) {
        String id = appelId(data);
        if (id == null) return false;
        if (auPremierPlan()) return true; // l'app ouverte affiche déjà l'écran d'appel
        creerCanal(ctx);
        String titre = data.getString("gcm.notification.title", data.getString("title", "Appel Chay"));
        String texte = data.getString("gcm.notification.body", data.getString("body", "Appel entrant"));
        PendingIntent plein = ouvrir(ctx, id, "ouvrir", 0);
        NotificationCompat.Builder b = new NotificationCompat.Builder(ctx, CANAL)
            .setSmallIcon(R.drawable.ic_stat_chay)
            .setContentTitle(titre)
            .setContentText(texte)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setCategory(NotificationCompat.CATEGORY_CALL)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setFullScreenIntent(plein, true)
            .setContentIntent(plein)
            .setOngoing(true)
            .setAutoCancel(true)
            .setTimeoutAfter(55000)
            .addAction(0, "Refuser", ouvrir(ctx, id, "refuser", 1))
            .addAction(0, "Accepter", ouvrir(ctx, id, "repondre", 2));
        Notification n = b.build();
        n.flags |= Notification.FLAG_INSISTENT; // la sonnerie tourne en boucle jusqu'à la réponse
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return false;
        nm.notify(numero(id), n);
        // 1.4.33 : téléphone déverrouillé, Android n'affiche qu'une bannière ; avec « Afficher par-dessus les
        // autres applis », l'écran d'appel s'ouvre directement en plein écran (comme téléphone verrouillé).
        if (superpositionAutorisee(ctx)) {
            try {
                ctx.startActivity(intention(ctx, id, "ouvrir"));
            } catch (Exception ignored) {
                // refusé par ce téléphone : la bannière reste
            }
        }
        return true;
    }

    /** 1.4.33 : « Afficher par-dessus les autres applis » accordé ? */
    static boolean superpositionAutorisee(Context ctx) {
        return Build.VERSION.SDK_INT < Build.VERSION_CODES.M || Settings.canDrawOverlays(ctx);
    }

    static void annuler(Context ctx, String appelId) {
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null && appelId != null) nm.cancel(numero(appelId));
    }

    /** Peut-on afficher un appel en plein écran ? (Android 14+ : réglage « Notifications plein écran »). */
    static boolean pleinEcranAutorise(Context ctx) {
        if (Build.VERSION.SDK_INT < 34) return true;
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        return nm == null || nm.canUseFullScreenIntent();
    }
}
