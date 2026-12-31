package io.chay.app;

import android.Manifest;
import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.ContentValues;
import android.content.Context;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Bundle;
import android.util.Size;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import androidx.core.content.FileProvider;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Locale;

/**
 * Multimédia › « Fond d'écran » : télécharge une image (http/https) et l'enregistre dans la galerie du téléphone,
 * dossier « Images/Chay ». Android 10+ : MediaStore, sans permission. Android 5 à 9 : permission d'écriture
 * (WRITE_EXTERNAL_STORAGE, maxSdkVersion 28 dans le manifeste), demandée au premier enregistrement.
 * Plafond : 200 Mo (même limite que l'envoi par l'admin). Le contenu doit être une image (Content-Type image/*).
 * Ou bien `donnees` (image en base64, ex. un dessin colorié dans la section Enfants) + `type` (image/png…).
 */
@CapacitorPlugin(
    name = "ChayGalerie",
    permissions = {
        @Permission(strings = { Manifest.permission.WRITE_EXTERNAL_STORAGE }, alias = "stockage"),
        // 1.4.30 : lecture des photos/vidéos du téléphone (grille intégrée aux messages, Android 13+).
        @Permission(strings = { "android.permission.READ_MEDIA_IMAGES", "android.permission.READ_MEDIA_VIDEO" }, alias = "medias"),
        @Permission(
            strings = { "android.permission.READ_MEDIA_IMAGES", "android.permission.READ_MEDIA_VIDEO", "android.permission.READ_MEDIA_VISUAL_USER_SELECTED" },
            alias = "medias34"
        ),
        @Permission(strings = { "android.permission.READ_EXTERNAL_STORAGE" }, alias = "mediasAncien")
    }
)
public class ChayGaleriePlugin extends Plugin {
    static final long MAX_OCTETS = 200L * 1024 * 1024;
    static final String DOSSIER = "Chay";

