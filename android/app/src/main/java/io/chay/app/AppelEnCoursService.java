package io.chay.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;
import androidx.core.content.ContextCompat;

/**
 * 1.4.22 (lot 1) — Appel en cours : service de premier plan.
 * - garde l'appel vivant quand on quitte l'app (le son continue ; la caméra, elle, est coupée par Android en
 *   arrière-plan et revient au retour) ;
 * - notification permanente « Appel avec X » + durée, « Revenir » (rouvre l'écran d'appel, même session) et
 *   « Raccrocher » (prévient l'app : ChayAppelAudioPlugin, événement « raccrocher »).
 * Démarré par l'app quand l'appel est connecté (ChayAppelAudio.serviceDebut), arrêté à la fin (serviceFin / fin).
 */
public class AppelEnCoursService extends Service {
    static final String CANAL = "chay-appel-en-cours";
    static final int ID = 7301;
    static final String ACTION_RACCROCHER = "io.chay.app.APPEL_RACCROCHER";
    static final String EXTRA_RETOUR = "chay_retour_appel";

    static void demarrer(Context ctx, String nom, boolean video, long debut) {
        Intent i = new Intent(ctx, AppelEnCoursService.class)
            .putExtra("nom", nom).putExtra("video", video).putExtra("debut", debut);
        ContextCompat.startForegroundService(ctx, i);
    }

    static void arreter(Context ctx) {
        ctx.stopService(new Intent(ctx, AppelEnCoursService.class));
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && ACTION_RACCROCHER.equals(intent.getAction())) {
            ChayAppelAudioPlugin.evenement("raccrocher");
            ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE);
            stopSelf();
            return START_NOT_STICKY;
        }
        String nom = intent != null ? intent.getStringExtra("nom") : null;
        boolean video = intent != null && intent.getBooleanExtra("video", false);
        long debut = intent != null ? intent.getLongExtra("debut", 0) : 0;
        canal();
        Notification n = notification(nom, video, debut);
        int type = 0;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            if (accorde(android.Manifest.permission.RECORD_AUDIO)) type |= ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE;
            if (video && accorde(android.Manifest.permission.CAMERA)) type |= ServiceInfo.FOREGROUND_SERVICE_TYPE_CAMERA;
        }
        try {
            if (type != 0) ServiceCompat.startForeground(this, ID, n, type);
            else startForeground(ID, n);
        } catch (Exception e) {
            // Démarrage refusé par le système (app pas au premier plan, autorisation manquante) : pas de notification,
            // l'appel continue tant que l'app est ouverte.
            stopSelf();
        }
        return START_NOT_STICKY;
    }

    private boolean accorde(String p) {
        return ContextCompat.checkSelfPermission(this, p) == PackageManager.PERMISSION_GRANTED;
    }

    private void canal() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = getSystemService(NotificationManager.class);
        if (nm == null || nm.getNotificationChannel(CANAL) != null) return;
        NotificationChannel c = new NotificationChannel(CANAL, "Appel en cours", NotificationManager.IMPORTANCE_LOW);
        c.setDescription("Appel Chay en cours : revenir à l'appel ou raccrocher.");
        c.setSound(null, null);
        c.enableVibration(false);
        nm.createNotificationChannel(c);
    }

    private Notification notification(String nom, boolean video, long debut) {
        int f = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        Intent ouvrir = new Intent(this, MainActivity.class)
            .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_NEW_TASK)
            .putExtra(EXTRA_RETOUR, true);
        PendingIntent pOuvrir = PendingIntent.getActivity(this, ID, ouvrir, f);
        PendingIntent pRaccrocher = PendingIntent.getService(this, ID + 1,
            new Intent(this, AppelEnCoursService.class).setAction(ACTION_RACCROCHER), f);
        NotificationCompat.Builder b = new NotificationCompat.Builder(this, CANAL)
            .setSmallIcon(R.drawable.ic_stat_chay)
            .setContentTitle(nom != null && !nom.isEmpty() ? "Appel avec " + nom : "Appel en cours")
            .setContentText(video ? "Appel vidéo en cours · touchez pour revenir" : "Appel en cours · touchez pour revenir")
            .setCategory(NotificationCompat.CATEGORY_CALL)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setColor(0xFF2BB673)
            .setContentIntent(pOuvrir)
            .addAction(0, "Revenir", pOuvrir)
            .addAction(0, "Raccrocher", pRaccrocher);
        if (debut > 0) b.setWhen(debut).setUsesChronometer(true).setShowWhen(true);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) b.setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE);
        return b.build();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
