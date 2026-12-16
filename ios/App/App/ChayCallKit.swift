import Foundation
import UIKit
import AVFoundation
import CallKit
import PushKit
import Capacitor

// 1.4.22 — Appels Chay dans l'écran d'appel d'Apple (CallKit), réveil par push VoIP (PushKit).
//  - appel entrant : le serveur envoie un push VoIP (sidecar-push/apns.mjs) ; l'iPhone sonne en plein écran,
//    même verrouillé ou app fermée. « Accepter » : Chay rejoint l'appel dès que l'app est ouverte
//    (src/components/appels/AppelsGestionnaire.jsx, action « repondre ») ; « Refuser » : refus envoyé au serveur
//    avec le jeton signé du push (route appelRefuserIos), même si l'app n'est pas ouverte ;
//  - appel passé ou répondu dans Chay : déclaré à iOS (pastille verte, écran verrouillé, l'app reste active) ;
//  - fin de sonnerie (raccroché, pris ailleurs) : push silencieux « appel_fin » (AppDelegate), ou 50 s sans réponse.
// Tout est sur la file principale (PushKit, CXProvider et plugin y passent).

final class ChayCallKit: NSObject {
    static let shared = ChayCallKit()
    static let api = "https://api.chay.fr"

    struct Appel {
        let uuid: UUID
        let appelId: String
        let entrant: Bool
        var repondu: Bool
        var rejoint: Bool
        let refus: String
        let uid: String
    }

    weak var plugin: ChayCallKitPlugin?
    private let provider: CXProvider
    private let controleur = CXCallController()
    private var registre: PKPushRegistry?
    private var appels: [String: Appel] = [:]   // appel_id -> appel
    private var parJs = Set<UUID>()             // actions demandées par l'app : pas d'écho vers l'app
    private var finis = Set<String>()           // fins de sonnerie reçues (push silencieux)
    private let cleJeton = "chay_voip_jeton"
    private let cleAction = "chay_callkit_action"

    private override init() {
        let config = CXProviderConfiguration()
        config.supportsVideo = true
        config.maximumCallGroups = 2
        config.maximumCallsPerCallGroup = 1
        config.supportedHandleTypes = [.generic]
        config.includesCallsInRecents = false
        provider = CXProvider(configuration: config)
        super.init()
        provider.setDelegate(self, queue: nil)
    }

    // MARK: PushKit

    func demarrerPushKit() {
        let r = PKPushRegistry(queue: .main)
        r.delegate = self
        r.desiredPushTypes = [.voIP]
        registre = r
    }

    var jetonVoip: String { UserDefaults.standard.string(forKey: cleJeton) ?? "" }

    private func recevoir(appelId: String, nom: String, video: Bool, refus: String, uid: String, completion: @escaping () -> Void) {
        let uuid = UUID()
        let maj = CXCallUpdate()
        maj.remoteHandle = CXHandle(type: .generic, value: nom)
        maj.localizedCallerName = nom
        maj.hasVideo = video
        maj.supportsGrouping = false
        maj.supportsUngrouping = false
        maj.supportsHolding = false
        maj.supportsDTMF = false
        let doublon = appelId.isEmpty || appels[appelId] != nil
        if !doublon {
            appels[appelId] = Appel(uuid: uuid, appelId: appelId, entrant: true, repondu: false, rejoint: false, refus: refus, uid: uid)
        }
        // iOS exige d'afficher un appel pour CHAQUE push VoIP (sinon il ferme l'app et finit par couper ces push).
        provider.reportNewIncomingCall(with: uuid, update: maj) { [weak self] erreur in
            guard let self = self else { completion(); return }
            if erreur != nil {
                if !doublon { self.appels.removeValue(forKey: appelId) }
                completion()
                return
            }
            if doublon || self.finis.contains(appelId) {
                // Push en double, ou appel déjà fini : affiché (obligatoire) puis fermé aussitôt.
                self.provider.reportCall(with: uuid, endedAt: nil, reason: .remoteEnded)
                if !doublon { self.appels.removeValue(forKey: appelId) }
            } else {
                // Sans réponse : la sonnerie s'arrête au bout de 50 s, comme dans l'app.
                DispatchQueue.main.asyncAfter(deadline: .now() + 50) { [weak self] in
                    guard let self = self, let a = self.appels[appelId], a.uuid == uuid, !a.repondu else { return }
                    self.provider.reportCall(with: uuid, endedAt: nil, reason: .unanswered)
                    self.appels.removeValue(forKey: appelId)
                }
            }
            completion()
        }
    }

    /// Push silencieux « appel_fin » : l'appel ne sonne plus (raccroché, refusé, pris sur un autre appareil).
    func finDistante(_ appelId: String) {
        guard !appelId.isEmpty else { return }
        if finis.count > 100 { finis.removeAll() }
        finis.insert(appelId)
        guard let a = appels[appelId], !a.repondu else { return }
        provider.reportCall(with: a.uuid, endedAt: nil, reason: .remoteEnded)
        appels.removeValue(forKey: appelId)
    }

    // MARK: Depuis l'app (plugin)

