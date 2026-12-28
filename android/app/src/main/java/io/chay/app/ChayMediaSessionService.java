package io.chay.app;

import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import androidx.media3.common.AudioAttributes;
import androidx.media3.common.C;
import androidx.media3.common.MediaItem;
import androidx.media3.common.Player;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.exoplayer.DefaultRenderersFactory;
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

    // Lecture non-stop (« Votre Playlist ») — 1.4.21 : pendant les 5 dernières secondes d'un titre, son volume baisse
    // jusqu'au silence ; 3 secondes avant la fin, le titre suivant démarre directement à plein volume dans un second
    // lecteur (les deux se superposent 3 s). À la fin, le second lecteur devient celui de la session (notification,
    // boutons) et le premier est libéré. Pause, autre titre ou retour en arrière : tout s'annule, volume normal.
    static final long SORTIE_MS = 5000;
    static final long CHEVAUCHEMENT_MS = 3000;
    private static boolean fonduActif = false;
    private final Handler surveillant = new Handler(Looper.getMainLooper());
    private int indexSortie = -1;       // titre dont le volume baisse
    private int indexSuivant = -1;      // titre qui doit suivre
    private ExoPlayer suivant;          // lecteur du titre suivant pendant le chevauchement
    private final Runnable verifier = new Runnable() {
        @Override
        public void run() {
            verifierFondu();
            surveillant.postDelayed(this, indexSortie >= 0 ? 50 : 250);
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
        return v * v; // baisse plus douce à l'oreille qu'une baisse linéaire
    }

    private void verifierFondu() {
        if (player == null) return;
        int index = player.getCurrentMediaItemIndex();
        if (indexSortie >= 0) {
            boolean fini = player.getPlaybackState() == Player.STATE_ENDED || (index != indexSortie && index == indexSuivant);
            if (fini) {
                if (suivant != null) terminerFondu(); else annulerFondu(); // sans second lecteur : enchaînement normal
                return;
            }
            if (index != indexSortie || !player.isPlaying() || !fonduActif) { annulerFondu(); return; }
            long reste = player.getDuration() - player.getCurrentPosition();
            if (reste > SORTIE_MS + 300) { annulerFondu(); return; } // retour en arrière
            player.setVolume(courbe(Math.max(0, reste) / (float) SORTIE_MS));
            if (suivant == null && reste <= CHEVAUCHEMENT_MS) demarrerSuivant();
            return;
        }
        if (!fonduActif || !player.isPlaying() || player.getMediaItemCount() < 2) return;
        MediaItem actuel = player.getCurrentMediaItem();
        if (actuel != null && actuel.mediaMetadata.extras != null
            && "video".equals(actuel.mediaMetadata.extras.getString("mediaType", "audio"))) return;
        long duree = player.getDuration();
        if (duree == C.TIME_UNSET || duree < SORTIE_MS * 2) return;
        long reste = duree - player.getCurrentPosition();
        if (reste > SORTIE_MS || reste < 300) return;
        int prochain = player.getNextMediaItemIndex();
        if (prochain == C.INDEX_UNSET || prochain == index) return;
        indexSortie = index;
        indexSuivant = prochain;
    }

    /**
     * 1.4.33 : si le décodeur vidéo du téléphone refuse de démarrer (occupé, format limite), ExoPlayer essaie le
     * décodeur suivant au lieu d'afficher « Lecture impossible » (avant : il fallait toucher une 2e fois).
     */
    private DefaultRenderersFactory renderers() {
        return new DefaultRenderersFactory(this).setEnableDecoderFallback(true);
    }

    /** 3 s avant la fin : le titre suivant démarre à plein volume dans un second lecteur. */
    private void demarrerSuivant() {
        List<MediaItem> titres = new ArrayList<>();
        for (int i = 0; i < player.getMediaItemCount(); i++) titres.add(player.getMediaItemAt(i));
        suivant = new ExoPlayer.Builder(this, renderers())
            .setSeekBackIncrementMs(10_000)
            .setSeekForwardIncrementMs(10_000)
            .build();
        // Pas de gestion du focus audio pour ce second lecteur : il ne doit pas mettre le premier en pause.
        suivant.setAudioAttributes(attributs(), false);
        suivant.setMediaItems(titres, indexSuivant, 0);
        suivant.setRepeatMode(player.getRepeatMode());
        suivant.setVolume(1f);
        suivant.prepare();
        suivant.play();
    }

    /** Le lecteur du titre suivant devient celui de la session ; l'ancien est libéré. */
    private void terminerFondu() {
        ExoPlayer ancien = player;
        player = suivant;
        suivant = null;
        player.setVolume(1f);
        player.setAudioAttributes(attributs(), true);
        player.setHandleAudioBecomingNoisy(true);
        if (mediaSession != null) mediaSession.setPlayer(player);
        ancien.stop();
        ancien.release();
        indexSortie = -1;
        indexSuivant = -1;
    }

    private void annulerFondu() {
        if (suivant != null) {
            suivant.stop();
            suivant.release();
            suivant = null;
        }
        if (player != null) player.setVolume(1f);
        indexSortie = -1;
        indexSuivant = -1;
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
        player = new ExoPlayer.Builder(this, renderers())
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
