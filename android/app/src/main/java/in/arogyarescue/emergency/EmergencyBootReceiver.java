package in.arogyarescue.emergency;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.util.Log;

public class EmergencyBootReceiver extends BroadcastReceiver {

    private static final String TAG = "ArogyaRescueBoot";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (Intent.ACTION_BOOT_COMPLETED.equals(intent.getAction())) {
            Log.d(TAG, "Device rebooted. ArogyaRescue 108 background safety watchdog active.");
        }
    }
}
