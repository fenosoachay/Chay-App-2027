package io.chay.app;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * 1.4.13 : lecture à voix haute des réponses de l'assistant biblique, avec la voix du téléphone (synthèse vocale
 * d'Android, hors connexion si la voix est installée). La WebView n'a pas speechSynthesis.
 * parler({ texte, langue: "fr-FR" }) ; arreter() ; événements « debut » (le son commence) et « fin » (lecture
 * terminée, arrêtée ou en erreur, avec le code d'erreur du moteur).
 * 1.4.13 (correctif) : moteur créé sur le fil principal, délai si le moteur ne répond pas, son « parole » sur le
 * volume Multimédia, résultat de speak() vérifié, nom du moteur renvoyé (pour expliquer un silence).
 */
@CapacitorPlugin(name = "ChayVoix")
public class ChayVoixPlugin extends Plugin {
    private static final String DERNIER = "chay-fin-";
    private int numero = 0; // numéro de la lecture en cours : l'événement « fin » d'une lecture remplacée est ignoré
    private TextToSpeech tts;
    private boolean pret = false;
    private PluginCall enAttente;
    private final Handler principal = new Handler(Looper.getMainLooper());

    @PluginMethod
    public void parler(PluginCall call) {
        String texte = call.getString("texte", "");
        if (texte == null || texte.trim().isEmpty()) {
            call.reject("Rien à lire.");
            return;
        }
        if (tts == null) {
            enAttente = call;
            principal.post(this::creerMoteur);
            // Le moteur ne répond pas (aucun moteur, ou bloqué) : on le dit au lieu d'attendre sans fin.
            principal.postDelayed(() -> {
                if (!pret && enAttente != null) {
                    PluginCall c = enAttente;
                    enAttente = null;
                    if (tts != null) { tts.shutdown(); tts = null; }
                    c.reject("La synthèse vocale du téléphone ne répond pas. Vérifiez Paramètres › Synthèse vocale (moteur et voix française).");
                }
            }, 8000);
            return;
        }
        if (!pret) {
            if (enAttente != null) enAttente.reject("Remplacé par une nouvelle lecture.");
            enAttente = call;
            return;
        }
        principal.post(() -> dire(call));
    }

    private void creerMoteur() {
        tts = new TextToSpeech(getContext(), statut -> {
            PluginCall c = enAttente;
            enAttente = null;
            if (statut == TextToSpeech.SUCCESS) {
                pret = true;
                if (c != null) dire(c);
            } else {
                if (tts != null) tts.shutdown();
                tts = null;
                if (c != null) c.reject("Aucune synthèse vocale n'est disponible sur ce téléphone. Installez « Services vocaux Google » (Play Store).");
            }
        });
        tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
            @Override public void onStart(String id) { evenement("debut", id, 0); }
            @Override public void onDone(String id) { if (id != null && id.startsWith(DERNIER)) evenement("fin", id, 0); }
            @Override public void onError(String id) { evenement("fin", id, -1); }
            @Override public void onError(String id, int code) { evenement("fin", id, code); }
            @Override public void onStop(String id, boolean interrompu) { evenement("fin", id, 0); }
        });
    }

    private void dire(PluginCall call) {
        String texte = call.getString("texte", "");
        String langue = call.getString("langue", "fr-FR");
        tts.setAudioAttributes(new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_MEDIA)
            .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
            .build());
        Locale locale = Locale.forLanguageTag(langue);
        int ok = tts.setLanguage(locale);
        if (ok == TextToSpeech.LANG_MISSING_DATA || ok == TextToSpeech.LANG_NOT_SUPPORTED) {
            call.reject("La voix de cette langue n'est pas installée sur ce téléphone (Paramètres › Synthèse vocale).");
            return;
        }
        // Correctif : Google choisit parfois une voix « en ligne » (sans internet : erreur, aucun son). On prend
        // une voix de la langue qui marche sans internet et qui est déjà installée, si le téléphone en a une.
        Voice horsLigne = voixHorsLigne(locale);
        if (horsLigne != null) tts.setVoice(horsLigne);
        numero++;
        List<String> morceaux = couper(texte, Math.max(200, TextToSpeech.getMaxSpeechInputLength() - 100));
        for (int i = 0; i < morceaux.size(); i++) {
            String id = i == morceaux.size() - 1 ? DERNIER + numero : "chay-" + numero + "-" + i;
            int res = tts.speak(morceaux.get(i), i == 0 ? TextToSpeech.QUEUE_FLUSH : TextToSpeech.QUEUE_ADD, null, id);
            if (res == TextToSpeech.ERROR && i == 0) {
                call.reject("Le moteur de synthèse vocale a refusé la lecture (" + tts.getDefaultEngine() + ").");
                return;
            }
        }
        JSObject r = new JSObject();
        r.put("numero", numero);
        r.put("moteur", tts.getDefaultEngine());
        r.put("moteurs", moteurs());
        r.put("horsLigne", horsLigne != null);
        call.resolve(r);
    }

    /** Meilleure voix installée de la langue qui marche sans internet (même pays d'abord, puis la qualité), ou null. */
    private Voice voixHorsLigne(Locale locale) {
        Voice meilleure = null;
        int note = -1;
        try {
            Set<Voice> toutes = tts.getVoices();
            if (toutes == null) return null;
            for (Voice v : toutes) {
                if (v == null || v.getLocale() == null || !locale.getLanguage().equals(v.getLocale().getLanguage())) continue;
                if (v.isNetworkConnectionRequired()) continue;
                Set<String> f = v.getFeatures();
                if (f != null && f.contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED)) continue;
                int n = (locale.getCountry().equals(v.getLocale().getCountry()) ? 1000 : 0) + v.getQuality();
                if (n > note) { note = n; meilleure = v; }
            }
        } catch (Exception ignore) { }
        return meilleure;
    }

    /** Moteurs de synthèse vocale installés (noms affichés), pour expliquer un silence. */
    private String moteurs() {
        StringBuilder b = new StringBuilder();
        try {
            for (TextToSpeech.EngineInfo e : tts.getEngines()) {
                if (b.length() > 0) b.append(", ");
                b.append(e.label != null ? e.label : e.name);
            }
        } catch (Exception ignore) { }
        return b.toString();
    }

    /**
     * Ouvre les réglages de la voix du téléphone (« quoi » : « reglages » = Synthèse vocale ; « installer » =
     * télécharger les voix ; « google » = Services vocaux Google dans le Play Store). Essaie l'un après l'autre.
     */
    @PluginMethod
    public void reglages(PluginCall call) {
        String quoi = call.getString("quoi", "reglages");
        List<Intent> essais = new ArrayList<>();
        if (!"google".equals(quoi)) {
            if ("installer".equals(quoi)) essais.add(new Intent(TextToSpeech.Engine.ACTION_INSTALL_TTS_DATA));
            essais.add(new Intent("com.android.settings.TTS_SETTINGS"));
            essais.add(new Intent(TextToSpeech.Engine.ACTION_INSTALL_TTS_DATA));
        }
        essais.add(new Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=com.google.android.tts")));
        essais.add(new Intent(Intent.ACTION_VIEW, Uri.parse("https://play.google.com/store/apps/details?id=com.google.android.tts")));
        getActivity().runOnUiThread(() -> {
            for (Intent i : essais) {
                try {
                    i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    getActivity().startActivity(i);
                    call.resolve();
                    return;
                } catch (ActivityNotFoundException | SecurityException ignore) { }
            }
            call.reject("Réglages de la voix introuvables.");
        });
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

    /** Événement d'une lecture (ids « chay-fin-n » ou « chay-n-i ») : « debut » ou « fin » (code d'erreur). */
    private void evenement(String nom, String id, int code) {
        if (id == null) return;
        String n = id.startsWith(DERNIER) ? id.substring(DERNIER.length()) : id.replaceFirst("^chay-(\\d+)-\\d+$", "$1");
        JSObject o = new JSObject();
        try { o.put("numero", Integer.parseInt(n)); } catch (NumberFormatException e) { return; }
        o.put("code", code);
        notifyListeners(nom, o);
    }

    @PluginMethod
    public void arreter(PluginCall call) {
        if (tts != null) principal.post(() -> { if (tts != null) tts.stop(); });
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
