package app.elearn.learner;

import android.media.AudioManager;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.HapticFeedbackConstants;
import android.view.KeyEvent;
import android.webkit.ValueCallback;
import com.getcapacitor.BridgeActivity;

/**
 * Holding volume up while the app is on the screen opens the voice screens, so that a student who cannot see does not
 * have to find the bubble. A short press, and any press while something is playing, changes the volume as usual.
 */
public class MainActivity extends BridgeActivity {
    private static final int HOLD_MS = 800;

    private final VolumeHold hold = new VolumeHold();
    private final Handler handler = new Handler(Looper.getMainLooper());
    private Runnable timer;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(AppLanguagePlugin.class);
        super.onCreate(savedInstanceState);
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent event) {
        boolean down = event.getAction() == KeyEvent.ACTION_DOWN;
        if (event.getKeyCode() != KeyEvent.KEYCODE_VOLUME_UP) {
            // Two buttons together mean something else: TalkBack's shortcut, the power menu.
            if (down) stopHold();
            return super.dispatchKeyEvent(event);
        }
        if (down) {
            AudioManager audio = (AudioManager) getSystemService(AUDIO_SERVICE);
            boolean first = event.getRepeatCount() == 0;
            return act(hold.down(event.getRepeatCount(), first && audio.isMusicActive())) || super.dispatchKeyEvent(event);
        }
        handler.removeCallbacks(timer);
        if (event.isCanceled()) hold.cancel();
        return act(hold.up()) || super.dispatchKeyEvent(event);
    }

    /** Does what VolumeHold says. False: the phone handles the key as usual. */
    private boolean act(VolumeHold.Act what) {
        switch (what) {
            case SYSTEM:
                return false;
            case ASK:
                ask();
                break;
            case LOUDER:
                louder();
                break;
            case OPEN:
                open();
                break;
            default:
                break;
        }
        return true;
    }

    /** Starts counting the hold, and asks the app (voice/VoiceBubble.tsx) whether anything is playing. */
    private void ask() {
        final int press = hold.press();
        handler.removeCallbacks(timer);
        timer = () -> act(hold.held(press));
        handler.postDelayed(timer, HOLD_MS);
        page("!!(window.elearnVoiceKey && window.elearnVoiceKey.free())", answer -> act(hold.answer(press, "true".equals(answer))));
    }

    private void open() {
        getWindow().getDecorView().performHapticFeedback(HapticFeedbackConstants.LONG_PRESS);
        page("window.elearnVoiceKey && window.elearnVoiceKey.open()", null);
    }

    private void louder() {
        AudioManager audio = (AudioManager) getSystemService(AUDIO_SERVICE);
        audio.adjustSuggestedStreamVolume(AudioManager.ADJUST_RAISE, AudioManager.USE_DEFAULT_STREAM_TYPE, AudioManager.FLAG_SHOW_UI);
    }

    private void page(String script, ValueCallback<String> then) {
        if (bridge != null) bridge.getWebView().evaluateJavascript(script, then);
    }

    private void stopHold() {
        handler.removeCallbacks(timer);
        hold.cancel();
    }

    @Override
    public void onPause() {
        stopHold();
        super.onPause();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (!hasFocus) stopHold();
    }
}
