package io.chay.app;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.provider.Settings;
import android.media.AudioDeviceInfo;
import android.media.AudioManager;
import android.os.Build;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import java.util.List;

/**
 * 1.4.18 : son des appels (Messages › appels LiveKit), comme Messenger.
 * debut({ hautParleur }) : mode « communication » d'Android, son sur le haut-parleur (vidéo) ou l'écouteur (vocal),
 * volume d'appel remonté s'il est à zéro ; hautParleur({ actif }) : bascule ; fin() : retour au mode normal.
 * Sans ce réglage, certaines WebView envoient la voix vers l'écouteur, à peine audible : « pas de son ».
 * Appel reçu app fermée (AppelNotifier, plein écran) : actionEnAttente() donne l'action choisie dans la
 * notification (ouvrir / repondre / refuser) ; fermerNotification(), arrierePlan(), pleinEcranAutorise(),
 * reglagePleinEcran().
 */
// 1.4.22 : autorisations micro / caméra lisibles et demandables depuis l'app (checkPermissions / requestPermissions).
@CapacitorPlugin(
    name = "ChayAppelAudio",
    permissions = {
        @Permission(alias = "micro", strings = { android.Manifest.permission.RECORD_AUDIO }),
        @Permission(alias = "camera", strings = { android.Manifest.permission.CAMERA }),
    }
)
public class ChayAppelAudioPlugin extends Plugin {
    private int modeAvant = AudioManager.MODE_NORMAL;
    // Action choisie dans la notification d'appel, gardée jusqu'à ce que l'app la lise (MainActivity).
    static String appelEnAttente = null;
    // 1.4.22 (lot 1) : événements natifs vers l'app (raccrocher depuis la notification, revenir, image dans l'image).
    private static ChayAppelAudioPlugin instance;
    static volatile boolean pipVoulu = false;
    static volatile boolean retourDemande = false;

    @Override
    public void load() {
        instance = this;
    }

    static void evenement(String nom) {
        evenement(nom, new JSObject());
    }

    static void evenement(String nom, JSObject data) {
        ChayAppelAudioPlugin p = instance;
        if (p != null) p.notifyListeners(nom, data, true);
    }

    /** Notification « appel en cours » : démarre (ou met à jour) le service de premier plan. */
    @PluginMethod
    public void serviceDebut(PluginCall call) {
        try {
            AppelEnCoursService.demarrer(getContext(), call.getString("nom", ""),
                Boolean.TRUE.equals(call.getBoolean("video", false)), call.getLong("debut", 0L));
        } catch (Exception ignored) {
        }
        call.resolve();
    }

    @PluginMethod
    public void serviceFin(PluginCall call) {
        AppelEnCoursService.arreter(getContext());
        call.resolve();
    }

    /** Image dans l'image (appel vidéo) : autorisée quand on quitte l'app. */
    @PluginMethod
    public void pip(PluginCall call) {
        pipVoulu = Boolean.TRUE.equals(call.getBoolean("actif", false));
        call.resolve();
    }

    /** Retour à l'appel demandé par la notification avant que l'app soit prête. */
    @PluginMethod
    public void retourEnAttente(PluginCall call) {
        JSObject r = new JSObject();
        r.put("retour", retourDemande);
        retourDemande = false;
        call.resolve(r);
    }

