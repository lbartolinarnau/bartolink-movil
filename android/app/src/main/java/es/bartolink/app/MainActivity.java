package es.bartolink.app;

import android.webkit.WebSettings;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    // Si el móvil tiene la letra del sistema muy grande, Android agranda todo el texto
    // de la app y los diseños dejan de caber en pantalla. Respetamos la preferencia del
    // usuario, pero con un tope del 115 % para que BARTOLINK siga siendo legible y ordenada.
    private static final int MAX_TEXT_ZOOM = 115;

    @Override
    public void onResume() {
        super.onResume();
        if (getBridge() == null || getBridge().getWebView() == null) return;
        WebSettings settings = getBridge().getWebView().getSettings();
        int systemZoom = Math.round(getResources().getConfiguration().fontScale * 100);
        settings.setTextZoom(Math.min(Math.max(systemZoom, 100), MAX_TEXT_ZOOM));
    }
}
