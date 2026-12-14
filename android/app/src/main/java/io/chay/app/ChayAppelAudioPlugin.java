package io.chay.app;

import android.content.Context;
import android.media.AudioDeviceInfo;
import android.media.AudioManager;
import android.os.Build;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.List;

/**
 * 1.4.18 : son des appels (Messages › appels LiveKit), comme Messenger.
 * debut({ hautParleur }) : mode « communication » d'Android, son sur le haut-parleur (vidéo) ou l'écouteur (vocal),
 * volume d'appel remonté s'il est à zéro ; hautParleur({ actif }) : bascule ; fin() : retour au mode normal.
 * Sans ce réglage, certaines WebView envoient la voix vers l'écouteur, à peine audible : « pas de son ».
 */
@CapacitorPlugin(name = "ChayAppelAudio")
public class ChayAppelAudioPlugin extends Plugin {
    private int modeAvant = AudioManager.MODE_NORMAL;
    private boolean enCours = false;

    private AudioManager am() {
        return (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
    }

    private void router(AudioManager am, boolean hautParleur) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            int voulu = hautParleur ? AudioDeviceInfo.TYPE_BUILTIN_SPEAKER : AudioDeviceInfo.TYPE_BUILTIN_EARPIECE;
            List<AudioDeviceInfo> appareils = am.getAvailableCommunicationDevices();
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
        } catch (Exception ignored) {
            // le mode normal reviendra au prochain appel
        }
        enCours = false;
        call.resolve();
    }
}
