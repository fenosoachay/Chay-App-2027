package io.chay.app;

import android.content.Context;
import android.net.wifi.WifiManager;
import java.io.IOException;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.InetAddress;
import java.net.SocketTimeoutException;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * 1.4.28 : vidéos YouTube sur la TV, par le protocole DIAL (celui du bouton « Caster » de YouTube).
 * La TV ouvre SA propre application YouTube sur la vidéo : aucun flux ne passe par le téléphone,
 * la lecture continue même si le téléphone s'éteint.
 * Compatible : Samsung, LG, Sony, Philips, TCL, Hisense, Android TV / Google TV, Fire TV, Chromecast…
 * (toute TV dont l'application YouTube peut recevoir une vidéo depuis un téléphone).
 *  - chercher() : TV du même Wi-Fi qui ont l'application YouTube ;
 *  - lancer(appareil, idVideo, secondes) : la TV ouvre YouTube sur la vidéo.
 */
final class DialTv {
    private DialTv() {}

    private static final Pattern ID_VIDEO = Pattern.compile("^[A-Za-z0-9_-]{6,20}$");

    static final class Appareil {
        String id;
        String nom;
        String modele;
        String applis; // Application-URL (DIAL), finit par « / »
    }

    static boolean idValide(String id) {
        return id != null && ID_VIDEO.matcher(id).matches();
    }

    static List<Appareil> chercher(Context ctx, int dureeMs) throws IOException {
        WifiManager wm = (WifiManager) ctx.getApplicationContext().getSystemService(Context.WIFI_SERVICE);
        WifiManager.MulticastLock verrou = wm != null ? wm.createMulticastLock("chay-tv-dial") : null;
        if (verrou != null) {
            verrou.setReferenceCounted(false);
            verrou.acquire();
        }
        Set<String> lieux = new LinkedHashSet<>();
        DatagramSocket socket = null;
        try {
            socket = new DatagramSocket();
            socket.setSoTimeout(400);
            InetAddress groupe = InetAddress.getByName("239.255.255.250");
            String msg = "M-SEARCH * HTTP/1.1\r\nHOST: 239.255.255.250:1900\r\nMAN: \"ssdp:discover\"\r\nMX: 2\r\n"
                + "ST: urn:dial-multiscreen-org:service:dial:1\r\nUSER-AGENT: Android UPnP/1.1 Chay/1.0\r\n\r\n";
            byte[] b = msg.getBytes(StandardCharsets.US_ASCII);
            for (int tour = 0; tour < 2; tour++) socket.send(new DatagramPacket(b, b.length, groupe, 1900));
            long fin = System.currentTimeMillis() + dureeMs;
            byte[] tampon = new byte[8192];
            while (System.currentTimeMillis() < fin) {
                DatagramPacket p = new DatagramPacket(tampon, tampon.length);
                try {
                    socket.receive(p);
                } catch (SocketTimeoutException e) {
                    continue;
                }
                String rep = new String(p.getData(), 0, p.getLength(), StandardCharsets.UTF_8);
                for (String l : rep.split("\r?\n")) {
                    int i = l.indexOf(':');
                    if (i > 0 && l.substring(0, i).trim().equalsIgnoreCase("location")) {
                        String lieu = l.substring(i + 1).trim();
                        if (lieu.startsWith("http://")) lieux.add(lieu);
                    }
                }
            }
        } finally {
            if (socket != null) socket.close();
            if (verrou != null && verrou.isHeld()) verrou.release();
        }
        Map<String, Appareil> parId = new LinkedHashMap<>();
        for (String lieu : lieux) {
            try {
                Appareil a = decrire(lieu);
                if (a != null && !parId.containsKey(a.id) && aYoutube(a)) parId.put(a.id, a);
            } catch (Exception ignore) {
                // TV injoignable ou sans application YouTube : ignorée
            }
        }
        return new ArrayList<>(parId.values());
    }

    private static Appareil decrire(String lieu) throws IOException {
        DlnaTv.Reponse r = DlnaTv.http("GET", lieu, null, null);
        if (r.code != 200 || r.entetes == null) return null;
        String applis = r.entetes.get("application-url");
        if (applis == null || !applis.trim().startsWith("http://")) return null;
        applis = applis.trim();
        if (!applis.endsWith("/")) applis += "/";
        Appareil a = new Appareil();
        a.applis = applis;
        a.nom = DlnaTv.extraire(r.corps, "friendlyName");
        a.modele = DlnaTv.extraire(r.corps, "modelName");
        String udn = DlnaTv.extraire(r.corps, "UDN");
        a.id = "dial:" + (udn != null && !udn.isEmpty() ? udn : lieu);
        if (a.nom == null || a.nom.isEmpty()) a.nom = a.modele != null && !a.modele.isEmpty() ? a.modele : "TV";
        return a;
    }

    /** La TV annonce-t-elle l'application YouTube ? (GET …/YouTube -> 200) */
    private static boolean aYoutube(Appareil a) {
        try {
            return DlnaTv.http("GET", a.applis + "YouTube", null, null).code == 200;
        } catch (Exception e) {
            return false;
        }
    }

    static void lancer(Appareil a, String idVideo, long secondes) throws IOException {
        if (!idValide(idVideo)) throw new IOException("Vidéo YouTube introuvable.");
        Map<String, String> h = new LinkedHashMap<>();
        h.put("Content-Type", "text/plain; charset=\"utf-8\"");
        String corps = "v=" + URLEncoder.encode(idVideo, "UTF-8") + (secondes > 3 ? "&t=" + secondes : "");
        DlnaTv.Reponse r = DlnaTv.http("POST", a.applis + "YouTube", h, corps);
        if (r.code == 201 || r.code == 200) return;
        if (r.code == 403) throw new IOException("La TV refuse : autorisez l'appareil dans les réglages YouTube de la TV.");
        if (r.code == 503) throw new IOException("YouTube n'a pas pu s'ouvrir sur la TV. Réessayez.");
        throw new IOException("La TV n'a pas pu ouvrir YouTube (code " + r.code + ").");
    }
}
