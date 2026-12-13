// Registers the app's own Capacitor plugins (Game Center), which live in this target and not in an npm package.
import Capacitor

class MainViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(GameCenterPlugin())
    }
}
