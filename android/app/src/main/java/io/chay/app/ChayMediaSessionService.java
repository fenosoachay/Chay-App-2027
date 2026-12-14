package io.chay.app;

import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import androidx.media3.common.AudioAttributes;
import androidx.media3.common.C;
import androidx.media3.common.MediaItem;
import androidx.media3.common.Player;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.session.DefaultMediaNotificationProvider;
import androidx.media3.session.MediaSession;
import androidx.media3.session.MediaSessionService;
import java.util.ArrayList;
import java.util.List;

public class ChayMediaSessionService extends MediaSessionService {
    private ExoPlayer player;
    private MediaSession mediaSession;
    // Écran du titre en cours (toucher la notification de lecture) ; fil principal seulement.
    private static String routeCourante;
    private static ChayMediaSessionService instance;

    // Lecture non-stop (« Votre Playlist ») — 1.4.20 : pendant les 3 dernières secondes d'un titre, son volume baisse
    // jusqu'au silence ; le titre suivant démarre en silence et monte en 3 s. Un seul lecteur (plus de superposition).
    static final long FONDU_MS = 3000;
    private static boolean fonduActif = false;
    private final Handler surveillant = new Handler(Looper.getMainLooper());
    private int indexSortie = -1;       // titre dont le volume baisse
    private int indexAttendu = -1;      // titre qui doit suivre
    private int indexMontee = -1;       // titre dont le volume monte
    private long debutMontee = 0;
    private final Runnable verifier = new Runnable() {
        @Override
        public void run() {
            verifierFondu();
            surveillant.postDelayed(this, (indexSortie >= 0 || indexMontee >= 0) ? 50 : 250);
        }
    };

    /** Active / désactive le fondu (AndroidExoPlayerPlugin.setFondu) ; fil principal. */
    static void definirFondu(boolean actif) {
        fonduActif = actif;
        if (!actif && instance != null) instance.annulerFondu();
    }

    private AudioAttributes attributs() {
        return new AudioAttributes.Builder()
            .setUsage(C.USAGE_MEDIA)
            .setContentType(C.AUDIO_CONTENT_TYPE_MUSIC)
            .build();
    }

    private static float courbe(float r) {
        float v = Math.max(0f, Math.min(1f, r));
        return v * v; // plus doux à l'oreille qu'une baisse linéaire
    }

    private void verifierFondu() {
        if (player == null) return;
        int index = player.getCurrentMediaItemIndex();
        // Début du titre suivant : il monte de 0 à plein volume en 3 s.
        if (indexMontee >= 0) {
            if (index != indexMontee) { annulerFondu(); return; }
            if (!player.isPlaying()) return; // chargement ou pause : la montée reprendra
            if (debutMontee == 0) debutMontee = SystemClock.elapsedRealtime();
            float r = (SystemClock.elapsedRealtime() - debutMontee) / (float) FONDU_MS;
            player.setVolume(courbe(r));
            if (r >= 1f) { indexMontee = -1; debutMontee = 0; }
            return;
        }
        // Fin du titre en cours : il baisse jusqu'au silence.
        if (indexSortie >= 0) {
            if (index != indexSortie) {
                if (index == indexAttendu) { // enchaînement normal : le suivant part en silence
                    indexSortie = -1;
                    indexAttendu = -1;
                    indexMontee = index;
                    debutMontee = 0;
                    player.setVolume(0f);
                } else {
                    annulerFondu(); // l'auditeur a choisi un autre titre
                }
                return;
            }
            if (!fonduActif) { annulerFondu(); return; }
            long reste = player.getDuration() - player.getCurrentPosition();
            if (reste > FONDU_MS + 300) { annulerFondu(); return; } // retour en arrière
            player.setVolume(courbe(Math.max(0, reste) / (float) FONDU_MS));
            return;
        }
        if (!fonduActif || !player.isPlaying() || player.getMediaItemCount() < 2) return;
        MediaItem actuel = player.getCurrentMediaItem();
        if (actuel != null && actuel.mediaMetadata.extras != null
            && "video".equals(actuel.mediaMetadata.extras.getString("mediaType", "audio"))) return;
        long duree = player.getDuration();
        if (duree == C.TIME_UNSET || duree < FONDU_MS * 2) return;
        long reste = duree - player.getCurrentPosition();
        if (reste > FONDU_MS || reste < 300) return;
        int prochain = player.getNextMediaItemIndex();
        if (prochain == C.INDEX_UNSET || prochain == index) return;
        indexSortie = index;
        indexAttendu = prochain;
    }

    private void annulerFondu() {
        if (player != null) player.setVolume(1f);
        indexSortie = -1;
        indexAttendu = -1;
        indexMontee = -1;
        debutMontee = 0;
    }

    /** Nouvelle route du titre lancé (AndroidExoPlayerPlugin.playMedia), appliquée à la session. */
    static void definirRoute(android.content.Context ctx, String route) {
        routeCourante = route;
        if (instance != null && instance.mediaSession != null) {
            instance.mediaSession.setSessionActivity(RouteMedia.intention(ctx, route));
        }
    }

    @Override
    public void onCreate() {
        super.onCreate();
        player = new ExoPlayer.Builder(this)
            .setHandleAudioBecomingNoisy(true)
            // Boutons « reculer / avancer » du lecteur vidéo plein écran : 10 secondes.
            .setSeekBackIncrementMs(10_000)
            .setSeekForwardIncrementMs(10_000)
            .build();
        player.setAudioAttributes(attributs(), true);
        mediaSession = new MediaSession.Builder(this, player)
            .setSessionActivity(RouteMedia.intention(this, routeCourante))
            .build();
        instance = this;
        DefaultMediaNotificationProvider notificationProvider =
            new DefaultMediaNotificationProvider.Builder(this)
                .setChannelId(MediaNotificationService.CHANNEL_ID)
                .setChannelName(R.string.media_notification_channel_name)
                .build();
        notificationProvider.setSmallIcon(R.drawable.ic_stat_chay);
        setMediaNotificationProvider(notificationProvider);
        surveillant.post(verifier);
    }

    @Override
    public MediaSession onGetSession(MediaSession.ControllerInfo controllerInfo) {
        return mediaSession;
    }

    @Override
    public void onTaskRemoved(android.content.Intent rootIntent) {
        if (player == null || !player.isPlaying()) {
            stopSelf();
        }
        super.onTaskRemoved(rootIntent);
    }

    @Override
    public void onDestroy() {
        surveillant.removeCallbacks(verifier);
        annulerFondu();
        instance = null;
        if (mediaSession != null) {
            mediaSession.release();
            mediaSession = null;
        }
        if (player != null) {
            player.release();
            player = null;
        }
        super.onDestroy();
    }
}