    @PluginMethod
    public void enregistrerImage(PluginCall call) {
        String donnees = call.getString("donnees", "");
        if (donnees != null && !donnees.isEmpty()) {
            String type = call.getString("type", "image/png");
            if (type == null || !type.startsWith("image/")) {
                call.reject("Le fichier n'est pas une image.");
                return;
            }
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q && getPermissionState("stockage") != PermissionState.GRANTED) {
                requestPermissionForAlias("stockage", call, "apresPermission");
                return;
            }
            lancer(call);
            return;
        }
        String url = call.getString("url", "");
        Uri uri = Uri.parse(url);
        String scheme = uri.getScheme();
        if (uri.getHost() == null || !("https".equalsIgnoreCase(scheme) || "http".equalsIgnoreCase(scheme))) {
            call.reject("Adresse de l'image invalide.");
            return;
        }
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q && getPermissionState("stockage") != PermissionState.GRANTED) {
            requestPermissionForAlias("stockage", call, "apresPermission");
            return;
        }
        lancer(call);
    }

    // 1.4.36 : copier une photo d'un message : téléchargée dans le cache de l'app, puis mise dans le presse-papiers
    // (adresse content:// via le FileProvider de l'app ; l'app où l'on colle reçoit le droit de la lire).
    static final long MAX_OCTETS_COPIE = 30L * 1024 * 1024;

    @PluginMethod
    public void copierImage(PluginCall call) {
        String url = call.getString("url", "");
        Uri uri = Uri.parse(url);
        String scheme = uri.getScheme();
        if (uri.getHost() == null || !("https".equalsIgnoreCase(scheme) || "http".equalsIgnoreCase(scheme))) {
            call.reject("Adresse de la photo invalide.");
            return;
        }
        new Thread(() -> {
            HttpURLConnection cx = null;
            try {
                cx = (HttpURLConnection) new URL(url).openConnection();
                cx.setConnectTimeout(15000);
                cx.setReadTimeout(30000);
                cx.setInstanceFollowRedirects(true);
                if (cx.getResponseCode() != 200) throw new IOException("Photo introuvable (HTTP " + cx.getResponseCode() + ").");
                String mime = String.valueOf(cx.getContentType()).split(";")[0].trim().toLowerCase(Locale.ROOT);
                if (!mime.startsWith("image/")) mime = "image/jpeg";
                String ext = mime.contains("png") ? "png" : mime.contains("webp") ? "webp" : mime.contains("gif") ? "gif" : "jpg";
                File dossier = new File(getContext().getCacheDir(), "presse-papiers");
                if (!dossier.isDirectory() && !dossier.mkdirs()) throw new IOException("Cache indisponible.");
                File[] anciens = dossier.listFiles();
                if (anciens != null) for (File a : anciens) { //noinspection ResultOfMethodCallIgnored
                    a.delete(); }
                File f = new File(dossier, "photo-chay-" + System.currentTimeMillis() + "." + ext);
                try (InputStream in = cx.getInputStream(); OutputStream out = new FileOutputStream(f)) {
                    byte[] tampon = new byte[64 * 1024];
                    long total = 0;
                    int n;
                    while ((n = in.read(tampon)) != -1) {
                        total += n;
                        if (total > MAX_OCTETS_COPIE) throw new IOException("Photo trop volumineuse pour être copiée.");
                        out.write(tampon, 0, n);
                    }
                }
                Uri contenu = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", f);
                final String type = mime;
                getActivity().runOnUiThread(() -> {
                    try {
                        ClipboardManager cm = (ClipboardManager) getContext().getSystemService(Context.CLIPBOARD_SERVICE);
                        ClipData clip = new ClipData("Photo Chay", new String[] { type }, new ClipData.Item(contenu));
                        cm.setPrimaryClip(clip);
                        call.resolve();
                    } catch (Exception e) {
                        call.reject("Copie impossible.");
                    }
                });
            } catch (Exception e) {
                call.reject(e.getMessage() != null ? e.getMessage() : "Copie impossible.");
            } finally {
                if (cx != null) cx.disconnect();
            }
        }, "chay-copie-photo").start();
    }

    // 1.4.34 : vidéo d'un message -> galerie (dossier « Movies/Chay »), comme les images.
    static final long MAX_OCTETS_VIDEO = 4L * 1024 * 1024 * 1024;

    @PluginMethod
    public void enregistrerVideo(PluginCall call) {
        String url = call.getString("url", "");
        Uri uri = Uri.parse(url);
        String scheme = uri.getScheme();
        if (uri.getHost() == null || !("https".equalsIgnoreCase(scheme) || "http".equalsIgnoreCase(scheme))) {
            call.reject("Adresse de la vidéo invalide.");
            return;
        }
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q && getPermissionState("stockage") != PermissionState.GRANTED) {
            requestPermissionForAlias("stockage", call, "apresPermissionVideo");
            return;
        }
        lancerVideo(call);
    }

    @PermissionCallback
    private void apresPermissionVideo(PluginCall call) {
        if (getPermissionState("stockage") != PermissionState.GRANTED) {
            call.reject("Autorisation refusée : impossible d'enregistrer la vidéo dans la galerie.");
            return;
        }
        lancerVideo(call);
    }

    private void lancerVideo(PluginCall call) {
        new Thread(() -> {
            try {
                JSObject res = new JSObject();
                res.put("nom", telechargerVideo(call.getString("url"), call.getString("nom", "video")));
                call.resolve(res);
            } catch (Exception e) {
                call.reject(e.getMessage() != null ? e.getMessage() : "Enregistrement impossible.");
            }
        }, "chay-galerie-video").start();
    }

    private String telechargerVideo(String adresse, String nom) throws IOException {
        HttpURLConnection cx = (HttpURLConnection) new URL(adresse).openConnection();
        cx.setConnectTimeout(20000);
        cx.setReadTimeout(120000);
        cx.setInstanceFollowRedirects(true);
        try {
            int code = cx.getResponseCode();
            if (code != 200) throw new IOException("Téléchargement impossible (HTTP " + code + ").");
            String mime = String.valueOf(cx.getContentType()).split(";")[0].trim().toLowerCase(Locale.ROOT);
            String bas = adresse.toLowerCase(Locale.ROOT);
            if (!mime.startsWith("video/")) {
                // Stockage qui renvoie un type générique : on se fie à l'extension.
                if (bas.contains(".webm")) mime = "video/webm";
                else if (bas.contains(".mov")) mime = "video/quicktime";
                else mime = "video/mp4";
            }
            if (cx.getContentLengthLong() > MAX_OCTETS_VIDEO) throw new IOException("Vidéo trop volumineuse (max 4 Go).");
            String ext = mime.equals("video/webm") ? "webm" : mime.equals("video/quicktime") ? "mov" : "mp4";
            String fichier = nomSur(nom).replaceAll("(?i)-(mp4|mov|webm)$", "") + "-" + System.currentTimeMillis() + "." + ext;
            try (InputStream in = cx.getInputStream()) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    ContentResolver cr = getContext().getContentResolver();
                    ContentValues v = new ContentValues();
                    v.put(MediaStore.Video.Media.DISPLAY_NAME, fichier);
                    v.put(MediaStore.Video.Media.MIME_TYPE, mime);
                    v.put(MediaStore.Video.Media.RELATIVE_PATH, Environment.DIRECTORY_MOVIES + "/" + DOSSIER);
                    v.put(MediaStore.Video.Media.IS_PENDING, 1);
                    Uri cible = cr.insert(MediaStore.Video.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY), v);
                    if (cible == null) throw new IOException("La galerie refuse l'enregistrement.");
                    try (OutputStream out = cr.openOutputStream(cible)) {
                        if (out == null) throw new IOException("La galerie refuse l'enregistrement.");
                        copierSansLimite(in, out);
                    } catch (IOException e) {
                        cr.delete(cible, null, null);
                        throw e;
                    }
                    ContentValues fin = new ContentValues();
                    fin.put(MediaStore.Video.Media.IS_PENDING, 0);
                    cr.update(cible, fin, null, null);
                } else {
                    @SuppressWarnings("deprecation")
                    File dossier = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_MOVIES), DOSSIER);
                    if (!dossier.isDirectory() && !dossier.mkdirs()) throw new IOException("Dossier Movies/Chay impossible à créer.");
                    File f = new File(dossier, fichier);
                    try (OutputStream out = new FileOutputStream(f)) {
                        copierSansLimite(in, out);
                    } catch (IOException e) {
                        //noinspection ResultOfMethodCallIgnored
                        f.delete();
                        throw e;
                    }
                    MediaScannerConnection.scanFile(getContext(), new String[] { f.getAbsolutePath() }, new String[] { mime }, null);
                }
            }
            return fichier;
        } finally {
            cx.disconnect();
        }
    }

    private static void copierSansLimite(InputStream in, OutputStream out) throws IOException {
        byte[] tampon = new byte[64 * 1024];
        long total = 0;
        int n;
        while ((n = in.read(tampon)) != -1) {
            total += n;
            if (total > MAX_OCTETS_VIDEO) throw new IOException("Vidéo trop volumineuse (max 4 Go).");
            out.write(tampon, 0, n);
        }
    }

    @PermissionCallback
    private void apresPermission(PluginCall call) {
        if (getPermissionState("stockage") != PermissionState.GRANTED) {
            call.reject("Autorisation refusée : impossible d'enregistrer l'image dans la galerie.");
            return;
        }
        lancer(call);
    }

    private void lancer(PluginCall call) {
        new Thread(() -> {
            try {
                JSObject res = new JSObject();
                String donnees = call.getString("donnees", "");
                if (donnees != null && !donnees.isEmpty()) res.put("nom", enregistrerDonnees(donnees, call.getString("type", "image/png"), call.getString("nom", "dessin")));
                else res.put("nom", telecharger(call.getString("url"), call.getString("nom", "fond-ecran")));
                call.resolve(res);
            } catch (Exception e) {
                call.reject(e.getMessage() != null ? e.getMessage() : "Enregistrement impossible.");
            }
        }, "chay-galerie").start();
    }

    /** Nom de fichier sûr (lettres, chiffres, tirets), sans extension. */
    static String nomSur(String nom) {
        String s = nom == null ? "" : nom.replaceAll("[^A-Za-z0-9_-]+", "-").replaceAll("^-+|-+$", "");
        if (s.isEmpty()) s = "fond-ecran";
        return s.length() > 60 ? s.substring(0, 60) : s;
    }

    static String extension(String mime) {
        switch (mime) {
            case "image/png": return "png";
            case "image/webp": return "webp";
            case "image/gif": return "gif";
            case "image/heic": return "heic";
            case "image/avif": return "avif";
            default: return "jpg";
        }
    }

    private String telecharger(String adresse, String nom) throws IOException {
        HttpURLConnection cx = (HttpURLConnection) new URL(adresse).openConnection();
        cx.setConnectTimeout(20000);
        cx.setReadTimeout(60000);
        cx.setInstanceFollowRedirects(true);
        try {
            int code = cx.getResponseCode();
            if (code != 200) throw new IOException("Téléchargement impossible (HTTP " + code + ").");
            String mime = String.valueOf(cx.getContentType()).split(";")[0].trim().toLowerCase(Locale.ROOT);
            if (!mime.startsWith("image/")) throw new IOException("Le fichier reçu n'est pas une image.");
            if (cx.getContentLengthLong() > MAX_OCTETS) throw new IOException("Image trop volumineuse (max 200 Mo).");
            String fichier = nomSur(nom) + "-" + System.currentTimeMillis() + "." + extension(mime);
            try (InputStream in = cx.getInputStream()) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) enregistrerMediaStore(in, fichier, mime);
                else enregistrerFichier(in, fichier, mime);
            }
            return fichier;
        } finally {
            cx.disconnect();
        }
    }

    /** Image reçue de l'app en base64 (dessin colorié…) -> galerie. */
    private String enregistrerDonnees(String base64, String mime, String nom) throws IOException {
        byte[] octets;
        try {
            octets = Base64.decode(base64, Base64.DEFAULT);
        } catch (IllegalArgumentException e) {
            throw new IOException("Image illisible.");
        }
        if (octets.length == 0) throw new IOException("Image vide.");
        if (octets.length > MAX_OCTETS) throw new IOException("Image trop volumineuse (max 200 Mo).");
        String type = mime.toLowerCase(Locale.ROOT);
        String fichier = nomSur(nom) + "-" + System.currentTimeMillis() + "." + extension(type);
        try (InputStream in = new ByteArrayInputStream(octets)) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) enregistrerMediaStore(in, fichier, type);
            else enregistrerFichier(in, fichier, type);
        }
        return fichier;
    }

    private static void copier(InputStream in, OutputStream out) throws IOException {
        byte[] tampon = new byte[64 * 1024];
        long total = 0;
        int n;
        while ((n = in.read(tampon)) > 0) {
            total += n;
            if (total > MAX_OCTETS) throw new IOException("Image trop volumineuse (max 200 Mo).");
            out.write(tampon, 0, n);
        }
    }

    private void enregistrerMediaStore(InputStream in, String fichier, String mime) throws IOException {
        ContentResolver cr = getContext().getContentResolver();
        ContentValues v = new ContentValues();
        v.put(MediaStore.Images.Media.DISPLAY_NAME, fichier);
        v.put(MediaStore.Images.Media.MIME_TYPE, mime);
        v.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/" + DOSSIER);
        v.put(MediaStore.Images.Media.IS_PENDING, 1);
        Uri cible = cr.insert(MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY), v);
        if (cible == null) throw new IOException("La galerie refuse l'enregistrement.");
        try (OutputStream out = cr.openOutputStream(cible)) {
            if (out == null) throw new IOException("La galerie refuse l'enregistrement.");
            copier(in, out);
        } catch (IOException e) {
            cr.delete(cible, null, null);
            throw e;
        }
        ContentValues fin = new ContentValues();
        fin.put(MediaStore.Images.Media.IS_PENDING, 0);
        cr.update(cible, fin, null, null);
    }

    @SuppressWarnings("deprecation")
    private void enregistrerFichier(InputStream in, String fichier, String mime) throws IOException {
        File dossier = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES), DOSSIER);
        if (!dossier.isDirectory() && !dossier.mkdirs()) throw new IOException("Dossier Images/Chay impossible à créer.");
        File f = new File(dossier, fichier);
        try (OutputStream out = new FileOutputStream(f)) {
            copier(in, out);
        } catch (IOException e) {
            //noinspection ResultOfMethodCallIgnored
            f.delete();
            throw e;
        }
        MediaScannerConnection.scanFile(getContext(), new String[] { f.getAbsolutePath() }, new String[] { mime }, null);
    }

    // ── 1.4.30 : galerie intégrée aux messages (lister les médias récents, préparer l'envoi) ──────────────
    // 1.4.31 : grille native dès Android 10 (API 29). Android 10 à 12 : READ_EXTERNAL_STORAGE ; Android 13 :
    // READ_MEDIA_* ; Android 14+ : aussi l'accès partiel (« Sélectionner des photos »). Avant Android 10 :
    // disponible=false, l'app garde le sélecteur de fichiers du système.

    /** listerRecents({ limite?, decalage? }) -> { disponible, refuse?, medias:[{ id, uri, type, duree, apercu }] }. */
    @PluginMethod
    public void listerRecents(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q || BuildConfig.PLAY_STORE) {
            JSObject r = new JSObject();
            r.put("disponible", false);
            call.resolve(r);
            return;
        }
        if (!accesMedias()) {
            requestPermissionForAlias(aliasMedias(), call, "apresMedias");
            return;
        }
        lister(call);
    }

    /** 1.4.31 : capacites() -> { grille } : grille intégrée possible (APK Android 10+ ; jamais la version Google
     * Play, qui n'a pas la permission photos). */
    @PluginMethod
    public void capacites(PluginCall call) {
        JSObject r = new JSObject();
        r.put("grille", !BuildConfig.PLAY_STORE && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q);
        call.resolve(r);
    }

    private static String aliasMedias() {
        if (Build.VERSION.SDK_INT >= 34) return "medias34";
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) return "medias";
        return "mediasAncien";
    }

    private boolean autorise(String permission) {
        return getContext().checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED;
    }

    /** Accès aux photos/vidéos (total, ou partiel sur Android 14+). */
    private boolean accesMedias() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            return autorise("android.permission.READ_MEDIA_IMAGES")
                || autorise("android.permission.READ_MEDIA_VIDEO")
                || (Build.VERSION.SDK_INT >= 34 && autorise("android.permission.READ_MEDIA_VISUAL_USER_SELECTED"));
        }
        return autorise(Manifest.permission.READ_EXTERNAL_STORAGE);
    }

    @PermissionCallback
    private void apresMedias(PluginCall call) {
        if (!accesMedias()) {
            JSObject r = new JSObject();
            r.put("disponible", true);
            r.put("refuse", true);
            call.resolve(r);
            return;
        }
        lister(call);
    }

    private void lister(PluginCall call) {
        final int limite = Math.max(1, Math.min(200, call.getInt("limite", 60)));
        final int decalage = Math.max(0, call.getInt("decalage", 0));
        new Thread(() -> {
            try {
                ContentResolver cr = getContext().getContentResolver();
                Uri coll = MediaStore.Files.getContentUri("external");
                String[] proj = {
                    MediaStore.Files.FileColumns._ID,
                    MediaStore.Files.FileColumns.MEDIA_TYPE,
                    MediaStore.Files.FileColumns.DURATION,
                };
                String selection = MediaStore.Files.FileColumns.MEDIA_TYPE + "=? OR " + MediaStore.Files.FileColumns.MEDIA_TYPE + "=?";
                String[] selArgs = new String[] {
                    String.valueOf(MediaStore.Files.FileColumns.MEDIA_TYPE_IMAGE),
                    String.valueOf(MediaStore.Files.FileColumns.MEDIA_TYPE_VIDEO),
                };
                JSArray medias = new JSArray();
                Cursor curseur;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                    Bundle args = new Bundle();
                    args.putString(ContentResolver.QUERY_ARG_SQL_SELECTION, selection);
                    args.putStringArray(ContentResolver.QUERY_ARG_SQL_SELECTION_ARGS, selArgs);
                    args.putStringArray(ContentResolver.QUERY_ARG_SORT_COLUMNS, new String[] { MediaStore.Files.FileColumns.DATE_ADDED });
                    args.putInt(ContentResolver.QUERY_ARG_SORT_DIRECTION, ContentResolver.QUERY_SORT_DIRECTION_DESCENDING);
                    args.putInt(ContentResolver.QUERY_ARG_LIMIT, limite);
                    args.putInt(ContentResolver.QUERY_ARG_OFFSET, decalage);
                    curseur = cr.query(coll, proj, args, null);
                } else {
                    // Android 10 : LIMIT/OFFSET dans l'ordre de tri (refusé à partir d'Android 11, d'où le Bundle ci-dessus).
                    curseur = cr.query(coll, proj, selection, selArgs,
                        MediaStore.Files.FileColumns.DATE_ADDED + " DESC LIMIT " + limite + " OFFSET " + decalage);
                }
                try (Cursor c = curseur) {
                    if (c != null) {
                        int iId = c.getColumnIndexOrThrow(MediaStore.Files.FileColumns._ID);
                        int iType = c.getColumnIndexOrThrow(MediaStore.Files.FileColumns.MEDIA_TYPE);
                        int iDuree = c.getColumnIndex(MediaStore.Files.FileColumns.DURATION);
                        while (c.moveToNext()) {
                            long id = c.getLong(iId);
                            boolean video = c.getInt(iType) == MediaStore.Files.FileColumns.MEDIA_TYPE_VIDEO;
                            Uri u = ContentUris.withAppendedId(
                                video ? MediaStore.Video.Media.EXTERNAL_CONTENT_URI : MediaStore.Images.Media.EXTERNAL_CONTENT_URI, id);
                            String apercu = "";
                            try {
                                Bitmap b = cr.loadThumbnail(u, new Size(200, 200), null);
                                apercu = "data:image/jpeg;base64," + jpegBase64(b, 60);
                                b.recycle();
                            } catch (Exception ignore) {
                                // miniature indisponible : vignette grise côté app
                            }
                            JSObject m = new JSObject();
                            m.put("id", String.valueOf(id));
                            m.put("uri", u.toString());
                            m.put("type", video ? "video" : "image");
                            m.put("duree", iDuree >= 0 ? c.getLong(iDuree) : 0);
                            m.put("apercu", apercu);
                            medias.put(m);
                        }
                    }
                }
                JSObject r = new JSObject();
                r.put("disponible", true);
                r.put("medias", medias);
                call.resolve(r);
            } catch (Exception e) {
                call.reject(e.getMessage() != null ? e.getMessage() : "Lecture de la galerie impossible.");
            }
        }, "chay-galerie-liste").start();
    }

    private static String jpegBase64(Bitmap b, int qualite) {
        ByteArrayOutputStream bo = new ByteArrayOutputStream();
        b.compress(Bitmap.CompressFormat.JPEG, qualite, bo);
        return Base64.encodeToString(bo.toByteArray(), Base64.NO_WRAP);
    }

    /** preparerEnvoi({ uris:[string], hd? }) -> { fichiers:[{ chemin, nom, type }] } : copie dans le cache pour l'envoi. */
    @PluginMethod
    public void preparerEnvoi(PluginCall call) {
        final JSArray uris = call.getArray("uris");
        final boolean hd = Boolean.TRUE.equals(call.getBoolean("hd", false));
        if (uris == null || uris.length() == 0) {
            call.reject("Aucun média sélectionné.");
            return;
        }
        new Thread(() -> {
            try {
                ContentResolver cr = getContext().getContentResolver();
                File dir = new File(getContext().getCacheDir(), "chay-envoi");
                if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException("Dossier d'envoi impossible à créer.");
                JSArray out = new JSArray();
                for (int i = 0; i < uris.length(); i++) {
                    Uri u = Uri.parse(uris.getString(i));
                    String type = cr.getType(u);
                    if (type == null) type = "application/octet-stream";
                    boolean image = type.startsWith("image/");
                    String nom = nomMedia(cr, u, image ? "image" : "video", extensionMedia(type));
                    File f = new File(dir, System.currentTimeMillis() + "-" + i + "-" + nom);
                    if (image && !hd) reduireImage(cr, u, f);
                    else copierUri(cr, u, f);
                    JSObject o = new JSObject();
                    o.put("chemin", f.getAbsolutePath());
                    o.put("nom", nom);
                    o.put("type", type);
                    out.put(o);
                }
                JSObject r = new JSObject();
                r.put("fichiers", out);
                call.resolve(r);
            } catch (Exception e) {
                call.reject(e.getMessage() != null ? e.getMessage() : "Préparation de l'envoi impossible.");
            }
        }, "chay-galerie-envoi").start();
    }

    private static String extensionMedia(String mime) {
        if (mime.equals("video/mp4")) return "mp4";
        if (mime.startsWith("video/")) return "mp4";
        return extension(mime);
    }

    private static String nomMedia(ContentResolver cr, Uri u, String defaut, String ext) {
        try (Cursor c = cr.query(u, new String[] { MediaStore.MediaColumns.DISPLAY_NAME }, null, null, null)) {
            if (c != null && c.moveToFirst()) {
                String n = c.getString(0);
                if (n != null && !n.isEmpty()) return nomSur(n.replaceAll("\\.[^.]*$", "")) + "." + ext;
            }
        } catch (Exception ignore) {
            // nom par défaut
        }
        return nomSur(defaut) + "." + ext;
    }

    private static void copierUri(ContentResolver cr, Uri u, File f) throws IOException {
        try (InputStream in = cr.openInputStream(u); OutputStream out = new FileOutputStream(f)) {
            if (in == null) throw new IOException("Média illisible.");
            copier(in, out);
        }
    }

    /** Image non-HD : réduite à 1600 px max et réencodée en JPEG (allège l'envoi). Échec -> copie telle quelle. */
    private static void reduireImage(ContentResolver cr, Uri u, File f) throws IOException {
        try {
            BitmapFactory.Options mesure = new BitmapFactory.Options();
            mesure.inJustDecodeBounds = true;
            try (InputStream in = cr.openInputStream(u)) { BitmapFactory.decodeStream(in, null, mesure); }
            int grand = Math.max(mesure.outWidth, mesure.outHeight);
            int ech = 1;
            while (grand / ech > 3200) ech *= 2;
            BitmapFactory.Options opt = new BitmapFactory.Options();
            opt.inSampleSize = ech;
            Bitmap b;
            try (InputStream in = cr.openInputStream(u)) { b = BitmapFactory.decodeStream(in, null, opt); }
            if (b == null) { copierUri(cr, u, f); return; }
            int w = b.getWidth(), h = b.getHeight(), max = Math.max(w, h);
            if (max > 1600) {
                float r = 1600f / max;
                Bitmap petit = Bitmap.createScaledBitmap(b, Math.round(w * r), Math.round(h * r), true);
                if (petit != b) { b.recycle(); b = petit; }
            }
            try (OutputStream out = new FileOutputStream(f)) { b.compress(Bitmap.CompressFormat.JPEG, 82, out); }
            b.recycle();
        } catch (Exception e) {
            copierUri(cr, u, f);
        }
    }
}
