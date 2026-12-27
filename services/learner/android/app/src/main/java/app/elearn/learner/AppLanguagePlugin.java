package app.elearn.learner;

import android.app.LocaleManager;
import android.content.res.Resources;
import android.os.Build;
import android.os.LocaleList;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Keeps the app's language and the phone's setting for this app the same (src/lib/deviceLanguage.ts). Before Android 13
 * there is no setting for one app, so only the phone's own language is told.
 */
@CapacitorPlugin(name = "AppLanguage")
public class AppLanguagePlugin extends Plugin {

    @PluginMethod
    public void get(PluginCall call) {
        String tag = "";
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            LocaleList own = getContext().getSystemService(LocaleManager.class).getApplicationLocales();
            if (!own.isEmpty()) tag = own.get(0).toLanguageTag();
        }
        if (tag.isEmpty()) tag = Resources.getSystem().getConfiguration().getLocales().get(0).toLanguageTag();
        call.resolve(new JSObject().put("language", tag));
    }

    @PluginMethod
    public void set(PluginCall call) {
        String tag = call.getString("language", "");
        boolean applied = Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && !tag.isEmpty();
        if (applied) getContext().getSystemService(LocaleManager.class).setApplicationLocales(LocaleList.forLanguageTags(tag));
        call.resolve(new JSObject().put("applied", applied));
    }
}
