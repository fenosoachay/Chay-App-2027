package io.chay.app;

import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * 1.4.13 : lecture à voix haute des réponses de l'assistant biblique, avec la voix du téléphone (synthèse vocale
 * d'Android, hors connexion si la voix est installée). La WebView n'a pas speechSynthesis.
 * parler({ texte, langue: "fr-FR" }) ; arreter() ; événement « fin » quand la lecture se termine ou est arrêtée.
 */
@CapacitorPlugin(name = "ChayVoix")
public class ChayVoixPlugin extends Plugin {
    private static final String DERNIER = "chay-fin-";
    private int numero = 0; // numéro de la lecture en cours : l'événement « fin » d'une lecture remplacée est ignoré
    private TextToSpeech tts;
    private boolean pret = false;
    private PluginCall enAttente;

    @PluginMethod
    public void parler(PluginCall call) {
        String texte = call.getString("texte", "");
        if (texte == null || texte.trim().isEmpty()) {
            call.reject("Rien à lire.");
            return;
        }
        if (tts == null) {
            enAttente = call;
            tts = new TextToSpeech(getContext(), statut -> {
                PluginCall c = enAttente;
                enAttente = null;
                if (statut == TextToSpeech.SUCCESS) {
                    pret = true;
                    if (c != null) dire(c);
                } else {
                    tts = null;
                    if (c != null) c.reject("La lecture à voix haute n'est pas disponible sur ce téléphone.");
                }
            });
            tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                @Override public void onStart(String id) { }
                @Override public void onDone(String id) { if (id != null && id.startsWith(DERNIER)) finDe(id); }
                @Override public void onError(String id) { finDe(id); }
                @Override public void onStop(String id, boolean interrompu) { finDe(id); }
            });
            return;
        }
        if (!pret) {
            if (enAttente != null) enAttente.reject("Remplacé par une nouvelle lecture.");
            enAttente = call;
            return;
        }
        dire(call);
    }

    private void dire(PluginCall call) {
        String texte = call.getString("texte", "");
        String langue = call.getString("langue", "fr-FR");
        int ok = tts.setLanguage(Locale.forLanguageTag(langue));
        if (ok == TextToSpeech.LANG_MISSING_DATA || ok == TextToSpeech.LANG_NOT_SUPPORTED) {
            call.reject("La voix de cette langue n'est pas installée sur ce téléphone (Paramètres › Synthèse vocale).");
            return;
        }
        numero++;
        List<String> morceaux = couper(texte, Math.max(200, TextToSpeech.getMaxSpeechInputLength() - 100));
        for (int i = 0; i < morceaux.size(); i++) {
            String id = i == morceaux.size() - 1 ? DERNIER + numero : "chay-" + numero + "-" + i;
            tts.speak(morceaux.get(i), i == 0 ? TextToSpeech.QUEUE_FLUSH : TextToSpeech.QUEUE_ADD, null, id);
        }
        JSObject r = new JSObject();
        r.put("numero", numero);
        call.resolve(r);
    }

    /** Coupe un long texte en morceaux, à la fin d'une phrase si possible. */
    private static List<String> couper(String texte, int max) {
        List<String> out = new ArrayList<>();
        String reste = texte.trim();
        while (reste.length() > max) {
            int coupe = Math.max(reste.lastIndexOf(". ", max), reste.lastIndexOf(" ", max));
            if (coupe < max / 2) coupe = max;
            out.add(reste.substring(0, coupe + 1).trim());
            reste = reste.substring(coupe + 1).trim();
        }
        if (!reste.isEmpty()) out.add(reste);
        return out;
    }

    /** Fin de la lecture n (dernier morceau lu, erreur ou arrêt) : ids « chay-fin-n » ou « chay-n-i ». */
    private void finDe(String id) {
        if (id == null) return;
        String n = id.startsWith(DERNIER) ? id.substring(DERNIER.length()) : id.replaceFirst("^chay-(\\d+)-\\d+$", "$1");
        JSObject o = new JSObject();
        try { o.put("numero", Integer.parseInt(n)); } catch (NumberFormatException e) { return; }
        notifyListeners("fin", o);
    }

    @PluginMethod
    public void arreter(PluginCall call) {
        if (tts != null) tts.stop();
        JSObject o = new JSObject();
        o.put("numero", numero);
        notifyListeners("fin", o);
        call.resolve();
    }

    @Override
    protected void handleOnDestroy() {
        if (tts != null) {
            tts.stop();
            tts.shutdown();
            tts = null;
            pret = false;
        }
    }
}