    /** Réglages de l'app (autorisations micro / caméra refusées définitivement). */
    @PluginMethod
    public void ouvrirReglagesApp(PluginCall call) {
        try {
            Intent i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getContext().getPackageName()));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
        } catch (Exception ignored) {
        }
        call.resolve();
    }

    static String actionEnAttente = null;

    static void retenir(Intent intent) {
        if (intent == null || !intent.hasExtra(AppelNotifier.EXTRA_APPEL)) return;
        appelEnAttente = intent.getStringExtra(AppelNotifier.EXTRA_APPEL);
        actionEnAttente = intent.getStringExtra(AppelNotifier.EXTRA_ACTION);
        intent.removeExtra(AppelNotifier.EXTRA_APPEL);
    }

    @PluginMethod
    public void actionEnAttente(PluginCall call) {
        JSObject r = new JSObject();
        if (appelEnAttente != null) { r.put("appel_id", appelEnAttente); r.put("action", actionEnAttente); }
        appelEnAttente = null;
        actionEnAttente = null;
        call.resolve(r);
    }

    @PluginMethod
    public void fermerNotification(PluginCall call) {
        AppelNotifier.annuler(getContext(), call.getString("appel_id"));
        call.resolve();
    }

    @PluginMethod
    public void arrierePlan(PluginCall call) {
        Activity a = getActivity();
        if (a != null) a.runOnUiThread(() -> a.moveTaskToBack(true));
        call.resolve();
    }

    @PluginMethod
    public void pleinEcranAutorise(PluginCall call) {
        JSObject r = new JSObject();
        r.put("autorise", AppelNotifier.pleinEcranAutorise(getContext()));
        call.resolve(r);
    }

    @PluginMethod
    public void reglagePleinEcran(PluginCall call) {
        try {
            Intent i = Build.VERSION.SDK_INT >= 34
                ? new Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, Uri.parse("package:" + getContext().getPackageName()))
                : new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getContext().getPackageName());
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
        } catch (Exception ignored) {
            // réglage introuvable sur ce téléphone
        }
        call.resolve();
    }
    private boolean enCours = false;

    private AudioManager am() {
        return (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
    }

    // 1.4.22 : sans haut-parleur, un casque ou des écouteurs (Bluetooth, filaire, USB) passent avant l'écouteur
    // du téléphone ; avec haut-parleur, toujours le haut-parleur.
    private static boolean estCasque(int t) {
        return t == AudioDeviceInfo.TYPE_BLUETOOTH_SCO || t == AudioDeviceInfo.TYPE_WIRED_HEADSET
            || t == AudioDeviceInfo.TYPE_WIRED_HEADPHONES || t == AudioDeviceInfo.TYPE_USB_HEADSET
            || (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && t == AudioDeviceInfo.TYPE_BLE_HEADSET);
    }

    private void router(AudioManager am, boolean hautParleur) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            List<AudioDeviceInfo> appareils = am.getAvailableCommunicationDevices();
            if (!hautParleur) {
                for (AudioDeviceInfo d : appareils) {
                    if (estCasque(d.getType())) { am.setCommunicationDevice(d); return; }
                }
            }
            int voulu = hautParleur ? AudioDeviceInfo.TYPE_BUILTIN_SPEAKER : AudioDeviceInfo.TYPE_BUILTIN_EARPIECE;
            for (AudioDeviceInfo d : appareils) {
                if (d.getType() == voulu) { am.setCommunicationDevice(d); return; }
            }
            if (hautParleur) am.clearCommunicationDevice();
        } else {
            am.setSpeakerphoneOn(hautParleur);
        }
    }

    @PluginMethod
    public void debut(PluginCall call) {
        boolean hp = Boolean.TRUE.equals(call.getBoolean("hautParleur", true));
        try {
            AudioManager am = am();
            if (!enCours) modeAvant = am.getMode();
            enCours = true;
            am.setMode(AudioManager.MODE_IN_COMMUNICATION);
            // 1.4.22 : les boutons de volume règlent le volume de l'APPEL (avant : celui de la musique, sans effet).
            Activity a = getActivity();
            if (a != null) a.runOnUiThread(() -> a.setVolumeControlStream(AudioManager.STREAM_VOICE_CALL));
            int max = am.getStreamMaxVolume(AudioManager.STREAM_VOICE_CALL);
            if (am.getStreamVolume(AudioManager.STREAM_VOICE_CALL) < Math.max(1, max / 3)) {
                am.setStreamVolume(AudioManager.STREAM_VOICE_CALL, Math.max(1, (max * 2) / 3), 0);
            }
            router(am, hp);
            JSObject r = new JSObject();
            r.put("hautParleur", hp);
            call.resolve(r);
        } catch (Exception e) {
            call.reject("Son d'appel indisponible : " + e.getMessage());
        }
    }

    @PluginMethod
    public void hautParleur(PluginCall call) {
        boolean hp = Boolean.TRUE.equals(call.getBoolean("actif", true));
        try {
            router(am(), hp);
            JSObject r = new JSObject();
            r.put("hautParleur", hp);
            call.resolve(r);
        } catch (Exception e) {
            call.reject("Haut-parleur indisponible : " + e.getMessage());
        }
    }

    @PluginMethod
    public void fin(PluginCall call) {
        try {
            AudioManager am = am();
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) am.clearCommunicationDevice();
            else am.setSpeakerphoneOn(false);
            am.setMode(enCours ? modeAvant : AudioManager.MODE_NORMAL);
            Activity a = getActivity();
            if (a != null) a.runOnUiThread(() -> a.setVolumeControlStream(AudioManager.USE_DEFAULT_STREAM_TYPE));
            AppelEnCoursService.arreter(getContext());
            pipVoulu = false;
        } catch (Exception ignored) {
            // le mode normal reviendra au prochain appel
        }
        enCours = false;
        Activity a = getActivity();
        if (a != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            a.runOnUiThread(() -> { a.setShowWhenLocked(false); a.setTurnScreenOn(false); });
        }
        call.resolve();
    }
}
