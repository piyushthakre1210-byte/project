package in.arogyarescue.emergency;

import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.widget.Toast;

public class WebAppInterface {

    private final MainActivity activity;
    private final WebView webView;
    private final Vibrator vibrator;

    public WebAppInterface(MainActivity activity, WebView webView) {
        this.activity = activity;
        this.webView = webView;
        this.vibrator = (Vibrator) activity.getSystemService(Context.VIBRATOR_SERVICE);
    }

    @JavascriptInterface
    public void vibrate(long ms) {
        if (vibrator != null && vibrator.hasVibrator()) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                vibrator.vibrate(VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE));
            } else {
                vibrator.vibrate(ms);
            }
        }
    }

    @JavascriptInterface
    public void vibratePattern(long[] pattern) {
        if (vibrator != null && vibrator.hasVibrator()) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                vibrator.vibrate(VibrationEffect.createWaveform(pattern, -1));
            } else {
                vibrator.vibrate(pattern, -1);
            }
        }
    }

    @JavascriptInterface
    public void dialEmergencyNumber(String number) {
        try {
            Intent intent = new Intent(Intent.ACTION_DIAL, Uri.parse("tel:" + number));
            activity.startActivity(intent);
        } catch (Exception e) {
            Toast.makeText(activity, "Unable to dial " + number, Toast.LENGTH_SHORT).show();
        }
    }

    @JavascriptInterface
    public void sendEmergencySms(String phone, String message) {
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse("sms:" + phone));
            intent.putExtra("sms_body", message);
            activity.startActivity(intent);
        } catch (Exception e) {
            Toast.makeText(activity, "Unable to open SMS composer", Toast.LENGTH_SHORT).show();
        }
    }

    @JavascriptInterface
    public void onSosTriggered(String caseId) {
        activity.acquireWakeLock();
    }

    @JavascriptInterface
    public void onSosCancelled() {
        activity.releaseWakeLock();
    }

    @JavascriptInterface
    public void showToast(String message) {
        activity.runOnUiThread(() -> Toast.makeText(activity, message, Toast.LENGTH_SHORT).show());
    }

    @JavascriptInterface
    public boolean isNativeAndroidApp() {
        return true;
    }
}