    /// L'app affiche cet appel : appel passé, ou répondu dans Chay (ou rejoint après « Accepter » chez Apple).
    func debut(appelId: String, nom: String, video: Bool, sortant: Bool) {
        if var a = appels[appelId] {
            a.rejoint = true
            if a.entrant && !a.repondu {
                a.repondu = true
                let action = CXAnswerCallAction(call: a.uuid)
                parJs.insert(action.uuid)
                controleur.request(CXTransaction(action: action)) { _ in }
            }
            appels[appelId] = a
            return
        }
        let uuid = UUID()
        appels[appelId] = Appel(uuid: uuid, appelId: appelId, entrant: false, repondu: true, rejoint: true, refus: "", uid: "")
        let handle = CXHandle(type: .generic, value: nom)
        let action = CXStartCallAction(call: uuid, handle: handle)
        action.isVideo = video
        parJs.insert(action.uuid)
        controleur.request(CXTransaction(action: action)) { [weak self] erreur in
            DispatchQueue.main.async {
                guard let self = self else { return }
                if erreur != nil {
                    self.appels.removeValue(forKey: appelId)
                    return
                }
                let maj = CXCallUpdate()
                maj.remoteHandle = handle
                maj.localizedCallerName = nom
                maj.hasVideo = video
                self.provider.reportCall(with: uuid, updated: maj)
                if sortant {
                    self.provider.reportOutgoingCall(with: uuid, startedConnectingAt: Date())
                } else {
                    self.provider.reportOutgoingCall(with: uuid, connectedAt: Date())
                }
            }
        }
    }

    /// L'autre a décroché (appel passé) : la durée démarre dans l'écran d'Apple.
    func connecte(appelId: String) {
        guard let a = appels[appelId], !a.entrant else { return }
        provider.reportOutgoingCall(with: a.uuid, connectedAt: Date())
    }

    /// Fin de l'appel côté app : sans renvoyer « raccrocher » à l'app.
    func fin(appelId: String) {
        guard let a = appels.removeValue(forKey: appelId) else { return }
        let action = CXEndCallAction(call: a.uuid)
        parJs.insert(action.uuid)
        controleur.request(CXTransaction(action: action)) { [weak self] erreur in
            guard erreur != nil else { return }
            DispatchQueue.main.async { self?.provider.reportCall(with: a.uuid, endedAt: nil, reason: .remoteEnded) }
        }
    }

    func sonne(appelId: String) -> Bool {
        guard let a = appels[appelId] else { return false }
        return a.entrant
    }

    func actionEnAttente() -> [String: Any] {
        guard let d = UserDefaults.standard.dictionary(forKey: cleAction) else { return [:] }
        UserDefaults.standard.removeObject(forKey: cleAction)
        if let at = d["at"] as? Double, Date().timeIntervalSince1970 - at > 120 { return [:] }
        return ["appel_id": d["appel_id"] as? String ?? "", "action": d["action"] as? String ?? ""]
    }

    // MARK: Outils

    private func trouver(_ uuid: UUID) -> Appel? {
        return appels.values.first(where: { $0.uuid == uuid })
    }

    private func memoriserAction(_ action: String, _ appelId: String) {
        UserDefaults.standard.set(["appel_id": appelId, "action": action, "at": Date().timeIntervalSince1970], forKey: cleAction)
        plugin?.emettre("action", ["appel_id": appelId, "action": action])
    }

    private func configurerAudio() {
        let session = AVAudioSession.sharedInstance()
        try? session.setCategory(.playAndRecord, mode: .voiceChat, options: [.allowBluetooth, .allowBluetoothA2DP])
    }

    /// Refus envoyé au serveur sans session : jeton signé reçu dans le push VoIP, valable pour cet appel seulement.
    private func refuserAuServeur(_ a: Appel) {
        guard !a.refus.isEmpty, !a.uid.isEmpty, let url = URL(string: "\(ChayCallKit.api)/api/fn/appelRefuserIos") else { return }
        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.timeoutInterval = 15
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.httpBody = try? JSONSerialization.data(withJSONObject: ["appel_id": a.appelId, "uid": a.uid, "jeton": a.refus])
        var tache: UIBackgroundTaskIdentifier = .invalid
        tache = UIApplication.shared.beginBackgroundTask(withName: "chay-refus-appel") {
            UIApplication.shared.endBackgroundTask(tache)
            tache = .invalid
        }
        URLSession.shared.dataTask(with: req) { _, _, _ in
            DispatchQueue.main.async {
                if tache != .invalid {
                    UIApplication.shared.endBackgroundTask(tache)
                    tache = .invalid
                }
            }
        }.resume()
    }
}

// MARK: - PushKit

extension ChayCallKit: PKPushRegistryDelegate {
    func pushRegistry(_ registry: PKPushRegistry, didUpdate pushCredentials: PKPushCredentials, for type: PKPushType) {
        let jeton = pushCredentials.token.map { String(format: "%02x", $0) }.joined()
        UserDefaults.standard.set(jeton, forKey: cleJeton)
        plugin?.emettre("jetonVoip", ["jeton": jeton])
    }

