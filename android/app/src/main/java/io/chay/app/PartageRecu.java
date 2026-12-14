package io.chay.app;

import android.content.ClipData;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.provider.OpenableColumns;
import android.webkit.MimeTypeMap;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.List;

/**
 * 1.4.20 — Contenu partagé VERS Chay depuis une autre app (fenêtre « Partager » d'Android) : texte, lien, photos,
 * vidéos, audio, tout fichier. Les fichiers sont copiés dans le cache de l'app (le droit de lecture donné par l'autre
 * app expire), puis l'app les lit (ChayPartagePlugin.partageEnAttente) et les envoie dans la conversation choisie.
 * Sécurité : seules les adresses content:// d'AUTRES apps sont acceptées (jamais file:// ni les fichiers de Chay).
 */
final class PartageRecu {
    static final long MAX_OCTETS = 500L * 1024 * 1024; // même limite que les pièces jointes
    static final int MAX_FICHIERS = 10;
    private static JSObject enAttente;

    private PartageRecu() {}

    static boolean estPartage(Intent i) {
        if (i == null) return false;
        String a = i.getAction();
        return Intent.ACTION_SEND.equals(a) || Intent.ACTION_SEND_MULTIPLE.equals(a);
    }

    static synchronized JSObject prendre() {
        JSObject p = enAttente;
        enAttente = null;
        return p;
    }

    private static synchronized void deposer(JSObject p) {
        enAttente = p;
    }

    @SuppressWarnings("deprecation")
    static void recevoir(Context ctx, Intent intent) {
        if (!estPartage(intent)) return;
        if ((intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return; // rouvert depuis les récents
        CharSequence cs = intent.getCharSequenceExtra(Intent.EXTRA_TEXT);
        String texte = cs != null ? cs.toString().trim() : "";
        String sujet = intent.getStringExtra(Intent.EXTRA_SUBJECT);
        if (sujet != null && !sujet.trim().isEmpty() && !texte.contains(sujet.trim())) {
            texte = texte.isEmpty() ? sujet.trim() : sujet.trim() + "\n" + texte;
        }
        List<Uri> uris = new ArrayList<>();
        if (Intent.ACTION_SEND_MULTIPLE.equals(intent.getAction())) {
            ArrayList<Uri> l = intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
            if (l != null) for (Uri u : l) if (u != null) uris.add(u);
        } else {
            Uri u = intent.getParcelableExtra(Intent.EXTRA_STREAM);
            if (u != null) uris.add(u);
        }
        ClipData clip = intent.getClipData();
        if (uris.isEmpty() && clip != null) {
            for (int i = 0; i < clip.getItemCount(); i++) {
                Uri u = clip.getItemAt(i).getUri();
                if (u != null) uris.add(u);
            }
        }
        final String texteFinal = texte;
        final String typeGlobal = intent.getType();
        final Context app = ctx.getApplicationContext();
        new Thread(() -> {
            File dossier = new File(app.getCacheDir(), "partage");
            vider(dossier);
            dossier.mkdirs();
            JSArray fichiers = new JSArray();
            int refuses = Math.max(0, uris.size() - MAX_FICHIERS);
            for (int n = 0; n < uris.size() && n < MAX_FICHIERS; n++) {
                Uri u = uris.get(n);
                if (!autorise(app, u)) { refuses++; continue; }
                String nom = nomDe(app, u);
                String type = typeDe(app, u, nom, typeGlobal);
                File f = new File(dossier, n + "_" + propre(nom));
                long taille = copier(app, u, f);
                if (taille <= 0) { refuses++; f.delete(); continue; }
                JSObject o = new JSObject();
                o.put("chemin", f.getAbsolutePath());
                o.put("nom", nom);
                o.put("type", type);
                o.put("taille", taille);
                fichiers.put(o);
            }
            if (texteFinal.isEmpty() && fichiers.length() == 0 && refuses == 0) return;
            JSObject p = new JSObject();
            p.put("texte", texteFinal);
            p.put("fichiers", fichiers);
            p.put("refuses", refuses);
            deposer(p);
            ChayPartagePlugin.signalerPartage();
        }, "chay-partage").start();
    }

    /** content:// d'une autre app seulement (pas file://, pas le FileProvider de Chay lui-même). */
    private static boolean autorise(Context app, Uri u) {
        if (!"content".equalsIgnoreCase(u.getScheme())) return false;
        String auto = u.getAuthority();
        return auto != null && !auto.startsWith(app.getPackageName());
    }

    private static String nomDe(Context app, Uri u) {
        String nom = null;
        try (Cursor c = app.getContentResolver().query(u, new String[] { OpenableColumns.DISPLAY_NAME }, null, null, null)) {
            if (c != null && c.moveToFirst() && !c.isNull(0)) nom = c.getString(0);
        } catch (Exception ignore) { /* fournisseur sans nom */ }
        if (nom == null || nom.trim().isEmpty()) nom = u.getLastPathSegment();
        if (nom == null || nom.trim().isEmpty()) nom = "fichier";
        nom = nom.replace('/', '_').replace('\\', '_').trim();
        return nom.length() > 120 ? nom.substring(nom.length() - 120) : nom;
    }

    private static String typeDe(Context app, Uri u, String nom, String typeGlobal) {
        String type = null;
        try { type = app.getContentResolver().getType(u); } catch (Exception ignore) { /* inconnu */ }
        if (type == null || type.contains("*")) {
            int p = nom.lastIndexOf('.');
            String ext = p >= 0 ? nom.substring(p + 1).toLowerCase() : "";
            String devine = MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext);
            if (devine != null) type = devine;
        }
        if (type == null || type.contains("*")) type = typeGlobal != null && !typeGlobal.contains("*") ? typeGlobal : "application/octet-stream";
        return type;
    }

    private static String propre(String nom) {
        String s = nom.replaceAll("[^A-Za-z0-9._-]", "_");
        return s.length() > 80 ? s.substring(s.length() - 80) : s;
    }

    private static long copier(Context app, Uri u, File dest) {
        try (InputStream in = app.getContentResolver().openInputStream(u); OutputStream out = new FileOutputStream(dest)) {
            if (in == null) return -1;
            byte[] tampon = new byte[64 * 1024];
            long total = 0;
            int lu;
            while ((lu = in.read(tampon)) != -1) {
                total += lu;
                if (total > MAX_OCTETS) return -1;
                out.write(tampon, 0, lu);
            }
            return total;
        } catch (Exception e) {
            return -1;
        }
    }

    private static void vider(File dossier) {
        File[] l = dossier.listFiles();
        if (l != null) for (File f : l) f.delete();
    }
}
