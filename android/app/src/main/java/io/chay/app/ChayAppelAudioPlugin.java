package io.chay.app;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.provider.Settings;
import android.media.AudioAttributes;
import android.media.AudioDeviceInfo;
import android.media.AudioFocusRequest;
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
    // 1.4.33 : priorité du son pendant l'appel (« focus audio ») : la musique et les vidéos s'arrêtent, et Android
    // ne coupe plus la voix au hasard ; rendue à la fin de l'appel.
    private AudioFocusRequest focus = null;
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

    // 1.4.33 : « Afficher par-dessus les autres applis » (appel en plein écran même téléphone déverrouillé).
    @PluginMethod
    public void superpositionAutorisee(PluginCall call) {
        JSObject r = new JSObject();
        r.put("autorise", AppelNotifier.superpositionAutorisee(getContext()));
        call.resolve(r);
    }

    @PluginMethod
    public void reglageSuperposition(PluginCall call) {
        try {
            Intent i = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + getContext().getPackageName()));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
        } catch (Exception ignored) {
            // réglage introuvable sur ce téléphone
        }
        call.resolve();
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
    // 1.4.29 : appel en cours (boutons de volume de MainActivity).
    static volatile boolean appelActif = false;

    /**
     * 1.4.29 : boutons de volume pendant un appel : règlent le volume d'APPEL et celui des MÉDIAS (selon le
     * téléphone ou la tablette, la voix passe par l'un ou l'autre ; sur certaines tablettes sans écouteur, seul le
     * volume média agit). Renvoie true si la touche est traitée.
     */
    static boolean toucheVolume(Context ctx, android.view.KeyEvent ev) {
        if (!appelActif || ev == null) return false;
        int code = ev.getKeyCode();
        if (code != android.view.KeyEvent.KEYCODE_VOLUME_UP && code != android.view.KeyEvent.KEYCODE_VOLUME_DOWN) return false;
        if (ev.getAction() != android.view.KeyEvent.ACTION_DOWN) return true;
        AudioManager am = (AudioManager) ctx.getSystemService(Context.AUDIO_SERVICE);
        if (am == null) return false;
        int sens = code == android.view.KeyEvent.KEYCODE_VOLUME_UP ? AudioManager.ADJUST_RAISE : AudioManager.ADJUST_LOWER;
        try {
            am.adjustStreamVolume(AudioManager.STREAM_VOICE_CALL, sens, AudioManager.FLAG_SHOW_UI);
        } catch (Exception ignored) {
            // volume d'appel fixe sur cet appareil
        }
        try {
            am.adjustStreamVolume(AudioManager.STREAM_MUSIC, sens, 0);
        } catch (Exception ignored) {
            // rien
        }
        evenement("volume", volumeJs(am));
        return true;
    }

    private static double fraction(AudioManager am, int flux) {
        int max = Math.max(1, am.getStreamMaxVolume(flux));
        return Math.max(0, Math.min(1, am.getStreamVolume(flux) / (double) max));
    }

    private static JSObject volumeJs(AudioManager am) {
        JSObject r = new JSObject();
        r.put("niveau", Math.max(fraction(am, AudioManager.STREAM_VOICE_CALL), fraction(am, AudioManager.STREAM_MUSIC)));
        return r;
    }

    private static void fixer(AudioManager am, int flux, double f) {
        int max = am.getStreamMaxVolume(flux);
        int v = (int) Math.round(Math.max(0, Math.min(1, f)) * max);
        if (flux == AudioManager.STREAM_VOICE_CALL) v = Math.max(1, v); // le volume d'appel ne descend pas à 0
        try {
            am.setStreamVolume(flux, v, 0);
        } catch (Exception ignored) {
            // volume fixe ou « Ne pas déranger »
        }
    }

    /** 1.4.29 : volume({ niveau? }) : niveau entre 0 et 1 (appel + médias) ; renvoie { niveau }. */
    @PluginMethod
    public void volume(PluginCall call) {
        AudioManager am = am();
        Double n = call.getDouble("niveau");
        if (n != null && !n.isNaN()) {
            fixer(am, AudioManager.STREAM_VOICE_CALL, n);
            fixer(am, AudioManager.STREAM_MUSIC, n);
        }
        call.resolve(volumeJs(am));
    }

    private static String typeSortie(int t) {
        if (t == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER) return "hautparleur";
        if (t == AudioDeviceInfo.TYPE_BUILTIN_EARPIECE) return "ecouteur";
        if (t == AudioDeviceInfo.TYPE_BLUETOOTH_SCO
            || (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && t == AudioDeviceInfo.TYPE_BLE_HEADSET)) return "bluetooth";
        if (estCasque(t)) return "casque";
        return null;
    }

    /** 1.4.29 : sorties() -> { sorties: [{ type, nom }], actuelle } : haut-parleur, écouteur, casque, Bluetooth. */
    @PluginMethod
    public void sorties(PluginCall call) {
        AudioManager am = am();
        java.util.LinkedHashMap<String, String> vues = new java.util.LinkedHashMap<>();
        String actuelle = null;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                for (AudioDeviceInfo d : am.getAvailableCommunicationDevices()) {
                    String t = typeSortie(d.getType());
                    if (t != null && !vues.containsKey(t)) vues.put(t, nomSortie(t, d));
                }
                AudioDeviceInfo c = am.getCommunicationDevice();
                if (c != null) actuelle = typeSortie(c.getType());
            } else {
                for (AudioDeviceInfo d : am.getDevices(AudioManager.GET_DEVICES_OUTPUTS)) {
                    String t = typeSortie(d.getType());
                    if (t != null && !vues.containsKey(t)) vues.put(t, nomSortie(t, d));
                }
                actuelle = am.isSpeakerphoneOn() ? "hautparleur" : (vues.containsKey("ecouteur") ? "ecouteur" : null);
            }
        } catch (Exception ignored) {
            // liste indisponible
        }
        if (!vues.containsKey("hautparleur")) vues.put("hautparleur", "Haut-parleur");
        com.getcapacitor.JSArray tab = new com.getcapacitor.JSArray();
        for (java.util.Map.Entry<String, String> e : vues.entrySet()) {
            JSObject o = new JSObject();
            o.put("type", e.getKey());
            o.put("nom", e.getValue());
            tab.put(o);
        }
        JSObject r = new JSObject();
        r.put("sorties", tab);
        r.put("actuelle", actuelle != null ? actuelle : "hautparleur");
        call.resolve(r);
    }

    private static String nomSortie(String type, AudioDeviceInfo d) {
        if ("hautparleur".equals(type)) return "Haut-parleur";
        if ("ecouteur".equals(type)) return "Téléphone (à l'oreille)";
        CharSequence n = d.getProductName();
        String nom = n != null ? n.toString().trim() : "";
        if ("bluetooth".equals(type)) return nom.isEmpty() || nom.equalsIgnoreCase(Build.MODEL) ? "Bluetooth" : nom;
        return "Casque / écouteurs";
    }

    /** 1.4.29 : choisirSortie({ type }) : hautparleur | ecouteur | casque | bluetooth. */
    @PluginMethod
    public void choisirSortie(PluginCall call) {
        String type = call.getString("type", "hautparleur");
        AudioManager am = am();
        boolean fait = false;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                for (AudioDeviceInfo d : am.getAvailableCommunicationDevices()) {
                    if (type.equals(typeSortie(d.getType()))) { fait = am.setCommunicationDevice(d); break; }
                }
            } else {
                if ("hautparleur".equals(type)) { am.setSpeakerphoneOn(true); fait = true; }
                else if ("bluetooth".equals(type)) { am.setSpeakerphoneOn(false); am.startBluetoothSco(); am.setBluetoothScoOn(true); fait = true; }
                else { am.stopBluetoothSco(); am.setBluetoothScoOn(false); am.setSpeakerphoneOn(false); fait = true; }
            }
        } catch (Exception ignored) {
            fait = false;
        }
        JSObject r = new JSObject();
        r.put("ok", fait);
        r.put("type", type);
        call.resolve(r);
    }

    @SuppressWarnings("deprecation")
    private void prendreFocus(AudioManager am) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                if (focus == null) {
                    AudioAttributes attr = new AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_VOICE_COMMUNICATION)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                        .build();
                    focus = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
                        .setAudioAttributes(attr)
                        .setAcceptsDelayedFocusGain(false)
                        .setOnAudioFocusChangeListener(c -> { })
                        .build();
                }
                am.requestAudioFocus(focus);
            } else {
                am.requestAudioFocus(null, AudioManager.STREAM_VOICE_CALL, AudioManager.AUDIOFOCUS_GAIN_TRANSIENT);
            }
        } catch (Exception ignored) {
            // sans focus, l'appel continue (comportement d'avant)
        }
    }

    @SuppressWarnings("deprecation")
    private void rendreFocus(AudioManager am) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                if (focus != null) am.abandonAudioFocusRequest(focus);
            } else {
                am.abandonAudioFocus(null);
            }
        } catch (Exception ignored) {
            // rien à rendre
        }
    }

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
            prendreFocus(am);
            appelActif = true;
            // 1.4.29 : tablettes : la voix peut passer par le volume MÉDIA ; il est remonté s'il est trop bas.
            int maxM = am.getStreamMaxVolume(AudioManager.STREAM_MUSIC);
            if (am.getStreamVolume(AudioManager.STREAM_MUSIC) < Math.max(1, maxM / 3)) {
                am.setStreamVolume(AudioManager.STREAM_MUSIC, Math.max(1, (maxM * 2) / 3), 0);
            }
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
            rendreFocus(am);
            am.setMode(enCours ? modeAvant : AudioManager.MODE_NORMAL);
            Activity a = getActivity();
            if (a != null) a.runOnUiThread(() -> a.setVolumeControlStream(AudioManager.USE_DEFAULT_STREAM_TYPE));
            AppelEnCoursService.arreter(getContext());
            pipVoulu = false;
        } catch (Exception ignored) {
            // le mode normal reviendra au prochain appel
        }
        enCours = false;
        appelActif = false;
        Activity a = getActivity();
        if (a != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            a.runOnUiThread(() -> { a.setShowWhenLocked(false); a.setTurnScreenOn(false); });
        }
        call.resolve();
    }
}