    func pushRegistry(_ registry: PKPushRegistry, didInvalidatePushTokenFor type: PKPushType) {
        UserDefaults.standard.removeObject(forKey: cleJeton)
    }

    func pushRegistry(_ registry: PKPushRegistry, didReceiveIncomingPushWith payload: PKPushPayload, for type: PKPushType, completion: @escaping () -> Void) {
        let d = payload.dictionaryPayload
        let appelId = d["appel_id"] as? String ?? ""
        let nomRecu = d["nom"] as? String ?? ""
        recevoir(
            appelId: appelId,
            nom: nomRecu.isEmpty ? "Chay" : nomRecu,
            video: d["video"] as? Bool ?? false,
            refus: d["refus"] as? String ?? "",
            uid: d["uid"] as? String ?? "",
            completion: completion
        )
    }
}

// MARK: - CallKit

extension ChayCallKit: CXProviderDelegate {
    func providerDidReset(_ provider: CXProvider) {
        appels.removeAll()
        parJs.removeAll()
    }

    func provider(_ provider: CXProvider, perform action: CXAnswerCallAction) {
        configurerAudio()
        if parJs.remove(action.uuid) == nil, var a = trouver(action.callUUID) {
            a.repondu = true
            appels[a.appelId] = a
            memoriserAction("repondre", a.appelId)
        }
        action.fulfill()
    }

    func provider(_ provider: CXProvider, perform action: CXEndCallAction) {
        if parJs.remove(action.uuid) == nil, let a = trouver(action.callUUID) {
            appels.removeValue(forKey: a.appelId)
            if a.rejoint {
                plugin?.emettre("raccrocher", ["appel_id": a.appelId])
            } else if a.entrant {
                // Refusé (ou accepté puis raccroché avant d'ouvrir Chay) : le serveur est prévenu tout de suite.
                memoriserAction("refuser", a.appelId)
                refuserAuServeur(a)
            }
        }
        action.fulfill()
    }

    func provider(_ provider: CXProvider, perform action: CXStartCallAction) {
        parJs.remove(action.uuid)
        configurerAudio()
        action.fulfill()
    }

    func provider(_ provider: CXProvider, perform action: CXSetMutedCallAction) {
        if parJs.remove(action.uuid) == nil, let a = trouver(action.callUUID) {
            plugin?.emettre("micro", ["appel_id": a.appelId, "muet": action.isMuted])
        }
        action.fulfill()
    }

    func provider(_ provider: CXProvider, perform action: CXSetHeldCallAction) {
        action.fail()
    }

    func provider(_ provider: CXProvider, didActivate audioSession: AVAudioSession) {}

    func provider(_ provider: CXProvider, didDeactivate audioSession: AVAudioSession) {}
}

// MARK: - Plugin Capacitor « ChayCallKit » (src/lib/callkit.js)

@objc(ChayCallKitPlugin)
public class ChayCallKitPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "ChayCallKitPlugin"
    public let jsName = "ChayCallKit"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "jetonVoip", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "debut", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "connecte", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "fin", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "etat", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "actionEnAttente", returnType: CAPPluginReturnPromise),
    ]

    override public func load() {
        DispatchQueue.main.async { ChayCallKit.shared.plugin = self }
    }

    func emettre(_ nom: String, _ data: [String: Any]) {
        notifyListeners(nom, data: data)
    }

    @objc func jetonVoip(_ call: CAPPluginCall) {
        DispatchQueue.main.async { call.resolve(["jeton": ChayCallKit.shared.jetonVoip]) }
    }

    @objc func debut(_ call: CAPPluginCall) {
        let id = call.getString("appel_id") ?? ""
        guard !id.isEmpty else { call.reject("appel_id requis"); return }
        let nom = call.getString("nom") ?? "Chay"
        let video = call.getBool("video") ?? false
        let sortant = call.getBool("sortant") ?? false
        DispatchQueue.main.async {
            ChayCallKit.shared.debut(appelId: id, nom: nom.isEmpty ? "Chay" : nom, video: video, sortant: sortant)
            call.resolve()
        }
    }

    @objc func connecte(_ call: CAPPluginCall) {
        let id = call.getString("appel_id") ?? ""
        DispatchQueue.main.async {
            ChayCallKit.shared.connecte(appelId: id)
            call.resolve()
        }
    }

    @objc func fin(_ call: CAPPluginCall) {
        let id = call.getString("appel_id") ?? ""
        DispatchQueue.main.async {
            ChayCallKit.shared.fin(appelId: id)
            call.resolve()
        }
    }

    @objc func etat(_ call: CAPPluginCall) {
        let id = call.getString("appel_id") ?? ""
        DispatchQueue.main.async { call.resolve(["sonne": ChayCallKit.shared.sonne(appelId: id)]) }
    }

    @objc func actionEnAttente(_ call: CAPPluginCall) {
        DispatchQueue.main.async { call.resolve(ChayCallKit.shared.actionEnAttente()) }
    }
}

// MARK: - Écran Capacitor qui enregistre le plugin (SceneDelegate)

class ChayBridgeViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(ChayCallKitPlugin())
    }
}
