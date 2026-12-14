package io.chay.app;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Partage d'un texte (verset du jour, lien de l'app) : la fenêtre de partage d'Android s'ouvre avec toutes les
 * applications du téléphone (WhatsApp, Messenger, SMS, e-mail…). La WebView ne connaît pas navigator.share.
 */
@CapacitorPlugin(name = "ChayPartage")
public class ChayPartagePlugin extends Plugin {
    private static ChayPartagePlugin instance;

    @Override
    public void load() {
        instance = this;
    }

    /** 1.4.20 : un partage reçu d'une autre app est prêt (PartageRecu) ; l'app vient le lire. */
    static void signalerPartage() {
        ChayPartagePlugin p = instance;
        if (p != null) p.notifyListeners("partageRecu", new JSObject());
    }

    /** 1.4.20 : { texte, fichiers: [{ chemin, nom, type, taille }], refuses } ou {} ; lu une seule fois. */
    @PluginMethod
    public void partageEnAttente(PluginCall call) {
        JSObject p = PartageRecu.prendre();
        call.resolve(p != null ? p : new JSObject());
    }

    @PluginMethod
    public void partager(PluginCall call) {
        String texte = call.getString("texte", "");
        String titre = call.getString("titre", "Partager");
        if (texte == null || texte.trim().isEmpty()) {
            call.reject("Rien à partager.");
            return;
        }
        Intent envoi = new Intent(Intent.ACTION_SEND);
        envoi.setType("text/plain");
        envoi.putExtra(Intent.EXTRA_TEXT, texte);
        Intent choix = Intent.createChooser(envoi, titre);
        getActivity().runOnUiThread(() -> {
            try {
                getActivity().startActivity(choix);
                call.resolve();
            } catch (ActivityNotFoundException erreur) {
                call.reject("Aucune application ne peut partager ce texte.", erreur);
            }
        });
    }
}
